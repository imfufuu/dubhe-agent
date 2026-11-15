import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { GATEWAY_CN, GATEWAY_GLOBAL, setGatewayBase } from '../js/endpoint.js';
import { routeModelForGateway } from '../js/smartrouter.js';
import { isCnUnavailableModel } from '../js/api.js';

const foreign = ['claude-sonnet-5-5', 'gpt-6-astra', 'gemini-3.8-flash', 'grok-4.7'];
test('smart router filters every .cn category and has a domestic empty fallback', () => {
  for (const input of ['写一个完整系统架构', '数学证明', '写一篇小说', '分析原因', '画一张图片', 'hello']) {
    const cn = routeModelForGateway(input, [...foreign, 'deepseek-flash', 'glm-5.3'], { base: GATEWAY_CN });
    assert.equal(isCnUnavailableModel(GATEWAY_CN, cn.chosenModel), false, input);
    assert.ok(['deepseek-flash', 'glm-5.3'].includes(cn.chosenModel));
    assert.equal(routeModelForGateway(input, foreign, { base: GATEWAY_CN }).chosenModel, 'deepseek-flash');
  }
  assert.equal(routeModelForGateway('hello', ['gemini-3.8-flash'], { base: GATEWAY_GLOBAL }).chosenModel, 'gemini-3.8-flash');
});

test('region switch restores last domestic model, then safe default when unavailable', async () => {
  const dom = new JSDOM(readFileSync(new URL('../app.html', import.meta.url), 'utf8'), { url: 'https://dubhe.test/app.html', pretendToBeVisual: true });
  const { window } = dom;
  for (const key of ['window','document','localStorage','HTMLElement','Element','Node','Event','CustomEvent','MouseEvent','navigator']) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] });
  const { installModelPicker } = await import('../js/ui-model-picker.js');
  const state = { gatewayId: 'teamorouter', models: [], modelsFetchedAt: 0, model: '__smart_router__', settings: {}, offlineModelAvailable: false, imageModel: '', apiKey: '' };
  const store = { state, notify() {} };
  const noop = () => {};
  setGatewayBase(GATEWAY_GLOBAL);
  const picker = installModelPicker({ store, agent: { loadFiles: noop }, toast: noop, getBusy: () => false, openKeyModal: noop, rebuildMessages: noop, renderSessions: noop, renderFiles: noop, updateStats: noop, syncCapLine: noop, syncWeb: noop });
  globalThis.__dubheOfflineNetworkGate = { offline: true };
  picker.updateModelBtn();
  assert.equal(window.document.querySelector('#model-btn-name').textContent, 'smart_router', 'offline first boot with no GGUF does not display the local slot as selected');
  assert.equal(state.model, '__smart_router__');
  delete globalThis.__dubheOfflineNetworkGate;
  picker.selectModel('glm-5.3');
  picker.selectModel('claude-sonnet-5-5');
  setGatewayBase(GATEWAY_CN);
  assert.equal(state.model, 'glm-5.3');
  setGatewayBase(GATEWAY_GLOBAL);
  state.model = 'gpt-6-astra'; localStorage.setItem('dubhe-last-cn-chat-model', 'grok-4.7');
  setGatewayBase(GATEWAY_CN);
  assert.notEqual(state.model, 'grok-4.7');
  assert.equal(isCnUnavailableModel(GATEWAY_CN, state.model), false);
  state.model = 'claude-sonnet-5-5'; picker.updateModelBtn();
  assert.equal(isCnUnavailableModel(GATEWAY_CN, state.model), false, 'restoring an old session cannot reselect a foreign model');
  state.model = '__smart_router__'; setGatewayBase(GATEWAY_GLOBAL); setGatewayBase(GATEWAY_CN);
  assert.equal(state.model, '__smart_router__', 'smart router remains selected');
  dom.window.close();
});

test('.cn 线路下识图与音视频下拉不出现国外多模态模型（网关实测 403 region_restricted）', async () => {
  const dom = new JSDOM(readFileSync(new URL('../app.html', import.meta.url), 'utf8'), { url: 'https://dubhe.test/app.html', pretendToBeVisual: true });
  const { window } = dom;
  for (const key of ['window','document','localStorage','HTMLElement','Element','Node','Event','CustomEvent','MouseEvent','navigator']) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] });
  const { mountSettings, openSettingsModal, closeSettingsModal } = await import('../js/settings.js');
  const subscribers = [];
  const store = {
    state: { gatewayId: 'teamorouter', apiKey: '', gatewayKeys: {}, gatewayBaseUrls: {}, modelsByGateway: {}, modelsFetchedAtByGateway: {}, manualModelsByGateway: {}, models: [], model: 'deepseek-flash',
      sessions: [], imageModel: 'gpt-image-2', settings: { theme: 'light', contentModeration: true, visionModel: 'gemini-3.8-flash', videoModel: 'gemini-3.8-flash', audioModel: 'gemini-3.8-flash' } },
    notify() { for (const cb of subscribers) cb(); }, subscribe(cb) { subscribers.push(cb); return () => {}; },
  };
  setGatewayBase(GATEWAY_GLOBAL);
  mountSettings(store);
  openSettingsModal({ store });   // 下拉在打开设置面板时构建；之后靠 store.notify() 重算
  const $ = (sel) => window.document.querySelector(sel);
  const ids = (sel) => [...$(sel).options].map((o) => o.value).filter(Boolean);
  const sync = () => store.notify();

  sync();
  assert.ok(ids('#set-vision-model').some((id) => id.startsWith('gemini')), '.com 上国外识图模型正常出现');
  assert.ok(ids('#set-av-model').some((id) => id.startsWith('gemini')), '.com 上音视频模型正常出现');

  setGatewayBase(GATEWAY_CN);
  sync();
  assert.equal(ids('#set-vision-model').some((id) => isCnUnavailableModel(GATEWAY_CN, id)), false, '.cn 上不显示 gemini / claude / gpt / grok');
  assert.ok(ids('#set-vision-model').includes('deepseek-v4-flash-vision-exp'), '国产识图模型仍然可选');
  assert.deepEqual(ids('#set-av-model'), [], '.cn 上音视频模型（全是 Gemini）一个都不显示');
  const avOpt = $('#set-av-model').options[0];
  assert.equal(avOpt.value, '');
  assert.match(avOpt.textContent, /不可用|Unavailable/, '留一条说明占位，而不是空下拉');
  assert.equal($('#set-av-model').value, '', '当前无法用的选择显示为待重选，不静默改成别的模型');

  setGatewayBase(GATEWAY_GLOBAL);
  sync();
  assert.ok(ids('#set-av-model').some((id) => id.startsWith('gemini')), '切回 .com 后恢复');
  // 面板打开时会排一个延迟 focus；先等它跑完再关窗口，否则会在测试结束后抛 null.focus。
  closeSettingsModal();
  await new Promise((r) => setTimeout(r, 200));
  dom.window.close();
});
