// 檔案：data.js
// 負責人：吳亮穎
// 負責：集中地圖、單位和遊戲規則，方便整組核對數值表。

// 圖鑑依序記錄英文名、分類、生物功能、對戰提示及敵人特性。
const FIELD_NOTES = {
  myeloid: ['Myeloid progenitor', '前驅細胞', '骨髓系前驅細胞能產生多種粒細胞及單核球。', '先守細菌，遇到寄生蟲可培養嗜酸性球。'],
  lymphoid: ['Lymphoid progenitor', '前驅細胞', '淋巴系能產生 B、T 與 NK 細胞，當中 NK 屬於先天免疫。', '保留 NK 或培養毒殺 T 對付感染細胞。'],
  monocyte: ['Monocyte', '先天免疫', '在血液中巡邏，進入組織後可分化為巨噬細胞。', '對付細菌，也能分化成輸出或支援型細胞。'],
  neutrophil: ['Neutrophil', '先天免疫', '多葉細胞核是它的特徵，常在急性發炎初期趕到現場吞噬細菌。', '適合對付連續出現的細菌；攻擊會累積發炎值。'],
  eosinophil: ['Eosinophil', '先天免疫', '有雙葉核與許多顆粒，參與寄生蟲防禦及過敏反應。', '對寄生蟲造成 2.5 倍傷害。'],
  b_cell: ['B cell', '後天免疫', '以表面受體辨認抗原，活化後能產生漿細胞或記憶 B 細胞。', '射程長，放在彎道附近能涵蓋多段血管。'],
  t_cell: ['T cell', '後天免疫', '在胸腺成熟，不同亞型分別負責協調免疫或清除受感染的細胞。', '遇到感染細胞可分化為毒殺 T。'],
  nk: ['Natural killer cell', '先天免疫', '會整合細胞表面的活化與抑制訊號，清除部分異常細胞。', '對病毒感染細胞造成全額傷害。'],
  macrophage_m1: ['M1-like macrophage', '先天免疫', '偏向促發炎與清除微生物。M1、M2 是連續狀態的簡化。', '搭配漿細胞的標記，集中處理高血量敵人；攻擊會累積較多發炎值。'],
  macrophage_m2: ['M2-like macrophage', '先天免疫', '偏向調控發炎與協助受損組織修復。', '漏怪後可逐步回血，仍需其他細胞輸出。'],
  dendritic: ['Dendritic cell', '先天免疫', '呈現抗原以啟動 T 細胞反應。只有部分樹突細胞源自單核球。', '與毒殺 T 搭配，強化對感染細胞的攻擊。'],
  neutrophil_net: ['NET-forming neutrophil', '先天免疫', '中性球可釋出由 DNA 與蛋白質構成的胞外網，捕捉微生物。', '對付密集細菌和 Boss 分裂的小兵。'],
  neutrophil_charge: ['Neutrophil · Rush', '先天免疫', '中性球會迅速趕往感染部位。衝鋒是遊戲設計的短效型態。', '在 Boss 接近射程時合成，避免提早消失。'],
  eosinophil_granule: ['Degranulating eosinophil', '先天免疫', '釋放顆粒中的蛋白質，參與對抗某些大型寄生蟲。', '專門處理高血量寄生蟲。'],
  plasma: ['Plasma cell', '後天免疫', '活化的 B 細胞可分化為漿細胞，大量分泌抗體。', '對付成群敵人，用標記幫巨噬 M1 提高爆擊率。'],
  memory_b: ['Memory B cell', '後天免疫', '再次遇到相同抗原時，記憶 B 細胞能更快參與抗體反應。', '適合反覆出現的細菌。'],
  helper_t: ['Helper T cell', '後天免疫', '透過細胞激素等訊號，協調其他免疫細胞的反應。', '放在多個攻擊細胞旁，自己不會攻擊。'],
  cytotoxic_t: ['Cytotoxic T cell', '後天免疫', '辨認目標呈現的特定抗原，誘導受感染的細胞死亡。', '對病毒感染細胞造成全額傷害。'],
  regulatory_t: ['Regulatory T cell', '後天免疫', '抑制過強的免疫反應，協助維持免疫耐受。', '放在前線細胞旁邊，讓隊友撐更久；不同位置各放一隻比擠在一起好。'],
  activated_nk: ['Activated NK cell', '先天免疫', '活化後能釋放細胞毒性顆粒，協助清除受感染的細胞。', '可快速攻擊病毒感染細胞，造成全額傷害。'],
  bacteria: ['Bacterium', '病原體', '細菌是單細胞微生物，其中部分種類會引發感染。', '用中性球清理，成群時可用 NET 定身。', '每波血量成長 20%。'],
  infected: ['Virus-infected cell', '受感染的宿主細胞', '病毒在宿主細胞內複製，免疫系統能辨識並清除受感染的細胞。', '毒殺 T、NK 和活化 NK 打全額，其餘攻擊只剩 25%。', '第 4 波起出現。'],
  parasite: ['Parasite', '病原體', '部分寄生蟲體型很大，單一吞噬細胞很難將它整個吞下。', '嗜酸性球傷害 2.5 倍，脫顆粒型 4 倍。', '第 6 波起出現，血厚、速度慢。'],
  boss: ['Drug-resistant bacterium', '頭目', '抗藥性代表某些藥物不再有效。擊倒後分裂是遊戲設定。', '用巨噬 M1 集中輸出，後段留 NET 型中性球。', '第 5、10 波登場，末波另有兩倍血量加成。擊倒後分裂成 4 隻細菌。']
};

