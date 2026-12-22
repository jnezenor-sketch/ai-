// 檔案：sound.js
// 負責：音效。聲音由瀏覽器的 Web Audio 即時合成，沒有使用音檔。
// 預設關閉，按標題列的喇叭按鈕開啟。壞掉時只是沒聲音，不影響遊戲。

// 每種音效由幾個音組成：[開始秒數, 頻率, 結束頻率, 長度秒數, 音量, 波形]
// 頻率越高聲音越尖；結束頻率比開始高，聽起來就會往上滑。
const SOUNDS = {
  summon: [[0, 620, 760, 0.12, 0.5, 'sine']],
  merge2: [[0, 523, 523, 0.12, 0.5, 'triangle'], [0.09, 784, 784, 0.2, 0.5, 'triangle']],
  merge3: [[0, 523, 523, 0.12, 0.5, 'triangle'], [0.09, 659, 659, 0.12, 0.5, 'triangle'],
    [0.18, 1047, 1047, 0.3, 0.5, 'triangle']],
  kill: [[0, 420, 160, 0.09, 0.3, 'sine']],
  crit: [[0, 520, 180, 0.12, 0.25, 'square']],
  boss: [[0, 400, 90, 0.5, 0.6, 'triangle'], [0.08, 320, 90, 0.45, 0.4, 'square']],
  hurt: [[0, 220, 140, 0.18, 0.5, 'square'], [0.2, 180, 100, 0.25, 0.5, 'square']],
  win: [[0, 523, 523, 0.16, 0.5, 'triangle'], [0.14, 659, 659, 0.16, 0.5, 'triangle'],
    [0.28, 784, 784, 0.16, 0.5, 'triangle'], [0.42, 1047, 1047, 0.5, 0.6, 'triangle']],
  lose: [[0, 392, 392, 0.22, 0.5, 'triangle'], [0.2, 330, 330, 0.22, 0.5, 'triangle'],
    [0.4, 262, 196, 0.6, 0.6, 'triangle']]
};
const SOUND_VOLUME = 0.6;
// 同一種音效至少隔幾秒才能再播，避免後期疊成噪音
const SOUND_GAP = { kill: 0.09, crit: 0.18, hurt: 0.5, lose: 2 };

const sound = { on: false, context: null, output: null, last: {} };

// 做什麼：播放一個音效；關閉、間隔太短或瀏覽器不支援時不出聲。
// 參數：name 為 SOUNDS 裡的名稱。
// 回傳：無。
function soundPlay(name) {
  if (!sound.on || sound.context?.state !== 'running') return;
  const now = sound.context.currentTime;
  if (now - (sound.last[name] ?? -Infinity) < (SOUND_GAP[name] || 0)) return;
  sound.last[name] = now;
  for (const [delay, from, to, length, volume, wave] of SOUNDS[name]) {
    const start = now + delay;
    const tone = sound.context.createOscillator();
    const gain = sound.context.createGain();
    tone.type = wave;
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + length);
    // 音量快速升起再淡出，才不會有「喀」的雜音
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(gain).connect(sound.output);
    tone.start(start);
    tone.stop(start + length + 0.02);
  }
}

// 瀏覽器規定要在使用者點擊時才能啟動聲音。
async function _soundWake() {
  if (!sound.on) return;
  try {
    if (!sound.context) {
      const context = new (window.AudioContext || window.webkitAudioContext)();
      const volume = context.createGain();
      const limiter = context.createDynamicsCompressor(); // 多個音重疊時避免爆音
      volume.gain.value = SOUND_VOLUME;
      volume.connect(limiter).connect(context.destination);
      sound.output = volume;
      sound.context = context;
    }
    if (sound.context.state !== 'running') await sound.context.resume();
  } catch (e) {
    // 不支援音效的瀏覽器就維持安靜
  }
}

function _soundButton() {
  const button = _el('soundBtn');
  const label = sound.on ? '關閉音效' : '開啟音效';
  button.setAttribute('aria-pressed', sound.on);
  button.setAttribute('aria-label', label);
  button.title = label;
  _el('soundIcon').setAttribute('href', sound.on ? '#volume' : '#mute');
}

// 做什麼：讀取上次的設定，並設定喇叭按鈕。
// 參數：無。
// 回傳：無。
function soundInit() {
  try { sound.on = localStorage.getItem('soundOn') === '1'; } catch (e) {}
  _soundButton();
  _el('soundBtn').onclick = async () => {
    sound.on = !sound.on;
    try { localStorage.setItem('soundOn', sound.on ? '1' : '0'); } catch (e) {}
    _soundButton();
    await _soundWake();
    soundPlay('merge2'); // 開啟時試播一聲
  };
  // 上次已開啟的話，第一次點畫面就啟動
  document.addEventListener('pointerup', _soundWake);
  document.addEventListener('keydown', _soundWake);
}
