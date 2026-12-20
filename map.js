// 檔案：map.js
// 負責人：吳亮穎
// 負責：格子判定、座標換算、血管地圖及共用的細胞插圖。

const MAP_INK = '#183556';
const MAP_ART = new Map();

// 做什麼：把畫布內部座標換成格子，右邊界與下邊界不算在內。
// 參數：x、y 為換算過縮放的像素。
// 回傳：格子座標或 null。
function mapPixelToTile(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || y < 0 || x >= COLS * TILE || y >= ROWS * TILE) return null;
  return { row: Math.floor(y / TILE), col: Math.floor(x / TILE) };
}

// 做什麼：取得格子中心，讓攻擊距離和畫面共用原點。
// 參數：row 為列、col 為欄。
// 回傳：畫布座標。
function mapTileToPixel(row, col) {
  return { x: (col + 0.5) * TILE, y: (row + 0.5) * TILE };
}

// 做什麼：比對血管所經過的格子。
// 參數：row、col 為格子座標。
// 回傳：是否為血管。
function mapIsPath(row, col) {
  return PATH.some(([r, c]) => r === row && c === col);
}

// 做什麼：排除地圖外、血管和被佔用的格子。
// 參數：row、col 為格子座標。
// 回傳：是否能放置細胞。
function mapCanPlace(row, col) {
  return Number.isInteger(row) && Number.isInteger(col) &&
    row >= 0 && col >= 0 && row < ROWS && col < COLS &&
    !mapIsPath(row, col) && !unitAt(row, col);
}

function _paint(ctx, fill, line, width) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function _oval(ctx, x, y, rx, ry, fill, line, width = 2, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  _paint(ctx, fill, line, width);
}

// 做什麼：畫圓形標記。
// 參數：繪圖環境、圓心、半徑及填色和邊框設定。
// 回傳：無。
function mapCircle(ctx, x, y, radius, fill, line, width = 2) {
  _oval(ctx, x, y, radius, radius, fill, line, width);
}

function _box(ctx, x, y, width, height, radius, fill, line, weight = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  _paint(ctx, fill, line, weight);
}

function _stroke(ctx, path, color, width) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke(new Path2D(path));
}

// 做什麼：用深色底標示細胞與狀態。
// 參數：繪圖環境、位置及短標籤。
// 回傳：無。
function mapBadge(ctx, x, y, label) {
  ctx.save();
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(label).width + 12;
  _box(ctx, x - w / 2, y - 9, w, 18, 9, MAP_INK);
  ctx.fillStyle = '#fff8d9';
  ctx.fillText(label, x, y + 1);
  ctx.restore();
}

// 用同一套表情和細胞膜，在地圖與圖鑑呈現相同角色。
function _face(ctx, angry, big) {
  for (const side of [-1, 1]) {
    const x = side * 13;
    _oval(ctx, x, 2, 4, 6.3, MAP_INK);
    mapCircle(ctx, x - 1.2, 0, 1.5, 'white');
    _oval(ctx, x * 1.52, 10, 5, 3, '#ff927e');
    if (angry) _stroke(ctx, 'M' + (side * 7) + ' -4 L' + (side * 19) + ' -10', MAP_INK, 4);
  }
  if (big) {
    _oval(ctx, 0, 12, 7, 6, '#932f56', MAP_INK, 2.5);
    _oval(ctx, 0, 14, 4, 2.6, '#ff7084');
  } else {
    _stroke(ctx, angry ? 'M-5 12 Q0 5 5 12' : 'M-5 8 Q0 15 5 8', MAP_INK, 3);
  }
}

