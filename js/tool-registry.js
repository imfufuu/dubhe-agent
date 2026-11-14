// ─── 自注册工具注册表 / Self-registering Tool Registry (2026-11-08) ──────────
// Agent 可以在运行时通过 `tool_registry` 工具注册、读取、更新、启用/停用和删除自己的工具，
// 并在之后的回合里像内置工具一样调用它们。安全边界（刻意保守）：
//   · 名称强制 custom_ 前缀，绝不能覆盖或删除任何内置工具；
//   · handler 可为声明式白名单，也可为 code；代码类必须先过安全部门静态初审
//     （禁用网络 / 全局对象 / 循环 / 动态求值），再经用户确认卡批准，执行走受限运行时；
//   · 所有变更（register/update/delete/enable/disable）必须持一次性用户确认票据；
//     Agent 只能拿到「待确认请求」，批准动作只存在于 UI，工具侧不提供 approve；
//   · 最多 24 个工具 / 64 KiB，本地持久化，可按名称读取完整定义（含 handler 配置）审计。
// 纯逻辑模块：浏览器用 localStorage，Node 测试环境自动退回内存存储。
import { reviewToolCode, wrapBareToolBody, TOOL_CODE_SHAPE_HINT } from './tool-code-review.js';
import { runToolCode } from './tool-code-runtime.js';

const STORAGE_KEY = 'dubhe.agent.self-tools.v1';
export const MAX_TOOLS = 24; // 上限对外公开：UI 计数直接用它，避免两处常量漂移

const MAX_BYTES = 64 * 1024;
const APPROVAL_TTL_MS = 5 * 60 * 1000;
const NAME_RE = /^custom_[a-z0-9_]{1,48}$/;
export const HANDLER_KINDS = Object.freeze(['constant', 'text_template', 'text_transform', 'calculator', 'timestamp', 'echo', 'code']);
const TRANSFORM_OPS = Object.freeze(['upper', 'lower', 'trim', 'reverse', 'length', 'json']);
// 模型几乎不会写 'upper'，它写 'uppercase' / 'toUpperCase' / '小写'。别名归一，别让注册因为措辞失败。
const TRANSFORM_ALIASES = Object.freeze({
  upper: 'upper', uppercase: 'upper', upcase: 'upper', touppercase: 'upper', '大写': 'upper',
  lower: 'lower', lowercase: 'lower', downcase: 'lower', tolowercase: 'lower', '小写': 'lower',
  trim: 'trim', strip: 'trim', '去空格': 'trim',
  reverse: 'reverse', '反转': 'reverse',
  length: 'length', len: 'length', count: 'length', '长度': 'length',
  json: 'json', stringify: 'json',
});
export function normalizeTransformOp(op) {
  const key = String(op || '').trim().toLowerCase();
  return TRANSFORM_ALIASES[key] || '';
}

