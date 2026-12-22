// 檔案：combat.js
// 負責人：張善緯
// 負責：找目標、攻擊冷卻、傷害計算
// 整合：吳亮穎接入細胞技能與命中提示，沿用原本的索敵和傷害計算。

function _getEnemyPixelPosition(enemy) {
  if (!Array.isArray(PATH) || PATH.length === 0) {
    return null;
  }

  const currentIdx = Math.max(0, Math.min(enemy.pathIndex || 0, PATH.length - 1));
  const nextIdx = Math.min(currentIdx + 1, PATH.length - 1);
  const currTile = PATH[currentIdx];
  const nextTile = PATH[nextIdx];

  const currPos = mapTileToPixel(currTile[0], currTile[1]);
  const nextPos = mapTileToPixel(nextTile[0], nextTile[1]);
  const t = Math.max(0, Math.min(enemy.progress || 0, 1));

  return {
    x: currPos.x + (nextPos.x - currPos.x) * t,
    y: currPos.y + (nextPos.y - currPos.y) * t
  };
}

function _getDistanceInTiles(unit, enemy) {
  if (unit.row === null || unit.col === null) {
    return Infinity;
  }

  const unitPos = mapTileToPixel(unit.row, unit.col);
  const enemyPos = _getEnemyPixelPosition(enemy);
  if (!unitPos || !enemyPos) {
    return Infinity;
  }

  const dxTiles = (enemyPos.x - unitPos.x) / TILE;
  const dyTiles = (enemyPos.y - unitPos.y) / TILE;
  return Math.hypot(dxTiles, dyTiles);
}

function _getEnemyProgressScore(enemy) {
  return (enemy.pathIndex || 0) + (enemy.progress || 0);
}

function _isAlive(enemy) {
  return Boolean(enemy) && enemy.alive !== false && enemy.hp > 0;
}

// 射程內的敵人，走最前面的排第一
function _findTargets(unit) {
  if (!unit || unit.row === null || unit.col === null) {
    return [];
  }

  const unitSpec = UNIT_TYPES[unit.typeId];
  if (!unitSpec || !Array.isArray(game.enemies)) {
    return [];
  }

  return game.enemies
    .filter((enemy) => _isAlive(enemy) && _getDistanceInTiles(unit, enemy) <= unitSpec.range)
    .sort((a, b) => _getEnemyProgressScore(b) - _getEnemyProgressScore(a));
}

// 做什麼:找出細胞射程內沿路線走得最前面的存活病原體
// 參數: unit 場上的細胞物件
// 回傳:病原體物件或 null
function combatFindTarget(unit) {
  return _findTargets(unit)[0] || null;
}

// 做什麼:依細胞與病原體屬性計算單次攻擊傷害與是否爆擊
// 參數: unit 場上的細胞物件、enemy 目標病原體物件
// 回傳:{amount, isCrit}
function combatCalcDamage(unit, enemy) {
  const unitSpec = UNIT_TYPES[unit.typeId];
  const enemySpec = ENEMY_TYPES[enemy.typeId];

  if (!unitSpec || !enemySpec) {
    return { amount: 0, isCrit: false };
  }

  const bonus = unitAttackBonus(unit, enemy);
  let damage = unitSpec.atk * bonus.damage;
  let isCrit = false;

  if (Math.random() < unitSpec.critRate + bonus.crit) {
    damage *= unitSpec.critDmg;
    isCrit = true;
  }

  // 只有部分淋巴細胞能全額傷害被感染的細胞
  if (enemySpec.isInfected && !unitSpec.hitsInfected) {
    damage *= RULES.INFECTED_DMG_RATE;
  }

  return {
    amount: Math.max(0, damage),
    isCrit
  };
}

function _hit(unit, enemy, rate) {
  const { amount, isCrit } = combatCalcDamage(unit, enemy);
  unitOnHit(unit, enemy, isCrit);
  enemyTakeDamage(enemy, amount * rate);
}

// 以命中點為中心，半徑內的敵人都受傷
function _splashAttack(unit, unitSpec, target) {
  const center = _getEnemyPixelPosition(target);
  if (!center) {
    return;
  }

  gameAddEffect('splash', center.x, center.y, { color: unitSpec.color, radius: unitSpec.splashRadius * TILE });

  // 先選好名單再扣血，避免目標死亡影響判定
  const victims = game.enemies.filter((enemy) => {
    if (!_isAlive(enemy)) {
      return false;
    }
    const pos = _getEnemyPixelPosition(enemy);
    return Math.hypot(pos.x - center.x, pos.y - center.y) / TILE <= unitSpec.splashRadius;
  });

  for (const enemy of victims) {
    _hit(unit, enemy, unitSpec.splashRate);
  }

  // 吐網是獨立技能：冷卻好了才定身，普通範圍攻擊照常進行
  if (unitSpec.rootSeconds && !(unit.rootLeft > 0)) {
    for (const enemy of victims) {
      if (_isAlive(enemy)) enemyApplyRoot(enemy, unitSpec);
    }
    unit.rootLeft = unitSpec.rootCooldown;
    gameAddEffect('net', center.x, center.y, { color: unitSpec.color, radius: unitSpec.splashRadius * TILE });
  }
}

// 依細胞的資料決定攻擊方式：範圍、多發或單體
function _attack(unit, unitSpec, targets) {
  if (unitSpec.splashRadius > 0) {
    _splashAttack(unit, unitSpec, targets[0]);
  } else if (unitSpec.multiCount > 1) {
    for (const enemy of targets.slice(0, unitSpec.multiCount)) {
      _hit(unit, enemy, unitSpec.multiRate);
    }
  } else {
    _hit(unit, targets[0], 1);
  }
}

// 做什麼:更新每隻細胞的攻擊冷卻、索敵並在冷卻完成時對目標造成傷害
// 參數: dt 這一格經過的時間（秒）
// 回傳:無
function combatUpdate(dt) {
  if (!Array.isArray(game.units)) {
    return;
  }

  for (const unit of game.units) {
    if (!unit || unit.row === null || unit.col === null) {
      continue;
    }

    const unitSpec = UNIT_TYPES[unit.typeId];
    // 攻速不大於 0 代表不會攻擊，也避免除以 0
    if (!unitSpec || !(unitSpec.atkSpeed > 0)) {
      continue;
    }

    if (typeof unit.cooldown !== 'number') {
      unit.cooldown = 0;
    }

    unit.cooldown -= dt;
    if (unit.cooldown > 0) {
      continue;
    }

    const targets = _findTargets(unit);
    if (targets.length === 0) {
      unit.cooldown = 0; // 沒目標時不累積攻擊次數
      continue;
    }

    _attack(unit, unitSpec, targets);
    if (unitSpec.inflame) gameInflame(unitSpec.inflame);

    // 用加的，保留這一格多扣的時間，攻速才不會變慢
    unit.cooldown += 1 / (unitSpec.atkSpeed * unitSpeedRate(unit));
  }
}
