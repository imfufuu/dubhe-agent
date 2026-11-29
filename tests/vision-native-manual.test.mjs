// 识图模型「原生 / 手动」：设置面板分段切换、自定义任意模型 ID，以及工具 ctx 的解析。
// 原生 = 直接调用当前对话的实际文本模型（智能路由逐轮解析后的真实 ID）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { setGatewayBase, GATEWAY_GLOBAL } from '../js/endpoint.js';
import { DEFAULT_VISION_MODEL, VISION_MODE_NATIVE } from '../js/config.js';
import { executeTool } from '../js/tools.js';
import { createFS } from '../js/sandbox.js';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aZYAAAAASUVORK5CYII=';
const data = `data:image/png;base64,${png}`;
const reply = (content = '看见一张图片') => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 23, completion_tokens: 7 } }), { status: 200, headers: { 'content-type': 'application/json' } });

function mountModal() {
  const dom = new JSDOM(readFileSync(new URL('../app.html', import.meta.url), 'utf8'), { url: 'https://dubhe.test/app.html', pretendToBeVisual: true });
  const { window } = dom;
  for (const key of ['window', 'document', 'localStorage', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'navigator']) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] });
  return { dom, window };
}

function makeStore() {
  const subscribers = [];
  return {
    state: { gatewayId: 'teamorouter', apiKey: '', gatewayKeys: {}, gatewayBaseUrls: {}, modelsByGateway: {}, modelsFetchedAtByGateway: {}, manualModelsByGateway: {}, models: [], model: 'gpt-6-sol', sessions: [], imageModel: 'gpt-image-2', settings: { theme: 'light', contentModeration: true, visionModel: DEFAULT_VISION_MODEL } },
    notify() { for (const cb of subscribers) cb(); },
    subscribe(cb) { subscribers.push(cb); return () => {}; },
  };
}

test('设置面板：原生 / 手动分段切换；手动自定义任意模型 ID 原样透传；非法 ID 被拒', async () => {
  const { dom, window } = mountModal();
  const store = makeStore();
  const { mountSettings, openSettingsModal } = await import('../js/settings.js');
  setGatewayBase(GATEWAY_GLOBAL);
  mountSettings(store);
  openSettingsModal({ store });
  const $ = (sel) => window.document.querySelector(sel);

  // 默认 = 手动，内置下拉 + 自定义输入可见，原生行隐藏
  assert.equal($('#set-vision-manual-row').hidden, false);
  assert.equal($('#set-vision-custom-row').hidden, false);
  assert.equal($('#set-vision-native-row').hidden, true);

  // 切到原生：三个相关行跟着变，settings.visionModel = 'native'
  $('#set-vision-mode [data-v="native"]').click();
  assert.equal(store.state.settings.visionModel, VISION_MODE_NATIVE);
  assert.equal($('#set-vision-manual-row').hidden, true);
  assert.equal($('#set-vision-custom-row').hidden, true);
  assert.equal($('#set-vision-native-row').hidden, false);
  assert.match($('#set-vision-native-note').textContent, /gpt-6-sol/);

  // 切回手动：恢复内置默认档位
  $('#set-vision-mode [data-v="manual"]').click();
  assert.equal(store.state.settings.visionModel, DEFAULT_VISION_MODEL);
  assert.equal($('#set-vision-manual-row').hidden, false);

  // 自定义任意模型 ID → 原样写入 settings（不钳制到目录）
  const custom = $('#set-vision-custom');
  custom.value = '@cf/meta/llama-3.2-11b-vision-instruct';
  custom.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(store.state.settings.visionModel, '@cf/meta/llama-3.2-11b-vision-instruct');
  // 输入框回显自定义 ID（面板重绘后），下拉给「自定义」占位
  assert.equal($('#set-vision-custom').value, '@cf/meta/llama-3.2-11b-vision-instruct');

  // 非法 ID（含空格）→ 拒绝，设置保持原值
  custom.value = 'not a model';
  custom.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(store.state.settings.visionModel, '@cf/meta/llama-3.2-11b-vision-instruct');

  // 清空 → 放弃自定义覆盖，回到内置默认档位
  custom.value = '';
  custom.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(store.state.settings.visionModel, DEFAULT_VISION_MODEL);

  // 等 openSettingsModal 里 setTimeout(focus, 100) 落定再关窗，避免测试结束后访问已销毁的 DOM
  await new Promise(resolve => setTimeout(resolve, 150));
  dom.window.close();
});

