import { registerOfflineCache } from './register-cache.js';
import { installSmoothDetails } from './ui-motion.js?v=2026.10.25.1';
import { installLanguage } from './ui-language.js?v=2026.10.25.1';
installLanguage();
import { installNavMenu } from './home-nav.js?v=2026.10.25.1';  // 顶栏决不换行：放不下折成菜单
installNavMenu();
import { readThemePreference, writeThemePreference, THEME_STORAGE_KEY, LEGACY_HOME_THEME_KEY } from './theme.js';
import { TRACK } from './home-beats.js';

// ── 节拍：不再假设固定 BPM 网格，而是用离线分析得到的真实鼓点时间（见 home-beats.js）──
const BPM = TRACK.bpm;            // ≈107.7，由低频鼓点追踪得出（旧版写死 124，整片都对不上拍）
const BEAT = 60 / BPM;            // 平均拍长 ≈0.557s，仅用于估算
const BEATS = TRACK.beats;        // 节拍网格（秒）
const KICKS = TRACK.kicks;        // [[t, strength]]：低频鼓点
const ACCENTS = TRACK.accents;    // [[t, strength]]：高频重音（军鼓/镲）
const ENERGY = TRACK.energy;      // 每 ENERGY_STEP 秒的归一化响度
const ENERGY_STEP = TRACK.energyStep;
const WHIP = 2.8; // 切镜只轻轻拉远，避免高速甩镜
const SWITCH_OUT = 0.58; // 拉远阶段占比更长，镜头切换慢一点
const FOCUS_CUT = 0.42;  // 更晚切到下一个主体
const FILM_SCALE = 1.08; // 片中元素整体放大
// 第三次 drop（40.68s）起星座聚合，到尾声休止（44.23s）结束
const INTEGRATE_START = 40.681;
const INTEGRATE_END = 44.234;

const root = document.documentElement;
const preferDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
root.dataset.theme = readThemePreference(preferDark ? 'dark' : 'light');
writeThemePreference(root.dataset.theme);

const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const liteFilm = reduce || typeof CSS === 'undefined' || !CSS.supports?.('transform-style', 'preserve-3d');
root.classList.toggle('film-lite', liteFilm);
const audio = document.getElementById('home-audio');
const stage = document.getElementById('stage');
const world = document.getElementById('world');
const shots = [...document.querySelectorAll('.shot')];
const beatBar = document.getElementById('beat-bar');
const explore = document.getElementById('explore');
const exploreCta = explore && explore.querySelector('.explore-cta');
const skip = document.getElementById('film-skip');
const pauseBtn = document.getElementById('film-pause');
const soundBtn = document.getElementById('film-sound');
const pauseFlash = document.getElementById('film-pause-flash');
const nav = document.querySelector('.nav');
const themeBtn = document.getElementById('theme-toggle');

// 移动端系统状态栏取色：js/theme-boot.js 已按保存的偏好写好首帧值，这里跟随手动切换
function syncThemeColorMeta(theme) {
  try {
    const meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0c0c0b' : '#f6f4ef');
  } catch { /* 无此 meta 时忽略 */ }
}
const bill = document.getElementById('bill-text');
const billboard = document.getElementById('billboard');
const curtain = document.getElementById('curtain');

