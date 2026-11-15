// 视频打码（2026-11 二批）
//
// 思路：**关键帧用检测结果锚定，中间帧用追踪推算**。
//   · 审核阶段每段视频均匀抽 5 帧跑 NudeNet，得到关键帧的部位框；
//   · 打码阶段把视频完整播一遍，逐帧把画面画到 canvas 上：
//       - 播到关键帧时间点 → 直接用检测框（检测是权威），并把它作为追踪的新参考；
//       - 其余帧 → 用上一帧的框做「块匹配光流」（灰度 SAD，小窗口搜索），把框平移过去；
//         匹配质量太差（遮挡/切镜）就退回「两个锚框的并集」，宁可多盖不漏盖。
//     框位置随播放推进，误差不会累积——每到一个关键帧就被检测结果校正一次。
//   · 打码用的马赛克格子由**整段视频的画面尺寸**决定，和框大小无关（与图片同一条规则）。
//   · 精度门槛：只有**峰值置信度**超过 VIDEO_REDACT_PEAK_SCORE 的视频才打码放行；
//     峰值不够的仍按原逻辑拦截，不做「半信半疑地放行」。
//
// 编码：canvas.captureStream() + MediaRecorder（Chrome 下走硬件编码器），音轨从
// video.captureStream() 取来混进同一条流，输出体积用 videoBitsPerSecond 控制。
//
// GPU：像素化走 canvas 合成（浏览器层面已是 GPU 合成），追踪是纯 CPU 的整数运算
// （小尺寸灰度帧，成本可控）。检测模型的 WebGPU 选择见 js/moderation.js 的
// resolveExecutionProviders()。
import { mosaicCanvas, mosaicBlockSize, REDACT_PAD, partKeys, partLabel, redactionNotice } from './media-redaction.js';
import { uiText as text } from './locale.js';

export const VIDEO_REDACT_PEAK_SCORE = 0.55;   // 峰值置信度门槛：低于它不打码（仍拦截）
export const VIDEO_REDACT_MAX_SEC = 45;        // 超过这个时长不实时重编码（直接拦，提示先转码/裁剪）
export const VIDEO_REDACT_BITRATE = 4_000_000;
export const TRACK_MAX_SIDE = 200;             // 追踪用的灰度帧最长边（越小越快，够定位即可）
export const TRACK_SEARCH_RATIO = 0.06;        // 搜索半径 = 画面短边的 6%
export const TRACK_MAX_SAD = 38;               // 平均绝对差超过它 → 认为跟丢了，退回并集

/** 审核抽帧的时间点：与 ui-attachments 的均匀抽帧保持同一公式。 */
export function videoFrameTimes(count, durationSec) {
  const n = Math.max(1, Math.round(Number(count) || 0));
  const d = Number(durationSec) || 0;
  return Array.from({ length: n }, (_, i) => (d ? ((i + 0.5) / n) * d : 0));
}

/** 一组关键帧的峰值置信度（决定「这段视频要不要打码」）。 */
export function peakConfidence(frames = []) {
  return (frames || []).reduce((m, f) => Math.max(m, Number(f && f.score) || 0), 0);
}

/** 峰值过线且每帧都有框才允许打码放行；其余情况让上层继续拦截。 */
export function canRedactVideo(frames = [], { peak = VIDEO_REDACT_PEAK_SCORE } = {}) {
  const list = (frames || []).filter((f) => Array.isArray(f.boxes) && f.boxes.length);
  if (!list.length) return { ok: false, why: 'no-boxes' };
  if (peakConfidence(frames) < peak) return { ok: false, why: 'peak-below-threshold' };
  if (list.length !== (frames || []).length) return { ok: false, why: 'some-frames-unboxed' };
  return { ok: true, peak: peakConfidence(frames) };
}

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/** 两个归一化框的并集（跟丢时的保守退路）。 */
export function unionBoxes(a, b) {
  if (!a) return b; if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return {
    x, y,
    w: Math.min(1 - x, Math.max(a.x + a.w, b.x + b.w) - x),
    h: Math.min(1 - y, Math.max(a.y + a.h, b.y + b.h) - y),
    parts: [...new Set([...(a.parts || []), ...(b.parts || [])])],
    score: Math.max(a.score || 0, b.score || 0),
  };
}

