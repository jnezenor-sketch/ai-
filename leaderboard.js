// 檔案：leaderboard.js
// 負責：排行榜畫面，向 Python Flask 後端（server/flask_app.py）查詢和上傳成績。
// 後端連不上時只顯示提示，不影響遊戲。

// 後端網址，例如 'https://帳號.pythonanywhere.com'；留空就不顯示排行榜
const SCORE_API = 'https://loshg.pythonanywhere.com';
const SCORE_MODES = { normal: '一般模式', endless: '無盡模式' };
const SCORE_TIMEOUT = 8000; // 等後端最多 8 秒

// 做什麼：呼叫後端並取得 JSON。
// 參數：path 為路徑，options 為 fetch 設定。
// 回傳：後端資料；失敗會丟出錯誤，由呼叫的人處理。
async function _scoreFetch(path, options = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), SCORE_TIMEOUT);
  try {
    const response = await fetch(SCORE_API + path, { ...options, signal: stop.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// 做什麼：畫出名次表。名字用 textContent 放入，不會被當成程式碼執行。
// 參數：box 為容器，scores 為成績陣列，mine 為自己剛上傳的 { id, name }（可省略）。
// 回傳：無。
function _scoreTable(box, scores, mine) {
  if (!scores.length) {
    box.textContent = '還沒有人上榜，來當第一個！';
    return;
  }
  const list = document.createElement('ol');
  list.className = 'ranks';
  for (const score of scores) {
    const row = document.createElement('li');
    const name = document.createElement('b');
    const info = document.createElement('small');
    name.textContent = score.name;
    info.textContent = '第 ' + score.wave + ' 波 · ' + score.kills + ' 隻' +
      (score.health ? ' · ♥ ' + score.health : '');
    if (score.name === mine?.name) row.className = 'mine';
    row.append(name, info);
    list.append(row);
  }
  box.replaceChildren(list);
  // 同一個名字只留最好的一筆，這次沒進步就提醒玩家
  if (mine && !scores.some(score => score.id === mine.id)) {
    const note = document.createElement('p');
    note.textContent = scores.some(score => score.name === mine.name)
      ? '這次沒有超過「' + mine.name + '」的最高紀錄，榜上保留最好的成績。'
      : '成績已上傳，這次沒有進前 10 名。';
    box.prepend(note);
  }
}

// 做什麼：打開排行榜視窗，可切換一般和無盡模式。
// 參數：mode 為模式，mine 為自己剛上傳的 { id, name }，ready 為已經拿到的成績（可省略）。
// 回傳：無。
async function leaderboardOpen(mode = 'normal', mine = null, ready = null) {
  _open('排行榜');
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  for (const [key, label] of Object.entries(SCORE_MODES)) {
    const tab = document.createElement('button');
    tab.textContent = label;
    tab.setAttribute('aria-pressed', key === mode);
    tab.onclick = () => leaderboardOpen(key);
    tabs.append(tab);
  }
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.textContent = '讀取中…';
  ui.content.append(tabs, box);
  if (_ended()) {
    // 從結算畫面過來的，讓玩家回去選擇無盡模式或再玩一局
    const back = document.createElement('button');
    back.className = 'primary';
    back.textContent = '回到結算';
    back.onclick = () => {
      ui.modal.close();
      _result();
    };
    ui.content.append(back);
  }
  try {
    const scores = ready || (await _scoreFetch('/api/scores?mode=' + mode)).scores;
    _scoreTable(box, scores, mine);
  } catch (e) {
    box.textContent = '連不到排行榜，請晚點再試。遊戲不受影響。';
  }
}

// 做什麼：在結算畫面加上「輸入名字、上傳成績」。
// 參數：無，成績直接從 game 讀取。
// 回傳：無。
function leaderboardForm() {
  if (!SCORE_API) return;
  // 先記下成績，避免玩家按了無盡模式後數字改變
  const score = {
    mode: game.endless ? 'endless' : 'normal', wave: game.wave, health: game.health,
    kills: game.kills, seconds: Math.floor(game.elapsed)
  };
  if (game.scoreSent === score.mode) return; // 這局已經上傳過
  const form = document.createElement('form');
  const input = document.createElement('input');
  const send = document.createElement('button');
  const note = document.createElement('p');
  form.className = 'score';
  input.maxLength = 8;
  input.required = true;
  input.placeholder = '名字（最多 8 字）';
  input.setAttribute('aria-label', '上榜名字');
  try { input.value = localStorage.getItem('playerName') || ''; } catch (e) {}
  send.textContent = '上傳成績';
  note.setAttribute('role', 'status');
  form.append(input, send, note);
  form.onsubmit = async event => {
    event.preventDefault();
    const name = input.value.trim().replace(/\s+/g, ' '); // 和後端一樣合併多餘空白
    if (!name) {
      note.textContent = '請先輸入名字。';
      return;
    }
    send.disabled = true; // 避免連按重複上傳
    note.textContent = '上傳中…';
    try {
      const saved = await _scoreFetch('/api/scores', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...score, name })
      });
      game.scoreSent = score.mode;
      try { localStorage.setItem('playerName', name); } catch (e) {}
      note.textContent = '上傳成功！';
      // 玩家還停在結算畫面才切換到排行榜
      if (ui.modal.open && form.isConnected) leaderboardOpen(score.mode, { id: saved.id, name }, saved.scores);
    } catch (e) {
      note.textContent = '上傳失敗，請再試一次。遊戲不受影響。';
      send.disabled = false;
    }
  };
  ui.content.append(form);
}

// 做什麼：設定標題列的排行榜按鈕；沒有後端網址就保持隱藏。
// 參數：無。
// 回傳：無。
function leaderboardInit() {
  const button = _el('ranksBtn');
  button.hidden = !SCORE_API;
  button.onclick = () => leaderboardOpen();
}