// 每个镜头的 t 都对准一记真实鼓点：drop（休止后的第一拍）用来切主体，段内鼓点用来推近。
//   0.07 / 1.93 / 2.48 / 3.05  intro       4.17 / 6.59  两次小 drop     8.45→11.98  长休止（build）
//   11.98 DROP①  → 沙箱 / 工作区 / 出图          22.05→23.89 休止
//   23.89 DROP②  → 思考档 / 终端 / 工作台 / ZIP   38.82→40.68 休止
//   40.68 DROP③  → 星座聚合「现在就开始」          44.23 尾声休止 → 黑→白收束
const SCENES = [
  { t: 0, x: 0, y: 36, z: 980, rx: 6, ry: -8, rz: 0, focus: 'logo', title: '' },
  { t: 1.927, x: 0, y: 0, z: 280, rx: 0, ry: 0, rz: 0, focus: 'logo', title: 'DUBHEAGENT' },
  { t: 4.168, x: 0, y: -720, z: 320, rx: 3, ry: 3, rz: 0, focus: 'copy', title: '浏览器里的智能体' },
  { t: 6.594, x: 0, y: -700, z: 260, rx: 0, ry: -2, rz: 0, focus: 'copy' },
  { t: 8.452, x: 0, y: -690, z: 420, rx: -2, ry: 1, rz: 0, focus: 'copy' },
  { t: 11.981, x: 820, y: 40, z: 400, rx: 2, ry: 8, rz: 0, focus: 'sandbox', title: '沙箱隔离执行' },
  { t: 13.665, x: 800, y: 24, z: 280, rx: 0, ry: 3, rz: 0, focus: 'sandbox' },
  { t: 15.523, x: -840, y: 180, z: 400, rx: -2, ry: -8, rz: 0, focus: 'files', title: '工作区 120 MB' },
  { t: 17.392, x: -820, y: 160, z: 280, rx: 0, ry: -3, rz: 0, focus: 'files' },
  { t: 19.064, x: 1530, y: -690, z: 420, rx: 4, ry: 3, rz: 0, focus: 'image', title: '出图与识图' },
  { t: 20.934, x: 1510, y: -670, z: 280, rx: 1, ry: -3, rz: 0, focus: 'image' },
  { t: 22.047, x: 1510, y: -670, z: 380, rx: 0, ry: 0, rz: 0, focus: 'image' },
  { t: 23.893, x: -1530, y: -680, z: 340, rx: 0, ry: 6, rz: 0, focus: 'ultra', title: '思考档 Off → Ultra' },
  { t: 26.331, x: -1510, y: -672, z: 260, rx: -1, ry: -2, rz: 0, focus: 'ultra' },
  { t: 28.758, x: 60, y: 760, z: 380, rx: -4, ry: 2, rz: 0, focus: 'term', title: '跑起来，结果落盘' },
  { t: 30.987, x: 40, y: 740, z: 280, rx: -2, ry: 0, rz: 0, focus: 'term' },
  { t: 33.414, x: 900, y: -830, z: 400, rx: 3, ry: -8, rz: 0, focus: 'tools', title: '差分 · 搜索 · JSON' },
  { t: 35.283, x: 880, y: -810, z: 300, rx: 0, ry: -3, rz: 0, focus: 'tools' },
  { t: 36.955, x: -900, y: 810, z: 400, rx: 2, ry: 8, rz: 0, focus: 'zip', title: 'ZIP 打包带走' },
  { t: 38.824, x: -880, y: 830, z: 300, rx: 0, ry: 3, rz: 0, focus: 'zip' },
  { t: 40.681, x: 0, y: 10, z: 720, rx: 2, ry: 0, rz: 0, focus: 'logo', title: '现在就开始' },
  { t: 43.665, x: 0, y: 0, z: 300, rx: 0, ry: 0, rz: 0, focus: 'logo', title: '' },
  { t: 44.234, x: 0, y: 0, z: 980, rx: 2, ry: 0, rz: 0, focus: 'logo' },
  { t: 46.463, x: 0, y: 0, z: 1400, rx: 0, ry: 0, rz: 0, focus: '', title: '' },
];

const FILM_SEC = TRACK.duration; // 47.647
const CURTAIN_SEC = 2.4;
const BLACK_SEC = 1.0;
const OPEN_FADE = 1.05;
const GATE_ENTER_MS = 560;
const hudScene = document.getElementById('hud-scene');
const hudBpm = document.querySelector('.hud-bpm');
if (hudBpm) hudBpm.textContent = `${Math.round(BPM)} BPM · BEAT-SYNCED`;
const HUD_LABELS = {
  logo: '01 / 09 · DUBHE CORE',
  copy: '02 / 09 · WEB AGENT',
  sandbox: '03 / 09 · SANDBOX RUNTIME',
  files: '04 / 09 · WORKSPACE 120MB',
  image: '05 / 09 · VISION & IMAGE',
  ultra: '06 / 09 · ULTRA THINKING',
  term: '07 / 09 · PYTHON EXECUTION',
  tools: '08 / 09 · LOCAL WORKBENCH',
  zip: '09 / 09 · ZIP ARCHIVE',
};

let playing = false;
let enteringFilm = false;
let enterTimer = 0;
let paused = false;
let pauseAt = 0;
let raf = 0;
let lastScene = -1;
let lastBeatIdx = -1;
let lastTitle = '';
let t0 = 0;
let audioReady = !audio;
let audioBlobUrl = '';
let audioBlocked = false;
let loadAbort = null;
let volumeRamp = 0;
const loadBar = document.getElementById('gate-load-bar');
const loadBox = document.getElementById('gate-load');
const loadLabel = document.getElementById('gate-load-label');