// 輪廓、細胞核和技能圖案是三種辨識線索，縮小後不只靠顏色。
function _cellDetail(ctx, id) {
  const paths = {
    myeloid: 'M-16 -15 Q-14 -29 0 -20 T16 -15',
    lymphoid: 'M-12 -17 Q0 -28 13 -17',
    monocyte: 'M10 -24 C-25 -36 -27 -1 -6 -13',
    neutrophil: 'M-17 -14 L0 -23 L17 -14',
    eosinophil: 'M-13 -18 Q0 -7 13 -18',
    b_cell: 'M-12 -31 L0 -20 L12 -31 M0 -20 V-10',
    t_cell: 'M-14 -25 H14 M0 -25 V-10',
    nk: 'M-16 -21 L-7 -11 L0 -24 L7 -11 L16 -21',
    macrophage_m1: 'M-18 -24 L0 -12 L18 -24',
    macrophage_m2: 'M-11 -20 H11 M0 -31 V-9',
    dendritic: 'M0 -10 V-23 L-13 -32 M0 -23 L13 -32 M0 -18 L-18 -16 M0 -18 L18 -16',
    neutrophil_net: 'M-20 -12 L-7 -30 M-6 -12 L7 -30 M8 -12 L19 -26 M-16 -25 H18 M-18 -17 H14',
    neutrophil_charge: 'M5 -36 L-9 -20 H7 L-5 -6',
    eosinophil_granule: 'M-19 -14 L-12 -26 L0 -14 L12 -26 L19 -14',
    plasma: 'M-15 -31 L-7 -23 L1 -31 M-7 -23 V-12 M6 -22 L13 -16 L20 -22 M13 -16 V-10',
    memory_b: 'M-11 -10 V-30 H11 V-10 L0 -17 Z',
    helper_t: 'M0 -30 V-9 M-11 -20 H11',
    cytotoxic_t: 'M-14 -30 L14 -10 M-14 -10 L14 -30',
    regulatory_t: 'M-12 -27 L0 -31 L12 -27 Q12 -15 0 -8 Q-12 -15 -12 -27Z',
    activated_nk: 'M-19 -27 L-10 -11 L0 -31 L10 -11 L19 -27'
  };
  const ink = ['macrophage_m2','helper_t'].includes(id) ? '#07826d' :
    ['eosinophil','eosinophil_granule','neutrophil_charge','cytotoxic_t'].includes(id) ? '#bc4c48' : '#544688';
  const thin = ['plasma','neutrophil_net','dendritic','regulatory_t'].includes(id);
  _stroke(ctx, paths[id], ink, thin ? 4 : 7);
  if (id === 'neutrophil' || id === 'myeloid') {
    for (const x of [-16, 0, 16]) mapCircle(ctx, x, x ? -15 : -21, 7, '#407c99');
  }
  if (id === 'lymphoid') _oval(ctx, 0, -18, 17, 10, '#8472c1');
  if (id.includes('eosinophil')) {
    for (const sign of [-1, 1]) {
      mapCircle(ctx, sign * 12, -19, 8, '#ba5962');
      for (const y of [-12, 0, 12]) mapCircle(ctx, sign * 27, y, 3, '#ee7629');
    }
  }
  if (id === 'neutrophil_charge' || id === 'cytotoxic_t' || id.includes('nk')) {
    _stroke(ctx, 'M-35 -9 L-50 -22 L-44 -2 L-31 5 M35 -9 L50 -22 L44 -2 L31 5', MAP_INK, 5);
  }
  if (id === 'plasma' || id === 'b_cell') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      _stroke(ctx, 'M25 -22 L35 -35 L32 -46 M35 -35 L46 -35', MAP_INK, 5);
      ctx.restore();
    }
  }
}

