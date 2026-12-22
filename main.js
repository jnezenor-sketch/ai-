// 檔案：main.js
// 負責人：吳亮穎
// 負責：唯一遊戲狀態、主迴圈、波次、操作與結算。

const game = {};
const ui = {};
const _el = id => document.getElementById(id);

// 做什麼：清空上一局資料，在第一波開始前讓玩家先佈陣。
// 參數：無。
// 回傳：無。
function gameStart() {
  if (!ui.ctx) _initUI();
  if (ui.modal.open) ui.modal.close();
  Object.assign(game, {
    health: RULES.START_HEALTH, atp: RULES.START_ATP, wave: 1, state: 'ready',
    summonCount: 0, units: [], enemies: [], kills: 0, serial: 0, recycleLeft: 0,
    pending: null, selected: null, choice: null, shots: [], paused: false,
    speed: RULES.SPEEDS[0], hint: '', hintLeft: 0, elapsed: 0,
    cursor: null, drag: null, resultShown: false, endless: false, effects: []
  });
  _inspect('myeloid');
  ui.waveSeen = 0;
  ui.last = null;
  ui.debt = 0;
  _draw();
  if (!ui.running) {
    ui.running = true;
    requestAnimationFrame(_loop);
  }
}

// 做什麼：取得本局唯一的編號。
// 參數：無。
// 回傳：流水號。
function gameNewId() {
  return ++game.serial;
}

// 做什麼：檢查和扣除 ATP。
// 參數：n 是花費。
// 回傳：是否交易成功。
function gameSpendAtp(n) {
  if (!Number.isFinite(n) || n < 0 || game.atp < n) return false;
  game.atp -= n;
  return true;
}

// 做什麼：加入擊倒或回收獎勵。
// 參數：n 是獲得量。
// 回傳：無。
function gameAddAtp(n) {
  game.atp += n;
}

// 做什麼：病原體進入心臟時結算，健康值不能變成負數。
// 參數：n 是扣除量。
// 回傳：無。
function gameLoseHealth(n) {
  game.health = Math.max(0, game.health - n);
  if (!game.health) game.state = 'lose';
}

// 做什麼：限制補血上限。
// 參數：n 是治療量。
// 回傳：無。
function gameHeal(n) {
  game.health = Math.min(RULES.START_HEALTH, game.health + n);
}

// 做什麼：加入病原體，包含 Boss 分裂出來的小兵。
// 參數：enemy 為新病原體。
// 回傳：無。
function gameAddEnemy(enemy) {
  game.enemies.push(enemy);
}

// 做什麼：累計擊倒，漏怪不算。
// 參數：無。
// 回傳：無。
function gameCountKill() {
  game.kills++;
}

// 做什麼：只累計一級召喚次數。
// 參數：無。
// 回傳：無。
function gameCountSummon() {
  game.summonCount++;
}

// 做什麼：指定待放置細胞，放好後清空。
// 參數：unit 是細胞或 null。
// 回傳：無。
function gameSetPending(unit) {
  game.pending = unit;
  game.selected = null;
}

// 做什麼：登記已放置的細胞。
// 參數：unit 是場上的新細胞。
// 回傳：無。
function gameAddUnit(unit) {
  game.units.push(unit);
}

// 做什麼：移除細胞，避免選到已消失的單位。
// 參數：unit 是要移除的細胞。
// 回傳：無。
function gameRemoveUnit(unit) {
  game.units = game.units.filter(u => u !== unit);
  if (game.selected === unit) game.selected = null;
  if (game.drag?.unit === unit) game.drag = null;
}

// 做什麼：啟動全場共用回收冷卻。
// 參數：無。
// 回傳：無。
function gameStartRecycle() {
  game.recycleLeft = RULES.RECYCLE_COOLDOWN;
}

// 做什麼：記下命中瞬間的位置，避免目標死亡後特效斷掉。
// 參數：unit 來源、enemy 目標、crit 是否爆擊。
// 回傳：無。
function gameShowShot(unit, enemy, crit) {
  game.shots.push({
    from: mapTileToPixel(unit.row, unit.col), to: enemyPosition(enemy),
    color: crit ? '#ffda39' : UNIT_TYPES[unit.typeId].color,
    remaining: RULES.SHOT_DURATION
  });
  const { x, y } = enemyPosition(enemy);
  gameAddEffect(crit ? 'crit' : 'hit', x, y, { color: crit ? '#ffda39' : UNIT_TYPES[unit.typeId].color });
}

