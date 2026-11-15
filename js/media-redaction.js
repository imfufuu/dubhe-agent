// 敏感媒体自动打码（2026-11）
//
// 背景：本地 NudeNet 320n 除了给整图打分，还会给出部位框。审核达到阈值时，
// 过去只有「拦截」一条路——用户辛苦挑的图被整段丢掉。现在的做法是：
//   审核开启 + 综合分过线 + 框住的是敏感部位 → 给这些区域打码，媒体照常上传，
//   并在消息里说明「打了哪里、几处」。没框住的命中（例如只靠 NSFWJS 分数、
//   或视频本体）仍然拦截，绝不假装已经处理过。
//
// 这里只做纯逻辑 + canvas 像素化：不联网、不调模型，坐标一律归一化（0–1），
// 因此不受审核时降采样倍率的影响。
import { uiText as text } from './locale.js';

/** NudeNet 类别 → 部位键。遮挡类也收（只有高分才打码，见 REDACT_COVERED_MIN_SCORE）。 */
export const SENSITIVE_PARTS = {
  FEMALE_GENITALIA_EXPOSED: 'vulva',
  FEMALE_GENITALIA_COVERED: 'vulva',
  MALE_GENITALIA_EXPOSED: 'penis',
  MALE_GENITALIA_COVERED: 'penis',
  ANUS_EXPOSED: 'anus',
  ANUS_COVERED: 'anus',
  FEMALE_BREAST_EXPOSED: 'breast',
  FEMALE_BREAST_COVERED: 'breast',
  MALE_BREAST_EXPOSED: 'breast',
  BUTTOCKS_EXPOSED: 'buttocks',
  BUTTOCKS_COVERED: 'buttocks',
};

/** 部位显示名（界面提示用）。 */
export const PART_LABELS = {
  vulva: ['女阴', 'vulva'],
  penis: ['阴茎', 'penis'],
  anus: ['肛门', 'anus'],
  breast: ['胸部', 'breasts'],
  buttocks: ['臀部', 'buttocks'],
};

export const REDACT_MIN_SCORE = 0.32;          // 暴露类：与 NUDENET_BLOCK 同一门槛
export const REDACT_COVERED_MIN_SCORE = 0.55;  // 遮挡类：分数更高才打码，避免误伤普通照片
export const REDACT_PAD = 0.08;                // 框外扩 8%（按长边归一），盖住边缘
export const REDACT_MAX_BOXES = 6;             // 一张图最多打 6 块，避免满屏马赛克

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/**
 * 把 NudeNet detections 转成归一化打码框（可合并重叠）。
 * detections 的 box 是 [x, y, w, h]，单位与该尺寸下的图一致（原始像素即可）。
 */
export function planRedactions(detections = [], { width = 0, height = 0 } = {}) {
  const W = Number(width) || 0, H = Number(height) || 0;
  if (!W || !H) return [];
  const boxes = [];
  for (const d of detections || []) {
    const part = SENSITIVE_PARTS[String(d && d.class || '').toUpperCase()];
    if (!part) continue;
    const covered = /_COVERED$/.test(String(d.class));
    const need = covered ? REDACT_COVERED_MIN_SCORE : REDACT_MIN_SCORE;
    const score = Number(d.score) || 0;
    if (score < need) continue;
    const [x = 0, y = 0, w = 0, h = 0] = Array.isArray(d.box) ? d.box : [];
    if (!(w > 0 && h > 0)) continue;
    boxes.push({
      x: clamp01(x / W), y: clamp01(y / H),
      w: clamp01(w / W), h: clamp01(h / H),
      parts: [part], score,
    });
  }
  return mergeRedactionBoxes(boxes).slice(0, REDACT_MAX_BOXES);
}

const padBox = (b) => {
  const px = REDACT_PAD * b.w, py = REDACT_PAD * b.h;
  const x = Math.max(0, b.x - px), y = Math.max(0, b.y - py);
  return { x, y, w: Math.min(1 - x, b.w + px * 2), h: Math.min(1 - y, b.h + py * 2), parts: b.parts || [], score: b.score || 0 };
};

const touches = (a, b) => {
  const ax2 = a.x + a.w, ay2 = a.y + a.h, bx2 = b.x + b.w, by2 = b.y + b.h;
  return Math.max(a.x, b.x) <= Math.min(ax2, bx2) && Math.max(a.y, b.y) <= Math.min(ay2, by2);
};

/** 相交或相邻的框合并成一块（相邻判定已经包含外扩，避免两块马赛克之间留一条清晰缝隙）。 */
export function mergeRedactionBoxes(boxes = []) {
  const list = (boxes || []).map(padBox).filter((b) => b.w > 0 && b.h > 0);
  const out = [];
  for (const box of list) {
    let merged = { ...box, parts: [...(box.parts || [])] };
    for (let i = out.length - 1; i >= 0; i--) {
      if (!touches(out[i], merged)) continue;
      const a = out.splice(i, 1)[0];
      const x = Math.min(a.x, merged.x), y = Math.min(a.y, merged.y);
      merged = {
        x, y,
        w: Math.min(1 - x, Math.max(a.x + a.w, merged.x + merged.w) - x),
        h: Math.min(1 - y, Math.max(a.y + a.h, merged.y + merged.h) - y),
        parts: [...new Set([...(a.parts || []), ...(merged.parts || [])])],
        score: Math.max(a.score || 0, merged.score || 0),
      };
    }
    out.push(merged);
  }
  return out.map((b) => ({ ...b, parts: b.parts.length ? b.parts : ['breast'] }));
}