test('原生模式：识图请求直接打当前对话模型（OpenAI 兼容通道）', async () => {
  const fs = createFS({ 'uploads/a.png': data });
  const previous = globalThis.fetch; let calls = [];
  globalThis.fetch = async (url, opts) => { calls.push({ url: String(url), opts, body: JSON.parse(opts.body) }); return reply(); };
  try {
    setGatewayBase(GATEWAY_GLOBAL);
    const ctx = { fs, apiKey: 'test-key', gatewayId: 'teamorouter', model: 'gpt-6-sol', visionModel: VISION_MODE_NATIVE };
    assert.match(await executeTool('analyze_image', { path: 'uploads/a.png', prompt: '请描述图片' }, ctx), /识图完成/);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.model, 'gpt-6-sol', '原生 = 当前对话模型原样发送');
    assert.deepEqual(calls[0].body.messages[0].content[1], { type: 'image_url', image_url: { url: data } });

    // 未解析的智能路由标记 / 离线模型 → 原生退回内置默认识图模型
    calls = [];
    const ctxRouter = { fs, apiKey: 'test-key', gatewayId: 'teamorouter', model: '__smart_router__', visionModel: VISION_MODE_NATIVE };
    assert.match(await executeTool('analyze_image', { path: 'uploads/a.png', prompt: '请描述图片' }, ctxRouter), /识图完成/);
    assert.equal(calls[0].body.model, DEFAULT_VISION_MODEL);
  } finally { globalThis.fetch = previous; setGatewayBase(GATEWAY_GLOBAL); }
});

test('原生模式解析为 grok-4.7（用户自建对话模型）时，敏感识图闸同样现场生效', async () => {
  const { createToolRunner } = await import('../js/toolrunner.js');
  const { MODERATION_ACK_VERSION } = await import('../js/ui-moderation-setting.js');
  const fs = createFS({ 'uploads/a.png': data });
  const settings = { theme: 'light', contentModeration: false, moderationRiskAccepted: MODERATION_ACK_VERSION, visionModel: VISION_MODE_NATIVE };
  const store = { state: { gatewayId: 'grok', settings, sessions: [] }, notify() {}, subscribe() { return () => {}; } };
  const runner = createToolRunner({ store, emit() {}, getFs: () => fs, runSubagent() {} });
  const turn = { apiKey: 'xai-test', gatewayId: 'grok', model: 'grok-4.7', visionModel: VISION_MODE_NATIVE };
  const ctx = runner.toolCtxFor({ id: 'a', name: 'analyze_image', args: {} }, turn);
  assert.equal(ctx.canUseSensitiveVision(), true, '原生选中 grok-4.7 也视为敏感识图，需现场授权');
  store.state.settings.moderationRiskAccepted = '';
  assert.equal(ctx.canUseSensitiveVision(), false, '撤销风险确认后下一次调用立即失效');
});

test('原生模式：Anthropic 当前模型走 Messages 协议 + base64 图片部件', async () => {
  const fs = createFS({ 'uploads/a.png': data });
  const previous = globalThis.fetch; let calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), opts, body: JSON.parse(opts.body) });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '看见一张图片' }], stop_reason: 'end_turn', usage: { input_tokens: 23, output_tokens: 7 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    setGatewayBase(GATEWAY_GLOBAL);
    const ctx = { fs, apiKey: 'sk-ant-test', gatewayId: 'teamorouter', model: 'claude-sonnet-5-5', visionModel: VISION_MODE_NATIVE };
    assert.match(await executeTool('analyze_image', { path: 'uploads/a.png', prompt: '请描述图片' }, ctx), /识图完成/);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/v1\/messages$/);
    assert.equal(calls[0].body.model, 'claude-sonnet-5-5');
    const parts = calls[0].body.messages[0].content;
    assert.equal(parts[0].type, 'text');
    assert.equal(parts[1].type, 'image');
    assert.equal(parts[1].source.type, 'base64');
    assert.equal(parts[1].source.media_type, 'image/png');
  } finally { globalThis.fetch = previous; setGatewayBase(GATEWAY_GLOBAL); }
});