// 做什麼：登記一個畫面特效，太多時丟掉最舊的。
// 參數：kind 為特效種類，x、y 為位置，extra 為顏色、文字等資料。
// 回傳：無。
function gameAddEffect(kind, x, y, extra) {
  const total = RULES.EFFECT_TIME[kind];
  game.effects.push({ kind, x, y, total, left: total, turn: game.effects.length * 0.7, ...extra });
  if (game.effects.length > RULES.EFFECT_MAX) game.effects.shift();
}

// 做什麼：開始目前待命的波次，避免重複按鈕跳波。
// 參數：無。
// 回傳：無。
function gameNextWave() {
  if (game.state !== 'ready' || game.pending) return;
  game.state = 'playing';
  game.selected = null;
  game.hintLeft = 0;
  game.group = 0;
  game.sent = 0;
  game.wait = 0;
}

function _spawnWave(dt) {
  const groups = waveGroups(game.wave);
  if (game.group >= groups.length) return;
  game.wait -= dt;
  if (game.wait > 0) return;
  const group = groups[game.group];
  enemySpawn(group.type);
  game.wait += group.interval;
  if (++game.sent >= group.count) {
    game.group++;
    game.sent = 0;
  }
}

function _tick(dt) {
  game.elapsed += dt;
  game.recycleLeft = Math.max(0, game.recycleLeft - dt);
  _spawnWave(dt);
  enemyUpdate(dt);
  if (game.state === 'lose') return;
  unitUpdate(dt);
  combatUpdate(dt);
  game.enemies = game.enemies.filter(e => e.alive);
  if (game.group < waveGroups(game.wave).length || game.enemies.length) return;
  game.selected = null;
  game.shots = [];
  if (game.wave === WAVES.length && !game.endless) {
    game.state = 'win';
  } else {
    const bonus = RULES.WAVE_BONUS + RULES.WAVE_BONUS_STEP * game.wave;
    gameAddAtp(bonus);
    game.state = 'ready';
    game.wave++;
    _hint('守住了！獲得 ' + bonus + ' ATP，可以重新佈陣，再開始下一波。');
  }
}

function _loop(now) {
  const dt = ui.last === null ? 0 : Math.min((now - ui.last) / 1000, RULES.MAX_FRAME);
  ui.last = now;
  if (!ui.modal.open && !game.paused) {
    // 待命且畫面沒有變化時，不必重畫整張地圖。
    const repaint = game.state === 'playing' || game.effects.length > 0 || game.hintLeft > 0 || game.drag?.moving || ui.dirty;
    game.hintLeft = Math.max(0, game.hintLeft - dt);
    if (game.state === 'playing') {
      // 固定步長使切換倍速時，冷卻、漏怪和擊殺仍按相同順序計算。
      ui.debt += dt * game.speed;
      while (ui.debt >= RULES.STEP && game.state === 'playing') {
        _tick(RULES.STEP);
        ui.debt -= RULES.STEP;
      }
      for (const shot of game.shots) shot.remaining -= dt;
      game.shots = game.shots.filter(s => s.remaining > 0);
    }
    // 特效用真實時間倒數，波次結束後也會自然播完
    for (const fx of game.effects) fx.left -= dt;
    game.effects = game.effects.filter(fx => fx.left > 0);
    if (repaint) _draw();
    ui.dirty = false;
  }
  requestAnimationFrame(_loop);
}

// 從中心往外飛散的小圓點，t 由 0 到 1。
function _burst(ctx, fx, t, count, reach, size) {
  for (let i = 0; i < count; i++) {
    const angle = fx.turn + i * Math.PI * 2 / count;
    const d = reach * (1 - (1 - t) ** 2);
    mapCircle(ctx, fx.x + Math.cos(angle) * d, fx.y + Math.sin(angle) * d, size * (1 - t * 0.7), fx.color, MAP_INK, 1.5);
  }
}