function smoother(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sceneIndex(t) {
  let i = 0;
  while (i < SCENES.length - 1 && t >= SCENES[i + 1].t) i++;
  return i;
}

// 二分：最后一个 ≤ t 的事件下标（events 为升序时间或 [t, s] 对）
function lastIndexAtOrBefore(events, t, pick = (e) => e) {
  let lo = 0, hi = events.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (pick(events[mid]) <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

// 鼓点瞬态包络：到达前 0 → 40ms 内冲到峰值 → 按强度决定的时间常数指数衰减
function transient(events, t, { attack = 0.04, decay = 0.26, floor = 0.45 } = {}) {
  const i = lastIndexAtOrBefore(events, t, (e) => e[0]);
  if (i < 0) return { value: 0, index: -1 };
  const [et, strength] = events[i];
  const dt = t - et;
  const w = floor + (1 - floor) * Math.min(1, Math.max(0, strength));
  const env = dt < attack ? dt / attack : Math.exp(-(dt - attack) / (decay * (0.7 + 0.6 * w)));
  return { value: env * w, index: i };
}

function energyAt(t) {
  const i = Math.min(ENERGY.length - 1, Math.max(0, Math.floor(t / ENERGY_STEP)));
  const j = Math.min(ENERGY.length - 1, i + 1);
  const u = (t - i * ENERGY_STEP) / ENERGY_STEP;
  return lerp(ENERGY[i] || 0, ENERGY[j] || 0, Math.min(1, Math.max(0, u)));
}

function camAt(t) {
  const i = sceneIndex(t);
  const cur = SCENES[i];
  const next = SCENES[Math.min(i + 1, SCENES.length - 1)];
  const span = Math.max(0.0001, next.t - cur.t);
  const u = smoother((t - cur.t) / span);
  const same = cur.focus === next.focus;
  const integrate = t >= INTEGRATE_START && t < INTEGRATE_END;
  // 换镜先拉远再落到下一物，避免主体被挤到画幅边缘后直接裁掉
  const far = Math.max(cur.z, next.z) + (same ? 0 : WHIP * 90);
  if (same) {
    return {
      x: lerp(cur.x, next.x, u),
      y: lerp(cur.y, next.y, u),
      z: lerp(cur.z, next.z, u),
      rx: lerp(cur.rx, next.rx, u),
      ry: lerp(cur.ry, next.ry, u),
      rz: lerp(cur.rz, next.rz, u),
      focus: cur.focus,
      title: cur.title,
      integrate,
    };
  }
  if (u < SWITCH_OUT) {
    const k = smoother(u / SWITCH_OUT);
    return {
      x: cur.x,
      y: cur.y,
      z: lerp(cur.z, far, k),
      rx: lerp(cur.rx, 0, k),
      ry: lerp(cur.ry, 0, k),
      rz: lerp(cur.rz, 0, k),
      focus: cur.focus,
      title: cur.title,
      integrate,
    };
  }
  const k = smoother((u - SWITCH_OUT) / (1 - SWITCH_OUT));
  return {
    x: lerp(cur.x, next.x, k),
    y: lerp(cur.y, next.y, k),
    z: lerp(far, next.z, k),
    rx: lerp(0, next.rx, k),
    ry: lerp(0, next.ry, k),
    rz: lerp(0, next.rz, k),
    focus: k < FOCUS_CUT ? cur.focus : next.focus,
    title: cur.title,
    integrate,
  };
}

function applyCam(c) {
  if (!world) return;
  world.style.transform = liteFilm ? 'none' : `translate3d(${-c.x}px, ${-c.y}px, ${-c.z}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${FILM_SCALE})`;
  root.classList.toggle('integrating', !!c.integrate);
  root.dataset.focus = c.focus || (c.integrate ? 'logo' : '');
  if (hudScene) {
    hudScene.textContent = c.integrate
      ? 'CONSTELLATION · ALL SYSTEMS READY'
      : (HUD_LABELS[c.focus] || '01 / 09 · DUBHE CORE');
  }
  for (const shot of shots) {
    const on = shot.dataset.id === c.focus;
    shot.classList.toggle('focus', on);
  }
}

function slam(text) {
  if (!billboard || !bill) return;
  if (text === lastTitle) return;
  lastTitle = text;
  billboard.classList.remove('slam');
  bill.textContent = text || '';
  billboard.classList.toggle('empty', !text);
  if (!text) return;
  void billboard.offsetWidth;
  billboard.classList.add('slam');
}

// 字幕只在镜头起点（本身就是鼓点）砸出
function onScene(i) {
  const sc = SCENES[i];
  if (!sc) return;
  if (!Object.prototype.hasOwnProperty.call(sc, 'title')) return;
  slam(sc.title || '');
}

function audioDriving() {
  return !!(audio && !audio.paused && !audio.ended && Number.isFinite(audio.currentTime) && audio.currentTime > 0.03);
}

function nowSec() {
  if (audioDriving()) return audio.currentTime;
  return (performance.now() - t0) / 1000;
}

function pauseLocked(t = nowSec()) {
  return t >= FILM_SEC - CURTAIN_SEC;
}
function triggerPauseFlash(isPaused) {
  if (!pauseFlash) return;
  pauseFlash.classList.remove('flash', 'mode-pause', 'mode-play');
  pauseFlash.classList.add(isPaused ? 'mode-play' : 'mode-pause');
  void pauseFlash.offsetWidth;
  pauseFlash.classList.add('flash');
}
function setPaused(on) {
  if (!playing) return;
  const t = Math.max(0, nowSec());
  if (on && pauseLocked(t)) return; // 最后收束渐变不可暂停
  const nextPaused = !!on;
  if (nextPaused === paused) return;
  paused = nextPaused;
  root.classList.toggle('paused', paused);
  if (pauseBtn) pauseBtn.textContent = paused ? '继续' : '暂停';
  triggerPauseFlash(paused);
  if (paused) {
    pauseAt = t;
    cancelAnimationFrame(raf);
    if (audio) try { audio.pause(); } catch { /* ignore */ }
    return;
  }
  t0 = performance.now() - pauseAt * 1000;
  if (audio) {
    try { audio.currentTime = pauseAt; audio.play().then(() => { t0 = performance.now() - audio.currentTime * 1000; }).catch(() => {}); } catch { /* ignore */ }
  }
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}
function togglePause() { setPaused(!paused); }

function paintCurtain(t) {
  if (!curtain) return;
  curtain.style.transition = 'none';
  if (t < OPEN_FADE) {
    curtain.style.background = '#000';
    curtain.style.opacity = String(1 - smoother(t / OPEN_FADE));
    return;
  }
  const u = t - (FILM_SEC - CURTAIN_SEC);
  if (u <= 0) {
    curtain.style.opacity = '0';
    curtain.style.background = '#000';
    return;
  }
  if (u < BLACK_SEC) {
    curtain.style.background = '#000';
    curtain.style.opacity = String(Math.min(1, u / BLACK_SEC));
  } else {
    const v = Math.min(1, (u - BLACK_SEC) / Math.max(0.001, CURTAIN_SEC - BLACK_SEC));
    const g = Math.round(255 * v);
    curtain.style.background = `rgb(${g},${g},${g})`;
    curtain.style.opacity = '1';
  }
}

function syncSoundButton() {
  if (!soundBtn) return;
  const show = playing && audioBlocked && !pauseLocked();
  soundBtn.hidden = !show;
}

function frame() {
  if (!playing || paused) return;
  const t = Math.max(0, nowSec());
  if (pauseBtn) pauseBtn.disabled = pauseLocked(t);
  paintCurtain(t);
  if (t >= FILM_SEC) { openSite(); return; }
  // ── 鼓点驱动：kick 包络（主脉冲）/ accent 包络（高频闪烁）/ 响度（整体光强）
  const kick = transient(KICKS, t);
  const accent = transient(ACCENTS, t, { attack: 0.02, decay: 0.12, floor: 0.3 });
  const energy = energyAt(t);
  const beatIdx = lastIndexAtOrBefore(BEATS, t);
  const beatStart = beatIdx >= 0 ? BEATS[beatIdx] : 0;
  const beatLen = beatIdx >= 0 && beatIdx + 1 < BEATS.length ? BEATS[beatIdx + 1] - beatStart : BEAT;
  const phase = Math.min(1, Math.max(0, (t - beatStart) / Math.max(0.05, beatLen)));
  const c = camAt(t);
  applyCam(c);
  root.style.setProperty('--beat-phase', phase.toFixed(3));
  root.style.setProperty('--beat-kick', kick.value.toFixed(3));
  root.style.setProperty('--beat-accent', accent.value.toFixed(3));
  root.style.setProperty('--beat-energy', energy.toFixed(3));
  if (beatIdx !== lastBeatIdx) {
    lastBeatIdx = beatIdx;
    root.dataset.beat = String(Math.max(0, beatIdx));
    root.dataset.bar = String(Math.floor(Math.max(0, beatIdx) / 4));
  }
  const sceneI = sceneIndex(t);
  if (sceneI !== lastScene) {
    lastScene = sceneI;
    onScene(sceneI);
  }
  if (beatBar) beatBar.style.transform = `scaleX(${Math.min(1, t / FILM_SEC)})`;
  // 音频被浏览器拦下（无用户手势 / 自动播放策略）时露出「开启声音」
  if (audio && !audioBlocked && audio.paused && t > 0.6 && t < FILM_SEC - CURTAIN_SEC) { audioBlocked = true; syncSoundButton(); }
  raf = requestAnimationFrame(frame);
}

function lockScroll(on) {
  document.body.style.overflow = on ? 'hidden' : '';
}

function pinTop() {
  if (location.hash) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  window.scrollTo(0, 0);
}

function finishOpen(instant) {
  root.classList.remove('gate', 'scoring', 'leaving', 'integrating', 'entering-film');
  root.classList.add('open');
  lockScroll(false);
  pinTop();
  if (beatBar) beatBar.style.transform = 'scaleX(0)';
  if (curtain) {
    curtain.style.transition = instant
      ? 'none'
      : 'opacity .52s var(--film, cubic-bezier(.16,1,.3,1))';
    curtain.style.opacity = '0';
  }
  watchReveal();
}


function stopVolumeRamp() {
  if (volumeRamp) { cancelAnimationFrame(volumeRamp); volumeRamp = 0; }
}
function rampVolume(to, ms) {
  if (!audio) return;
  stopVolumeRamp();
  const from = Number.isFinite(audio.volume) ? audio.volume : 1;
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / ms);
    try { audio.volume = from + (to - from) * smoother(p); } catch { /* iOS 音量只读 */ }
    if (p < 1) volumeRamp = requestAnimationFrame(tick); else volumeRamp = 0;
  };
  volumeRamp = requestAnimationFrame(tick);
}

function openSite(instant) {
  if (root.classList.contains('open')) return;
  // 不中断后台音频下载：即使跳过片头，下载完成后也随时能从介绍页重播（Requirement 5.1）
  playing = false;
  enteringFilm = false;
  if (enterTimer) { clearTimeout(enterTimer); enterTimer = 0; }
  paused = false;
  root.classList.remove('paused', 'entering-film');
  cancelAnimationFrame(raf);
  stopVolumeRamp();
  if (audio) try { audio.pause(); audio.volume = 1; } catch { /* ignore */ }
  syncSoundButton();
  if (instant || reduce) {
    if (curtain) { curtain.style.opacity = '0'; curtain.style.background = '#000'; }
    finishOpen(true);
    return;
  }
  if (root.classList.contains('leaving')) return;
  root.classList.add('leaving');
  if (curtain) {
    curtain.style.transition = 'none';
    curtain.style.background = '#fff';
    curtain.style.opacity = '1';
  }
  window.setTimeout(() => finishOpen(false), 60);
}

function setLoadProgress(p, text) {
  const x = Math.max(0, Math.min(1, Number(p) || 0));
  if (loadBar) loadBar.style.transform = `scaleX(${x})`;
  if (loadBox) {
    loadBox.setAttribute('aria-valuenow', String(Math.round(x * 100)));
    loadBox.classList.toggle('ready', x >= 1);
  }
  if (loadLabel) loadLabel.textContent = text || (x >= 1 ? '影片已就绪' : `正在加载影片 ${Math.round(x * 100)}%`);
}

function setExploreReady(on) {
  if (explore) explore.classList.toggle('waiting', !on);
  if (exploreCta) {
    exploreCta.disabled = !on;
    // 未就绪时用悬浮提示说明原因（禁用按钮本身不接收点击，提示挂在父级 .explore 上）
    const tip = on ? '' : '介绍片制作中，加载完成后可播放';
    exploreCta.title = tip;
    if (explore) explore.title = tip;
    exploreCta.setAttribute('aria-description', tip);
  }
  document.querySelectorAll('[data-play-film]').forEach((btn) => {
    btn.disabled = !on;
  });
}

function markAudioReady(label) {
  audioReady = true;
  setExploreReady(true);
  setLoadProgress(1, label || '影片已就绪');
  // 下载进度条结束后淡出消失（Requirement 5.2）
  if (loadBox) {
    window.setTimeout(() => {
      loadBox.classList.add('gone');
      loadBox.setAttribute('aria-hidden', 'true');
    }, 760);
  }
}

async function bindAudioBlob(blob) {
  if (!audio || !blob) return;
  // 片子已经在放（用户按 Enter 抢先开片，音频正以流式播放）：不要换源打断它
  if (playing || enteringFilm) return;
  if (audioBlobUrl) URL.revokeObjectURL(audioBlobUrl);
  audioBlobUrl = URL.createObjectURL(blob);
  audio.src = audioBlobUrl;
  audio.preload = 'auto';
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => { if (settled) return; settled = true; resolve(); };
    audio.addEventListener('canplaythrough', finish, { once: true });
    audio.addEventListener('error', finish, { once: true });
    window.setTimeout(finish, 4000);
    try { audio.load(); } catch { finish(); }
  });
}