/** 平移框（dx/dy 为归一化位移），并夹在画面内。 */
export function shiftBox(box, dx, dy) {
  const x = clamp01(box.x + dx), y = clamp01(box.y + dy);
  return { ...box, x, y, w: Math.min(box.w, 1 - x), h: Math.min(box.h, 1 - y) };
}

/** 灰度帧：把画面缩到 TRACK_MAX_SIDE 内，取 R/G/B 均值。 */
export function grayFromSource(source, { w, h, maxSide = TRACK_MAX_SIDE, doc = globalThis.document } = {}) {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const gw = Math.max(8, Math.round(w * scale)), gh = Math.max(8, Math.round(h * scale));
  const c = doc.createElement('canvas');
  c.width = gw; c.height = gh;
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(source, 0, 0, gw, gh);
  const d = cx.getImageData(0, 0, gw, gh).data;
  const gray = new Uint8ClampedArray(gw * gh);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return { gray, w: gw, h: gh };
}

/**
 * 块匹配追踪：在 prev 帧的框里取一块「模板」，在 next 帧里搜 ±radius 像素，
 * 返回使平均绝对差最小的位移（像素，已换回归一化）。匹配太差时返回 ok:false。
 */
export function trackTranslation(prev, next, box, { radius = 0, maxSad = TRACK_MAX_SAD } = {}) {
  const gw = prev.w, gh = prev.h;
  if (!gw || !gh || next.w !== gw || next.h !== gh) return { ok: false, dx: 0, dy: 0, sad: 99 };
  const bx = Math.round(box.x * gw), by = Math.round(box.y * gh);
  const bw = Math.max(4, Math.round(box.w * gw)), bh = Math.max(4, Math.round(box.h * gh));
  // 模板只取框的中心区域：边缘常被背景吃掉，也会拖慢搜索
  const tw = Math.max(4, Math.min(bw, Math.round(bw * 0.7))), th = Math.max(4, Math.min(bh, Math.round(bh * 0.7)));
  const tx = Math.min(gw - tw - 1, bx + Math.round((bw - tw) / 2));
  const ty = Math.min(gh - th - 1, by + Math.round((bh - th) / 2));
  if (tx < 0 || ty < 0) return { ok: false, dx: 0, dy: 0, sad: 99 };
  const r = Math.max(2, Math.round(radius || Math.max(6, Math.min(gw, gh) * TRACK_SEARCH_RATIO)));
  let best = Infinity, bestX = 0, bestY = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const sx = tx + dx, sy = ty + dy;
      if (sx < 0 || sy < 0 || sx + tw > gw || sy + th > gh) continue;
      let sum = 0;
      for (let y = 0; y < th; y++) {
        const p0 = (ty + y) * gw + tx, p1 = (sy + y) * gw + sx;
        for (let x = 0; x < tw; x++) sum += Math.abs(prev.gray[p0 + x] - next.gray[p1 + x]);
      }
      const sad = sum / (tw * th);
      if (sad < best) { best = sad; bestX = dx; bestY = dy; }
    }
  }
  if (!Number.isFinite(best) || best > maxSad) return { ok: false, dx: 0, dy: 0, sad: best };
  return { ok: true, dx: bestX / gw, dy: bestY / gh, sad: best };
}

function pickMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch { /* noop */ }
  }
  return '';
}

function blobToDataUrl(blob, doc = globalThis.document) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('视频输出读取失败'));
    r.readAsDataURL(blob);
  });
}

/**
 * 对一段视频实时打码重编码。
 * frames: [{ time, boxes, score }]（审核给的关键帧锚点，time 单位秒）
 * 返回 { dataUrl, mime, durationSec, poster, tracked, lostFrames, ms }
 */