function _floatText(ctx, text, x, y, size, color) {
  ctx.font = '900 ' + size + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = MAP_INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// 做什麼：依種類畫出攻擊與死亡特效。
// 參數：ctx 為畫布繪圖環境，fx 為特效資料。
// 回傳：無。
function _drawEffect(ctx, fx) {
  const t = 1 - fx.left / fx.total; // 播放進度 0 → 1
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - t) * 1.6);
  if (fx.kind === 'hit') {
    _burst(ctx, fx, t, 4, 18, 4);
  } else if (fx.kind === 'crit') {
    _burst(ctx, fx, t, 8, 32, 6);
    _floatText(ctx, '爆擊!', fx.x, fx.y - 26 - t * 18, 18, '#ffda39');
  } else if (fx.kind === 'bite') {
    _burst(ctx, fx, t, 5, 24, 5);
  } else if (fx.kind === 'splash') {
    mapCircle(ctx, fx.x, fx.y, fx.radius * (0.3 + 0.7 * t), null, fx.color, 6 * (1 - t) + 1);
  } else if (fx.kind === 'net') {
    // 向外張開的網：同心圓加放射線
    const r = fx.radius * Math.min(1, 0.4 + t * 1.2);
    for (const k of [0.35, 0.7, 1]) mapCircle(ctx, fx.x, fx.y, r * k, null, '#ffffff', 3);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      ctx.moveTo(fx.x, fx.y);
      ctx.lineTo(fx.x + Math.cos(i * Math.PI / 4) * r, fx.y + Math.sin(i * Math.PI / 4) * r);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (fx.kind === 'enemyDeath') {
    const scale = fx.big ? 2.2 : 1;
    mapCircle(ctx, fx.x, fx.y, (12 + 26 * t) * scale, null, fx.color, 6 * (1 - t) + 1);
    _burst(ctx, fx, t, fx.big ? 14 : 7, 38 * scale, 7 * scale);
    _floatText(ctx, fx.text, fx.x, fx.y - 14 - t * 26, fx.big ? 26 : 16, '#ffe851');
  } else if (fx.kind === 'cellDeath') {
    // 細胞縮小消失、碎片散開，並顯示補償的 ATP
    mapSprite(ctx, fx.spec, fx.x, fx.y, TILE * 0.68 * (1 - t));
    _burst(ctx, fx, t, 10, 44, 8);
    _floatText(ctx, fx.text + ' ATP', fx.x, fx.y - 18 - t * 28, 18, '#ffb347');
  }
  ctx.restore();
}

function _draw() {
  const ctx = ui.ctx;
  mapDraw(ctx);
  unitDraw(ctx);
  enemyDraw(ctx);
  for (const shot of game.shots) {
    ctx.save();
    ctx.globalAlpha = shot.remaining / RULES.SHOT_DURATION;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shot.from.x, shot.from.y);
    ctx.lineTo(shot.to.x, shot.to.y);
    ctx.strokeStyle = MAP_INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = shot.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    mapCircle(ctx, shot.to.x, shot.to.y, 5, '#fffadd', MAP_INK);
    ctx.restore();
  }
  for (const fx of game.effects) _drawEffect(ctx, fx);
  if (game.cursor) {
    const { x, y } = mapTileToPixel(game.cursor.row, game.cursor.col);
    ctx.strokeStyle = '#176ba0';
    ctx.lineWidth = 4;
    ctx.strokeRect(x - TILE / 2 + 3, y - TILE / 2 + 3, TILE - 6, TILE - 6);
  }
  if (game.drag?.moving) {
    mapSprite(ctx, UNIT_TYPES[game.drag.unit.typeId], game.drag.x, game.drag.y, TILE * 0.8);
  }
  _hud();
  if (_ended() && !game.resultShown) _result();
}

function _ended() {
  return game.state === 'win' || game.state === 'lose';
}

function _hint(message) {
  game.hint = message;
  game.hintLeft = RULES.HINT_DURATION;
}

function _pickLevel(level) {
  const unit = unitSummon(level);
  if (!unit) {
    _hint('場上已滿，先合成或回收一個細胞。');
  } else {
    game.hintLeft = 0;
  }
  _draw();
}

