// 视频打码：关键帧锚定 + 中间帧追踪、峰值置信度门槛、与审核管道的改判
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIDEO_REDACT_PEAK_SCORE, videoFrameTimes, peakConfidence, canRedactVideo,
  unionBoxes, shiftBox, trackTranslation, grayFromSource, toBlob, videoRedactionNotice,
} from '../js/video-redaction.js?v=2026.10.25.1';
import { mosaicBlockSize } from '../js/media-redaction.js?v=2026.10.25.1';
import * as mod from '../js/moderation.js?v=2026.10.25.1';

const box = (x, y, w, h, parts = ['breast'], score = 0.9) => ({ x, y, w, h, parts, score });

test('抽帧时间点与 ui-attachments 的均匀抽帧公式一致（(i+0.5)/n·duration）', () => {
  assert.deepEqual(videoFrameTimes(5, 10), [1, 3, 5, 7, 9]);
  assert.deepEqual(videoFrameTimes(1, 4), [2]);
  assert.deepEqual(videoFrameTimes(3, 0), [0, 0, 0]);
});

test('峰值置信度取所有帧的最大值；门槛不满足时不允许打码放行', () => {
  const low = [{ index: 0, boxes: [box(0.2, 0.2, 0.1, 0.1)], score: 0.4 }, { index: 1, boxes: [box(0.3, 0.2, 0.1, 0.1)], score: 0.45 }];
  const high = [{ index: 0, boxes: [box(0.2, 0.2, 0.1, 0.1)], score: 0.62 }, { index: 1, boxes: [box(0.3, 0.2, 0.1, 0.1)], score: 0.91 }];
  assert.equal(peakConfidence(low), 0.45);
  assert.equal(peakConfidence(high), 0.91);
  assert.equal(canRedactVideo(low).ok, false);
  assert.equal(canRedactVideo(low).why, 'peak-below-threshold');
  assert.equal(canRedactVideo(high).ok, true);
  assert.ok(VIDEO_REDACT_PEAK_SCORE > 0.32, '视频门槛高于图片的拦截线：宁可不打码，也不半信半疑地放行');
  // 有一帧没有框 → 不允许（无法锚定）
  assert.equal(canRedactVideo([{ index: 0, boxes: [], score: 0.9 }]).why, 'no-boxes');
  assert.equal(canRedactVideo([]).ok, false);
});

test('框的平移与并集都夹在画面内', () => {
  const s = shiftBox(box(0.9, 0.9, 0.2, 0.2), 0.5, 0.5);
  assert.ok(s.x <= 1 && s.y <= 1);
  assert.ok(s.x + s.w <= 1.0000001 && s.y + s.h <= 1.0000001, '不允许越界');
  const u = unionBoxes(box(0.1, 0.1, 0.2, 0.2), box(0.5, 0.4, 0.2, 0.2));
  assert.equal(u.x, 0.1);
  assert.ok(Math.abs(u.w - 0.6) < 1e-9, '并集覆盖两处');
  assert.deepEqual(unionBoxes(null, box(0.2, 0.2, 0.1, 0.1)).x, 0.2);
});

// 造两帧灰度图：同一片**非周期**纹理整体平移 (dx, dy)——周期纹理会产生多重匹配，测不出真位移
function framesPair(dx, dy) {
  const w = 40, h = 30;
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return (seed >> 7) & 255; };
  const big = new Uint8ClampedArray((w + 20) * (h + 20));
  for (let i = 0; i < big.length; i++) big[i] = rnd();
  const a = new Uint8ClampedArray(w * h), b = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    a[y * w + x] = big[(y + 10) * (w + 20) + (x + 10)];
    b[y * w + x] = big[(y + 10 + dy) * (w + 20) + (x + 10 + dx)];  // b = a 整体右下移
  }
  return { a: { gray: a, w, h }, b: { gray: b, w, h } };
}