function _makeSprite(spec) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 220;
  const ctx = tile.getContext('2d');
  ctx.translate(110, 110);
  ctx.scale(2, 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  const color = spec.color;
  const enemy = spec.hp !== undefined;
  const spikes = spec.isBoss || spec.isInfected;
  if (spikes || spec.id === 'bacteria') {
    ctx.save();
    for (let i = 0; i < (spikes ? 10 : 6); i++) {
      ctx.rotate(Math.PI * 2 / (spikes ? 10 : 6));
      _stroke(ctx, 'M0 -30 L0 -45', MAP_INK, 6);
      mapCircle(ctx, 0, -45, spikes ? 5 : 3.5, color, MAP_INK, 3);
    }
    ctx.restore();
  }
  if (spec.id === 'parasite') {
    for (let i = 0; i < 3; i++) {
      mapCircle(ctx, -32 + i * 14, 30 - i * 9, 10 + i * 4, color, MAP_INK, 3);
    }
  }
  const gradient = ctx.createRadialGradient(-13, -20, 5, 0, 4, 44);
  gradient.addColorStop(0, '#fffef1');
  gradient.addColorStop(0.72, color);
  gradient.addColorStop(1, enemy ? color : '#6fbad1');
  const shapes = {
    myeloid: [6, 3], lymphoid: [3, 1], monocyte: [3, 5], neutrophil: [7, 4],
    eosinophil: [4, 3], b_cell: [6, 1], t_cell: [4, 4], nk: [8, 5],
    macrophage_m1: [5, 7], macrophage_m2: [6, 6], dendritic: [10, 11],
    neutrophil_net: [8, 6], neutrophil_charge: [5, 5], eosinophil_granule: [12, 6],
    plasma: [2, 5], memory_b: [4, 5], helper_t: [5, 6], cytotoxic_t: [3, 6],
    regulatory_t: [7, 2], activated_nk: [9, 7]
  };
  const [lobes, depth] = shapes[spec.id] || [5, 2];
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const a = Math.PI * i / 60;
    const r = (enemy ? 34 : 40) + Math.sin(a * lobes) * depth;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  _paint(ctx, gradient, MAP_INK, 4);
  if (!enemy) {
    mapCircle(ctx, 0, 0, 32, '#ffffffa6', '#ffffffc9', 2);
    _cellDetail(ctx, spec.id);
    // 用外側剪影區分在小格子中同樣帶十字記號的兩種支援細胞。
    if (spec.id === 'helper_t') {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        _oval(ctx, 36, -21, 9, 17, '#fff4bb', MAP_INK, 3, 0.85);
        _oval(ctx, 40, -11, 7, 12, '#fff4bb', MAP_INK, 3, 1.1);
        ctx.restore();
      }
    }
    if (spec.id === 'regulatory_t') {
      _oval(ctx, 0, -39, 24, 7, null, MAP_INK, 8);
      _oval(ctx, 0, -39, 24, 7, null, '#ffe982', 4);
    }
    for (const side of [-1, 1]) {
      _oval(ctx, 34 * side, 16, 9, 6, '#f7ffff', MAP_INK, 3, -side * 0.7);
    }
  } else {
    mapCircle(ctx, 18, -16, 6, '#34466142');
    mapCircle(ctx, 8, 22, 3, '#34466142');
  }
  _oval(ctx, -22, -19, 7, 3.6, '#ffffffdc', null, 0, -0.8);
  _face(ctx, enemy || ['cytotoxic_t', 'nk', 'activated_nk', 'macrophage_m1'].includes(spec.id), spec.isBoss || spec.id === 'neutrophil_charge');
  return tile;
}

// 做什麼：快取角色圖，避免每次重畫漸層和輪廓。
// 參數：ctx、種類資料、中心位置與顯示尺寸。
// 回傳：無。
function mapSprite(ctx, spec, x, y, size) {
  if (!MAP_ART.has(spec.id)) MAP_ART.set(spec.id, _makeSprite(spec));
  ctx.drawImage(MAP_ART.get(spec.id), x - size / 2, y - size / 2, size, size);
}

