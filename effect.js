// 檔案：effect.js
// 負責人：吳亮穎（整合）
// 負責：攻擊、技能和死亡特效。只影響畫面，不會改變傷害或勝負。

// 每種細胞的攻擊動畫：kind 對應下方 EFFECT_PAINT 的畫法，time 為播放秒數。
// 想換特效只要改這張表。
const ATTACK_FX = {
  myeloid: { kind: 'grain', time: 0.25, count: 1, size: 5 },
  lymphoid: { kind: 'grain', time: 0.25, count: 1, size: 4 },
  monocyte: { kind: 'pseudopod', time: 0.35, width: 9 },                  // 偽足碰觸
  neutrophil: { kind: 'grain', time: 0.25, count: 3, size: 4 },           // 釋放顆粒
  eosinophil: { kind: 'grain', time: 0.4, count: 3, size: 6, bubble: true, color: '#ff8a4c' }, // 毒性蛋白
  macrophage_m1: { kind: 'engulf', time: 0.7 },                           // 吞噬
  macrophage_m2: { kind: 'grain', time: 0.35, count: 2, size: 5, color: '#7be08a' },
  dendritic: { kind: 'flag', time: 0.4 },                                 // 呈現抗原
  neutrophil_net: { kind: 'grain', time: 0.3, count: 2, size: 4, color: '#ffffff' },
  neutrophil_charge: { kind: 'dash', time: 0.25 },                        // 衝鋒殘影
  eosinophil_granule: { kind: 'grain', time: 0.45, count: 8, size: 5, spread: 26, bubble: true, color: '#ff6b3d' }, // 脫顆粒
  b_cell: { kind: 'antibody', time: 0.4 },                                // Y 形抗體
  plasma: { kind: 'antibody', time: 0.55 },
  memory_b: { kind: 'antibody', time: 0.4 },
  t_cell: { kind: 'grain', time: 0.25, count: 2, size: 5 },
  cytotoxic_t: { kind: 'perforin', time: 0.6 },                           // 穿孔素打洞
  regulatory_t: { kind: 'ripple', time: 0.5, color: '#a7c7ff' },          // 抑制訊號
  nk: { kind: 'lightning', time: 0.25, flashes: 1 },
  activated_nk: { kind: 'lightning', time: 0.35, flashes: 2 }
};

const EFFECT_CALM = window.matchMedia('(prefers-reduced-motion: reduce)');

// 做什麼：登記一個特效，太多時丟掉最舊的，避免手機變慢。
// 參數：kind 為種類，x、y 為位置，extra 為顏色、文字、時間等資料。
// 回傳：無。
function gameAddEffect(kind, x, y, extra) {
  const total = extra.time || RULES.EFFECT_TIME[kind];
  game.effects.push({ x, y, turn: game.effects.length * 0.7, ...extra, kind, total, left: total });
  if (game.effects.length > RULES.EFFECT_MAX) game.effects.shift();
}

// 做什麼：依細胞種類播放攻擊動畫，並記下命中瞬間的位置。
// 參數：unit 為攻擊者，enemy 為目標，crit 是否爆擊，remembered 是否觸發免疫記憶。
// 回傳：無。
function effectAttack(unit, enemy, crit, remembered) {
  const spec = UNIT_TYPES[unit.typeId];
  const from = mapTileToPixel(unit.row, unit.col);
  const { x, y } = enemyPosition(enemy);
  const style = ATTACK_FX[unit.typeId];
  gameAddEffect(style.kind, x, y, { color: spec.color, spec, from, remembered, ...style });
  if (crit) {
    gameAddEffect('crit', x, y, { color: '#ffda39' });
    soundPlay('crit');
  }
  // 樹突細胞呈現抗原時，場上的 T 細胞一起發亮
  if (unit.typeId === 'dendritic') {
    for (const other of game.units) {
      if (unitIsT(other)) _glow(other, spec.color);
    }
  }
}