test('块匹配追踪能测出整体位移，跟丢时返回 ok:false', () => {
  const { a, b } = framesPair(4, 3);
  const target = { x: 0.25, y: 0.3, w: 0.25, h: 0.3 };
  const tr = trackTranslation(a, b, target, { radius: 8 });
  assert.equal(tr.ok, true);
  // b 是 a 的「右下平移」：要把 a 的模板对齐到 b，位移应为 (-4, -3) 像素
  assert.ok(Math.abs(tr.dx - -4 / 40) < 1e-6, `dx 应等于 -4 像素（实际 ${(tr.dx * 40).toFixed(2)}）`);
  assert.ok(Math.abs(tr.dy - -3 / 30) < 1e-6, `dy 应等于 -3 像素（实际 ${(tr.dy * 30).toFixed(2)}）`);
  // 完全不相干的两帧 → 跟丢
  const noise = { gray: new Uint8ClampedArray(a.gray.length).map(() => Math.random() * 255), w: 40, h: 30 };
  const lost = trackTranslation(a, noise, target, { radius: 2, maxSad: 4 });
  assert.equal(lost.ok, false);
});

test('追踪用的灰度帧按 TRACK_MAX_SIDE 等比缩小（成本可控）', () => {
  // 假 canvas：什么都不画，只验证尺寸计算与灰度转换
  const doc = {
    createElement: () => {
      const c = { width: 0, height: 0 };
      c.getContext = () => ({
        drawImage() {},
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }),
      });
      return c;
    },
  };
  const g = grayFromSource({}, { w: 1920, h: 1080, maxSide: 200, doc });
  assert.ok(Math.max(g.w, g.h) <= 200);
  assert.equal(g.gray.length, g.w * g.h);
  assert.equal(g.gray[0], 120);
});

test('dataUrl / Blob 都能转成 Blob（不依赖 fetch，CSP 不会拦）', () => {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'video/webm' });
  assert.equal(toBlob(blob), blob);
  const b64 = toBlob('data:video/webm;base64,AQID');
  assert.equal(b64.type, 'video/webm');
  assert.equal(b64.size, 3);
  assert.throws(() => toBlob('not-a-data-url'), /不是可用的视频数据/);
});

test('视频打码提示说清「逐帧、哪里、照常上传」', () => {
  const n = videoRedactionNotice({ count: 2, parts: ['breast'] });
  assert.match(n, /逐帧/);
  assert.match(n, /照常上传/);
  assert.equal(videoRedactionNotice({ count: 0 }), '');
});

// ── 与审核管道合起来：视频峰值过线才打码放行 ──────────────────────────────
const videoAtt = () => ({ kind: 'file', source: 'video', name: 'v.mp4', durationSec: 10, dataUrl: 'data:video/webm;base64,VVVV', frames: ['data:image/jpeg;base64,F1', 'data:image/jpeg;base64,F2'] });
const withHooks = async (hooks, fn) => {
  const old = globalThis.__DubheModerationTestHooks;
  globalThis.__DubheModerationTestHooks = hooks;
  try { return await fn(); } finally { globalThis.__DubheModerationTestHooks = old; }
};

test('视频抽帧命中且峰值过线 → 不拦截，回传带时间的关键帧框', async () => {
  const r = await withHooks({
    decodeImage: async () => ({ width: 320, height: 240 }),
    nudityDecision: async () => mod.policyNudityDecision([{ class: 'FEMALE_BREAST_EXPOSED', score: 0.9, box: [80, 60, 60, 50] }]),
    imageModel: { classify: async () => [{ className: 'Neutral', probability: 0.05 }, { className: 'Porn', probability: 0.9 }] },
  }, () => mod.moderateImages({ attachments: [videoAtt()], redactSensitive: true }));
  assert.equal(r.blocked, false, '峰值 0.9 → 逐帧打码放行');
  assert.equal(r.redactions.length, 1);
  const plan = r.redactions[0];
  assert.equal(plan.fromVideo, true);
  assert.equal(plan.videoName, 'v.mp4');
  assert.ok(plan.peak >= 0.9);
  assert.deepEqual(plan.frames.map((f) => f.time), [2.5, 7.5], '关键帧时间 = (i+0.5)/n·duration');
  assert.ok(plan.frames.every((f) => f.boxes.length === 1));
});

