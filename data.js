// 檔案：data.js
// 負責人：吳亮穎
// 負責：集中地圖、單位和遊戲規則，方便整組核對數值表。

const ROWS = 8;
const COLS = 5;
const TILE = 80;

// 每格記作 [列, 欄]，從左下傷口走到右上心臟。
const PATH = [
  [7, 0], [6, 0], [5, 0], [5, 1], [5, 2], [5, 3], [5, 4],
  [4, 4], [3, 4], [3, 3], [3, 2], [3, 1], [3, 0],
  [2, 0], [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [0, 4]
];

const RULES = {
  START_ATP: 100, SUMMON_BASE: 20, SUMMON_STEP: 5, SUMMON_MAX: 60,
  LV2_COST: 60, LV2_UNLOCK_WAVE: 3, RECYCLE_RATE: 0.3,
  RECYCLE_REFUND: [0, 6, 18, 48], RECYCLE_COOLDOWN: 30, START_HEALTH: 20,
  INFECTED_DMG_RATE: 0.25, BACTERIA_GROWTH: 1.2, FINAL_BOSS_RATE: 2, SPLIT_COUNT: 4,
  MERGE_ODDS: {
    myeloid: { neutrophil: 0.5, monocyte: 0.3, eosinophil: 0.2 },
    lymphoid: { t_cell: 0.5, b_cell: 0.3, nk: 0.2 }
  },
  // 數值表未指定兩系抽選比例，暫用等機率。輔助 T 影響相鄰八格。
  MYELOID_CHANCE: 0.5, HELPER_RANGE: 1, SPEEDS: [1, 2, 3],
  STEP: 1 / 60, MAX_FRAME: 0.2, SHOT_DURATION: 0.2, HINT_DURATION: 2.6
};

// 依「我方單位」各列。攻擊方式沿用組員的 multiCount、splashRadius 等欄位。
const UNIT_TYPES = {
  myeloid: {
    id: 'myeloid', name: '骨髓系前驅', line: 'myeloid', level: 1, label: '髓', color: '#6de2cb',
    atk: 10, atkSpeed: 1, range: 3, critRate: 0.1, critDmg: 1.2, hitsInfected: false,
    evolvesTo: ['monocyte', 'neutrophil', 'eosinophil'], effect: '召喚隨機得到'
  },
  lymphoid: {
    id: 'lymphoid', name: '淋巴系前驅', line: 'lymphoid', level: 1, label: '淋', color: '#b9afff',
    atk: 8, atkSpeed: 1.5, range: 2.5, critRate: 0.2, critDmg: 1.2, hitsInfected: false,
    evolvesTo: ['b_cell', 't_cell', 'nk'], effect: '召喚隨機得到'
  },
  monocyte: {
    id: 'monocyte', name: '單核球', line: 'myeloid', level: 2, label: '單', color: '#72ddce',
    atk: 22, atkSpeed: 0.8, range: 2, critRate: 0.3, critDmg: 1.5, hitsInfected: false,
    evolvesTo: ['macrophage_m1', 'macrophage_m2', 'dendritic'], effect: '吞噬'
  },
  neutrophil: {
    id: 'neutrophil', name: '中性球', line: 'myeloid', level: 2, label: '中', color: '#a1eed9',
    atk: 12, atkSpeed: 2, range: 3.5, critRate: 0.35, critDmg: 1.4, hitsInfected: false,
    evolvesTo: ['neutrophil_net', 'neutrophil_charge'], effect: '攻速快'
  },
  eosinophil: {
    id: 'eosinophil', name: '嗜酸性球', line: 'myeloid', level: 2, label: '嗜', color: '#fcb48c',
    atk: 15, atkSpeed: 1.2, range: 3, critRate: 0.3, critDmg: 1.1, hitsInfected: false,
    evolvesTo: ['eosinophil_granule'], effect: '對寄生蟲傷害 ×2.5',
    parasiteRate: 2.5
  },
  b_cell: {
    id: 'b_cell', name: 'B 細胞', line: 'lymphoid', level: 2, label: 'B', color: '#90ceff',
    atk: 13, atkSpeed: 1.4, range: 5, critRate: 0.4, critDmg: 1.5, hitsInfected: false,
    evolvesTo: ['plasma', 'memory_b'], effect: '遠程'
  },
  t_cell: {
    id: 't_cell', name: 'T 細胞', line: 'lymphoid', level: 2, label: 'T', color: '#c1b5ff',
    atk: 20, atkSpeed: 1.2, range: 2, critRate: 0.45, critDmg: 1.1, hitsInfected: false,
    evolvesTo: ['helper_t', 'cytotoxic_t', 'regulatory_t'], effect: '普通攻擊'
  },
  nk: {
    id: 'nk', name: 'NK 細胞', line: 'lymphoid', level: 2, label: 'NK', color: '#ffa2ce',
    atk: 15, atkSpeed: 1.2, range: 3, critRate: 0.35, critDmg: 1.2, hitsInfected: true,
    evolvesTo: ['activated_nk'], effect: '可打病毒感染細胞（較弱）'
  },
  macrophage_m1: {
    id: 'macrophage_m1', name: '巨噬 M1', line: 'myeloid', level: 3, label: 'M1', color: '#46c6a6',
    atk: 200, atkSpeed: 0.3, range: 5, critRate: 0.2, critDmg: 1.65, hitsInfected: false,
    evolvesTo: [], effect: '主力輸出；打抗體標記敵人爆擊率 +30%',
    markCrit: 0.3
  },
  macrophage_m2: {
    id: 'macrophage_m2', name: '巨噬 M2', line: 'myeloid', level: 3, label: 'M2', color: '#8ce1b5',
    atk: 35, atkSpeed: 1, range: 2, critRate: 0.3, critDmg: 1.6, hitsInfected: false,
    evolvesTo: [], effect: '每 15 秒回復 1 點健康值（不超過上限）',
    healEvery: 15, healAmount: 1
  },
  dendritic: {
    id: 'dendritic', name: '樹突細胞', line: 'myeloid', level: 3, label: '樹', color: '#67cddd',
    atk: 30, atkSpeed: 1.2, range: 4, critRate: 0.3, critDmg: 1.4, hitsInfected: false,
    evolvesTo: [], effect: '全場 T 細胞攻擊 +30%',
    tBoost: 0.3
  },
  neutrophil_net: {
    id: 'neutrophil_net', name: 'NET 型中性球', line: 'myeloid', level: 3, label: '網', color: '#66eada',
    atk: 45, atkSpeed: 0.83, range: 6, critRate: 0.25, critDmg: 1.4, hitsInfected: false,
    evolvesTo: [], effect: '吐網：範圍內敵人定身 2 秒；範圍攻擊，命中點半徑 1 格內每隻受 55% 傷害',
    splashRate: 0.55, rootSeconds: 2, splashRadius: 1
  },
  neutrophil_charge: {
    id: 'neutrophil_charge', name: '衝鋒型中性球', line: 'myeloid', level: 3, label: '衝', color: '#fda761',
    atk: 50, atkSpeed: 5, range: 3, critRate: 0.28, critDmg: 1.5, hitsInfected: false,
    evolvesTo: [], effect: '攻速最快；存活 20 秒後消失',
    lifetime: 20
  },
  eosinophil_granule: {
    id: 'eosinophil_granule', name: '脫顆粒型嗜酸性球', line: 'myeloid', level: 3, label: '脫', color: '#ff946f',
    atk: 50, atkSpeed: 1.2, range: 2.7, critRate: 0.3, critDmg: 1.45, hitsInfected: false,
    evolvesTo: [], effect: '對寄生蟲傷害 ×4',
    parasiteRate: 4
  },
  plasma: {
    id: 'plasma', name: '漿細胞', line: 'lymphoid', level: 3, label: '漿', color: '#66bfff',
    atk: 43, atkSpeed: 0.9, range: 3.5, critRate: 0.3, critDmg: 1.4, hitsInfected: false,
    evolvesTo: [], effect: '一次射 3 發抗體打 3 個不同敵人，每發 40% 傷害；減速 30%＋標記 5 秒',
    multiRate: 0.4, slowRate: 0.3, markSeconds: 5, multiCount: 3
  },
  memory_b: {
    id: 'memory_b', name: '記憶 B', line: 'lymphoid', level: 3, label: '記', color: '#65a2ff',
    atk: 40, atkSpeed: 1.3, range: 3, critRate: 0.4, critDmg: 1.45, hitsInfected: false,
    evolvesTo: [], effect: '同種敵人再出現時傷害 ×1.5',
    memoryRate: 1.5
  },
  helper_t: {
    id: 'helper_t', name: '輔助 T', line: 'lymphoid', level: 3, label: '輔', color: '#aea5ff',
    atk: 0, atkSpeed: 0, range: 0, critRate: 0, critDmg: 0, hitsInfected: false,
    evolvesTo: [], effect: '不攻擊；周圍攻速 +25%',
    speedBoost: 0.25
  },
  cytotoxic_t: {
    id: 'cytotoxic_t', name: '毒殺 T', line: 'lymphoid', level: 3, label: '殺', color: '#dc8cea',
    atk: 50, atkSpeed: 1.2, range: 3, critRate: 0.35, critDmg: 1.45, hitsInfected: true,
    evolvesTo: [], effect: '專打病毒感染細胞'
  },
  regulatory_t: {
    id: 'regulatory_t', name: '調節 T', line: 'lymphoid', level: 3, label: '調', color: '#a7c7ff',
    atk: 30, atkSpeed: 1.2, range: 3, critRate: 0.35, critDmg: 1.45, hitsInfected: false,
    evolvesTo: [], effect: '防止過度發炎扣血'
  },
  activated_nk: {
    id: 'activated_nk', name: '活化 NK', line: 'lymphoid', level: 3, label: '活', color: '#ff81ba',
    atk: 35, atkSpeed: 1.4, range: 3, critRate: 0.4, critDmg: 1.6, hitsInfected: true,
    evolvesTo: [], effect: '打病毒感染細胞，攻速快'
  },
};

const ENEMY_TYPES = {
  bacteria: {
    id: 'bacteria', name: '細菌', hp: 60, speed: 1, reward: 10, leakDamage: 1,
    isBoss: false, isInfected: false, color: '#9ede76'
  },
  infected: {
    id: 'infected', name: '病毒感染細胞', hp: 100, speed: 0.8, reward: 15, leakDamage: 1,
    isBoss: false, isInfected: true, color: '#bd95f9'
  },
  parasite: {
    id: 'parasite', name: '寄生蟲', hp: 600, speed: 0.4, reward: 30, leakDamage: 1,
    isBoss: false, isInfected: false, color: '#ffbe64'
  },
  boss: {
    id: 'boss', name: '抗藥性細菌（Boss）', hp: 2500, speed: 0.3, reward: 100, leakDamage: 5,
    isBoss: true, isInfected: false, color: '#ef6879'
  },
};

// 每行是一波。出場波次依數值表，數量與間隔（秒）是可調的試玩設定。
const WAVES = [
  [{type: 'bacteria', count: 8, interval: 1.8}],
  [{type: 'bacteria', count: 12, interval: 1.55}],
  [{type: 'bacteria', count: 16, interval: 1.25}],
  [{type: 'bacteria', count: 8, interval: 1.1}, {type: 'infected', count: 6, interval: 1.55}, {type: 'bacteria', count: 6, interval: 0.95}],
  [{type: 'bacteria', count: 10, interval: 0.9}, {type: 'infected', count: 8, interval: 1.1}, {type: 'boss', count: 1, interval: 1}],
  [{type: 'parasite', count: 4, interval: 2.4}, {type: 'bacteria', count: 14, interval: 0.8}, {type: 'infected', count: 10, interval: 0.9}],
  [{type: 'infected', count: 12, interval: 0.85}, {type: 'parasite', count: 6, interval: 1.8}, {type: 'bacteria', count: 16, interval: 0.7}],
  [{type: 'parasite', count: 7, interval: 1.5}, {type: 'bacteria', count: 18, interval: 0.65}, {type: 'infected', count: 14, interval: 0.75}],
  [{type: 'bacteria', count: 22, interval: 0.6}, {type: 'parasite', count: 9, interval: 1.3}, {type: 'infected', count: 18, interval: 0.65}],
  [{type: 'infected', count: 14, interval: 0.65}, {type: 'parasite', count: 8, interval: 1.15}, {type: 'boss', count: 1, interval: 1}, {type: 'bacteria', count: 20, interval: 0.65}, {type: 'infected', count: 10, interval: 0.7}]
];