// 做什麼：輔助 T（加速）和調節 T（減傷）定時放出波紋，受影響的鄰居會發亮。
// 參數：unit 為輔助型細胞，range 為影響格數。
// 回傳：無。
function effectSupport(unit, range) {
  const { x, y } = mapTileToPixel(unit.row, unit.col);
  const color = UNIT_TYPES[unit.typeId].color;
  gameAddEffect('aura', x, y, { color, radius: TILE * 1.4 });
  for (const other of _neighbors(unit, range)) _glow(other, color);
}

// 做什麼：巨噬 M2 回血時放出綠色光圈，被補血的細胞冒出加號。
// 參數：unit 為巨噬 M2，range 為影響格數。
// 回傳：無。
function effectHeal(unit, range) {
  const { x, y } = mapTileToPixel(unit.row, unit.col);
  gameAddEffect('aura', x, y, { color: '#7be08a', radius: TILE * 1.4 });
  for (const other of [unit, ..._neighbors(unit, range)]) {
    const p = mapTileToPixel(other.row, other.col);
    gameAddEffect('plus', p.x, p.y, { color: '#8cff80' });
  }
}

// 做什麼：畫出所有特效。
// 參數：ctx 為畫布繪圖環境。
// 回傳：無。
function effectDraw(ctx) {
  for (const fx of game.effects) {
    const t = 1 - fx.left / fx.total; // 播放進度 0 → 1
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (1 - t) * 2));
    ctx.lineCap = ctx.lineJoin = 'round';
    EFFECT_PAINT[fx.kind](ctx, fx, t);
    ctx.restore();
  }
}

// 做什麼：巨噬 M1 咬下時讓畫面輕微晃動；手機開啟「減少動態」就不晃。
// 參數：無。
// 回傳：水平位移（像素）。
function effectShake() {
  if (EFFECT_CALM.matches) return 0;
  const bite = game.effects.find(fx => fx.kind === 'engulf' && fx.left / fx.total < 0.5 && fx.left / fx.total > 0.3);
  return bite ? Math.sin(bite.left * 90) * 2 : 0;
}

function _neighbors(unit, range) {
  return game.units.filter(u => u !== unit &&
    Math.max(Math.abs(u.row - unit.row), Math.abs(u.col - unit.col)) <= range);
}

function _glow(unit, color) {
  const { x, y } = mapTileToPixel(unit.row, unit.col);
  gameAddEffect('glow', x, y, { color });
}