function _chooseMerge(a, b) {
  const spec = UNIT_TYPES[a.typeId];
  const complete = id => {
    game.choice = id;
    const result = unitMerge(a, b);
    game.choice = null;
    game.selected = null;
    if (result) _inspect(result.typeId);
    if (result) _hint('合成成功！獲得 ' + UNIT_TYPES[result.typeId].name + '。');
  };
  if (spec.level === 1 || spec.evolvesTo.length === 1) {
    complete(null);
    return;
  }
  _open('選擇分化方向');
  for (const id of spec.evolvesTo) {
    const button = _entry(UNIT_TYPES[id], true);
    button.onclick = () => {
      complete(id);
      ui.modal.close();
      _draw();
    };
  }
}

function _activate(tile, dragged = false) {
  if (!tile || game.paused || ui.modal.open || _ended()) return;
  const { row, col } = tile;
  const dest = unitAt(row, col);
  const current = game.selected;
  game.hintLeft = 0;
  if (game.pending) {
    if (!unitPlace(game.pending, row, col)) _hint('請選有加號的空格，血管和已佔用的位置不能放。');
  } else if (dest && current && dest !== current && dest.typeId === current.typeId &&
             UNIT_TYPES[current.typeId].level < 3) {
    _chooseMerge(current, dest);
  } else if (dest && current && dest !== current && dragged) {
    // 拖到不能合成的細胞上 = 交換位置（要花 ATP）
    if (unitSwap(current, dest)) _hint('交換位置，花費 ' + RULES.MOVE_COST + ' ATP。');
    else _hint('ATP 不夠，移動需要 ' + RULES.MOVE_COST + '。');
    game.selected = null;
  } else if (dest) {
    game.selected = dest === current ? null : dest;
  } else if (current && mapCanPlace(row, col)) {
    // 移到空格也要花 ATP
    const result = unitMove(current, row, col);
    if (result === 'ok') {
      game.selected = null;
      _hint('移動完成，花費 ' + RULES.MOVE_COST + ' ATP。');
    } else {
      _hint('ATP 不夠，移動需要 ' + RULES.MOVE_COST + '。');
    }
  } else {
    game.selected = null;
    _hint(mapIsPath(row, col) ? '這裡是血管，請把細胞放在旁邊的空格。' : '先召喚細胞，再選擇有加號的空格。');
  }
  _draw();
}

function _position(event) {
  const box = ui.field.getBoundingClientRect();
  const x = (event.clientX - box.left) * COLS * TILE / box.width;
  const y = (event.clientY - box.top) * ROWS * TILE / box.height;
  return { x, y, tile: mapPixelToTile(x, y) };
}

function _controls() {
  ui.field.onpointerdown = event => {
    if (game.paused || !event.isPrimary || event.button !== 0 || _ended()) return;
    const { x, y, tile } = _position(event);
    if (!tile) return;
    game.cursor = null;
    ui.field.setPointerCapture(event.pointerId);
    game.drag = { x, y, tile, unit: unitAt(tile.row, tile.col), moving: false };
  };
  ui.field.onpointermove = event => {
    if (!game.drag || game.pending || !event.isPrimary || !game.drag.unit) return;
    const p = _position(event);
    const d = game.drag;
    if (!p.tile || d.tile.row !== p.tile.row || d.tile.col !== p.tile.col) d.moving = true;
    d.x = p.x;
    d.y = p.y;
  };
  ui.field.onpointerup = event => {
    if (!event.isPrimary || !game.drag) return;
    ui.dirty = true;
    const drag = game.drag;
    game.drag = null;
    const { tile } = _position(event);
    if (drag.moving) game.selected = drag.unit;
    _activate(tile, drag.moving);
  };
  ui.field.onpointercancel = () => { game.drag = null; ui.dirty = true; };
  ui.field.onkeydown = event => {
    const pos = game.cursor || { row: 0, col: 0 };
    if (event.key === 'Enter' || event.key === ' ') _activate(pos);
    else if (event.key === 'Escape') game.selected = null;
    else if (event.key === 'ArrowRight') pos.col = Math.min(COLS - 1, pos.col + 1);
    else if (event.key === 'ArrowLeft') pos.col = Math.max(0, pos.col - 1);
    else if (event.key === 'ArrowDown') pos.row = Math.min(ROWS - 1, pos.row + 1);
    else if (event.key === 'ArrowUp') pos.row = Math.max(0, pos.row - 1);
    else return;
    event.preventDefault();
    game.cursor = pos;
    ui.dirty = true;
  };
  ui.field.onblur = () => { game.cursor = null; ui.dirty = true; };
  _el('advanced').title = '第 ' + RULES.LV2_UNLOCK_WAVE + ' 波起可召喚，每次固定 ' + unitSummonCost(2) + ' ATP';
  _el('basic').title = '每次增加 ' + RULES.SUMMON_STEP + ' ATP，最高 ' + RULES.SUMMON_MAX + ' ATP';
  _el('basic').onclick = () => _pickLevel(1);
  _el('advanced').onclick = () => _pickLevel(2);
  _el('recycle').onclick = () => {
    const refund = unitRecycle(game.selected);
    if (refund) _hint('已回收，取回 ' + refund + ' ATP。');
    _draw();
  };
  _el('go').onclick = () => {
    if (_ended()) _result();
    else if (game.state === 'ready') gameNextWave();
    else game.paused = !game.paused;
    _draw();
  };
  _el('speed').onclick = () => {
    const speeds = RULES.SPEEDS;
    game.speed = speeds[(speeds.indexOf(game.speed) + 1) % speeds.length];
    _hud();
  };
  document.addEventListener('visibilitychange', () => {
    ui.last = null;
    game.drag = null;
    if (document.hidden && game.state === 'playing') game.paused = true;
    _hud();
  });
}