async function prefetchAudio() {
  if (!audio) { markAudioReady(); return; }
  if (audioReady && audioBlobUrl) { markAudioReady(); return; }
  setExploreReady(false);
  setLoadProgress(0.02, '正在加载影片');
  loadAbort = new AbortController();
  const src = audio.getAttribute('src') || 'assets/audio/dubhe-home.mp3';
  try {
    // 统一交给 SW 的哈希缓存；不再绕过版本校验读取旧音频缓存。
    const res = await fetch(src, { signal: loadAbort.signal, cache: 'force-cache' });
    if (!res.ok || !res.body) throw new Error(String(res.status || 'no body'));
    const total = Number(res.headers.get('Content-Length') || 0);
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      setLoadProgress(total ? received / total : Math.min(0.95, received / 1600000));
    }
    const mime = res.headers.get('Content-Type') || 'audio/mpeg';
    const blob = new Blob(chunks, { type: mime });
    await bindAudioBlob(blob);
    markAudioReady();
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    try { audio.preload = 'auto'; audio.load(); } catch { /* ignore */ }
    markAudioReady('影片未就绪，开片时尝试播放');
  }
}

// 必须在用户手势的同步调用栈里起播：Safari / iOS 不允许「先静音播放、过会儿再取消静音」出声，
// Chrome 也会拒绝手势之外的 play()。旧版在 560ms 过场之后才取消静音，这就是「介绍片无声」的根因。
function primeAudio() {
  if (!audio) return;
  audioBlocked = false;
  try {
    audio.muted = false;
    audio.volume = 0;
    audio.currentTime = 0;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.then(() => { audioBlocked = false; syncSoundButton(); })
        .catch(() => { audioBlocked = true; syncSoundButton(); });
    }
    rampVolume(1, GATE_ENTER_MS + 320);
  } catch {
    audioBlocked = true;
    syncSoundButton();
  }
}

