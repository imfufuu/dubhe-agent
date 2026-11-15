// 敏感媒体自动打码：部位框 / 合并 / 马赛克 / 附件改写
//   目标不是「证明模型准」，而是锁住这几条：只有敏感部位会被打码、坐标归一化不受
//   审核降采样影响、视频本体与无框命中绝不冒充「已处理」。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SENSITIVE_PARTS, PART_LABELS, REDACT_MIN_SCORE, REDACT_COVERED_MIN_SCORE,
  planRedactions, mergeRedactionBoxes, partLabels, redactionNotice, mosaicBlockSize,
  mosaicDataUrl, applyRedactions,
} from '../js/media-redaction.js?v=2026.10.25.1';

const at = (cls, score, box) => ({ class: cls, score, box });

test('只有敏感部位进打码框：脸/脚/腹部与低分遮挡类都不打', () => {
  const det = [
    at('FEMALE_BREAST_EXPOSED', 0.81, [100, 100, 80, 80]),
    at('BUTTOCKS_EXPOSED', 0.60, [300, 200, 90, 90]),
    at('FACE_FEMALE', 0.99, [0, 0, 40, 40]),
    at('FEET_EXPOSED', 0.70, [0, 300, 40, 40]),
    at('BELLY_EXPOSED', 0.66, [200, 200, 40, 40]),
    at('ANUS_COVERED', 0.30, [5, 5, 5, 5]),          // 遮挡类低于门槛 → 不打
    at('FEMALE_GENITALIA_EXPOSED', 0.20, [10, 10, 20, 20]), // 分数不够 → 不打
  ];
  const boxes = planRedactions(det, { width: 500, height: 400 });
  assert.equal(boxes.length, 2);
  assert.deepEqual(partLabels(boxes), [PART_LABELS.breast[0], PART_LABELS.buttocks[0]]);
});

test('坐标归一化：同一张图换分辨率，打码位置不变（审核降采样不影响原图）', () => {
  const det = [at('MALE_GENITALIA_EXPOSED', 0.9, [100, 50, 50, 50])];
  const small = planRedactions(det, { width: 200, height: 200 })[0];
  const big = planRedactions([at('MALE_GENITALIA_EXPOSED', 0.9, [400, 200, 200, 200])], { width: 800, height: 800 })[0];
  for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(small[k] - big[k]) < 1e-9, `${k} 应一致`);
  assert.ok(small.x >= 0 && small.x + small.w <= 1 && small.y + small.h <= 1, '框必须落在图片内');
});

test('相邻/重叠的框合并成一块，并集部位去重', () => {
  const boxes = planRedactions([
    at('FEMALE_BREAST_EXPOSED', 0.9, [10, 10, 50, 50]),
    at('FEMALE_BREAST_EXPOSED', 0.9, [40, 40, 50, 50]),
  ], { width: 200, height: 200 });
  assert.equal(boxes.length, 1, '重叠两块应合并');
  assert.deepEqual(boxes[0].parts, ['breast']);
  const merged = mergeRedactionBoxes([
    { x: 0.1, y: 0.1, w: 0.2, h: 0.2, parts: ['breast'] },
    { x: 0.5, y: 0.5, w: 0.2, h: 0.2, parts: ['buttocks'] },
  ]);
  assert.equal(merged.length, 2, '不相邻的框不合并');
});

test('提示文案说清「几处、哪里、照常上传」', () => {
  const notice = redactionNotice({ count: 2, parts: ['胸部', '臀部'] });
  assert.match(notice, /2/);
  assert.match(notice, /胸部/);
  assert.match(notice, /照常上传/);
  assert.equal(redactionNotice({ count: 0 }), '');
});

test('马赛克格子只由整图尺寸决定（10–36px），跟框大小无关', () => {
  assert.ok(mosaicBlockSize(320, 320) >= 10, '小图也不会碎成细节');
  assert.ok(mosaicBlockSize(6000, 4000) <= 36, '大图也不会糊成一坨');
  assert.ok(mosaicBlockSize(1200, 900) > mosaicBlockSize(320, 240), '图越大格子越大（相对密度稳定）');
  assert.equal(mosaicBlockSize(0, 0), 12);
});

// 假 canvas / 假 Image：只验证「掩膜模糊 → 缩成几个大块 → 放大贴回」这条路径真的发生了。
// drawImage 参数按 (sx, sy, sw, sh, dx, dy, dw, dh) 或 (dx, dy, dw, dh) 两种形态记录。
function fakeEnv({ width = 400, height = 300 } = {}) {
  const ops = [];
  const makeCanvas = () => {
    const canvas = { width: 0, height: 0, _ctx: null, filter: null };
    canvas.getContext = () => (canvas._ctx ||= {
      imageSmoothingEnabled: true,
      filter: 'none',
      drawImage(...args) {
        const nums = args.slice(1).map((v) => (typeof v === 'number' ? Math.round(v) : v));
        ops.push({ from: args[0] === 'img' ? 'image' : 'canvas', nums });
      },
    });
    canvas.toDataURL = (type) => `data:${type || 'image/jpeg'};base64,OUT${canvas.width}x${canvas.height}`;
    return canvas;
  };
  const doc = { createElement: (tag) => { assert.equal(tag, 'canvas'); return makeCanvas(); } };
  const load = async () => ({ naturalWidth: width, naturalHeight: height, width, height });
  return { doc, load, ops };
}