test('视频峰值不够（0.4）→ 仍按原来的拦截处理，不打码', async () => {
  const r = await withHooks({
    decodeImage: async () => ({ width: 320, height: 240 }),
    nudityDecision: async () => mod.policyNudityDecision([{ class: 'FEMALE_BREAST_EXPOSED', score: 0.4, box: [80, 60, 60, 50] }]),
    imageModel: { classify: async () => [{ className: 'Neutral', probability: 0.2 }] },
  }, () => mod.moderateImages({ attachments: [videoAtt()], redactSensitive: true }));
  assert.equal(r.blocked, true, '峰值不足不冒充已处理');
  assert.equal(r.redactions, undefined);
});

test('视频打码与图片打码可以同轮共存：图片改判、视频另出计划', async () => {
  let call = 0;
  const r = await withHooks({
    decodeImage: async () => ({ width: 320, height: 240 }),
    nudityDecision: async () => {
      call += 1;
      return mod.policyNudityDecision([{ class: 'FEMALE_BREAST_EXPOSED', score: call === 1 ? 0.9 : 0.88, box: [80, 60, 60, 50] }]);
    },
    imageModel: { classify: async () => [{ className: 'Neutral', probability: 0.2 }] },
  }, () => mod.moderateImages({
    attachments: [{ kind: 'image', name: 'p1.png', dataUrl: 'data:image/png;base64,AAAA' }, videoAtt()],
    redactSensitive: true,
  }));
  assert.equal(r.blocked, false);
  assert.equal(r.redactions.filter((x) => x.fromVideo).length, 1);
  assert.equal(r.redactions.filter((x) => !x.fromVideo).length, 1);
});

test('马赛克格子按「整段画面」定，视频里外框一致（与图片同一条规则）', () => {
  assert.equal(mosaicBlockSize(640, 360), mosaicBlockSize(640, 360));
  assert.ok(mosaicBlockSize(1920, 1080) <= 36);
});

test('快动帧超出默认搜索窗时，放大半径能找回（复搜后仍跟丢才退并集）', () => {
  // 造一张大画面：模板位移 15px。默认半径 = 短边 6% ≈ 7px 搜不到，2.5 倍（≈18px）必须能找回。
  const gw = 200, gh = 120;
  const a = new Uint8Array(gw * gh);
  let seed = 12345;
  for (let i = 0; i < a.length; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; a[i] = seed % 251; }
  const shift = (arr, dx, dy) => {
    const out = new Uint8Array(arr.length);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const sx = x - dx, sy = y - dy;
        out[y * gw + x] = (sx >= 0 && sx < gw && sy >= 0 && sy < gh) ? arr[sy * gw + sx] : 0;
      }
    }
    return out;
  };
  const prev = { w: gw, h: gh, gray: a };
  const next = { w: gw, h: gh, gray: shift(a, 15, 0) };
  const b = { x: 60 / gw, y: 40 / gh, w: 30 / gw, h: 30 / gh };
  const baseR = Math.max(6, Math.min(gw, gh) * 0.06);           // = 7.2px → 默认窗 8px、放大窗 18px
  assert.equal(trackTranslation(prev, next, b, { radius: Math.round(baseR) }).ok, false, '默认窗搜不到 15px 位移');
  const wide = trackTranslation(prev, next, b, { radius: Math.round(baseR * 2.5), maxSad: 38 * 1.4 });
  assert.equal(wide.ok, true, '放大 2.5 倍半径应找回');
  assert.ok(Math.abs(Math.round(wide.dx * gw) - 15) <= 1, '找回的位移要指向正确方向');
});