// 「开启声音」兜底：在手势里重新起播并对齐到当前片时
function unblockAudio() {
  if (!audio || !playing) return;
  const t = Math.max(0, (performance.now() - t0) / 1000);
  try {
    audio.muted = false;
    audio.volume = 1;
    audio.currentTime = Math.min(FILM_SEC - 0.05, t);
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => { audioBlocked = false; t0 = performance.now() - audio.currentTime * 1000; syncSoundButton(); }).catch(() => {});
    }
  } catch { /* ignore */ }
}

function beginFilmTransition() {
  if (playing || enteringFilm || root.classList.contains('scoring')) return;
  if (reduce || !curtain) {
    startFilm();
    return;
  }
  enteringFilm = true;
  root.classList.add('entering-film');
  lockScroll(true);
  curtain.style.transition = 'none';
  curtain.style.background = '#08080a';
  curtain.style.opacity = '0';
  void curtain.offsetWidth;
  curtain.style.transition = `opacity ${GATE_ENTER_MS}ms var(--film, cubic-bezier(.16,1,.3,1))`;
  curtain.style.opacity = '1';
  if (enterTimer) clearTimeout(enterTimer);
  enterTimer = window.setTimeout(() => {
    enterTimer = 0;
    enteringFilm = false;
    startFilm();
  }, GATE_ENTER_MS);
}