// 線條先畫深色外框再畫彩色，在血管上才看得清楚。
function _outlined(ctx, color, width) {
  ctx.strokeStyle = MAP_INK;
  ctx.lineWidth = width + 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// 從中心往外飛散的小圓點。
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
  ctx.lineWidth = 5;
  ctx.strokeStyle = MAP_INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// 由攻擊者飛向目標時，進度 p（0 → 1）所在的位置。
function _along(fx, p) {
  return { x: fx.from.x + (fx.x - fx.from.x) * p, y: fx.from.y + (fx.y - fx.from.y) * p };
}

// Y 形抗體，angle 為飛行方向，兩隻手臂朝前。
function _antibody(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(0, 0);
  ctx.lineTo(10, -8);
  ctx.moveTo(0, 0);
  ctx.lineTo(10, 8);
  _outlined(ctx, color, 4);
  ctx.restore();
}

// 特效種類 → 畫法。fx 為特效資料，t 為播放進度。
const EFFECT_PAINT = {
  // 顆粒依序飛出；spread 讓它像散彈，bubble 代表命中後冒泡
  grain(ctx, fx, t) {
    const angle = Math.atan2(fx.y - fx.from.y, fx.x - fx.from.x) + Math.PI / 2;
    for (let i = 0; i < fx.count; i++) {
      // 散彈每顆前後錯開，才不會排成一直線
      const p = Math.min(1, t * 1.8 - (fx.spread ? i * 3 % fx.count * 0.06 : i * 0.15));
      if (p <= 0) continue;
      const side = fx.spread ? (i / (fx.count - 1) - 0.5) * 2 * fx.spread * p * (i % 2 ? 1 : 0.55) : 0;
      const at = _along(fx, p);
      const rise = fx.bubble && p === 1 ? (t - 0.55) * 30 : 0;
      mapCircle(ctx, at.x + Math.cos(angle) * side, at.y + Math.sin(angle) * side - rise, fx.size, fx.color, MAP_INK, 1.5);
    }
  },

  // 偽足伸出去碰到敵人，再縮回來
  pseudopod(ctx, fx, t) {
    const end = _along(fx, Math.sin(Math.PI * Math.min(1, t * 1.1)));
    ctx.beginPath();
    ctx.moveTo(fx.from.x, fx.from.y);
    ctx.lineTo(end.x, end.y);
    _outlined(ctx, fx.color, fx.width);
    mapCircle(ctx, end.x, end.y, fx.width, fx.color, MAP_INK);
  },

  // 大偽足伸到敵人身上，張開的嘴逐漸合起來
  engulf(ctx, fx, t) {
    const end = _along(fx, Math.min(1, t * 3));
    ctx.beginPath();
    ctx.moveTo(fx.from.x, fx.from.y);
    ctx.lineTo(end.x, end.y);
    _outlined(ctx, fx.color, 12 * (1 - t));
    if (t < 0.3) return;
    const angle = Math.atan2(fx.y - fx.from.y, fx.x - fx.from.x);
    const open = Math.max(0, 1 - (t - 0.3) / 0.25) * 1.3;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, 30, angle + open, angle + Math.PI * 2 - open);
    _outlined(ctx, fx.color, 8);
    if (open === 0) _burst(ctx, fx, (t - 0.55) / 0.45, 8, 48, 6);
  },

  // 小旗子代表呈現的抗原
  flag(ctx, fx, t) {
    const { x, y } = _along(fx, Math.min(1, t * 1.6));
    ctx.beginPath();
    ctx.moveTo(x, y + 10);
    ctx.lineTo(x, y - 14);
    _outlined(ctx, '#fffadd', 3);
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 15, y - 8);
    ctx.lineTo(x, y - 2);
    ctx.closePath();
    ctx.fillStyle = fx.color;
    ctx.fill();
  },

  // 衝向敵人的殘影
  dash(ctx, fx, t) {
    const base = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
      const at = _along(fx, Math.max(0, Math.min(1, t * 1.4 - i * 0.18)));
      ctx.globalAlpha = base * (0.8 - i * 0.25);
      mapSprite(ctx, fx.spec, at.x, at.y, TILE * 0.45);
    }
  },

  // 抗體飛到敵人身上黏住；觸發免疫記憶時變金色並出現驚嘆號
  antibody(ctx, fx, t) {
    const p = Math.min(1, t * 1.8);
    const { x, y } = _along(fx, p);
    const angle = Math.atan2(fx.y - fx.from.y, fx.x - fx.from.x);
    _antibody(ctx, x, y, angle, fx.remembered ? '#ffd23c' : fx.color);
    if (fx.remembered) _floatText(ctx, '!', fx.x, fx.y - 30, 24, '#ffd23c');
  },

  // 穿孔素：先射出光點，再打出一圈小洞並裂開
  perforin(ctx, fx, t) {
    if (t < 0.3) {
      const at = _along(fx, t / 0.3);
      mapCircle(ctx, at.x, at.y, 6, fx.color, MAP_INK);
      return;
    }
    const p = (t - 0.3) / 0.7;
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      mapCircle(ctx, fx.x + cos * 14, fx.y + sin * 14, 4.5, MAP_INK, fx.color, 2);
      ctx.beginPath();
      ctx.moveTo(fx.x + cos * 19, fx.y + sin * 19);
      ctx.lineTo(fx.x + cos * (19 + 16 * p), fx.y + sin * (19 + 16 * p));
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  },

  // 柔和的波紋由細胞傳到敵人
  ripple(ctx, fx, t) {
    for (let i = 0; i < 3; i++) {
      const at = _along(fx, Math.max(0, Math.min(1, t * 1.5 - i * 0.2)));
      mapCircle(ctx, at.x, at.y, 7 + 9 * t, null, fx.color, 3);
    }
  },

  // 鋸齒狀閃電；活化 NK 會連閃兩下
  lightning(ctx, fx, t) {
    const phase = t * fx.flashes % 1;
    if (phase > 0.75) return;
    const flash = Math.floor(t * fx.flashes);
    const dx = fx.x - fx.from.x, dy = fx.y - fx.from.y;
    const length = Math.hypot(dx, dy) || 1;
    ctx.beginPath();
    ctx.moveTo(fx.from.x, fx.from.y);
    for (let i = 1; i < 6; i++) {
      const side = ((i + flash) % 2 ? 1 : -1) * (7 + (i * 5 + fx.turn * 10) % 7);
      const at = _along(fx, i / 6);
      ctx.lineTo(at.x - dy / length * side, at.y + dx / length * side);
    }
    ctx.lineTo(fx.x, fx.y);
    _outlined(ctx, '#e3a6ff', 4);
    mapCircle(ctx, fx.x, fx.y, 9, '#ffffff', '#b35cf0', 3);
  },

  crit(ctx, fx, t) {
    _burst(ctx, fx, t, 8, 32, 6);
    _floatText(ctx, '爆擊!', fx.x, fx.y - 26 - t * 18, 18, '#ffda39');
  },

  bite: (ctx, fx, t) => _burst(ctx, fx, t, 5, 24, 5),

  splash: (ctx, fx, t) => mapCircle(ctx, fx.x, fx.y, fx.radius * (0.3 + 0.7 * t), null, fx.color, 6 * (1 - t) + 1),

  // 細胞激素或補血的擴散圈
  aura(ctx, fx, t) {
    mapCircle(ctx, fx.x, fx.y, fx.radius * (0.25 + 0.75 * t), null, fx.color, 5);
    mapCircle(ctx, fx.x, fx.y, fx.radius * (0.1 + 0.6 * t), null, fx.color, 3);
  },

  glow: (ctx, fx, t) => mapCircle(ctx, fx.x, fx.y, TILE * (0.36 + 0.08 * t), null, fx.color, 5),

  plus: (ctx, fx, t) => _floatText(ctx, '+', fx.x + 20, fx.y - 12 - t * 24, 26, fx.color),

  // 向外張開的網：同心圓加放射線
  net(ctx, fx, t) {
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
  },

  enemyDeath(ctx, fx, t) {
    const scale = fx.big ? 2.2 : 1;
    mapCircle(ctx, fx.x, fx.y, (12 + 26 * t) * scale, null, fx.color, 6 * (1 - t) + 1);
    _burst(ctx, fx, t, fx.big ? 14 : 7, 38 * scale, 7 * scale);
    _floatText(ctx, fx.text, fx.x, fx.y - 14 - t * 26, fx.big ? 26 : 16, '#ffe851');
  },

  // 過度發炎：心臟周圍紅色光圈，並顯示扣血
  inflame(ctx, fx, t) {
    mapCircle(ctx, fx.x, fx.y, TILE * (0.4 + 0.5 * t), null, fx.color, 8 * (1 - t) + 1);
    _floatText(ctx, fx.text, fx.x - 24, fx.y + 34 + t * 16, 20, fx.color);
  },

  // 細胞縮小消失、碎片散開
  cellDeath(ctx, fx, t) {
    mapSprite(ctx, fx.spec, fx.x, fx.y, TILE * 0.68 * (1 - t));
    _burst(ctx, fx, t, 10, 44, 8);
  }
};