export async function redactVideoElement(video, frames = [], {
  doc = globalThis.document, onProgress = () => {}, maxSec = VIDEO_REDACT_MAX_SEC,
  signal, fps = 30,
} = {}) {
  const duration = Number(video.duration) || 0;
  if (!duration) throw new Error('视频时长未知，无法重编码');
  if (duration > maxSec) throw new Error(`视频超过 ${maxSec} 秒，需先裁剪再打码`);
  const mime = pickMime();
  if (!mime) throw new Error('当前浏览器不支持视频重编码（MediaRecorder）');
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) throw new Error('视频没有画面轨');

  const canvas = doc.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const anchors = (frames || [])
    .map((f) => ({ time: Number(f.time) || 0, boxes: (f.boxes || []).map((b) => ({ ...b })), score: Number(f.score) || 0 }))
    .sort((a, b) => a.time - b.time);
  const stream = canvas.captureStream(fps);
  let audioTracks = [];
  try {
    const vs = typeof video.captureStream === 'function' ? video.captureStream() : null;
    audioTracks = vs ? vs.getAudioTracks() : [];
    for (const t of audioTracks) stream.addTrack(t);
  } catch { /* 没有音轨也能继续，只是输出无声 */ }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_REDACT_BITRATE });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

  const nearestAnchor = (t) => {
    let best = null, bestD = Infinity;
    for (const a of anchors) { const d = Math.abs(a.time - t); if (d < bestD) { bestD = d; best = a; } }
    return { anchor: best, dist: bestD };
  };

  let prevGray = null;
  let current = null;              // 当前帧实际使用的框
  let anchorIdx = -1;
  let tracked = 0, lostFrames = 0, retried = 0;
  const t0 = performance.now();
  const wasMuted = video.muted;
  video.muted = true;
  try { video.currentTime = 0; } catch { /* noop */ }

  const stopped = new Promise((resolve) => { rec.onstop = resolve; });
  await new Promise((resolve, reject) => {
    const onReady = () => { video.removeEventListener('seeked', onReady); resolve(); };
    video.addEventListener('seeked', onReady, { once: true });
    try { video.currentTime = 0; } catch { resolve(); }
    setTimeout(resolve, 1200);
  });
  rec.start(250);

  await new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => { if (done) return; done = true; video.removeEventListener('ended', onEnded); try { video.pause(); } catch { /* noop */ } err ? reject(err) : resolve(); };
    const onEnded = () => finish();
    video.addEventListener('ended', onEnded, { once: true });
    video.onerror = () => finish(new Error('视频解码失败'));
    const step = () => {
      if (done) return;
      if (signal && signal.aborted) { finish(new Error('aborted')); return; }
      const t = Number(video.currentTime) || 0;
      // 1) 到关键帧附近 → 用检测框锚定
      const { anchor, dist } = nearestAnchor(t);
      const snapWindow = duration / Math.max(8, (anchors.length || 1) * 8);
      if (anchor && dist <= Math.min(0.12, snapWindow)) {
        current = anchor.boxes.map((b) => ({ ...b }));
        anchorIdx = anchors.indexOf(anchor);
        prevGray = null; // 锚定后重新起跟踪，避免旧参考把框带偏
      }
      // 2) 其余帧 → 用上一帧做块匹配光流推移
      let gray = null;
      try { gray = grayFromSource(video, { w, h, doc }); } catch { gray = null; }
      if (gray) {
        if (prevGray && current && current.length) {
          const baseR = Math.max(6, Math.min(prevGray.w, prevGray.h) * TRACK_SEARCH_RATIO);
          const moved = current.map((b) => {
            let tr = trackTranslation(prevGray, gray, b);
            // 第一次跟丢：多半是这一帧动得快、单位位移超出 6% 搜索窗。放大到 2.5 倍半径、
            // 门槛放宽 40% 再找一次——比直接退成并集更准，也不会漏掉真正跟丢的帧（还找不准才兜底）。
            if (!tr.ok) {
              const wide = trackTranslation(prevGray, gray, b, { radius: Math.round(baseR * 2.5), maxSad: TRACK_MAX_SAD * 1.4 });
              if (wide.ok) { retried += 1; tr = wide; }
            }
            if (tr.ok) { tracked += 1; return shiftBox(b, tr.dx, tr.dy); }
            lostFrames += 1;
            const other = anchors[anchorIdx + 1];
            return other ? unionBoxes(b, other.boxes[0] || b) : b;
          });
          current = moved;
        } else if (!current || !current.length) {
          const prevA = [...anchors].reverse().find((a) => a.time <= t) || anchors[0];
          current = prevA ? prevA.boxes.map((b) => ({ ...b })) : [];
        }
        prevGray = gray;
      }
      // 3) 画帧 + 打码
      ctx.drawImage(video, 0, 0, w, h);
      if (current && current.length) mosaicCanvas(ctx, canvas, current, { doc, w, h, pad: REDACT_PAD });
      if (duration) onProgress(Math.min(1, t / duration));
      requestAnimationFrame(step);
    };
    const go = () => requestAnimationFrame(step);
    video.play().then(go).catch(() => finish(new Error('无法播放视频（浏览器拒绝自动播放）')));
    setTimeout(() => { if (!done) finish(new Error('视频打码超时')); }, (duration + 20) * 1000);
  });

  try { rec.stop(); } catch { /* noop */ }
  await stopped;
  for (const t of audioTracks) { try { t.stop(); } catch { /* noop */ } }
  video.muted = wasMuted;
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  if (!blob.size) throw new Error('视频重编码没有产出');
  const dataUrl = await blobToDataUrl(blob, doc);
  // 海报：第 0 秒同一套打码（列表里的缩略图也不能露）
  let poster = '';
  try {
    const pc = doc.createElement('canvas');
    const pr = Math.min(1, 640 / Math.max(w, h));
    pc.width = Math.max(1, Math.round(w * pr)); pc.height = Math.max(1, Math.round(h * pr));
    const pctx = pc.getContext('2d');
    pctx.drawImage(video, 0, 0, pc.width, pc.height);
    const first = anchors[0];
    if (first && first.boxes.length) mosaicCanvas(pctx, pc, first.boxes, { doc, w: pc.width, h: pc.height, pad: REDACT_PAD });
    poster = pc.toDataURL('image/jpeg', 0.78);
  } catch { /* 海报失败不影响视频本体 */ }
  return { dataUrl, mime, durationSec: duration, poster, tracked, lostFrames, retried, ms: Math.round(performance.now() - t0), block: mosaicBlockSize(w, h) };
}