function requestFilm() {
  if (playing || enteringFilm || root.classList.contains('scoring')) return;
  // 不再等待下载完成再开片：没就绪就直接流式播放原始 src（仍在手势栈内，不会被自动播放策略拦下）
  primeAudio();
  beginFilmTransition();
}

async function startFilm() {
  enteringFilm = false;
  if (enterTimer) { clearTimeout(enterTimer); enterTimer = 0; }
  lastScene = -1;
  lastBeatIdx = -1;
  lastTitle = '';
  paused = false;
  pauseAt = 0;
  root.classList.remove('paused', 'entering-film');
  if (pauseBtn) { pauseBtn.disabled = false; pauseBtn.textContent = '暂停'; }
  if (pauseFlash) pauseFlash.classList.remove('flash', 'mode-pause', 'mode-play');
  slam('');
  if (curtain) {
    curtain.style.transition = 'none';
    curtain.style.background = '#08080a';
    curtain.style.opacity = '1';
  }
  root.classList.remove('gate', 'open', 'integrating');
  root.classList.add('scoring');
  lockScroll(true);
  applyCam(camAt(0));
  playing = true;
  t0 = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
  if (!audio) return;
  try {
    // 过场期间音频已在手势里起播并淡入；这里只把片时归零对齐，不再二次 play()
    audio.muted = false;
    audio.currentTime = 0;
    if (audio.paused) {
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => { audioBlocked = true; syncSoundButton(); });
    }
    rampVolume(1, 280);
    t0 = performance.now() - audio.currentTime * 1000;
  } catch {
    /* 无声也把片子演完，绝不跳进展览页 */
  }
  syncSoundButton();
}

function skipFilm() {
  if (enterTimer) { clearTimeout(enterTimer); enterTimer = 0; }
  enteringFilm = false;
  stopVolumeRamp();
  if (audio) { audio.pause(); audio.currentTime = 0; audio.muted = false; audio.volume = 1; }
  playing = false;
  paused = false;
  root.classList.remove('paused', 'entering-film');
  if (pauseFlash) pauseFlash.classList.remove('flash', 'mode-pause', 'mode-play');
  syncSoundButton();
  cancelAnimationFrame(raf);
  if (reduce || !curtain) { openSite(true); return; }
  const start = performance.now();
  const dur = 680;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    curtain.style.transition = 'none';
    if (p < 0.45) {
      curtain.style.background = '#08080a';
      curtain.style.opacity = String(p / 0.45);
    } else {
      const v = (p - 0.45) / 0.55;
      const g = Math.round(255 * v);
      curtain.style.background = `rgb(${g},${g},${g})`;
      curtain.style.opacity = '1';
    }
    if (p < 1) requestAnimationFrame(tick);
    else openSite();
  };
  requestAnimationFrame(tick);
}