function _picture(spec) {
  const icon = document.createElement('canvas');
  _illustrate(icon, spec);
  return icon;
}

function _illustrate(icon, spec) {
  icon.width = icon.height = 180;
  icon.setAttribute('aria-label', spec.name);
  mapSprite(icon.getContext('2d'), spec, 90, 90, 180);
}

function _text(id, value) {
  const element = _el(id);
  if (element.textContent !== String(value)) element.textContent = value;
}

function _waveInfo() {
  ui.waveSeen = game.wave;
  _el('steps').replaceChildren();
  WAVES.forEach((wave, i) => {
    const mark = document.createElement('i');
    mark.className = i + 1 === game.wave ? 'now' : i + 1 < game.wave ? 'past' : '';
    _el('steps').append(mark);
  });
  const counts = {};
  for (const { type, count } of waveGroups(game.wave)) counts[type] = (counts[type] || 0) + count;
  _el('foes').replaceChildren();
  for (const [id, count] of Object.entries(counts)) {
    const enemy = ENEMY_TYPES[id];
    const label = document.createElement('button');
    label.onclick = () => _guide(id);
    label.setAttribute('aria-label', '查看' + enemy.name + '的剋制方式');
    label.className = 'foe';
    label.title = enemy.name;
    label.append(_picture(enemy), '×' + count);
    _el('foes').append(label);
  }
  const locked = game.wave < RULES.LV2_UNLOCK_WAVE;
  _el('tierIcon').setAttribute('href', locked ? '#lock' : '#bolt');
  _text('tierCost', locked ? '第 ' + RULES.LV2_UNLOCK_WAVE + ' 波解鎖' : '固定 ' + unitSummonCost(2) + ' ATP');
}

