// 檔案：enemy.js
// 負責人：吳亮穎（整合）
// 負責：病原體的出現、移動、狀態、受傷和漏怪。

// 做什麼：依波次建立一隻病原體，保留最大血量供繪圖。
// 參數：typeId 為病原體代號。
// 回傳：新病原體。
function enemySpawn(typeId) {
  const spec = ENEMY_TYPES[typeId];
  let maxHp = spec.hp;
  if (typeId === 'bacteria') maxHp *= RULES.BACTERIA_GROWTH ** (game.wave - 1);
  // 後期加成只套用一次，末波頭目另計原有倍率。
  if (game.wave >= RULES.LATE_WAVE) maxHp *= RULES.LATE_HP_RATE;
  if (spec.isBoss && game.wave === WAVES.length) maxHp *= RULES.FINAL_BOSS_RATE;
  // 無盡模式：第 10 波之後每波再乘 1.2。細菌上面已經逐波成長，不重複計算
  if (game.wave > WAVES.length && typeId !== 'bacteria') maxHp *= RULES.ENDLESS_HP_RATE ** (game.wave - WAVES.length);
  const enemy = {
    uid: gameNewId(), typeId, maxHp, hp: maxHp, pathIndex: 0, progress: 0,
    alive: true, root: 0, rootImmune: 0, attackLeft: RULES.ENEMY_ATTACK_INTERVAL, mark: 0, slow: 0, flash: 0
  };
  gameAddEnemy(enemy);
  return enemy;
}

// 做什麼：更新抗體標記，重複命中只刷新時間。（定身改由 enemyApplyRoot 處理）
// 參數：enemy 為目標，spec 為攻擊者的種類資料。
// 回傳：無。
function enemyApplyEffect(enemy, spec) {
  if (spec.markSeconds) {
    enemy.mark = spec.markSeconds;
    enemy.slow = spec.slowRate;
  }
}

// 做什麼：NET 吐網定身；免疫期間不會再被定身，避免多隻 NET 連續定住。
// 參數：enemy 為目標，spec 為 NET 的種類資料。
// 回傳：是否成功定身。
function enemyApplyRoot(enemy, spec) {
  if (enemy.root > 0 || enemy.rootImmune > 0) return false;
  const seconds = ENEMY_TYPES[enemy.typeId].isBoss ? spec.rootSeconds * spec.bossRootRate : spec.rootSeconds;
  enemy.root = seconds;
  enemy.rootImmune = seconds + spec.rootImmune; // 定身結束後再免疫 3 秒
  return true;
}

// 做什麼：只結算一次擊殺，Boss 在倒下的位置分裂。
// 參數：enemy 為目標，amount 為傷害。
// 回傳：是否由這一下擊倒。
function enemyTakeDamage(enemy, amount) {
  if (!enemy.alive || !Number.isFinite(amount) || amount <= 0) return false;
  enemy.hp = Math.max(0, enemy.hp - amount);
  enemy.flash = RULES.SHOT_DURATION;
  if (enemy.hp > 0) return false;
  enemy.alive = false;
  const spec = ENEMY_TYPES[enemy.typeId];
  gameAddAtp(spec.reward);
  const pos = enemyPosition(enemy);
  gameAddEffect('enemyDeath', pos.x, pos.y, { color: spec.color, big: spec.isBoss, text: '+' + spec.reward });
  soundPlay(spec.isBoss ? 'boss' : 'kill');
  gameCountKill();
  if (spec.isBoss) {
    for (let i = 0; i < RULES.SPLIT_COUNT; i++) {
      const child = enemySpawn('bacteria');
      const distance = Math.max(0, enemy.pathIndex + enemy.progress - i / RULES.SPLIT_COUNT);
      child.pathIndex = Math.floor(distance);
      child.progress = distance - child.pathIndex;
    }
  }
  return true;
}

// 做什麼：沿路線移動，抵達終點只扣健康值。
// 參數：dt 為經過秒數。
// 回傳：無。
function enemyUpdate(dt) {
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const spec = ENEMY_TYPES[e.typeId];
    const moving = Math.max(0, dt - e.root);
    e.progress += moving * spec.speed * (e.mark > 0 ? 1 - e.slow : 1);
    e.root = Math.max(0, e.root - dt);
    e.rootImmune = Math.max(0, e.rootImmune - dt);
    e.mark = Math.max(0, e.mark - dt);
    e.flash = Math.max(0, e.flash - dt);
    _enemyAttack(e, spec, dt);
    while (e.progress >= 1 && e.pathIndex < PATH.length - 1) {
      e.progress -= 1;
      e.pathIndex++;
    }
    if (e.pathIndex === PATH.length - 1) {
      e.alive = false;
      gameLoseHealth(spec.leakDamage);
    }
  }
}

// 做什麼：病原體邊走邊攻擊 1 格內最近的細胞，不會停下來。
// 參數：e 為病原體，spec 為種類資料，dt 為經過秒數。
// 回傳：無。
function _enemyAttack(e, spec, dt) {
  e.attackLeft -= dt;
  if (e.attackLeft > 0) return;
  const pos = enemyPosition(e);
  let target = null, best = Infinity;
  for (const unit of game.units) {
    const p = mapTileToPixel(unit.row, unit.col);
    const d = Math.hypot(p.x - pos.x, p.y - pos.y) / TILE;
    if (d <= RULES.ENEMY_ATTACK_RANGE && d < best) { best = d; target = unit; }
  }
  if (!target) {
    e.attackLeft = 0; // 沒目標就等下一格再找
    return;
  }
  unitTakeDamage(target, spec.atk);
  e.attackLeft = RULES.ENEMY_ATTACK_INTERVAL;
}

// 做什麼：在相鄰兩格中心之間取得連續座標。
// 參數：enemy 為病原體。
// 回傳：畫面座標。
function enemyPosition(enemy) {
  const end = Math.min(enemy.pathIndex + 1, PATH.length - 1);
  const a = mapTileToPixel(...PATH[enemy.pathIndex]);
  const b = mapTileToPixel(...PATH[end]);
  return { x: a.x + (b.x - a.x) * enemy.progress, y: a.y + (b.y - a.y) * enemy.progress };
}

// 做什麼：顯示病原體、血條和技能狀態。
// 參數：ctx 為畫布繪圖環境。
// 回傳：無。
function enemyDraw(ctx) {
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const spec = ENEMY_TYPES[e.typeId];
    const { x, y } = enemyPosition(e);
    const size = spec.isBoss ? 62 : 40;
    mapSprite(ctx, spec, x, y, size + e.flash * 20);
    if (e.mark > 0) mapCircle(ctx, x, y, size / 2, null, '#ffe851', 3);
    if (e.root > 0) mapBadge(ctx, x, y + 16, '定身');
    const top = Math.max(3, y - size / 2 - 7);
    ctx.fillStyle = '#273755';
    ctx.fillRect(x - size / 2, top, size, 7);
    ctx.fillStyle = '#8cff80';
    ctx.fillRect(x - size / 2 + 1, top + 1, (size - 2) * e.hp / e.maxHp, 5);
  }
}
