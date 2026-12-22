// 檔案：unit.js
// 負責人：吳亮穎（整合）
// 負責：召喚、放置、回收、分化與細胞技能。

// 做什麼：計算下次召喚費用，只有一級費用會隨次數上升。
// 參數：level 為細胞等級。
// 回傳：所需 ATP。
function unitSummonCost(level) {
  if (level === 2) return RULES.LV2_COST;
  return Math.min(RULES.SUMMON_MAX, RULES.SUMMON_BASE + game.summonCount * RULES.SUMMON_STEP);
}

function _differentiate(line) {
  const odds = RULES.MERGE_ODDS[line];
  let pick = Math.random();
  for (const id of Object.keys(odds)) {
    pick -= odds[id];
    if (pick < 0) return id;
  }
  return Object.keys(odds).at(-1);
}

function _newCell(typeId) {
  const maxHp = RULES.UNIT_HP[UNIT_TYPES[typeId].level]; // 細胞血量依等級
  return {
    uid: gameNewId(), typeId, row: null, col: null, cooldown: 0,
    age: 0, pulse: 0, previous: new Map(), hp: maxHp, maxHp
  };
}

// 做什麼：細胞被病原體攻擊，血量歸零就移除。
// 參數：unit 為細胞，amount 為傷害。
// 回傳：無。
function unitTakeDamage(unit, amount) {
  unit.hp = Math.max(0, unit.hp - amount * unitGuardRate(unit));
  unit.hurt = RULES.SHOT_DURATION;
  const { x, y } = mapTileToPixel(unit.row, unit.col);
  gameAddEffect('bite', x, y, { color: '#ff5a5a' });
  if (unit.hp > 0) return;
  const spec = UNIT_TYPES[unit.typeId];
  gameAddEffect('cellDeath', x, y, { color: spec.color, spec });
  gameRemoveUnit(unit);
}

// 做什麼：付費召喚，保留一隻待放置細胞，避免重複扣款。
// 參數：level 為 1 或 2。
// 回傳：新細胞，條件不足回傳 null。
function unitSummon(level) {
  if (![1, 2].includes(level) || game.pending || game.paused) return null;
  if (level === 2 && game.wave < RULES.LV2_UNLOCK_WAVE) return null;
  if (game.units.length >= ROWS * COLS - PATH.length) return null;
  if (!gameSpendAtp(unitSummonCost(level))) return null;
  const line = Math.random() < RULES.MYELOID_CHANCE ? 'myeloid' : 'lymphoid';
  if (level === 1) gameCountSummon();
  const cell = _newCell(level === 1 ? line : _differentiate(line));
  gameSetPending(cell);
  return cell;
}

// 做什麼：尋找指定格上的細胞。
// 參數：row、col 為格子座標。
// 回傳：細胞物件或 null。
function unitAt(row, col) {
  return game.units.find(u => u.row === row && u.col === col) || null;
}

// 做什麼：在合法格子放置新細胞或移動既有細胞。
// 參數：unit 為細胞，row、col 為目的格。
// 回傳：是否放置成功。
function unitPlace(unit, row, col) {
  if (!unit || !mapCanPlace(row, col)) return false;
  if (unit === game.pending) {
    gameAddUnit(unit);
    gameSetPending(null);
    soundPlay('summon');
  } else if (!game.units.includes(unit)) {
    return false;
  }
  unit.row = row;
  unit.col = col;
  return true;
}

// 做什麼：付費把場上細胞移到空格。
// 參數：unit 為細胞，row、col 為目的格。
// 回傳：'ok' 成功、'atp' ATP 不夠、'invalid' 位置不能放。
function unitMove(unit, row, col) {
  if (!game.units.includes(unit) || !mapCanPlace(row, col)) return 'invalid';
  if (!gameSpendAtp(RULES.MOVE_COST)) return 'atp';
  unit.row = row;
  unit.col = col;
  return 'ok';
}