// 分化選單的說明：[定位, 做什麼, 什麼時候選]
const CHOICE_NOTES = {
  macrophage_m1: ['重擊', '打得慢，但一下非常痛；發炎值升很快。', '想打 Boss 或血厚的敵人'],
  macrophage_m2: ['補血', '每 15 秒回 1 點健康值，也幫旁邊的細胞補血。', '漏過怪，或前線細胞快死了'],
  dendritic: ['強化 T', '全場所有 T 細胞的攻擊多 30%。', '場上有 2 隻以上的 T 細胞'],
  neutrophil_net: ['定身', '範圍攻擊，每 5 秒吐網，把一群敵人定住 1 秒。', '敵人擠成一團、快守不住'],
  neutrophil_charge: ['爆發', '攻擊超快，但 20 秒後就會消失。', 'Boss 快到了，要短時間猛打'],
  plasma: ['減速', '一次射 3 個不同敵人，讓牠們變慢並加上標記。', '敵人很多，或場上有巨噬 M1'],
  memory_b: ['記憶', '遇過的敵人再出現，傷害變 1.5 倍。', '想要穩定輸出，後期更好用'],
  helper_t: ['加速', '自己不攻擊，讓旁邊 8 格的細胞攻速快 25%。', '能放在很多攻擊細胞中間'],
  cytotoxic_t: ['剋病毒', '對病毒感染細胞造成全額傷害，其他細胞大多只有 25%。', '第 4 波起，沒有 NK 就一定要選'],
  regulatory_t: ['保護', '讓自己和旁邊 8 格的細胞少受 30% 傷害，也降低發炎。', '細胞常被打死，或發炎條太高']
};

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
  START_ATP: 100, SUMMON_BASE: 20, SUMMON_STEP: 5, SUMMON_MAX: 40,
  LV2_COST: 90, LV2_UNLOCK_WAVE: 3, RECYCLE_RATE: 0.3,
  RECYCLE_REFUND: [0, 6, 18, 48], RECYCLE_COOLDOWN: 30, START_HEALTH: 20,
  MOVE_COST: 10,
  // 無盡模式：打贏第 10 波後可繼續。之後每波血量 ×1.2、每 5 波一隻 Boss，每組敵人最多 40 隻
  // 特效只影響畫面。EFFECT_MAX 避免後期同時太多特效讓手機變慢
  EFFECT_MAX: 80, AURA_EVERY: 2, EFFECT_TIME: { crit: 0.5, glow: 0.5, aura: 0.8, plus: 0.8, splash: 0.35, net: 0.5, bite: 0.25, enemyDeath: 0.6, cellDeath: 0.9, inflame: 1 },
  // 過度發炎：促發炎細胞每次攻擊會累積發炎值（種類資料的 inflame），滿 100 就扣健康值並降回 INFLAME_AFTER
  // 每秒自然消退 INFLAME_DECAY，調節 T、巨噬 M2 再多降 calm；每波結束歸零
  INFLAME_MAX: 100, INFLAME_AFTER: 50, INFLAME_DECAY: 1.5, INFLAME_DAMAGE: 1,
  // 敵人會攻擊細胞：細胞血量（依等級）、敵人每隔幾秒打一次距離 1 格內最近的細胞
  UNIT_HP: [0, 100, 220, 450], ENEMY_ATTACK_RANGE: 1, ENEMY_ATTACK_INTERVAL: 1,
  ENDLESS_HP_RATE: 1.2, ENDLESS_BOSS_EVERY: 5, ENDLESS_MAX_COUNT: 40, // 移動到空格或和別的細胞交換位置，每次花費的 ATP
  LATE_WAVE: 7, LATE_HP_RATE: 1.5,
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
    id: 'neutrophil', name: '中性球', line: 'myeloid', level: 2, inflame: 0.3, label: '中', color: '#a1eed9',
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
    id: 'macrophage_m1', name: '巨噬 M1', line: 'myeloid', level: 3, inflame: 3, label: 'M1', color: '#46c6a6',
    atk: 200, atkSpeed: 0.3, range: 5, critRate: 0.2, critDmg: 1.65, hitsInfected: false,
    evolvesTo: [], effect: '主力輸出；打抗體標記敵人爆擊率 +30%',
    markCrit: 0.3
  },
  macrophage_m2: {
    id: 'macrophage_m2', name: '巨噬 M2', line: 'myeloid', level: 3, label: 'M2', color: '#8ce1b5',
    atk: 35, atkSpeed: 1, range: 2, critRate: 0.3, critDmg: 1.6, hitsInfected: false,
    evolvesTo: [], effect: '每 15 秒回復 1 點健康值，並幫周圍 1 格的細胞回 20 血；讓發炎稍微消退',
    calm: 1, healEvery: 15, healAmount: 1, cellHeal: 20, cellHealRange: 1
  },
  dendritic: {
    id: 'dendritic', name: '樹突細胞', line: 'myeloid', level: 3, label: '樹', color: '#67cddd',
    atk: 30, atkSpeed: 1.2, range: 4, critRate: 0.3, critDmg: 1.4, hitsInfected: false,
    evolvesTo: [], effect: '全場 T 細胞攻擊 +30%',
    tBoost: 0.3
  },
  neutrophil_net: {
    id: 'neutrophil_net', name: 'NET 型中性球', line: 'myeloid', level: 3, inflame: 1.1, label: '網', color: '#66eada',
    atk: 45, atkSpeed: 0.83, range: 6, critRate: 0.25, critDmg: 1.4, hitsInfected: false,
    evolvesTo: [], effect: '範圍攻擊：命中點半徑 1 格內每隻受 55% 傷害；吐網技能每 5 秒一次，定身 1 秒（Boss 0.5 秒），同一隻 3 秒內不會再被定身',
    splashRate: 0.55, splashRadius: 1,
    rootSeconds: 1, rootCooldown: 5, rootImmune: 3, bossRootRate: 0.5
  },
  neutrophil_charge: {
    id: 'neutrophil_charge', name: '衝鋒型中性球', line: 'myeloid', level: 3, inflame: 0.3, label: '衝', color: '#fda761',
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
    evolvesTo: [], effect: '周圍 1 格的細胞（含自己）受到的傷害減少 30%，不疊加；並讓發炎消退得更快',
    guardRate: 0.3, guardRange: 1, calm: 3
  },
  activated_nk: {
    id: 'activated_nk', name: '活化 NK', line: 'lymphoid', level: 3, label: '活', color: '#ff81ba',
    atk: 35, atkSpeed: 1.4, range: 3, critRate: 0.4, critDmg: 1.6, hitsInfected: true,
    evolvesTo: [], effect: '打病毒感染細胞，攻速快'
  },
};