let memoryStore = null;
let hooks = { onApprovalRequest: null };
const pending = new Map();   // token -> { action, summary, createdAt }
const approved = new Set();  // 一次性票据，消费即删除
const autoRunDone = new Set(); // UI 确认卡已执行完的票据：Agent 带票据重试时直接返回成功，不重复执行

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const id = () => (globalThis.crypto?.randomUUID?.() || `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
const storage = () => {
  try { return globalThis.localStorage || null; } catch { return null; }
};
function load() {
  const s = storage();
  try {
    const raw = s ? s.getItem(STORAGE_KEY) : memoryStore;
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x === 'object') : [];
  } catch { return []; }
}
function save(list) {
  const raw = JSON.stringify(list);
  if (raw.length > MAX_BYTES) throw new Error('自注册工具总量超过 64 KiB，请先删除一些工具。');
  const s = storage();
  if (s) s.setItem(STORAGE_KEY, raw); else memoryStore = raw;
  return true;
}
export function configureRegistryHooks(next = {}) { hooks = { ...hooks, ...next }; }
export function resetRegistryForTests() {
  memoryStore = null; pending.clear(); approved.clear(); autoRunDone.clear(); hooks = { onApprovalRequest: null };
  try { storage()?.removeItem(STORAGE_KEY); } catch { /* private mode */ }
}

// ── 用户确认门 ────────────────────────────────────────────────────────────
function sweep() {
  const now = Date.now();
  for (const [token, item] of pending) if (now - item.createdAt > APPROVAL_TTL_MS) pending.delete(token);
}
export function pendingApprovals() {
  sweep();
  return [...pending].map(([token, item]) => ({ token, action: item.action, summary: item.summary, createdAt: item.createdAt }));
}
export function approvePending(token, { autoRun = false } = {}) {
  const key = String(token || '');
  // 先取票据再清理过期项：用户已经点了「允许」，不能因为刚好跨过 TTL 边界被判成拒绝。
  const item = pending.get(key);
  if (!item) return false;
  pending.delete(key);
  sweep();
  if (autoRun && typeof item.operation === 'function') {
    // 确认卡点「允许」：直接完成这次变更（操作体只在注册时由本模块生成，不来自模型）。
    try { const list = load(); item.operation(list); save(list); autoRunDone.add(key); }
    catch { approved.add(key); }
  } else {
    approved.add(key); // Agent 带同一票据重试时消费
  }
  return true;
}
/** UI 已执行完的票据：避免 Agent 带旧票据重试时重复变更，或把「已存在」误报成用户拒绝。 */
export function consumeAutoRun(token) {
  const key = String(token || '');
  if (!autoRunDone.has(key)) return null;
  autoRunDone.delete(key);
  return { ok: true, alreadyApproved: true, message: '✅ 用户已在对话输出的确认卡里批准，工具变更已生效，无需重试同一操作。' };
}
export function denyPending(token) {
  sweep();
  return pending.delete(String(token));
}
function requireApproval(action, summary, confirmToken, operation = null) {
  const token = String(confirmToken || '');
  if (token && autoRunDone.has(token)) return consumeAutoRun(token); // 确认卡已执行，不重复副作用
  if (token && approved.has(token)) { approved.delete(token); return null; } // 一次性消费
  sweep();
  const existing = [...pending].find(([, item]) => item.action === action && item.summary === summary);
  const issued = existing ? existing[0] : id();
  if (!existing) {
    pending.set(issued, { action, summary, createdAt: Date.now(), operation });
    try { hooks.onApprovalRequest?.({ token: issued, action, summary }); } catch { /* UI 未挂载 */ }
  }
  return {
    needsConfirmation: true,
    confirmToken: issued,
    message: `⏸ 需要用户安全确认：${summary}。请在对话输出里的确认卡点「允许」；批准后带 confirm_token=${issued} 重试同一操作。工具未被修改，也没有执行任何副作用。`,
  };
}

// ── 定义校验 ──────────────────────────────────────────────────────────────
function validateDefinition(def) {
  if (!def || typeof def !== 'object' || Array.isArray(def)) throw new Error('definition 必须是对象');
  const name = String(def.name || '').trim();
  if (!NAME_RE.test(name)) throw new Error('工具名必须以 custom_ 开头，只含小写字母/数字/下划线（最长 48 字符），不能覆盖内置工具');
  const description = String(def.description || '').trim().slice(0, 600);
  if (!description) throw new Error('description 不能为空');
  const parameters = def.parameters && typeof def.parameters === 'object' && !Array.isArray(def.parameters)
    ? def.parameters : { type: 'object', properties: {} };
  if (parameters.type && parameters.type !== 'object') throw new Error('parameters.type 只能是 object');
  const props = parameters.properties && typeof parameters.properties === 'object' ? parameters.properties : {};
  if (Object.keys(props).length > 16) throw new Error('参数最多 16 个');
  for (const [key, spec] of Object.entries(props)) {
    if (!/^[a-z0-9_]{1,32}$/.test(key)) throw new Error(`参数名不合法：${key}`);
    const ptype = String(spec?.type || '').trim();
    if (ptype && !['string', 'number', 'integer', 'boolean'].includes(ptype)) throw new Error(`参数 ${key} 的 type 不合法（只能 string / number / integer / boolean）`);
    props[key] = { ...(spec && typeof spec === 'object' ? spec : {}), type: ptype || 'string' };
  }
  let handler = def.handler && typeof def.handler === 'object' ? def.handler : null;
  if (!handler || !HANDLER_KINDS.includes(handler.kind)) throw new Error(`handler.kind 必须是 ${HANDLER_KINDS.join(' / ')} 之一`);
  if (handler.kind === 'code') {
    // 第一道门：安全部门静态初审。未通过的代码连用户确认环节都进不去。
    const wrapped = wrapBareToolBody(handler.code || '');
    const src = wrapped.code;
    const review = reviewToolCode(src);
    if (!review.approved) throw new Error(`安全初审未通过：${review.reasons.join('；')}`);
    handler = { ...handler, code: src, ...(wrapped.wrapped ? { autoWrapped: true } : {}), review: { policy: review.policy, approved: true, checkedAt: review.checkedAt } };
  }
  if (handler.kind === 'text_template' && (typeof handler.template !== 'string' || handler.template.length > 2000)) throw new Error('text_template 需要不超过 2000 字符的 template');
  if (handler.kind === 'text_transform') {
    const op = normalizeTransformOp(handler.op);
    if (!op) throw new Error(`text_transform.op 必须是 ${TRANSFORM_OPS.join(' / ')} 之一（也接受 uppercase / lowercase 等写法）`);
    handler = { ...handler, op };
  }
  // handler 里可以带常量：calculator 的算式、timestamp 的时区、text_transform 的输入文本。
  // 没有这条，注册一个「算固定公式」的工具就只能靠调用方每次再传一遍参数。
  if (handler.kind === 'calculator') {
    // 算式可以固定在 handler 里（然后调用不带参数），也可以留空由调用方每次传 expression。
    const expression = String(handler.expression ?? handler.formula ?? '').trim();
    if (expression) { safeArithmetic(expression); handler = { ...handler, expression }; }
    else if (handler.formula !== undefined) delete handler.formula;
  }
  if (handler.kind === 'text_transform' && handler.text !== undefined) handler = { ...handler, text: String(handler.text).slice(0, 2000) };
  if (handler.kind === 'timestamp' && handler.timezone !== undefined) handler = { ...handler, timezone: String(handler.timezone).slice(0, 64) };
  if (handler.kind === 'constant' && typeof handler.value !== 'string') throw new Error('constant 需要字符串 value');
  if (typeof handler.config === 'string' && handler.config.length > 2000) throw new Error('handler 配置过长');
  const risk = def.risk === 'medium' ? 'medium' : 'low';
  return {
    name, description,
    parameters: { type: 'object', properties: props, ...(Array.isArray(parameters.required) ? { required: parameters.required.filter((k) => typeof k === 'string').slice(0, 16) } : {}) },
    handler: { ...handler }, risk,
  };
}

// ── CRUD（全部经确认门）────────────────────────────────────────────────────
export function listRegisteredTools() { return load(); }
export function readRegisteredTool(name) { return load().find((t) => t.name === String(name || '').trim()) || null; }
export function registeredToolDefinitions() {
  return load().filter((t) => t.enabled !== false).map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));
}
export function isRegisteredToolName(name) { return !!readRegisteredTool(name); }

function mutate(action, summary, confirmToken, fn) {
  const gate = requireApproval(action, summary, confirmToken, fn);
  if (gate) return gate;
  const list = load();
  const result = fn(list);
  save(list);
  return { ok: true, ...result };
}
export function registerTool(def, { confirmToken = '', origin = 'agent' } = {}) {
  const done = consumeAutoRun(confirmToken);
  if (done) return done;
  const clean = validateDefinition(def);
  if (load().some((t) => t.name === clean.name)) return { ok: false, error: `工具 ${clean.name} 已存在；请用 update 修改或先 delete。` };
  if (load().length >= MAX_TOOLS) return { ok: false, error: `最多 ${MAX_TOOLS} 个自注册工具。` };
  // 第二道门：用户确认（输出里的确认卡）。代码工具的确认摘要里明示初审结论。
  const gate = clean.handler.kind === 'code' ? '，已通过安全初审，仍需你确认' : '';
  return mutate('register', `注册${clean.handler.kind === 'code' ? '代码' : '声明式'}工具 ${clean.name}（${clean.handler.kind}${gate}）`, confirmToken, (list) => {
    const now = new Date().toISOString();
    list.push({ ...clean, enabled: true, origin, createdAt: now, updatedAt: now });
    return { tool: clean.name };
  });
}
export function updateTool(name, patch, { confirmToken = '' } = {}) {
  const done = consumeAutoRun(confirmToken);
  if (done) return done;
  const key = String(name || '').trim();
  const old = readRegisteredTool(key);
  if (!old) return { ok: false, error: `找不到自注册工具 ${key}` };
  const clean = validateDefinition({ ...old, ...(patch && typeof patch === 'object' ? patch : {}), name: key });
  return mutate('update', `更新工具 ${key} 的定义`, confirmToken, (list) => {
    const i = list.findIndex((t) => t.name === key);
    list[i] = { ...list[i], ...clean, updatedAt: new Date().toISOString() };
    return { tool: key };
  });
}
export function deleteTool(name, { confirmToken = '' } = {}) {
  const done = consumeAutoRun(confirmToken);
  if (done) return done;
  const key = String(name || '').trim();
  if (!readRegisteredTool(key)) return { ok: false, error: `找不到自注册工具 ${key}` };
  return mutate('delete', `删除工具 ${key}（不可恢复）`, confirmToken, (list) => {
    const i = list.findIndex((t) => t.name === key);
    if (i >= 0) list.splice(i, 1);
    return { tool: key };
  });
}
export function setToolEnabled(name, enabled, { confirmToken = '' } = {}) {
  const done = consumeAutoRun(confirmToken);
  if (done) return done;
  const key = String(name || '').trim();
  if (!readRegisteredTool(key)) return { ok: false, error: `找不到自注册工具 ${key}` };
  return mutate(enabled ? 'enable' : 'disable', `${enabled ? '启用' : '停用'}工具 ${key}`, confirmToken, (list) => {
    const t = list.find((x) => x.name === key);
    t.enabled = !!enabled; t.updatedAt = new Date().toISOString();
    return { tool: key, enabled: !!enabled };
  });
}

// ── 执行（声明式 handler，绝不执行模型提供的代码）────────────────────────────
function checkArgs(tool, args) {
  const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  const required = Array.isArray(tool.parameters?.required) ? tool.parameters.required : [];
  for (const key of required) if (a[key] == null || a[key] === '') throw new Error(`缺少必填参数 ${key}`);
  for (const [key, spec] of Object.entries(tool.parameters?.properties || {})) {
    if (a[key] == null) continue;
    const type = String(spec?.type || '');
    if (type === 'number' || type === 'integer') { if (!Number.isFinite(Number(a[key]))) throw new Error(`参数 ${key} 必须是数字`); }
    else if (type === 'boolean') { if (typeof a[key] !== 'boolean') throw new Error(`参数 ${key} 必须是布尔值`); }
    else if (typeof a[key] !== 'string' && typeof a[key] !== 'number') throw new Error(`参数 ${key} 必须是字符串`);
  }
  return a;
}
function renderTemplate(template, args) {
  return String(template).replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, key) => esc(args[key] ?? ''));
}
// 递归下降的四则运算：没有 eval / Function / 变量名，模型提供的表达式不可能变成代码。
function safeArithmetic(expression) {
  const expr = String(expression || '').replace(/\s+/gu, '');
  if (!expr || expr.length > 200 || !/^[\d.+\-*/()%^]+$/.test(expr)) throw new Error('算式只允许数字与 + - * / ( ) % ^，最长 200 字符');
  const tokens = expr.match(/\d+(?:\.\d+)?|[()+\-*/%^]/gu) || [];
  if (tokens.join('') !== expr) throw new Error('算式包含无法解析的字符');
  let i = 0;
  const peek = () => tokens[i];
  const take = () => tokens[i++];
  function primary() {
    const t = take();
    if (t === '(') { const v = parseExpr(); if (take() !== ')') throw new Error('括号不匹配'); return v; }
    if (t && /^\d/.test(t)) return Number(t);
    throw new Error('算式格式不合法');
  }
  function unary() {
    const t = peek();
    if (t === '-') { take(); return -unary(); }
    if (t === '+') { take(); return unary(); }
    return primary();
  }
  function power() {
    const base = unary();
    return peek() === '^' ? (take(), Math.pow(base, power())) : base;
  }
  function term() {
    let v = power();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = take(), r = power();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function parseExpr() {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const op = take(), r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const value = parseExpr();
  if (i !== tokens.length || !Number.isFinite(value)) throw new Error('算式无法求值或结果不是有限数字');
  return value;
}
export function invokeRegisteredTool(name, args = {}, { confirmToken = '' } = {}) {
  const tool = readRegisteredTool(name);
  if (!tool) throw new Error(`找不到自注册工具 ${name}`);
  if (tool.enabled === false) throw new Error(`工具 ${name} 已停用`);
  if (tool.risk === 'medium') {
    const gate = requireApproval('invoke', `调用中风险工具 ${name}`, confirmToken);
    if (gate) return { ...gate, pending: true };
  }
  const a = checkArgs(tool, args);
  const h = tool.handler || {};
  switch (h.kind) {
    case 'code': return runToolCode(h.code || '', a);
    case 'constant': return String(h.value || '');
    case 'text_template': return renderTemplate(h.template || '', a);
    case 'text_transform': {
      const text = String(a.text ?? a.value ?? h.text ?? '');
      switch (h.op) {
        case 'upper': return text.toUpperCase();
        case 'lower': return text.toLowerCase();
        case 'trim': return text.trim();
        case 'reverse': return [...text].reverse().join('');
        case 'length': return String([...text].length);
        case 'json': return JSON.stringify(a, null, 2);
        default: throw new Error('未知的 text_transform 操作');
      }
    }
    case 'calculator': return String(safeArithmetic(String(a.expression ?? h.expression ?? '')));
    case 'timestamp': {
      const tz = String(a.timezone || h.timezone || '').trim();
      try { return tz ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full', timeStyle: 'long', timeZone: tz }).format(new Date()) : new Date().toISOString(); }
      catch { return new Date().toISOString(); }
    }
    case 'echo': return JSON.stringify(a, null, 2);
    default: throw new Error('未知的 handler 类型');
  }
}

/** tool_registry 工具的统一入口；返回给模型的纯文本结果。 */
/**
 * 模型经常把 register 的字段平铺在顶层（name/description/parameters/handler），
 * 而不是塞进 definition。以前这种调用直接报「definition 必须是对象」，注册永远失败；
 * 这里把两种形状归一，并容忍 handler 写成字符串（如 "constant"，值放 value/template）。
 */
export function normalizeDefinitionInput(args = {}) {
  const src = args.definition && typeof args.definition === 'object' ? args.definition : args;
  const def = {};
  for (const key of ['name', 'description', 'parameters', 'handler', 'risk', 'tags', 'examples', 'returns', 'output']) {
    if (src[key] !== undefined) def[key] = src[key];
  }
  // handler 允许写成字符串或 { kind: 'x', ... }；字符串时把 value/template/code 抬进对象
  if (typeof def.handler === 'string') {
    const kind = def.handler.trim();
    const h = { kind };
    if (src.value !== undefined) h.value = src.value;
    if (src.template !== undefined) h.template = src.template;
    if (src.expression !== undefined) h.expression = src.expression;
    if (src.code !== undefined) h.code = src.code;
    if (src.steps !== undefined) h.steps = src.steps;
    def.handler = h;
  } else if (def.handler && typeof def.handler === 'object' && !def.handler.kind && typeof src.kind === 'string') {
    def.handler = { ...def.handler, kind: src.kind };
  }
  if (!def.name && typeof src.tool === 'string') def.name = src.tool;
  if (!def.description && typeof src.summary === 'string') def.description = src.summary;
  return def;
}

export function handleRegistryAction(args = {}, ctx = {}) {
  const action = String(args.action || '').trim().toLowerCase();
  const summary = (r) => (r && (r.needsConfirmation || r.alreadyApproved) ? r.message : JSON.stringify(r, null, 2));
  try {
    switch (action) {
      case 'list': {
        const tools = listRegisteredTools();
        return `自注册工具 ${tools.length}/${MAX_TOOLS}：\n` + (tools.length
          ? tools.map((t) => `- ${t.name} [${t.enabled === false ? '停用' : '启用'}] ${t.description}（${t.handler?.kind}）`).join('\n')
          : '（暂无；可用 action=register 创建，需用户确认）')
          + `\n内置工具由 tool_library 查询，不能用本接口删除或覆盖。`;
      }
      case 'read': return JSON.stringify(readRegisteredTool(args.name) || { error: `找不到 ${args.name}` }, null, 2);
      case 'pending': return JSON.stringify(pendingApprovals(), null, 2);
      case 'register': return summary(registerTool(normalizeDefinitionInput(args), { confirmToken: args.confirm_token, origin: 'agent' }));
      case 'update': return summary(updateTool(args.name, (args.patch && typeof args.patch === 'object') ? args.patch : normalizeDefinitionInput(args), { confirmToken: args.confirm_token }));
      case 'delete': return summary(deleteTool(args.name, { confirmToken: args.confirm_token }));
      case 'enable': return summary(setToolEnabled(args.name, true, { confirmToken: args.confirm_token }));
      case 'disable': return summary(setToolEnabled(args.name, false, { confirmToken: args.confirm_token }));
      case 'invoke': {
        const name = String(args.name || '').trim();
        if (!NAME_RE.test(name)) return '只能用 invoke 调用 custom_ 前缀的自注册工具；内置工具请直接调用。';
        const out = invokeRegisteredTool(name, args.args && typeof args.args === 'object' ? args.args : {}, { confirmToken: args.confirm_token });
        return typeof out === 'string' ? out : JSON.stringify(out, null, 2);
      }
      case 'help': return [
        'tool_registry：自注册工具的注册 / 读取 / 管理 / 调用。',
        '可用 action：list, read, register, update, delete, enable, disable, invoke, pending, help。',
        'register/update/delete/enable/disable 都需要用户确认：第一次调用返回 confirm_token，',
        '代码类 handler 还必须先通过安全部门静态初审（禁用网络/全局/循环/动态求值等）；之后仍需用户在「对话输出的确认卡」批准，带同一个 confirm_token 重试即可（票据一次性、5 分钟有效）。',
        `名称必须 custom_ 开头；handler.kind：${HANDLER_KINDS.join(' / ')}；模型提供的代码永远不会被执行。`,
        'definition 示例：{name:"custom_greet",description:"打招呼",parameters:{type:"object",properties:{who:{type:"string"}},required:["who"]},handler:{kind:"text_template",template:"你好，{{who}}！"}}',
      ].join('\n');
      default: return `未知 action：${action}；用 action=help 查看用法。`;
    }
  } catch (err) {
    return `tool_registry 失败：${err?.message || err}`;
  }
}

/** UI 侧直接调用（已经过用户点击，不需要票据链）。 */
export function uiDeleteTool(name) {
  const key = String(name || '').trim();
  const list = load().filter((t) => t.name !== key);
  save(list);
  return true;
}
export function uiSetToolEnabled(name, enabled) {
  const list = load();
  const t = list.find((x) => x.name === String(name || '').trim());
  if (!t) return false;
  t.enabled = !!enabled; t.updatedAt = new Date().toISOString();
  save(list);
  return true;
}