// 做什麼：付費交換兩個細胞的位置（不能合成時才會用到）。
// 參數：a、b 為場上兩個細胞。
// 回傳：是否成功。
function unitSwap(a, b) {
  if (!gameSpendAtp(RULES.MOVE_COST)) return false;
  [a.row, a.col, b.row, b.col] = [b.row, b.col, a.row, a.col];
  return true;
}

// 做什麼：依數值表的固定金額回收細胞，所有細胞共用冷卻。
// 參數：unit 為場上的細胞。
// 回傳：實際取回的 ATP。
function unitRecycle(unit) {
  if (!game.units.includes(unit) || game.recycleLeft > 0) return 0;
  const refund = RULES.RECYCLE_REFUND[UNIT_TYPES[unit.typeId].level];
  gameRemoveUnit(unit);
  gameAddAtp(refund);
  gameStartRecycle();
  return refund;
}

// 做什麼：合成兩個相同細胞。一級依機率分化，二級採用玩家選擇。
// 參數：unitA 為來源，unitB 所在格為合成位置。
// 回傳：分化後的細胞，無效時回傳 null。
function unitMerge(unitA, unitB) {
  if (!unitA || !unitB || unitA === unitB || unitA.typeId !== unitB.typeId) return null;
  if (![unitA, unitB].every(u => game.units.includes(u))) return null;
  const spec = UNIT_TYPES[unitA.typeId];
  const options = spec.evolvesTo;
  if (options.length === 0) return null;
  let typeId = options.length === 1 ? options[0] : game.choice;
  if (spec.level === 1) typeId = _differentiate(spec.line);
  if (!options.includes(typeId)) return null;
  const result = _newCell(typeId);
  result.row = unitB.row;
  result.col = unitB.col;
  gameRemoveUnit(unitA);
  gameRemoveUnit(unitB);
  gameAddUnit(result);
  soundPlay('merge' + UNIT_TYPES[typeId].level);
  return result;
}

// 做什麼：合併目標和友軍提供的傷害、爆擊加成。
// 參數：unit 攻擊者，enemy 目標。
// 回傳：傷害倍率及額外爆擊機率。
function unitAttackBonus(unit, enemy) {
  const spec = UNIT_TYPES[unit.typeId];
  let damage = 1;
  if (enemy.typeId === 'parasite' && spec.parasiteRate) damage *= spec.parasiteRate;
  if (spec.memoryRate && unit.previous.has(enemy.typeId) &&
      unit.previous.get(enemy.typeId) !== enemy.uid) damage *= spec.memoryRate;
  if (unitIsT(unit) && game.units.some(u => u.typeId === 'dendritic')) {
    damage *= 1 + UNIT_TYPES.dendritic.tBoost;
  }
  return { damage, crit: enemy.mark > 0 && spec.markCrit ? spec.markCrit : 0 };
}

// 做什麼：判斷是不是 T 細胞或由 T 細胞分化而來。
// 參數：unit 為細胞。
// 回傳：是否屬於 T 細胞。
function unitIsT(unit) {
  return unit.typeId === 't_cell' || UNIT_TYPES.t_cell.evolvesTo.includes(unit.typeId);
}

// 做什麼：檢查鄰近輔助 T 的攻速光環，同種光環不重疊。
// 參數：unit 為攻擊者。
// 回傳：攻速倍率。
function unitSpeedRate(unit) {
  const boosted = game.units.some(u => u.typeId === 'helper_t' &&
    Math.max(Math.abs(u.row - unit.row), Math.abs(u.col - unit.col)) <= RULES.HELPER_RANGE);
  return boosted ? 1 + UNIT_TYPES.helper_t.speedBoost : 1;
}

// 做什麼：檢查鄰近調節 T 的減傷，多隻調節 T 不疊加。
// 參數：unit 為被攻擊的細胞。
// 回傳：傷害倍率，1 代表沒有減傷。
function unitGuardRate(unit) {
  const { guardRate, guardRange } = UNIT_TYPES.regulatory_t;
  const guarded = game.units.some(u => u.typeId === 'regulatory_t' &&
    Math.max(Math.abs(u.row - unit.row), Math.abs(u.col - unit.col)) <= guardRange);
  return guarded ? 1 - guardRate : 1;
}