/** dataUrl / Blob → Blob。不用 fetch：页面 CSP 的 connect-src 不含 blob:/data:。 */
export function toBlob(source) {
  if (source instanceof Blob) return source;
  const text = String(source || '');
  const comma = text.indexOf(',');
  if (!/^data:/.test(text) || comma < 0) throw new Error('不是可用的视频数据');
  const meta = text.slice(5, comma);
  const mime = meta.split(';')[0] || 'video/webm';
  if (!/;base64/i.test(meta)) return new Blob([decodeURIComponent(text.slice(comma + 1))], { type: mime });
  const bin = atob(text.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** dataUrl / Blob → 可播放的 <video>（调用方负责 revoke）。 */
export async function loadVideo(source, { doc = globalThis.document, timeoutMs = 15000 } = {}) {
  const v = doc.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
  const url = URL.createObjectURL(toBlob(source));
  v.src = url;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('视频加载超时')), timeoutMs);
    v.onloadeddata = () => { clearTimeout(timer); resolve(); };
    v.onerror = () => { clearTimeout(timer); reject(new Error('浏览器无法解码该视频')); };
  });
  return { video: v, revoke: () => { try { URL.revokeObjectURL(url); } catch { /* noop */ } } };
}

/**
 * 把一条视频打码 redaction 应用到附件上（原地改写 dataUrl / poster / frames）。
 * redaction: { name, videoName, fromVideo: true, frames: [{ index, time, boxes, score }], peak }
 */
export async function applyVideoRedaction(att, redaction, { doc = globalThis.document, onProgress } = {}) {
  const frames = (redaction.frames || []).map((f) => ({ time: Number(f.time) || videoFrameTimes(5, att.durationSec)[f.index || 0] || 0, boxes: f.boxes || [], score: f.score || 0 }));
  const { video, revoke } = await loadVideo(att.dataUrl, { doc });
  try {
    const out = await redactVideoElement(video, frames, { doc, onProgress });
    att.dataUrl = out.dataUrl;
    att.mime = out.mime;
    if (out.poster) att.poster = out.poster;
    att.redacted = {
      count: frames.reduce((n, f) => n + (f.boxes || []).length, 0),
      parts: partKeys(frames.flatMap((f) => f.boxes || [])),
      video: true,
      peak: peakConfidence(frames),
      tracked: out.tracked,
      lostFrames: out.lostFrames,
    };
    return { ...out, parts: att.redacted.parts, names: [att.name || ''] };
  } finally { revoke(); }
}

export function videoRedactionNotice({ count = 0, parts = [] } = {}) {
  if (!count) return '';
  const list = (parts || []).map(partLabel).join(text('、', ', '));
  const where = list ? text(`（${list}）`, ` (${list})`) : '';
  return text(
    `视频已逐帧打码${where}（关键帧检测 + 中间帧追踪），照常上传`,
    `Video frame-by-frame censored${where} (keyframe detection + in-between tracking); uploaded as usual`,
  );
}