function _drawVein(ctx) {
  const points = PATH.map(p => mapTileToPixel(...p));
  const first = points[0];
  const last = points.at(-1);
  ctx.lineCap = ctx.lineJoin = 'round';
  // 以格心相連，轉角用粗線的圓角銜接，避免移動時看起來離開血管。
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (const p of points) ctx.lineTo(p.x, p.y);
  for (const [width, color] of [[67, '#ab465c'], [61, '#ffbb9f'], [52, '#f5837e'], [46, '#db5968'], [38, '#f47177']]) {
    _paint(ctx, null, color, width);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    _stroke(ctx, 'M-4 -7 L3 0 L-4 7', '#ffe6bd', 4);
    if (i > 0) {
      _oval(ctx, -39, 6, 10, 6.5, '#f05161', '#ca475c', 2, -0.45);
      _oval(ctx, -39, 6, 5, 3, '#cd4757', null, 0, -0.45);
      mapCircle(ctx, -25, -9, 3, '#ff9991');
    }
    ctx.restore();
  }
  mapCircle(ctx, first.x, first.y, 32, '#872c54', '#632b4d', 4);
  mapCircle(ctx, first.x, first.y, 24, '#562846', '#be4667', 4);
  mapSprite(ctx, ENEMY_TYPES.bacteria, first.x, first.y - 2, 42);
  mapBadge(ctx, first.x, first.y + 23, '傷口');
  ctx.save();
  ctx.translate(last.x, last.y - 4);
  const heart = new Path2D('M0 25 C-8 19 -34 4 -31 -13 C-29 -31 -9 -32 0 -19 C11 -33 30 -29 31 -13 C34 3 10 20 0 25Z');
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#fff9eb';
  ctx.stroke(heart);
  ctx.fillStyle = '#ff526c';
  ctx.fill(heart);
  ctx.strokeStyle = '#962d4d';
  ctx.lineWidth = 3;
  ctx.stroke(heart);
  _stroke(ctx, 'M-16 -3 H-8 L-4 -11 L2 6 L7 -3 H16', '#fffaf1', 4);
  ctx.restore();
  mapBadge(ctx, last.x, last.y + 25, '心臟');
}

function _boardArt() {
  const image = document.createElement('canvas');
  image.width = COLS * TILE * 2;
  image.height = ROWS * TILE * 2;
  const ctx = image.getContext('2d');
  ctx.scale(2, 2);
  const bg = ctx.createLinearGradient(0, 0, 0, ROWS * TILE);
  bg.addColorStop(0, '#ffe0bf');
  bg.addColorStop(1, '#ffbba8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, image.width, image.height);
  // 細胞間的紋理只在背景繪製一次。
  for (let n = 0; n < 170; n++) {
    const x = n * 137 % (COLS * TILE);
    const y = (n * n * 31 + n * 73) % (ROWS * TILE);
    _oval(ctx, x, y, 4 + n % 10, 3 + n % 6, '#e773752c', '#fff0cb69', 1.5, n);
  }
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (mapIsPath(row, col)) continue;
      const { x, y } = mapTileToPixel(row, col);
      _box(ctx, x - 33, y - 29, 66, 65, 19, '#cb796a', '#b36968', 2);
      _box(ctx, x - 33, y - 33, 66, 64, 19, '#ffe4bf', '#b96c68', 2);
      _box(ctx, x - 30, y - 30, 60, 55, 16, '#fff1cd', '#fff9df', 2);
      ctx.lineCap = 'round';
      _stroke(ctx, 'M' + (x - 7) + ' ' + (y - 2) + 'h14 m-7 -7v14', '#dda281', 4);
    }
  }
  _drawVein(ctx);
  return image;
}

// 做什麼：畫出地圖，選取時標出射程和可放置的空格。
// 參數：ctx 為畫布繪圖環境。
// 回傳：無。
function mapDraw(ctx) {
  if (!MAP_ART.has('board')) MAP_ART.set('board', _boardArt());
  ctx.drawImage(MAP_ART.get('board'), 0, 0, COLS * TILE, ROWS * TILE);
  if (game.pending) {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (!mapCanPlace(row, col)) continue;
        const p = mapTileToPixel(row, col);
        _box(ctx, p.x - 31, p.y - 31, 62, 60, 18, '#70f3ca65', '#239680', 3);
      }
    }
  }
  const unit = game.selected;
  if (unit) {
    const center = mapTileToPixel(unit.row, unit.col);
    const radius = UNIT_TYPES[unit.typeId].range || RULES.HELPER_RANGE;
    mapCircle(ctx, center.x, center.y, radius * TILE, '#26b9cd25', '#1c8499', 2);
  }
}