function _hud() {
  if (ui.waveSeen !== game.wave) _waveInfo();
  const playing = game.state === 'playing';
  const disabled = _ended() || game.paused || !!game.pending;
  const selected = game.selected;
  const active = selected || game.pending;
  if (active && ui.lastUnit !== active) _inspect(active.typeId);
  ui.lastUnit = active;
  _text('wave', game.wave);
  _text('health', game.health);
  _text('maxHealth', '/ ' + RULES.START_HEALTH);
  _text('atp', game.atp);
  _text('speed', game.speed + '×');
  _text('basicCost', unitSummonCost(1) + ' ATP');
  _el('basic').disabled = disabled || game.atp < unitSummonCost(1);
  _el('advanced').disabled = disabled || game.wave < RULES.LV2_UNLOCK_WAVE || game.atp < unitSummonCost(2);
  _el('shade').hidden = !game.paused;
  _el('go').disabled = game.state === 'ready' && !!game.pending;
  const action = _ended() ? '查看結算' : playing ? (game.paused ? '繼續戰鬥' : '暫停戰鬥') : '開始第 ' + game.wave + ' 波';
  if (_el('goText').textContent !== action) {
    _text('goText', action);
    _el('goIcon').setAttribute('href', playing && !game.paused ? '#pause' : '#play');
  }
  _el('recycle').hidden = !selected || _ended();
  _el('recycle').disabled = game.paused || game.recycleLeft > 0;
  let title = '召喚細胞';
  let message = '先召喚前驅細胞，再點血管旁的 ＋ 放置。';
  if (game.units.length) message = '點選細胞可移動（10 ATP）或回收，同種同級可拖曳合成。';
  if (selected) {
    const spec = UNIT_TYPES[selected.typeId];
    title = spec.name;
    const cost = RULES.RECYCLE_REFUND[spec.level];
    _text('recycle', game.recycleLeft > 0 ? '回收冷卻 ' + Math.ceil(game.recycleLeft) + ' 秒' : '回收 +' + cost + ' ATP');
    const effect = spec.id === 'regulatory_t' ? '一般攻擊' : spec.effect;
    message = spec.name + '｜' + effect + '。再點一次取消選取。';
  }
  if (game.pending) {
    title = '選擇位置';
    message = '抽到「' + UNIT_TYPES[game.pending.typeId].name + '」，點選亮起的空格放置。';
  }
  if (game.hintLeft > 0) message = game.hint;
  if (game.paused) message = '戰鬥已暫停，按「繼續戰鬥」恢復。';
  if (_ended()) message = game.state === 'win' ? '成功守住心臟！' : '健康值歸零，再挑戰一次吧。';
  _text('selection', title);
  _text('message', message);
}

function _open(title) {
  game.drag = null;
  _text('modalTitle', title);
  if (ui.content.contains(ui.panel)) _el('journal').append(ui.panel);
  ui.content.replaceChildren();
  ui.modal.showModal();
  ui.modal.scrollTop = 0;
}

function _entry(spec, choose = false) {
  const row = document.createElement(choose ? 'button' : 'div');
  row.className = 'entry';
  const body = document.createElement('div');
  const info = document.createElement('small');
  body.append(spec.name, info);
  if (spec.level) {
    const paths = spec.evolvesTo.map(id => UNIT_TYPES[id].name).join('、');
    const skill = spec.id === 'regulatory_t' ? '目前使用一般攻擊，尚無過度發炎扣血規則' : spec.effect;
    info.textContent = skill + '。攻擊 ' + spec.atk + '，攻速 ' + spec.atkSpeed +
      '，射程 ' + spec.range + ' 格。' + (paths ? ' 可分化為' + paths + '。' : '');
  } else {
    info.textContent = '基礎血量 ' + spec.hp + '，速度 ' + spec.speed + ' 格／秒。擊倒 +' + spec.reward + ' ATP。';
  }
  row.append(_picture(spec), body);
  ui.content.append(row);
  return row;
}