/** 部位键 → 当前语言下的显示名（界面提示用）。 */
export function partLabel(key) {
  const [zh, en] = PART_LABELS[key] || [key, key];
  return text(zh, en);
}

/** 去重后的部位键（存储与跨语言渲染都用键，不用显示名）。 */
export function partKeys(boxes = []) {
  return [...new Set((boxes || []).flatMap((b) => b.parts || []))];
}

/** 兼容旧调用：返回当前语言下的部位名列表。 */
export function partLabels(boxes = []) {
  return partKeys(boxes).map(partLabel);
}

export function partLabelsFor(keys = []) {
  return [...new Set(keys || [])].map(partLabel);
}

/** 提示文案：「已自动打码 2 处（胸部、臀部），媒体照常上传」 */
export function redactionNotice({ count = 0, parts = [] } = {}) {
  if (!count) return '';
  const list = (parts || []).map(partLabel).join(text('、', ', '));
  const where = list ? text(`（${list}）`, ` (${list})`) : '';
  return text(
    `已自动打码 ${count} 处${where}，媒体照常上传`,
    `${count} region${count > 1 ? 's' : ''} auto-censored${where}; media uploaded as usual`,
  );
}

/**
 * 马赛克格子的边长（像素）：**只跟整张图走，跟框的大小无关**。
 * 一块小部位和一块大部位必须落在同一张网格上，否则一张脸上就会出现
 * 「这块密、那块疏」的观感差异。按图幅取（短边 / 26），并夹在 10–36px。
 */
export function mosaicBlockSize(width = 0, height = 0) {
  const m = Math.min(Number(width) || 0, Number(height) || 0);
  if (!m) return 12;
  return Math.max(10, Math.min(36, Math.round(m / 26)));
}

function loadImage(dataUrl, doc = globalThis.document) {
  return new Promise((resolve, reject) => {
    if (!doc) return reject(new Error('no-document'));
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = dataUrl;
  });
}

/**
 * 对 dataUrl 图片的指定区域打马赛克，返回新的 dataUrl。
 * 只做「区域像素化」：不动其他像素，不重编码整图的元数据（canvas 导出天然去掉 EXIF/GPS）。
 */
export async function mosaicDataUrl(dataUrl, boxes = [], { doc = globalThis.document, quality = 0.92, pad = 0, load = loadImage } = {}) {
  const list = (boxes || []).filter((b) => b && b.w > 0 && b.h > 0);
  if (!list.length || !/^data:image\//.test(String(dataUrl || ''))) return dataUrl;
  const img = await load(dataUrl, doc);
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) return dataUrl;
  const canvas = doc.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  mosaicCanvas(ctx, canvas, list, { doc, w, h, pad });
  const isPng = /^data:image\/png/.test(dataUrl);
  return isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
}

/**
 * 在一张已经画好画面的 canvas 上按归一化框打码（图片与视频逐帧共用同一套实现）。
 * 关键点：格子边长由整张画面决定，所有框共用 —— 两处面积不同的部位密度一致。
 */
export function mosaicCanvas(ctx, canvas, boxes = [], { doc = globalThis.document, w = 0, h = 0, pad = 0 } = {}) {
  const list = (boxes || []).filter((b) => b && b.w > 0 && b.h > 0);
  const W = w || canvas.width, H = h || canvas.height;
  if (!list.length || !W || !H) return 0;
  const baseBlock = mosaicBlockSize(W, H);
  let drawn = 0;
  for (const b of list) {
    const bx = Math.round(Math.max(0, b.x - pad) * w);
    const by = Math.round(Math.max(0, b.y - pad) * h);
    const bw = Math.round(Math.min(1 - b.x + pad, b.w + pad * 2) * w);
    const bh = Math.round(Math.min(1 - b.y + pad, b.h + pad * 2) * h);
    if (bw < 2 || bh < 2) continue;
    // 全程用同一个格子尺寸（baseBlock 由整图决定）：不同面积的部位密度一致。
    // 小部位因此只会剩下 2–3 个格子——这正好比它需要的更糊，不会更清楚。
    const bsize = baseBlock;
    // 先模糊再分块。模糊必须在「比目标块大的画布」上做：直接在小画布上 blur，
    // 半径一大整块会被抹成透明，反而露出底下的原图。
    const margin = Math.max(2, Math.round(bsize * 1.2));
    const mw = Math.min(W, bw + margin * 2), mh = Math.min(H, bh + margin * 2);
    const mx = Math.max(0, bx - margin), my = Math.max(0, by - margin);
    const mid = doc.createElement('canvas');
    mid.width = mw; mid.height = mh;
    const mc = mid.getContext('2d');
    try { mc.filter = `blur(${Math.max(3, Math.round(bsize * 0.55))}px)`; } catch { /* 老浏览器没有 filter */ }
    mc.drawImage(canvas, mx, my, mw, mh, 0, 0, mw, mh);
    try { mc.filter = 'none'; } catch { /* noop */ }
    const tw = Math.max(2, Math.round(bw / bsize));
    const th = Math.max(2, Math.round(bh / bsize));
    const tiny = doc.createElement('canvas');
    tiny.width = tw; tiny.height = th;
    const tc = tiny.getContext('2d');
    tc.imageSmoothingEnabled = true;
    tc.drawImage(mid, bx - mx, by - my, bw, bh, 0, 0, tw, th);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiny, 0, 0, tw, th, bx, by, bw, bh);
    ctx.imageSmoothingEnabled = true;
    drawn += 1;
  }
  return drawn;
}