test('mosaicDataUrl：铺底 → 掩膜取块 → 缩成个位数大块 → 按框位置贴回', async () => {
  const { doc, load, ops } = fakeEnv({ width: 400, height: 300 });
  const src = 'data:image/jpeg;base64,AAAA';
  const out = await mosaicDataUrl(src, [{ x: 0.25, y: 0.25, w: 0.2, h: 0.2 }], { doc, load });
  assert.notEqual(out, src);
  assert.match(out, /^data:image\/jpeg;base64,OUT400x300$/);
  assert.equal(ops.length, 4, '铺底 + 掩膜取块 + 缩小 + 贴回');
  assert.deepEqual(ops[0].nums, [0, 0, 400, 300], '铺底：整张原图');
  const mask = ops[1].nums, small = ops[2].nums, paste = ops[3].nums;
  assert.ok(mask[0] <= Math.round(0.25 * 400) && mask[1] <= Math.round(0.25 * 300), '掩膜从框（含外扩）取出');
  assert.equal(mask[2], mask[6], '掩膜画布与取块同宽（1:1 不失真）');
  // 短边方向不超过 9 块（长边按比例略多），保证形状被打碎而不是只剩轮廓
  assert.ok(small[7] <= 5, `短边方向 ≤ 5 块（实际 ${small[6]}x${small[7]}）`);
  assert.ok(small[6] <= 7, '长边方向也不会碎成噪声');
  assert.deepEqual(paste, [0, 0, small[6], small[7], Math.round(0.25 * 400), Math.round(0.25 * 300), Math.round(0.2 * 400), Math.round(0.2 * 300)], '贴回位置 = 原框位置');
});

test('同一张图上大框和小框共用同一格子尺寸（密度一致，不会一块密一块疏）', async () => {
  // 两个框画在同一张图里：缩小步骤的源宽/块数比必须一致 → 格子边长相同
  const env = fakeEnv({ width: 1200, height: 900 });
  await mosaicDataUrl('data:image/jpeg;base64,AAAA', [
    { x: 0.05, y: 0.05, w: 0.6, h: 0.6 },
    { x: 0.75, y: 0.75, w: 0.1, h: 0.08 },
  ], { doc: env.doc, load: env.load });
  // ops: 铺底 + (掩膜, 缩小, 贴回) × 2
  assert.equal(env.ops.length, 1 + 3 * 2, '两个框各走一遍掩膜 → 缩小 → 贴回');
  const downA = env.ops[2].nums, downB = env.ops[5].nums;
  const blockA = downA[2] / downA[6], blockB = downB[2] / downB[6];
  const ratio = Math.abs(blockA - blockB) / Math.max(blockA, blockB);
  assert.ok(ratio < 0.2, `两框的格子边长应基本一致（${blockA.toFixed(2)} vs ${blockB.toFixed(2)} px/格，差 ${(ratio * 100).toFixed(1)}%）`);
  assert.ok(Math.abs(blockA - mosaicBlockSize(1200, 900)) <= 6, '格子边长贴着「整图」的基准值');
  // 尺寸差异体现为「格数不同」，而不是「密度不同」
  assert.ok(downA[6] > downB[6], '大框格数更多');
});

test('mosaicDataUrl：没有框 / 不是图片 → 原样返回，不乱改', async () => {
  const { doc, load } = fakeEnv();
  const src = 'data:image/jpeg;base64,AAAA';
  assert.equal(await mosaicDataUrl(src, [], { doc, load }), src);
  assert.equal(await mosaicDataUrl('data:video/mp4;base64,AAAA', [{ x: 0, y: 0, w: 1, h: 1 }], { doc, load }), 'data:video/mp4;base64,AAAA');
});

test('applyRedactions：图片就地换成马赛克版本并写 redacted 元数据，视频本体不动', async () => {
  const { doc, load } = fakeEnv({ width: 320, height: 240 });
  const img = { kind: 'image', name: 'a.png', dataUrl: 'data:image/png;base64,AAAA' };
  const video = { kind: 'file', source: 'video', name: 'v.mp4', dataUrl: 'data:video/mp4;base64,VVVV', frames: ['data:image/jpeg;base64,F1'] };
  const info = await applyRedactions([img, video], [
    { name: 'a.png', boxes: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.3, parts: ['breast'] }] },
    { name: 'v.mp4#frame1', fromVideo: true, videoName: 'v.mp4', frameIndex: 0, boxes: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2, parts: ['buttocks'] }] },
  ], { doc, load });
  assert.equal(info.count, 1);
  assert.deepEqual(info.parts, ['breast'], '存储部位键，渲染时再本地化');
  assert.match(img.dataUrl, /^data:image\/png;base64,OUT/, 'PNG 保持 PNG（保住透明通道）');
  assert.deepEqual(img.redacted, { count: 1, parts: ['breast'] });
  assert.equal(video.dataUrl, 'data:video/mp4;base64,VVVV', '视频本体不冒充已打码');
  assert.equal(video.redacted, undefined);
  assert.match(info.notice, /照常上传/);
});