// 戰場和手機彈窗共用同一份圖鑑，查資料時不會改變選取的細胞。
function _inspect(id) {
  const spec = UNIT_TYPES[id] || ENEMY_TYPES[id];
  const [english, group, bio, tactic, trait] = FIELD_NOTES[id];
  ui.browse.value = id;
  ui.focusId = id;
  const cell = !!spec.level;
  const line = spec.line === 'myeloid' ? '骨髓系' : '淋巴系';
  const category = cell ? 'Lv.' + spec.level + ' · ' + line + ' · ' + group : group;
  const metrics = cell ? [['攻擊', spec.atk], ['攻速／秒', spec.atkSpeed], ['射程／格', spec.range]]
    : [['基礎血量', spec.hp], ['格／秒', spec.speed], ['獎勵 ATP', spec.reward]];
  let effect = trait || spec.effect;
  if (spec.level === 1) effect = '一級隨機召喚。兩隻相同的前驅細胞可合成二級細胞。';
  if (id === 'regulatory_t') effect = '一般攻擊。這版沒有過度發炎扣血機制。';
  const profile = _el('profile');
  profile.innerHTML = `
    <h2>${spec.name}</h2><small lang="en">${english}</small>
    <div class="lineage">${category}</div>
    <div class="metrics">${metrics.map(([key, value]) => '<span>' + key + '<b>' + value + '</b></span>').join('')}</div>
    <section><h3>${cell ? '遊戲能力' : '出場特性'}</h3><p>${effect}</p></section>
    <section><h3>生物小知識</h3><p>${bio}</p></section>
    <section><h3>${cell ? '對戰技巧' : '剋制方式'}</h3><p>${tactic}</p></section>`;
  profile.prepend(_picture(spec));
  const links = document.createElement('section');
  links.className = 'path';
  links.innerHTML = '<h3>' + (cell ? '遊戲分化路線' : '推薦細胞') + '</h3>';
  const link = key => {
    const btn = document.createElement('button');
    btn.textContent = UNIT_TYPES[key].name;
    btn.onclick = () => _inspect(key);
    links.append(btn);
  };
  if (cell) {
    let parent = spec;
    const ancestors = [];
    while (parent.level > 1) {
      parent = Object.values(UNIT_TYPES).find(s => s.evolvesTo.includes(parent.id));
      ancestors.unshift(parent.id);
    }
    for (const key of ancestors) {
      link(key);
      links.append(' → ');
    }
    links.append(spec.name);
    if (spec.evolvesTo.length) {
      links.append(' → ');
      spec.evolvesTo.forEach(link);
    }
  } else {
    const counters = { bacteria: ['neutrophil', 'neutrophil_net'], infected: ['cytotoxic_t', 'nk', 'activated_nk'],
      parasite: ['eosinophil', 'eosinophil_granule'], boss: ['macrophage_m1', 'neutrophil_net'] };
    counters[id].forEach(link);
  }
  profile.append(links);
}

function _setupJournal() {
  ui.browse = _el('browse');
  ui.panel = _el('guidePanel');
  const names = Object.keys(FIELD_NOTES);
  for (const key of names) {
    const s = UNIT_TYPES[key] || ENEMY_TYPES[key];
    ui.browse.add(new Option((s.level ? 'Lv.' + s.level : '敵方') + ' ' + s.name, key));
  }
  ui.browse.onchange = () => _inspect(ui.browse.value);
  _el('prev').onclick = () => _inspect(names[(ui.browse.selectedIndex + names.length - 1) % names.length]);
  _el('next').onclick = () => _inspect(names[(ui.browse.selectedIndex + 1) % names.length]);
  _inspect('myeloid');
}

function _guide(id) {
  if (typeof id === 'string') _inspect(id);
  else if (game.selected || game.pending) _inspect((game.selected || game.pending).typeId);
  _open('戰場圖鑑');
  ui.content.append(ui.panel);
  ui.modal.scrollTop = 0;
}

function _result() {
  game.resultShown = true;
  const win = game.state === 'win';
  _open(win ? '防禦成功！' : game.endless ? '無盡模式結束' : '防線失守');
  const result = document.createElement('div');
  result.className = 'result';
  result.append(_picture(win ? UNIT_TYPES.myeloid : ENEMY_TYPES.boss),
    '第 ' + game.wave + ' 波 · 擊倒 ' + game.kills + ' 隻');
  const score = document.createElement('p');
  score.textContent = '剩餘健康值 ' + game.health + '，戰鬥時間 ' + Math.floor(game.elapsed) + ' 秒。';
  ui.content.append(result, score);
  if (game.endless) {
    // 無盡模式：記錄這台裝置的最高波次
    let best = 0;
    try { best = Number(localStorage.getItem('endlessBest')) || 0; } catch (e) {}
    if (game.wave > best) {
      best = game.wave;
      try { localStorage.setItem('endlessBest', best); } catch (e) {}
    }
    const record = document.createElement('p');
    record.textContent = '無盡模式撐到第 ' + game.wave + ' 波，最高紀錄第 ' + best + ' 波。';
    ui.content.append(record);
  }
  if (win) {
    // 打贏第 10 波後可選擇繼續無盡模式
    const more = document.createElement('button');
    more.className = 'primary';
    more.textContent = '挑戰無盡模式';
    more.onclick = () => {
      Object.assign(game, { endless: true, state: 'ready', wave: game.wave + 1, resultShown: false });
      ui.modal.close();
      _hint('無盡模式開始！敵人每波變強，撐越久越好。');
      _draw();
    };
    ui.content.append(more);
  }
  _restartButton('再玩一局');
}