const ENEMY_TYPES = {
  bacteria: {
    id: 'bacteria', name: '細菌', hp: 60, speed: 1, reward: 10, leakDamage: 1, atk: 2,
    isBoss: false, isInfected: false, color: '#9ede76'
  },
  infected: {
    id: 'infected', name: '病毒感染細胞', hp: 100, speed: 0.8, reward: 15, leakDamage: 1, atk: 3,
    isBoss: false, isInfected: true, color: '#bd95f9'
  },
  parasite: {
    id: 'parasite', name: '寄生蟲', hp: 600, speed: 0.4, reward: 30, leakDamage: 1, atk: 5,
    isBoss: false, isInfected: false, color: '#ffbe64'
  },
  boss: {
    id: 'boss', name: '抗藥性細菌（Boss）', hp: 5000, speed: 0.3, reward: 100, leakDamage: 5, atk: 12,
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

// 做什麼：取得第 n 波的敵人組合；第 10 波之後（無盡模式）自動產生，數量有上限避免卡頓。
// 參數：n 為波次。
// 回傳：敵人組合陣列。
function waveGroups(n) {
  if (n <= WAVES.length) return WAVES[n - 1];
  const extra = n - WAVES.length;
  const cap = count => Math.min(RULES.ENDLESS_MAX_COUNT, count);
  const groups = [
    {type: 'bacteria', count: cap(20 + 2 * extra), interval: 0.6},
    {type: 'infected', count: cap(14 + extra), interval: 0.65},
    {type: 'parasite', count: cap(8 + Math.floor(extra / 2)), interval: 1.1}
  ];
  if (n % RULES.ENDLESS_BOSS_EVERY === 0) groups.push({type: 'boss', count: 1, interval: 1});
  return groups;
}