test('门槛常量与 NudeNet 决策门槛对齐（暴露类 0.32）', () => {
  assert.equal(REDACT_MIN_SCORE, 0.32);
  assert.ok(REDACT_COVERED_MIN_SCORE > REDACT_MIN_SCORE, '遮挡类要求更高分，避免误伤泳装照');
  for (const key of ['FEMALE_GENITALIA_EXPOSED', 'MALE_GENITALIA_EXPOSED', 'ANUS_EXPOSED', 'FEMALE_BREAST_EXPOSED', 'BUTTOCKS_EXPOSED']) {
    assert.ok(SENSITIVE_PARTS[key], `${key} 必须映射到部位`);
  }
});

// ── 与审核管道合起来的行为：命中→改判为打码放行；打不了码的仍然拦 ──────────────
import * as mod from '../js/moderation.js?v=2026.10.25.1';

const withHooks = async (hooks, fn) => {
  const old = globalThis.__DubheModerationTestHooks;
  globalThis.__DubheModerationTestHooks = hooks;
  try { return await fn(); } finally { globalThis.__DubheModerationTestHooks = old; }
};
const baseHooks = (nudity) => ({
  decodeImage: async () => ({ width: 320, height: 240 }),
  nudityDecision: async () => mod.policyNudityDecision(nudity),
  imageModel: { classify: async () => [{ className: 'Neutral', probability: 0.05 }, { className: 'Porn', probability: 0.9 }] },
});
const img = (n) => ({ kind: 'image', name: `p${n}.png`, dataUrl: `data:image/png;base64,${'A'.repeat(24)}${n}` });
const BREAST = [{ class: 'FEMALE_BREAST_EXPOSED', score: 0.82, box: [80, 60, 60, 50] }];

test('审核命中且部位有框 → 不拦截，回传归一化打码框', async () => {
  const r = await withHooks(baseHooks(BREAST), () => mod.moderateImages({ attachments: [img(1)], redactSensitive: true }));
  assert.equal(r.blocked, false, '有框的命中改判为打码放行');
  assert.equal(r.redacted, true);
  assert.equal(r.redactions.length, 1);
  assert.equal(r.redactions[0].name, 'p1.png');
  const box = r.redactions[0].boxes[0];
  assert.ok(box.x > 0.2 && box.x < 0.3 && box.w > 0.15 && box.w < 0.3, `归一化坐标（${JSON.stringify(box)}）`);
  assert.deepEqual(box.parts, ['breast']);
});

test('自动打码关掉时回到原来的拦截行为', async () => {
  const r = await withHooks(baseHooks(BREAST), () => mod.moderateImages({ attachments: [img(1)], redactSensitive: false }));
  assert.equal(r.blocked, true);
  assert.equal(r.redactions, undefined);
});

test('命中但没有部位框（只靠 NSFWJS 分数）→ 仍然拦，不假装打过码', async () => {
  const r = await withHooks(baseHooks([]), () => mod.moderateImages({ attachments: [img(1)], redactSensitive: true }));
  assert.equal(r.blocked, true);
  assert.equal(r.redactions, undefined);
});

test('视频命中且峰值过线：出「逐帧打码」计划，而不是直接拦（2026-11 二批起）', async () => {
  const video = { kind: 'file', source: 'video', name: 'v.mp4', durationSec: 8, dataUrl: 'data:video/webm;base64,VVVV', frames: ['data:image/jpeg;base64,F1'] };
  const r = await withHooks(baseHooks(BREAST), () => mod.moderateImages({ attachments: [video], redactSensitive: true }));
  assert.equal(r.blocked, false);
  assert.equal(r.redactions.length, 1);
  assert.equal(r.redactions[0].fromVideo, true);
  assert.equal(r.redactions[0].videoName, 'v.mp4');
});

test('同轮里有图片命中、也有视频命中：各自出计划，一起放行', async () => {
  const video = { kind: 'file', source: 'video', name: 'v.mp4', durationSec: 8, dataUrl: 'data:video/webm;base64,VVVV', frames: ['data:image/jpeg;base64,F1'] };
  const r = await withHooks(baseHooks(BREAST), () => mod.moderateImages({ attachments: [img(1), video], redactSensitive: true }));
  assert.equal(r.blocked, false);
  assert.equal(r.redactions.filter((x) => x.fromVideo).length, 1);
  assert.equal(r.redactions.filter((x) => !x.fromVideo).length, 1);
});