/**
 * 把审核给出的 redactions 应用到附件数组（原地改 dataUrl），返回提示信息。
 * redactions: [{ name, fromVideo, videoName, frameIndex, boxes, parts }]
 * 视频本体需要重编码才能打码，这里只处理图片附件与视频的预览帧/海报。
 */
export async function applyRedactions(attachments = [], redactions = [], { doc = globalThis.document, load } = {}) {
  const list = Array.isArray(attachments) ? attachments : [];
  let count = 0;
  const parts = [];
  const names = [];
  for (const r of redactions || []) {
    if (!r || r.fromVideo) continue;
    const boxes = Array.isArray(r.boxes) ? r.boxes : [];
    if (!boxes.length) continue;
    const att = list.find((a) => a && a.kind === 'image' && (a.name === r.name || a.id === r.id));
    if (!att || !/^data:image\//.test(String(att.dataUrl || ''))) continue;
    try {
      const next = await mosaicDataUrl(att.dataUrl, boxes, { doc, load });
      if (next && next !== att.dataUrl) {
        att.dataUrl = next;
        att.redacted = { count: boxes.length, parts: partKeys(boxes) };
        count += boxes.length;
        parts.push(...(att.redacted.parts || []));
        names.push(att.name || '');
      }
    } catch { /* 单张失败就当没打成：调用方仍会显示提示以外的东西，不静默改状态 */ }
  }
  const uniq = [...new Set(parts)];  // 部位键（显示名在渲染时按语言取）
  return { count, parts: uniq, names: [...new Set(names)], notice: redactionNotice({ count, parts: uniq }) };
}

/**
 * 统一入口：把审核给出的 redactions 全部应用掉（图片就地打码；视频关键帧打码 + 中间帧追踪重编码）。
 * 视频模块动态 import —— 只有真的命中视频时才去加载那部分代码，也避免与它循环依赖。
 * 返回 { count, parts, notice, videos }；视频失败时会抛错，由调用方按 fail-closed 处理。
 */
export async function applyAllRedactions(attachments = [], redactions = [], {
  doc = globalThis.document, onVideoProgress, onVideoStart,
} = {}) {
  const list = Array.isArray(attachments) ? attachments : [];
  const pics = (redactions || []).filter((r) => r && !r.fromVideo);
  const vids = (redactions || []).filter((r) => r && r.fromVideo);
  const info = await applyRedactions(list, pics, { doc });
  let count = info.count;
  let parts = [...(info.parts || [])];
  let videos = 0;
  if (vids.length) {
    onVideoStart?.({ videos: vids.length });
    const { applyVideoRedaction } = await import('./video-redaction.js');
    for (const r of vids) {
      const att = list.find((a) => a && a.source === 'video' && (a.name === r.videoName || a.name === r.name));
      if (!att) continue;
      const out = await applyVideoRedaction(att, r, { doc, onProgress: onVideoProgress });
      videos += 1;
      count += (att.redacted && att.redacted.count) || 0;
      parts = [...new Set([...parts, ...((att.redacted && att.redacted.parts) || [])])];
      if (!out.mime) throw new Error('视频重编码失败');
    }
  }
  const notice = buildNotice({ count, parts, videos, images: info.count, imageParts: info.parts });
  return { count, parts, videos, notice };
}

/** 组合提示文案：只打图片 / 只打视频 / 两者都有，各说各的。 */
export function buildNotice({ count = 0, parts = [], videos = 0, images = 0, imageParts = [] } = {}) {
  const bouts = [];
  if (images) bouts.push(redactionNotice({ count: images, parts: imageParts }));
  if (videos) {
    const list = (parts || []).map(partLabel).join(text('、', ', '));
    const where = list ? text(`（${list}）`, ` (${list})`) : '';
    bouts.push(text(
      `视频已逐帧打码${where}（关键帧检测 + 中间帧追踪），照常上传`,
      `Video censored frame by frame${where} (keyframe detection + tracking); uploaded as usual`,
    ));
  }
  return bouts.filter(Boolean).join(' · ');
}