function syncThemeBtn() {
  if (!themeBtn) return;
  const dark = root.dataset.theme === 'dark';
  // 日月图标：深色时显示太阳（点击转浅色），浅色时显示月亮（点击转深色）
  const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 19.8V22M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2 12h2.2M19.8 12H22M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"/>';
  const moon = '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>';
  themeBtn.innerHTML = '<svg class="home-theme-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (dark ? sun : moon) + '</svg><span>' + (dark ? '浅色' : '深色') + '</span>';
  themeBtn.setAttribute('aria-label', dark ? '切换到浅色主题' : '切换到深色主题');
  themeBtn.title = dark ? '切换到浅色主题' : '切换到深色主题';
}
function flipTheme() {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  writeThemePreference(root.dataset.theme);
  syncThemeColorMeta(root.dataset.theme);
  syncThemeBtn();
}
syncThemeBtn();
window.addEventListener('storage', (event) => {
  if (event.key !== THEME_STORAGE_KEY && event.key !== LEGACY_HOME_THEME_KEY) return;
  root.dataset.theme = readThemePreference(event.newValue || root.dataset.theme);
  syncThemeColorMeta(root.dataset.theme);
  syncThemeBtn();
});

function prepareReveal() {
  const site = document.querySelector('.site');
  if (!site) return;
  const sels = ['.hero > div', '.stat', '.section h2', '.section .sub', '.card', '.think-table', '.steps li', '.panel-preview', '.chip', '.faq details', '.honesty li', '.cta-block h2', '.cta-block p', '.cta-block .cta', 'footer'];
  let i = 0;
  for (const sel of sels) {
    site.querySelectorAll(sel).forEach((el) => {
      if (el.classList.contains('reveal') || el.classList.contains('hero-run') || el.closest('.hero')) return; // 首屏文案 / 运行卡自带 hero-rise 入场，不走滚动显隐（V1.8.1：重排移动端首屏后 .hero-copy 不再被打入 opacity:0）
      el.classList.add('reveal');
      // 三个 Q&A 卡片使用统一零延迟，保证滚入与点击展开手感完全一致
      el.style.setProperty('--delay', sel === '.faq details' ? '0ms' : `${(i % 4) * 70}ms`);
      i += 1;
    });
  }
}

let revealObserver=null,revealQueued=false;
function watchReveal() {
  const nodes=[...document.querySelectorAll('.site .reveal:not(.in)')];if(!nodes.length)return;
  const reveal=n=>{n.classList.add('in');n.style.removeProperty('--delay');revealObserver?.unobserve(n);};
  if(reduce){nodes.forEach(reveal);return;}
  const visible=()=>{revealQueued=false;for(const n of document.querySelectorAll('.site .reveal:not(.in)')){const r=n.getBoundingClientRect();if(r.width&&r.height&&r.top<innerHeight&&r.bottom>0)reveal(n);}};
  if(typeof IntersectionObserver==='function'){
    if(!revealObserver)revealObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting)reveal(e.target);},{threshold:0.01,rootMargin:'0px'});
    nodes.forEach(n=>revealObserver.observe(n));
  }
  visible();
  if(!window.__dubheRevealBound){window.__dubheRevealBound=true;const queue=()=>{if(!revealQueued){revealQueued=true;requestAnimationFrame(visible);}};addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);addEventListener('pageshow',queue);document.addEventListener('visibilitychange',queue);}
}

function bindFaqAccordion() { installSmoothDetails(document, '.faq details'); }

/* ── 功能枝（item 10） ──────────────────────────────────────────────
   SVG 里每个 .branch-group 是一条枝；列表与能力卡共用 data-branch。
   悬停/聚焦更新下方提示行；点击滚动到对应能力卡并短暂高亮。 */