function _restartButton(label) {
  const button = document.createElement('button');
  button.className = 'primary';
  button.textContent = label;
  button.onclick = gameStart;
  ui.content.append(button);
}

function _initUI() {
  ui.field = _el('field');
  ui.field.width = COLS * TILE * 2;
  ui.field.height = ROWS * TILE * 2;
  ui.ctx = ui.field.getContext('2d');
  ui.ctx.scale(2, 2);
  ui.modal = _el('modal');
  ui.modal.onclose = () => {
    if (!ui.modal.open) _el('journal').append(ui.panel);
    ui.dirty = true;
    ui.last = null;
  };
  _setupJournal();
  ui.content = _el('content');
  _el('close').onclick = () => ui.modal.close();
  _el('guide').onclick = _guide;
  _el('reset').onclick = () => {
    _open('重新開始？');
    ui.content.textContent = '這一局的細胞、ATP 和波次都會重設。關閉視窗可繼續本局。';
    _restartButton('確定重新開始');
  };
  _el('helpBtn').onclick = () => {
    _open('怎麼守住心臟？');
    ui.content.innerHTML = `
      <h3>先召喚，再放置</h3>
      <p>用 ATP 隨機召喚細胞，點選血管旁的加號放置。一級每次漲 ${RULES.SUMMON_STEP} ATP，上限 ${RULES.SUMMON_MAX}。二級第 ${RULES.LV2_UNLOCK_WAVE} 波解鎖，每次固定 ${unitSummonCost(2)} ATP。第 ${RULES.LATE_WAVE} 波起，所有敵人血量乘以 ${RULES.LATE_HP_RATE}。點敵人圖示可看剋制方式。按開始後，細胞會自動攻擊射程內走最前面的敵人。</p>
      <h3>移動與合成</h3>
      <p>點一下細胞看射程，再點空格移動（每次花 10 ATP），或點同種同級的細胞合成。也能直接拖曳；拖到不同的細胞上會交換位置，同樣花 10 ATP。一級隨機分化，二級可選擇進階方向，三級是最高級。</p>
      <h3>因應不同敵人</h3>
      <p>擊倒敵人、守住一波都能取得 ATP；細胞被打死也會補償一部分，方便重建防線。毒殺 T 和 NK 擅長對付病毒感染細胞，嗜酸性球擅長對付寄生蟲。Boss 倒下會分裂，記得在後段也留防線。</p>
      <p>病原體到達心臟會扣健康值，守完所有波次就能獲勝。點倍速按鈕可切換速度。</p>
      <p>病原體經過時會攻擊旁邊 1 格內的細胞，細胞血量歸零就會消失；巨噬 M2 能幫周圍細胞回血。打贏第 10 波後可以挑戰無盡模式。</p>
      <h3>遊戲化簡化聲明</h3>
      <p>合成代表分化與活化，真實免疫細胞不會兩個合成一個。抗體減速用來表現標記與中和。M1、M2 是連續光譜的簡化，多數樹突細胞有自己的前驅細胞，遊戲也省略了 T 細胞在胸腺成熟的過程。</p>
      <p>延伸閱讀　<a href="https://www.ncbi.nlm.nih.gov/books/NBK10757/" target="_blank" rel="noopener">Immunobiology</a>、<a href="https://www.immunology.org/public-information/bitesized-immunology/cells/neutrophils" target="_blank" rel="noopener">英國免疫學會</a></p>`;
  };
  for (const icon of document.querySelectorAll('[data-art]')) {
    const id = icon.dataset.art;
    _illustrate(icon, UNIT_TYPES[id] || ENEMY_TYPES[id]);
  }
  for (let i = 0; i < 24; i++) {
    const bubble = document.createElement('i');
    bubble.className = 'bubble';
    const size = 9 + i * 41 % 53;
    bubble.style.cssText = 'width:' + size + 'px;height:' + size + 'px;left:' + (i * 29 % 99) +
      '%;top:' + (i * 37 % 97) + '%';
    document.querySelector('.sea').append(bubble);
  }
  _controls();
}

gameStart();