// 做什麼：把技能交給病原體模組，記錄實際命中位置來畫攻擊。
// 參數：unit 攻擊者，enemy 被擊中者，isCrit 是否爆擊。
// 回傳：無。
function unitOnHit(unit, enemy, isCrit) {
  const spec = UNIT_TYPES[unit.typeId];
  const remembered = Boolean(spec.memoryRate) && unit.previous.has(enemy.typeId) &&
    unit.previous.get(enemy.typeId) !== enemy.uid;
  if (spec.memoryRate && !unit.previous.has(enemy.typeId)) {
    unit.previous.set(enemy.typeId, enemy.uid);
  }
  enemyApplyEffect(enemy, spec);
  unit.pulse = RULES.SHOT_DURATION;
  effectAttack(unit, enemy, isCrit, remembered);
}

// 做什麼：只用戰鬥經過的秒數計算回復和存活期限。
// 參數：dt 為經過秒數。
// 回傳：無。
function unitUpdate(dt) {
  for (const unit of [...game.units]) {
    const spec = UNIT_TYPES[unit.typeId];
    unit.age += dt;
    unit.pulse = Math.max(0, unit.pulse - dt);
    if (unit.rootLeft > 0) unit.rootLeft = Math.max(0, unit.rootLeft - dt); // 吐網冷卻
    if (unit.hurt > 0) unit.hurt = Math.max(0, unit.hurt - dt);
    if (spec.healEvery && unit.age >= spec.healEvery) {
      unit.age -= spec.healEvery;
      gameHeal(spec.healAmount);
      // 巨噬 M2 順便幫周圍細胞回血（周圍 8 格）
      for (const other of game.units) {
        if (Math.abs(other.row - unit.row) <= spec.cellHealRange && Math.abs(other.col - unit.col) <= spec.cellHealRange) {
          other.hp = Math.min(other.maxHp, other.hp + spec.cellHeal);
        }
      }
      effectHeal(unit, spec.cellHealRange);
    }
    if (spec.speedBoost || spec.guardRate) {
      unit.auraLeft = (unit.auraLeft || 0) - dt;
      if (unit.auraLeft <= 0) {
        effectSupport(unit, spec.guardRange || RULES.HELPER_RANGE);
        unit.auraLeft = RULES.AURA_EVERY;
      }
    }
    if (spec.lifetime && unit.age >= spec.lifetime) {
      const { x, y } = mapTileToPixel(unit.row, unit.col);
      gameAddEffect('cellDeath', x, y, { color: spec.color, spec });
      gameRemoveUnit(unit);
    }
  }
}

// 做什麼：顯示細胞外型、等級和合成提示。
// 參數：ctx 為畫布繪圖環境。
// 回傳：無。
function unitDraw(ctx) {
  for (const unit of game.units) {
    const spec = UNIT_TYPES[unit.typeId];
    const { x, y } = mapTileToPixel(unit.row, unit.col);
    if (unit === game.selected || (unit.typeId === game.selected?.typeId && spec.level < 3)) {
      mapCircle(ctx, x, y, TILE * 0.45, '#ffe687', '#15536b', 2);
    }
    mapSprite(ctx, spec, x, y - 4, TILE * (0.68 + unit.pulse * 0.36));
    mapBadge(ctx, x, y + 22, spec.label + ' ' + '★'.repeat(spec.level));
    // 受過傷才顯示血條
    if (unit.hp < unit.maxHp) {
      const w = TILE * 0.6, top = y - TILE / 2 + 2;
      ctx.fillStyle = '#273755';
      ctx.fillRect(x - w / 2, top, w, 6);
      ctx.fillStyle = unit.hurt > 0 ? '#ff5a5a' : '#ffb347';
      ctx.fillRect(x - w / 2 + 1, top + 1, (w - 2) * unit.hp / unit.maxHp, 4);
    }
  }
}