const BRANCH_NOTES = {
  build: '浏览器内执行 JS / Pyodide / C++，改动按路径局部替换',
  files: '读写、追加、替换、差分与应用补丁，工作区整包下载',
  verify: '本地伴侣下用真实 Chromium 点击、输入、重载、截图',
  read: '识图、分析视频与 PDF，CSV 转 SVG 图表',
  share: '多选消息导出长图或离线 HTML',
  control: '中英文界面、语音输入、后台完成通知',
};
function mountFeatureTree() {
  const section = document.querySelector('.tree-section');
  if (!section) return;
  const caption = section.querySelector('#tree-caption');
  const baseCaption = caption ? caption.textContent : '';
  const groups = [...section.querySelectorAll('.tree-map .branch-group')];
  const items = [...section.querySelectorAll('.tree-item')];
  const flash = (branch) => {
    const card = document.querySelector(`#capabilities .card[data-branch="${branch}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.remove('is-flash');
    void card.offsetWidth;
    card.classList.add('is-flash');
    setTimeout(() => card.classList.remove('is-flash'), 1400);
  };
  const announce = (branch) => {
    if (!caption) return;
    caption.textContent = branch && BRANCH_NOTES[branch] ? BRANCH_NOTES[branch] : baseCaption;
  };
  for (const g of groups) {
    const branch = g.dataset.branch;
    g.addEventListener('mouseenter', () => announce(branch));
    g.addEventListener('focus', () => announce(branch));
    g.addEventListener('mouseleave', () => announce(''));
    g.addEventListener('blur', () => announce(''));
    g.addEventListener('click', () => { g.classList.add('is-hit'); flash(branch); });
    g.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault(); flash(branch);
    });
  }
  for (const item of items) {
    const branch = item.dataset.branch;
    item.addEventListener('click', () => flash(branch));
    item.addEventListener('mouseenter', () => announce(branch));
    item.addEventListener('focus', () => announce(branch));
  }
  // 进视口再画枝（避免首屏之外提前播完）
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { section.classList.add('in-view'); io.disconnect(); }
    }, { threshold: 0.22 });
    io.observe(section);
  } else section.classList.add('in-view');
}

/* ── 打字机（item 13） ──────────────────────────────────────────────
   任何带 data-type 的元素在进入视口时逐字写入（保留 <br> 与子标签结构），
   文案在写入前先取原文，因此不会和翻译互相打架。 */
function mountTypewriter() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const targets = [...document.querySelectorAll('[data-type]')];
  if (!targets.length) return;
  const typeOne = (node) => {
    if (node.dataset.typed) return;
    node.dataset.typed = '1';
    // 只打纯文本行；含子元素（<br>、<em>）时按行分段后重新拼
    const html = node.innerHTML;
    if (reduce) return;
    const lines = html.split(/<br\s*\/?>/i);
    const plain = lines.every((l) => !/[<>]/.test(l));
    node.classList.add('is-typing');
    if (!plain) { node.classList.remove('is-typing'); return; }
    node.textContent = '';
    let li = 0, ci = 0;
    const step = () => {
      const chars = Array.from(lines[li]);
      if (ci < chars.length) {
        node.textContent = lines.slice(0, li).join('\n') + chars.slice(0, ++ci).join('');
        setTimeout(step, 26 + (ci % 3) * 9);
        return;
      }
      if (li + 1 < lines.length) { li += 1; ci = 0; setTimeout(step, 140); return; }
      node.innerHTML = html;
      node.classList.remove('is-typing');
    };
    setTimeout(step, 120);
  };
  if (typeof IntersectionObserver !== 'function') { targets.forEach(typeOne); return; }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { typeOne(entry.target); io.unobserve(entry.target); }
  }, { threshold: 0.6 });
  targets.forEach((t) => io.observe(t));
}

if (themeBtn) {
  themeBtn.addEventListener('click', () => flipTheme());
}
window.addEventListener('scroll', () => {
  if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
}, { passive: true });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const initialView = new URLSearchParams(location.search).get('view') || (location.hash === '#nav' ? 'nav' : '');
if (initialView && history.replaceState) {
  history.replaceState(null, '', location.pathname);
}
pinTop();
prepareReveal();
bindFaqAccordion();
mountFeatureTree();
mountTypewriter();

const navBrand = document.querySelector('.nav .brand');
if (navBrand) {
  navBrand.addEventListener('click', (e) => {
    e.preventDefault();
    // The retired gate must never hide the navigation page.
    openSite(true);
    pinTop();
  });
}

document.querySelectorAll('[data-play-film]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    requestFilm();
  });
});

registerOfflineCache();

/* 片尾由时钟收束（最后 5 秒黑→白），不在 audio.ended 时硬切 */
exploreCta && exploreCta.addEventListener('click', requestFilm);
pauseBtn && pauseBtn.addEventListener('click', togglePause);
stage && stage.addEventListener('click', (e) => {
  if (e.target && e.target.closest && e.target.closest('#film-skip, #film-pause, #film-sound')) return;
  if (!playing || pauseLocked()) return;
  togglePause();
});
skip && skip.addEventListener('click', skipFilm);
soundBtn && soundBtn.addEventListener('click', (e) => { e.stopPropagation(); unblockAudio(); });
// 切到后台自动暂停，回来不抢播放（手势之外 play() 会被拦）
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !paused && !pauseLocked()) setPaused(true); });
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (root.classList.contains('scoring') && !root.classList.contains('leaving')) {
    if (e.key === 'Escape') {
      e.preventDefault();
      skipFilm();
    } else if (e.key === ' ' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      togglePause();
    }
  }
});

// 直接进入导航页；介绍片仅手动播放，旧门页入口已移除。
void initialView;
// HTML 初始类名已是 open，openSite 会直接返回，因此这里直接完成打开流程（含 watchReveal，否则首屏内容保持隐藏）
finishOpen(true);
prefetchAudio();

// 第 25 条：首屏跟随鼠标的紫色光晕已撤掉，pointermove 监听一并移除（减少动态效果判断仍在别处使用）
void reduce;
