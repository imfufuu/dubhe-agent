import { effectiveModeration } from './ui-moderation-setting.js';
import { GROK_SENSITIVE_VISION_MODEL, VISION_MODE_NATIVE } from './config.js?v=2026.10.25.1';
import { DEFAULT_GATEWAY_ID } from './gateway-registry.js?v=2026.10.25.1';
import { createProjectFS } from './project-store.js';
import { createEffectJournal, requiresEffectJournal } from './effect-journal.js';
import { prepareCommandArgs } from './commandsource.js?v=2026.10.25.1';
import { appendToolStream } from './toolflow.js?v=2026.10.25.1';
import { captureEditPreviewBase, captureEditPreviewSnapshot } from './editpreview.js?v=2026.10.25.1';
// ─── 工具运行器（P4 拆分：从 agent.js 抽出「单个工具调用的执行与记账」）────────────────────
// 拥有：① 同一波工具调用的调度（只读并发 / 写串行 / 委派限流：batchToolCalls · planToolWaves · runWithCategoryLimits）；
//       ② 每次调用的完整生命周期——契约预检（validateToolCallPre）→ 风险分级与确认闸门 → 预算扣减 → 幂等账本回放
//          → 执行（executeTool）→ 结果核验（validateToolResultPost）→ 自动重试 → 检查点 → 版本化审计轨迹（beginToolRun/endToolRun）；
//       ③ 工具执行上下文（toolCtxFor：fs / 记忆 / 子智能体委派 / UI 事件回调）。
// 不拥有：模型请求循环、系统提示组装、回合收尾记账（agent.js runLoop / turnfinalizer.js）、工具本身的实现（tools.js）。
// 注入而非 import 的四样东西：store（状态）、emit（UI 钩子）、getFs（回合内 fs 指针会被换成临时层，所以是 getter）、
// runSubagent（住在 agent.js，避免循环依赖）。P1（预算）/ P2（持久）类修正都会碰这段代码——先抽出来再改。
import { PARALLEL_TOOL_NAMES, NETWORK_TOOL_NAMES, TOOL_MOUNT_GROUPS, TOOL_MOUNT_GROUP_BY_TOOL } from './capabilities.js';
import { executeTool } from './tools.js';
import { normalizeFsPath } from './fs-path.js';
import { findSubagent } from './subagents.js';
import { localMachineMustConfirm,
  EXECUTION_STATES, CONFIRMATION_DECISIONS,
  validateToolCallPre, validateToolResultPost, classifyToolRisk, summarizeArgs, fsDigest,
  guardRequiresConfirmation, formatConfirmationRequest, formatConfirmationDecision,
  formatBudgetLedger, formatBudgetRecovery,
} from './execution.js?v=2026.10.25.1';
import { buildCheckpoint, diffFileState, digestArtifact } from './recovery.js?v=2026.10.25.1';
import { operationKey, planReplay, digestResultText } from './idempotency.js?v=2026.10.25.1';
import { toolName } from './executionContext.js?v=2026.10.25.1';
import { skillToolsFromResult } from './skill-library.js';
import { shouldAutoReview, reviewToolCall } from './auto-review.js';
import { toolDefinitionFromResult } from './tool-catalog.js';
import { taskClockMark, taskClockSpan } from './task-clock.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 一次委派最多并发几个子智能体（再高就是自己跟自己抢网关并发额度了）
const DISPATCH_CONCURRENCY = 3;
// 只读 / 无共享可变状态的工具可以并发（Hermes ThreadPoolExecutor 的浏览器等价物）。
// 写沙箱、跑代码、生图、git 仍串行，避免交错后说不清基于哪一版文件。
export const SKILL_CALLS_PER_TURN = 6;
export const PARALLEL_TOOLS = new Set(PARALLEL_TOOL_NAMES); // Helix 3.0：由能力登记处派生（capabilities.js parallel 位 + 旧别名）
const hasBadArgs = (call) => !!(call && call.args && typeof call.args === 'object' && '__raw' in call.args);

export function batchToolCalls(calls) {
  const batches = [];
  let i = 0;
  const list = calls || [];
  while (i < list.length) {
    if (list[i].name === 'dispatch_subagent' && !hasBadArgs(list[i])) {
      let j = i;
      while (j < list.length && list[j].name === 'dispatch_subagent' && !hasBadArgs(list[j])) j++;
      batches.push({ kind: 'dispatch', start: i, end: j });
      i = j;
      continue;
    }
    if (PARALLEL_TOOLS.has(list[i].name) && !hasBadArgs(list[i])) {
      let j = i;
      while (j < list.length && PARALLEL_TOOLS.has(list[j].name) && !hasBadArgs(list[j])) j++;
      batches.push({ kind: 'parallel', start: i, end: j });
      i = j;
      continue;
    }
    batches.push({ kind: 'serial', start: i, end: i + 1 });
    i++;
  }
  return batches;
}


// ─── 依赖图调度（V1.7.1）────────────────────────────────────────────────
// batchToolCalls 只合并「相邻」的只读调用：[read a, write b, read c] 会退化成 3 批串行。
// planToolWaves 为每次调用推导路径级读写集，仅在真有数据依赖（写-读 / 读-写 / 写-写，
// 含目录前缀覆盖）时才排到后一波；无依赖的写入（不同路径）也可以同波并行。
// 看不清读写集的工具（沙箱执行 / 生图 / zip / git / 记忆 / 参数坏掉的调用）视为全局屏障。
const ACCESS_ANY = '*';
const strList = (v) => { if (typeof v !== 'string' || !v.trim()) return []; return [normalizeFsPath(v) || ACCESS_ANY]; };
export function toolAccessSet(call) {
  const name = call && call.name;
  const a = call && call.args && typeof call.args === 'object' ? call.args : {};
  if (hasBadArgs(call)) return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
  const outOrAny = (fallbackWrites) => (strList(a.out).length ? strList(a.out) : fallbackWrites);
  switch (name) {
    case 'dispatch_subagent': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY], dispatch: true };
    case 'read_file': return { reads: strList(a.path).length ? strList(a.path) : [ACCESS_ANY], writes: [] };
    case 'list_files': case 'search_files': return { reads: [ACCESS_ANY], writes: [] };
    case 'write_file': return { reads: strList(a.source_path), writes: strList(a.path).length ? strList(a.path) : [ACCESS_ANY] };
    case 'delete_file': return { reads: [], writes: strList(a.path).length ? strList(a.path) : [ACCESS_ANY] };
    case 'copy_file': {
      const from = strList(a.from); const to = strList(a.to);
      if (!from.length || !to.length) return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
      return { reads: from, writes: a.move ? [...to, ...from] : to };
    }
    case 'hash': case 'codec': case 'unicode': case 'json_tool':
      return { reads: strList(a.path), writes: [] };
    case 'csv_tool': case 'text_tool':
      return { reads: strList(a.path), writes: strList(a.out) };
    case 'document_tool': return { reads: [ACCESS_ANY], writes: ['inspect', 'form_fields'].includes(a.action) ? [] : outOrAny([ACCESS_ANY]) };
    case 'xlsx_tool': return { reads: [ACCESS_ANY], writes: a.action === 'inspect' ? [] : outOrAny([ACCESS_ANY]) };
    case 'tool_library': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    case 'data_tool': // P6 伞工具：kind=qr 不传 out 时写 outputs/qr-NNN.svg（路径未知 → ANY）
      return { reads: strList(a.path), writes: a.kind === 'qr' ? outOrAny([ACCESS_ANY]) : strList(a.out) };
    case 'render_mermaid': case 'render_dot':
      return { reads: strList(a.path), writes: outOrAny([ACCESS_ANY]) };
    case 'diff_text': return { reads: [...strList(a.left_path), ...strList(a.right_path)], writes: [] };
    // Analysis can materialize URL inputs and write OCR / rendered page files.
    case 'analyze_image': case 'analyze_pdf': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    case 'analyze_svg': {
      const reads = a.path ? strList(a.path) : [ACCESS_ANY];
      if (a.path && /^https?:/i.test(a.path)) return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
      if (String(a.mode || 'image') === 'code') return { reads, writes: [] };
      if (!a.path) return { reads, writes: [ACCESS_ANY] };
      const source = strList(a.path)[0];
      if (source === ACCESS_ANY) return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
      const base = source.replace(/\.[^.]+$/, '').replace(/^internal\//, '').replace(/^uploads\//, '').replace(/^outputs\//, '');
      return { reads, writes: [`internal/ocr/${base}.ocr.md`] };
    }
    case 'analyze_audio': case 'analyze_video': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    // HTTP calls can mutate remote state even for GET. Preserve model order among
    // them rather than concurrently issuing potentially dependent external requests.
    case 'curl': return { reads: [], writes: ['@external-http'] };
    case 'fetch_url': return { reads: [], writes: strList(a.save_path) };
    case 'browser_sandbox': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    case 'run_shell': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    case 'take_screenshot': return { reads: [], writes: a.path ? strList(a.path) : [ACCESS_ANY] };
    case 'local_desktop': return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
    case 'local_files': {
      const mutating = ['write', 'mkdir', 'move', 'delete'].includes(String(a.action || ''));
      return mutating ? { reads: [], writes: [ACCESS_ANY] } : { reads: [ACCESS_ANY], writes: [] };
    }
    case 'download_file': return { reads: [], writes: a.path ? strList(a.path) : [ACCESS_ANY] };
    case 'pull_github_project': return { reads: [], writes: a.path ? strList(a.path) : [ACCESS_ANY] };
    default:
      if (PARALLEL_TOOLS.has(name)) return { reads: [], writes: [] };
      return { reads: [ACCESS_ANY], writes: [ACCESS_ANY] };
  }
}
const pathsOverlap = (x, y) => x === ACCESS_ANY || y === ACCESS_ANY || x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
const setsOverlap = (xs, ys) => xs.some((x) => ys.some((y) => pathsOverlap(x, y)));
export function toolCallsConflict(a, b) {
  if (a.dispatch && b.dispatch) return false; // 委派之间彼此独立，沿用 DISPATCH_CONCURRENCY 并发
  return setsOverlap(a.writes, b.reads) || setsOverlap(a.reads, b.writes) || setsOverlap(a.writes, b.writes);
}
// 同一波内按工具类别限流：一次放出十几个 fetch_url 会同时打满中继与目标站点（也更容易被限流），
// 网络类 ≤ 4 并发；其余本地工具 ≤ 8。限流只影响同波内的启动时机，不改变波次与结果下标。
export const NETWORK_TOOLS = new Set(NETWORK_TOOL_NAMES); // Helix 3.0：由能力登记处派生（kind=network）
export const PARALLEL_LIMITS = Object.freeze({ network: 4, default: 8 });
export const toolCategoryOf = (name) => (NETWORK_TOOLS.has(name) ? 'network' : 'default');
export function plannedConcurrency(names, limits = PARALLEL_LIMITS) {
  const counts = {};
  for (const n of names) { const c = toolCategoryOf(n); counts[c] = (counts[c] || 0) + 1; }
  return Object.entries(counts).reduce((sum, [c, k]) => sum + Math.min(k, limits[c] || limits.default), 0);
}
export async function runWithCategoryLimits(items, run, limits = PARALLEL_LIMITS) {
  // items: [{ index, name }]；run(index) → Promise<result>。按原序启动，每类别一个信号量；
  // 任一任务失败不影响其它任务（run 自身负责把异常转成结果字符串）。
  const active = {};
  const waiters = {};
  const acquire = (cat) => new Promise((resolve) => {
    const cap = limits[cat] || limits.default;
    const tryGo = () => {
      if ((active[cat] || 0) < cap) { active[cat] = (active[cat] || 0) + 1; resolve(); return true; }
      return false;
    };
    if (!tryGo()) (waiters[cat] = waiters[cat] || []).push(tryGo);
  });
  const release = (cat) => {
    active[cat] = Math.max(0, (active[cat] || 0) - 1);
    const q = waiters[cat] || [];
    while (q.length && q[0]()) q.shift();
  };
  const results = new Array(items.length);
  const outcomes = await Promise.allSettled(items.map(async (it, i) => {
    const cat = toolCategoryOf(it.name);
    await acquire(cat);
    try { results[i] = await run(it.index); } finally { release(cat); }
  }));
  const rejected = outcomes.find(outcome => outcome.status === 'rejected');
  if (rejected) throw rejected.reason; // Never finalize while another effect is still running.
  return results;
}

// 返回 [{ kind: 'serial' | 'parallel' | 'dispatch', indices: number[] }, …]，indices 为原始下标（保持原序）。
export function planToolWaves(calls) {
  const list = calls || [];
  const access = list.map(toolAccessSet);
  const wave = new Array(list.length).fill(0);
  for (let i = 0; i < list.length; i++) {
    let w = 0;
    for (let j = 0; j < i; j++) if (toolCallsConflict(access[j], access[i])) w = Math.max(w, wave[j] + 1);
    // 委派只能与委派同波：若本波已有非委派调用（或反之），顺延一波
    for (let j = 0; j < i; j++) if (wave[j] === w && !!access[j].dispatch !== !!access[i].dispatch) { w += 1; j = -1; }
    wave[i] = w;
  }
  const waves = [];
  const count = list.length ? Math.max(...wave) + 1 : 0;
  for (let w = 0; w < count; w++) {
    const indices = [];
    for (let i = 0; i < list.length; i++) if (wave[i] === w) indices.push(i);
    if (!indices.length) continue;
    const kind = access[indices[0]].dispatch ? 'dispatch' : (indices.length === 1 ? 'serial' : 'parallel');
    waves.push({ kind, indices });
  }
  return waves;
}

/**
 * 创建工具运行器。返回 { runToolCalls, toolCtxFor }；runToolCalls(calls, turn, exec) 的签名与 agent.js 旧内联版本完全一致。
 * @param {object} deps { store, emit, getFs, runSubagent }
 */
export function createToolRunner({ store, emit, getFs, runSubagent } = {}) {
  function toolCtxFor(call, turn, exec = null) {
    const fs = getFs();
    // 敏感识图授权：手动选 grok-4.7，或原生模式且当前对话模型就是 grok-4.7（原生必须同样过这道闸）。
    // 每次调用现读 settings —— 「现场授权」语义（关掉审核/撤风险确认后下一次调用即失效）
    const visionSelection = () => String(store.state.settings.visionModel || '').trim();
    const nativeGrok = () => visionSelection() === VISION_MODE_NATIVE && String(turn.model || '').trim() === GROK_SENSITIVE_VISION_MODEL;
    const canUseSensitiveVision = () => !effectiveModeration(store.state.settings)
      && (visionSelection() === GROK_SENSITIVE_VISION_MODEL || nativeGrok())
      && (store.state.gatewayId || DEFAULT_GATEWAY_ID) === (turn.gatewayId || DEFAULT_GATEWAY_ID);
    if (exec && !(exec.toolLibrarySearchResults instanceof Set)) exec.toolLibrarySearchResults = new Set();
    captureEditPreviewBase(call, call.args?.scope === 'project' ? createProjectFS(store) : fs, { refresh: true });
    return {
      fs, projectFs: createProjectFS(store), callId: call.id,
      availableToolDefinitions: exec?.toolWhitelist?.allowed || [],
      toolSearchResults: exec?.toolLibrarySearchResults || new Set(),
      memory: store.state.memory,
      memoryArchive: store.state.memoryArchive,
      setMemory: (next) => {
        store.state.memory = Array.isArray(next) ? next : [];
        if (typeof store.notify === 'function') store.notify();
        else if (typeof store.save === 'function') store.save(true);
      },
      apiKey: turn.apiKey,
      model: turn.model,
      gatewayId: turn.gatewayId,
      gatewayBaseUrl: turn.gatewayBaseUrl,
      imageModel: turn.imageModel,
      videoGenModel: turn.videoGenModel,
      visionModel: turn.visionModel,
      videoModel: turn.videoModel,
      audioModel: turn.audioModel,
      sandboxEnabled: turn.sandboxEnabled,
      canUseSensitiveVision,
      localCpp: turn.localCpp !== false,
      cppMode: turn.cppMode,
      allowDispatch: !!turn.canDispatch,
      webEnabled: !!turn.webEnabled, // .35：沙箱内受控 fetch 是否放行（与网页工具同一开关）
      signal: turn.signal,
      onUi: (patch) => {
        if (turn.signal?.aborted) return;
        if (patch?.stream) { appendToolStream(call, patch); patch = { ...patch, liveOutput: call.liveOutput }; }
        if (['running', 'ok', 'error'].includes(patch?.status)) call.status = patch.status;
        if (patch && Object.hasOwn(patch, 'sandboxOk')) call.sandboxOk = !!patch.sandboxOk;
        if (patch && Object.hasOwn(patch, 'sandboxBootstrapFailed')) call.sandboxBootstrapFailed = !!patch.sandboxBootstrapFailed;
        if (patch && patch.billing) call.billing = patch.billing;
        if (patch?.status === 'ok' && patch.editedPath)
          captureEditPreviewSnapshot(call, call.args?.scope === 'project' ? createProjectFS(store) : fs, { path: patch.editedPath, refresh: true });
        emit('onToolEvent', call, patch);
      },
      dispatch: async (agentId, subTask, onNote, opts = {}) => {
        const def = findSubagent(agentId);
        if (!def) return `未知子智能体：${agentId}。请用 enum 中列出的 ID。`;
        onNote && onNote(`子智能体「${def.name}」思考中…`);
        const report = await runSubagent(def, subTask, {
          apiKey: turn.apiKey,
          gatewayId: turn.gatewayId,
          gatewayBaseUrl: turn.gatewayBaseUrl,
          model: turn.model,
          thinking: turn.thinking,
          reasoningLevel: turn.reasoningLevel,
          sandboxEnabled: turn.sandboxEnabled,
          localCpp: turn.localCpp !== false,
          cppMode: turn.cppMode,
          webEnabled: turn.webEnabled,
          imageModel: turn.imageModel,
          videoGenModel: turn.videoGenModel,
          visionModel: turn.visionModel,
          canUseSensitiveVision,
          videoModel: turn.videoModel,
      audioModel: turn.audioModel,
          memory: store.state.memory,
          onThink: typeof opts.onThink === 'function' ? opts.onThink : undefined, // 子智能体思考过程流式推送到父芯片
          onThinkingFallback: (m) => emit('onThinkingFallback', m),
          onWebFallback: (m, why) => emit('onWebFallback', m, why),
          onSubagentUsage: (b) => {
            if (!b || !b.usage) return;
            const billing = { kind: 'subagent', model: b.model || turn.model, fastMode: !!turn.fastMode, usage: b.usage };
            call.billing = billing;
            emit('onToolEvent', call, { billing });
          },
          fs,
          signal: turn.signal,
        });
        if (turn && Array.isArray(turn.subagentReports)) {
          turn.subagentReports.push({ agent: def.id, name: def.name, task: subTask, report });
        }
        return `[子智能体报告 · ${def.name}（${def.tag}）]\n${report}`;
      },
    };
  }

  // 从工具参数里取「目标文件路径」，用于幂等账本比对产物是否已满足（不依赖 tools.js 导出，保持跨模块解耦）
  function extractFilePath(args) {
    const a = args && typeof args === 'object' ? args : {};
    for (const k of ['path', 'out', 'db']) if (typeof a[k] === 'string' && a[k].trim()) return a[k].trim();
    return '';
  }

  // 同一轮里：dispatch_subagent 并发；只读工具并发；写/执行串行。
  // 结果仍按调用原顺序写回对话，两种协议的 tool_use/tool_result 配对都不受影响。
  //
  // P0 执行内核接线点：每次调用都走「调用前契约校验 → 预算扣减 → 执行 → 调用后核验」，
  // 并把调用前状态 / 调用后状态 / 理由 / 风险等级 / 幂等键 / 副作用摘要写进版本化审计轨迹。
  async function runToolCalls(calls, turn, exec) {
    const fs = getFs();
    const out = new Array(calls.length);
    const waveRuns = [];
    const toolDefByName = new Map(exec.toolList.map((t) => [t.name, t]));
    // Progressive disclosure: reading a guide/schema appends its tool group after the stable core prefix.
    // Full tool schemas remain absent until search→read or an explicit TOOL_NOT_MOUNTED fallback.
    exec.skillsRead ||= new Map();
    exec.toolLibraryReads ||= new Set();
    exec.toolLibrarySearchResults ||= new Set();
    exec.pureResults ||= new Map();
    exec.effectJournal ||= createEffectJournal();
    const mountDeferredNames = (names) => {
      const expanded = new Set();
      for (const raw of Array.isArray(names) ? names : []) {
        const name = String(raw || '');
        const group = TOOL_MOUNT_GROUP_BY_TOOL[name];
        const members = group ? TOOL_MOUNT_GROUPS[group] : [name];
        for (const member of members || []) expanded.add(member);
      }
      const mounted = [];
      for (const name of expanded) {
        if (toolDefByName.has(name)) continue;
        const def = exec.deferredTools instanceof Map ? exec.deferredTools.get(name) : null;
        if (!def) continue; // 能力掩码裁掉的工具不在 deferredTools 里：绝不复活
        exec.deferredTools.delete(name);
        if (!exec.toolList.some((t) => t && t.name === name)) exec.toolList.push(def);
        toolDefByName.set(name, def);
        const pending = exec.toolSelection && exec.toolSelection.deferred;
        const at = Array.isArray(pending) ? pending.findIndex((d) => d && d.name === name) : -1;
        if (at >= 0) pending.splice(at, 1);
        mounted.push(name);
      }
      return { mounted, usable: [...expanded].filter((name) => toolDefByName.has(name)) };
    };
    const skillFollowUp = (result) => {
      const info = skillToolsFromResult(result);
      if (!info) {
        const read = [...exec.skillsRead.keys()];
        return read.length ? `\n\n[执行内核] 本轮已读取过技能 ${read.join('、')}（正文在上文，所需工具已挂载）；不要重复检索，直接调用工具完成任务。` : '';
      }
      exec.skillsRead.set(info.id, info.tools);
      const { mounted, usable } = mountDeferredNames(info.tools);
      if (mounted.length) exec.machine.audit.record('tool-skill-mount', { skill: info.id, tools: mounted });
      return usable.length ? `\n\n[执行内核] 技能 ${info.id} 已加载${mounted.length ? `，所需工具组 ${mounted.join('、')} 已挂载到本轮工具表` : ''}。下一步直接调用 ${usable[0]} 完成任务，不要再检索或重复读取本技能。` : '';
    };
    const toolLibraryFollowUp = (result) => {
      const info = toolDefinitionFromResult(result);
      if (!info) return exec.toolLibraryReads.size ? `\n\n[执行内核] 工具 Schema 已在上文，所需工具组已挂载；现在直接调用工具，不要再次检索或读取。` : '';
      exec.toolLibraryReads.add(info.name);
      const { mounted, usable } = mountDeferredNames([info.name]);
      if (mounted.length) exec.machine.audit.record('tool-directory-mount', { requested: info.name, tools: mounted });
      return usable.length ? `\n\n[执行内核] 已读取 ${info.name} 的完整 Schema${mounted.length ? `，工具组 ${mounted.join('、')} 已挂载到本轮工具表` : ''}。下一步直接调用 ${info.name}，不要重复搜索/读取。` : '';
    };
    const rememberPure = (key, result, fsAfterDigest) => {
      const text = String(result == null ? '' : result);
      if (text.length > 24000) return;
      // 失败结构（错误码 / 可重试）不得缓存，否则补做前置步骤后再次调用会被回放旧的报错
      if (/"code"\s*:\s*"[A-Z_]+"|"retryable"\s*:\s*true/.test(text)) return;
      exec.pureResults.set(key, { text, fs: fsAfterDigest });
      while (exec.pureResults.size > 48) exec.pureResults.delete(exec.pureResults.keys().next().value);
    };
    if (exec.machine.canTransition(EXECUTION_STATES.TOOL_PENDING)) {
      exec.machine.transition(EXECUTION_STATES.TOOL_PENDING, `模型请求 ${calls.length} 次工具调用`, { tools: calls.map((c) => c.name) });
    }
    exec.machine.transition(EXECUTION_STATES.TOOL_RUNNING, `开始执行 ${calls.length} 次调用（依赖图调度 ${planToolWaves(calls).length} 波：${planToolWaves(calls).map((b) => `${b.kind}×${b.indices.length}`).join('+')}）`);

    const recordBlocked = (call, { reason, failure, risk, idempotencyKey, notes = [] }) => {
      // 调用前被拦截也算失败：写回 call，界面重建芯片后仍显示 ✗（而不是按结果文本猜）
      call.status = 'error';
      call.errorNote = String(reason || '调用前被拦截').slice(0, 200);
      if (call.durationMs == null) call.durationMs = 1;
      const run = exec.machine.beginToolRun({ callId: call.id, name: call.name, args: call.args, reason, risk, idempotencyKey });
      const closed = exec.machine.endToolRun(run, { status: 'blocked', failure, notes });
      waveRuns.push(closed);
      if (idempotencyKey) exec.seenIdempotency.set(idempotencyKey, { status: 'blocked', index: closed.index });
      return closed;
    };

    const runCall = async (call) => {
      const fs = call.args?.scope === 'project' ? createProjectFS(store) : getFs();
      if (turn.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      emit('onToolStart', call);
      if (call.args?.scope === 'project') {
        try { fs.export(); }
        catch (error) {
          const message = `项目存储暂不可用：${error.message || error}`;
          emit('onToolEvent', call, { status: 'error', note: message });
          return JSON.stringify({ code: 'PROJECT_STORAGE_UNAVAILABLE', retryable: true, message });
        }
      }
      let toolDef = toolDefByName.get(call.name) || null;

      // ①a Machine-readable lazy-mount fallback. Normal routing happens before the first model request;
      // this branch is only for a model that names an allowed deferred tool without reading its schema.
      if (!toolDef && exec.deferredTools instanceof Map && exec.deferredTools.has(call.name)) {
        const { mounted } = mountDeferredNames([call.name]);
        exec.machine.audit.record('tool-lazy-mount', { name: call.name, groupMounted: mounted, mountedCount: exec.toolList.length });
        emit('onToolEvent', call, { status: 'error', note: 'TOOL_NOT_MOUNTED（已挂载，可重试一次）' });
        recordBlocked(call, {
          reason: 'TOOL_NOT_MOUNTED',
          failure: {
            kind: 'ENVIRONMENT', label: '工具未挂载', handling: '内核已挂载该能力及其工作流组；可安全重试一次',
            retryable: true, maxRetries: 1, verifyFirst: false,
            guidance: `机器码 TOOL_NOT_MOUNTED：下一次请求已附加 ${mounted.join('、') || call.name} 的 Schema；仅重试一次后继续任务。`,
          },
          risk: { level: 'L0', levelLabel: '未执行', reasons: ['工具本轮未启用'], hasExternalSideEffect: false, irreversible: false, requiresConfirmation: false },
          notes: ['TOOL_NOT_MOUNTED'],
        });
        return JSON.stringify({
          code: 'TOOL_NOT_MOUNTED', tool: call.name, retryable: true,
          mounted: mounted.length ? mounted : [call.name],
          retry: 'The tool schema is attached to the next request. Retry this tool once, then continue; do not repeat the mount request.',
        });
      }
      if (!toolDef) {
        const dropped = (exec.toolWhitelist?.dropped || []).find((item) => item?.name === call.name);
        if (dropped) {
          recordBlocked(call, {
            reason: 'TOOL_UNAVAILABLE',
            failure: { kind: 'PERMISSION', label: '工具不可用', handling: '能力白名单已裁剪，不可挂载或重试', retryable: false, maxRetries: 0, verifyFirst: false, guidance: `该工具被能力策略裁剪：${dropped.reason || '原因未记录'}` },
            risk: { level: 'L0', levelLabel: '未执行', reasons: ['能力白名单已裁剪'], hasExternalSideEffect: false, irreversible: false, requiresConfirmation: false },
            notes: ['TOOL_UNAVAILABLE'],
          });
          return JSON.stringify({ code: 'TOOL_UNAVAILABLE', tool: call.name, retryable: false, reason: dropped.reason || 'capability-filtered' });
        }
      }

      // ①b 技能库调用上限：技能正文都在上文，第 7 次起不再执行，逼模型动手或如实说明阻碍
      if (call.name === 'skill_library' && (exec.skillCalls = (exec.skillCalls || 0) + 1) > SKILL_CALLS_PER_TURN) {
        emit('onToolEvent', call, { status: 'error', note: '技能检索次数已达上限' });
        recordBlocked(call, {
          reason: `本轮 skill_library 已调用 ${SKILL_CALLS_PER_TURN} 次`,
          failure: { kind: 'PERMISSION', label: '检索次数上限', handling: '不执行：技能内容已在上文', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '停止检索，直接调用已挂载的工具完成任务。' },
          risk: { level: 'L0', levelLabel: '未执行', reasons: ['技能检索次数上限'], hasExternalSideEffect: false, irreversible: false, requiresConfirmation: false },
        });
        const read = [...exec.skillsRead.entries()].map(([id, tools]) => `${id}（${tools.join('、') || '-'}）`).join('；');
        return `⛔ 执行内核：本轮 skill_library 已调用 ${SKILL_CALLS_PER_TURN} 次，不再执行。${read ? `已读取：${read}，正文都在上文。` : ''}停止检索/读取，直接调用工具完成任务；确实无法完成就向用户说明阻碍。`;
      }

      // ① 参数 JSON 都没解析出来 → 回喂纠错，绝不产生副作用（不进契约层）
      if (hasBadArgs(call)) {
        emit('onToolEvent', call, { status: 'error', note: '参数解析失败' });
        recordBlocked(call, {
          reason: '模型给出的工具参数不是合法 JSON',
          failure: { kind: 'INVALID_ARGS', label: '参数错误', handling: '修正参数后最多重试一次', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '把参数改成合法 JSON 后重新调用。' },
          risk: { level: 'L0', levelLabel: '参数未解析', reasons: ['参数不是合法 JSON'], hasExternalSideEffect: false, irreversible: false, requiresConfirmation: false },
        });
        return `工具参数不是合法 JSON，原始内容：${String(call.args.__raw).slice(0, 500)}。请修正参数后重新调用。`;
      }

      // ② 调用前契约校验：Schema / 能力掩码 / 能力约束 / 预算 / 幂等键（同一份判决同时进审计）

      let checkedArgs;
      try { checkedArgs = prepareCommandArgs(call.name, call.args, fs); }
      catch (err) {
        recordBlocked(call, { reason: err.message, failure: { kind: 'INVALID_ARGS', label: '源码参数无效', retryable: false, maxRetries: 0, verifyFirst: false }, notes: ['source-invalid'] });
        return `工具执行失败: ${err.message}`;
      }

      const pre = validateToolCallPre({
        name: call.name,
        args: checkedArgs,
        toolDef,
        tools: exec.toolList,
        capabilities: exec.capabilities,
        budget: exec.budgetGov,
        seenIdempotency: exec.seenIdempotency,
        turnBudget: { turnId: exec.execCtx.turnId },
      });

      // Cloudflare vision POSTs consume Neurons: never automatically replay an
      // ambiguous outcome, including after refresh. Pure local OCR stays pure.
      if ((turn.gatewayId === 'cloudflare' || turn.visionModel === GROK_SENSITIVE_VISION_MODEL || (turn.visionModel === VISION_MODE_NATIVE && String(turn.model || '').trim() === GROK_SENSITIVE_VISION_MODEL)) && ['analyze_image', 'analyze_svg', 'analyze_pdf'].includes(call.name) && pre.contract?.external) {
        pre.contract = { ...pre.contract, idempotent: false, retryPolicy: 'never' };
      }
      const risk = classifyToolRisk({ name: call.name, args: checkedArgs, contract: pre.contract, fs, userText: exec.execCtx.userIntent });
      exec.machine.audit.record('tool-preflight', {
        name: call.name, decision: pre.decision, errors: pre.errors.map((e) => e.id),
        riskLevel: risk.level, riskReasons: risk.reasons, requiresConfirmation: risk.requiresConfirmation,
        idempotencyKey: pre.idempotencyKey, budgetRemaining: exec.budgetGov.remaining('toolCalls'),
      });

      if (!pre.ok) {
        emit('onToolEvent', call, { status: 'error', note: pre.errors.map((e) => e.detail).join('；') });
        const budgetBlocked = pre.errors.some((e) => e.id === 'budget-tool-calls-exhausted' || e.id === 'budget-tokens-exhausted');
        recordBlocked(call, {
          reason: `调用前校验未通过：${pre.errors.map((e) => e.id).join(', ')}`,
          failure: {
            kind: budgetBlocked ? 'ENVIRONMENT' : 'PERMISSION',
            label: budgetBlocked ? '预算耗尽' : '契约/能力拦截',
            handling: '不重试：按裁决原因改道或如实披露',
            retryable: false, maxRetries: 0, verifyFirst: false,
            guidance: pre.errors.map((e) => e.recovery).filter(Boolean).join('；') || '换用其它可用工具或调整参数。',
            idempotencyKey: pre.idempotencyKey,
          },
          risk, idempotencyKey: pre.idempotencyKey, notes: pre.errors.map((e) => e.id),
        });
        return budgetBlocked
          ? `${pre.message}\n${formatBudgetLedger(exec.budgetGov)}\n${formatBudgetRecovery(pre.errors.some((e) => e.id === 'budget-tokens-exhausted') ? 'tokens' : 'toolCalls', exec.budgetGov)}`
          : pre.message;
      }

      // ②b 幂等回放裁决（P1）：同一个逻辑操作不重复执行——满足则复用，不确定则先核验，外部副作用重复则拦截
      const opKey = operationKey({ toolName: call.name, args: checkedArgs, sessionId: exec.execCtx.sessionId });
      const journaled = requiresEffectJournal(call.name, checkedArgs, pre.contract);
      const effectFingerprint = journaled ? operationKey({ toolName: call.name, args: checkedArgs }) : '';
      let journalEntry = null;
      if (journaled) {
        try { journalEntry = exec.effectJournal.lookup(opKey, { fingerprint: effectFingerprint, knownSessions: (store.state.sessions || []).map(session => session.id) }); }
        catch (error) {
          const message = `外部操作未执行：${error.message || error}`;
          recordBlocked(call, { reason: message, failure: { kind: 'ENVIRONMENT', label: '日志不可用', retryable: false }, risk, idempotencyKey: pre.idempotencyKey });
          return `⛔ ${message}`;
        }
      }
      // An unresolved durable record takes precedence over an optimistic in-memory result.
      let requiresRetryConfirmation = false;
      const memoryEntry = exec.ledger.lookup(opKey);
      const ledgerEntry = memoryEntry?.status === 'in-flight' && exec.inflight.has(opKey) ? memoryEntry
        : journalEntry?.status === 'uncertain' ? journalEntry : (memoryEntry || journalEntry);
      // Git status/log/etc are fresh observations, never cached or blocked by
      // stale uncertain ledger entries created by older versions.
      if (ledgerEntry && !(call.name === 'run_git' && pre.contract?.sideEffect === 'none')) {
        const targetPath = (pre.contract && pre.contract.sideEffect === 'filesystem') ? (extractFilePath(call.args) || '') : '';
        const filesNow = fs.export();
        const currentArtifactDigest = targetPath && Object.prototype.hasOwnProperty.call(filesNow, targetPath)
          ? digestArtifact(filesNow[targetPath]).digest : null;
        const replay = planReplay({
          entry: ledgerEntry, contract: pre.contract,
          userText: exec.execCtx.userIntent, currentArtifactDigest,
          currentTurnId: exec.execCtx.turnId,
        });
        requiresRetryConfirmation = replay.requireReconfirmation === true;
        exec.machine.audit.record('idempotency-replay', {
          name: call.name, key: pre.idempotencyKey, entryStatus: ledgerEntry.status, decision: replay.decision, reason: replay.reason,
        });
        // 只读调用的同轮复用以「文件系统没变」为前提：中途有写入（如先 read 再改再 read）→ 当作新调用重跑，不回放旧内容
        const pureHit = replay.decision === 'reuse' && ledgerEntry.status !== 'in-flight' && exec.pureResults.get(opKey);
        if (replay.decision === 'reuse' && ledgerEntry.status !== 'in-flight' && pre.contract?.sideEffect === 'none' && (!pureHit || call.name === 'get_current_time')) {
          replay.decision = 'allow'; replay.reason = '只读结果不可用或必须实时读取，重新执行';
        }
        if (pureHit && pureHit.fs !== fsDigest(fs.export()).digest) {
          exec.pureResults.delete(opKey);
          replay.decision = 'allow';
          replay.reason = '同轮只读调用之后文件系统已变化，按新调用重新执行';
        }
        if (replay.decision === 'reuse' && ledgerEntry.status === 'in-flight' && exec.inflight.has(opKey)) {
          const shared = await exec.inflight.get(opKey);
          const run0 = exec.machine.beginToolRun({ callId: call.id, name: call.name, args: call.args, reason: `并发同键调用：复用同一次执行（${replay.reason}）`, risk, idempotencyKey: pre.idempotencyKey });
          run0.opKey = opKey;
          const prior = exec.ledger.lookup(opKey);
          const failed = !prior || prior.status !== 'succeeded';
          const failure = failed ? { kind: 'SIDE_EFFECT_UNCERTAIN', label: '原调用未确认成功', verifyFirst: true, retryable: false } : null;
          if (failed) { call.status = 'error'; call.errorNote = '原调用未确认成功，请先核验'; }
          const closed0 = exec.machine.endToolRun(run0, { status: failed ? 'failed' : 'succeeded', failure, notes: ['duplicate-in-flight'] });
          waveRuns.push(closed0);
          return `${shared}\n\n[执行内核] 本次调用与同轮的另一处调用幂等键相同（${pre.idempotencyKey}），已复用同一次执行结果，未重复落副作用。`;
        }
        if (replay.decision === 'reuse' && ledgerEntry.status === 'in-flight') {
          recordBlocked(call, { reason: '同键调用尚未确认完成，不能假称成功', failure: { kind: 'SIDE_EFFECT_UNCERTAIN', label: '操作状态不确定', verifyFirst: true, retryable: false }, risk, idempotencyKey: pre.idempotencyKey });
          return '⛔ 同键调用仍在执行或结果尚未落定，请等待并核验，不要重复提交。';
        }
        if (replay.decision === 'reuse') {
          const run1 = exec.machine.beginToolRun({ callId: call.id, name: call.name, args: call.args, reason: `幂等复用：${replay.reason}`, risk, idempotencyKey: pre.idempotencyKey });
          exec.machine.endToolRun(run1, { status: 'succeeded', notes: ['idempotent-reuse'] });
          waveRuns.push(run1);
          const cached = pre.contract && pre.contract.sideEffect === 'none' ? exec.pureResults.get(opKey) : null;
          if (cached) {
            return `[执行内核 · 幂等复用] 同一轮内已执行过完全相同的只读调用，下面原样附上次结果；不要再次调用，直接进入下一步。\n${cached.text}${call.name === 'skill_library' ? skillFollowUp(cached.text) : call.name === 'tool_library' ? toolLibraryFollowUp(cached.text) : ''}`;
          }
          return `[执行内核 · 幂等复用] ${replay.reason}。${replay.guidance || ''}${ledgerEntry.resultDigest ? `（上次结果摘要 ${ledgerEntry.resultDigest}）` : ''}`;
        }
        if (replay.decision === 'verify-first' || replay.decision === 'block') {
          const isVerify = replay.decision === 'verify-first';
          emit('onToolEvent', call, { status: 'error', note: replay.reason });
          recordBlocked(call, {
            reason: replay.reason,
            failure: {
              kind: isVerify ? 'SIDE_EFFECT_UNCERTAIN' : 'PERMISSION',
              label: isVerify ? '副作用不确定' : '重复副作用拦截',
              handling: isVerify ? '禁止盲目重试：先核验目标状态' : '不重复执行：避免重复扣费 / 重复提交',
              retryable: false, maxRetries: 0, verifyFirst: isVerify,
              guidance: replay.guidance || '',
            },
            risk, idempotencyKey: pre.idempotencyKey, notes: [`idem-${replay.decision}`],
          });
          return `⛔ 执行内核（幂等账本）拦截：${replay.reason}。\n${replay.guidance || ''}`;
        }
      }

      // ②c 授权复核（P2）：每次调用都重新读一遍用户决定。
      // 之前「允许本会话」只活在内存闸门里，用户在第二步撤销授权不会被任何人读到——
      // 撤权和授权必须一样即时生效，否则「可停止」只是纸面属性。
      const approvals = (store.state.settings.toolApprovals || {});
      const approval = approvals[call.name];
      if (approval === 'deny') {
        exec.machine.audit.record('approval-denied', { name: call.name, source: 'settings.toolApprovals' });
        recordBlocked(call, {
          reason: '用户已撤销对该工具的授权',
          failure: { kind: 'PERMISSION', label: '授权已撤销', handling: '不执行：授权被用户撤销后立即生效', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '不要重试；如需继续，请向用户说明目的并请其重新授权。' },
          risk, idempotencyKey: pre.idempotencyKey, notes: ['approval-revoked'],
        });
        return `⛔ ${call.name} 的授权已被用户撤销，本次未执行。请说明目的并请用户重新授权后再试。`;
      }

      // ②d 自动审批（codex-auto-review，L2/L3）：先由独立审批模型裁决，再决定要不要人工确认。
      //   deny  → 直接拦截（可在设置中关闭该层）；
      //   allow → 放行并跳过人工确认弹窗；
      //   ask / 审核不可用 → 强制落回下面的人工确认（fail-closed，即使生效档位为 observe）。
      // Bind a pending decision to the files the user was asked to approve.
      // External filesystem changes cannot be atomically locked by the browser.
      const guardedPaths = pre.contract?.sideEffect === 'filesystem' && !['local_files', 'run_git'].includes(call.name)
        ? ['path', 'out', 'db', 'from', 'to', 'source_path'].filter(k => typeof checkedArgs[k] === 'string' && normalizeFsPath(checkedArgs[k])) : [];
      const fileFingerprint = () => guardedPaths.map(k => {
        const path = normalizeFsPath(checkedArgs[k]);
        const files = (k === 'source_path' && checkedArgs.scope === 'project' ? getFs() : fs).export();
        return [k, path, Object.prototype.hasOwnProperty.call(files, path) ? digestArtifact(files[path]).digest : null];
      });
      const approvedFiles = JSON.stringify(fileFingerprint());
      const remoteGit = call.name === 'run_git' && checkedArgs.scope !== 'project' && /\b(?:push|pull|fetch|clone|remote|submodule|ls-remote)\b/i.test(String(checkedArgs.command || ''));
      const onceOnly = localMachineMustConfirm(call.name, checkedArgs) || call.name === 'curl' || risk.irreversible || remoteGit || requiresRetryConfirmation;
      let autoReviewAllowed = false;
      let autoReviewForcesConfirm = false;
      const sessionAllowedNow = approval === 'allow-session' || exec.confirmGate.isSessionAllowed(call.name);
      if (!onceOnly && shouldAutoReview({ enabled: store.state.settings.autoReview !== false, gatewayId: turn.gatewayId, risk, sessionAllowed: sessionAllowedNow })) {
        const lastUser = [...store.state.messages].reverse().find((m) => m.role === 'user');
        const review = await reviewToolCall({ apiKey: turn.apiKey, call, risk, userRequest: lastUser ? lastUser.text : '', signal: turn.signal });
        exec.machine.audit.record('auto-review', {
          name: call.name, outcome: review.outcome, riskLevel: review.riskLevel || risk.level,
          userAuthorization: review.userAuthorization || 'unknown', ok: !!review.ok, reason: review.reason || '',
          latencyMs: review.latencyMs,
        });
        if (review.outcome === 'deny') {
          recordBlocked(call, {
            reason: `自动审批拒绝：${review.rationale || '未给出理由'}`,
            failure: { kind: 'PERMISSION', label: '自动审批拒绝', handling: '不执行：审批层判定为不应执行', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '不要重试同一操作；换用更安全的方式，或请用户明确授权。' },
            risk, idempotencyKey: pre.idempotencyKey, notes: ['auto-review-deny'],
          });
          return `⛔ 自动审批拒绝了 ${call.name}：${review.rationale || '未给出理由'}。本次未执行，请不要重复同一操作；如确需执行，请先征得用户明确授权。`;
        }
        if (review.outcome === 'allow') {
          autoReviewAllowed = true;
          risk.autoReviewed = 'allow';
        } else {
          autoReviewForcesConfirm = true;
        }
      }

      // ③ 交互确认（P1/P2）：L2/L3 按生效档位停下来等用户决定；无人应答或超时一律按拒绝（fail-closed）
      // 生效档位可能来自策略实验变体（未开灰度时等于用户设置，行为不变）
      const guardMode = exec.effectiveGuard || 'observe';
      const sessionAllowedBySettings = approval === 'allow-session';
      const needHumanConfirm = !autoReviewAllowed
        && (autoReviewForcesConfirm || guardRequiresConfirmation({ guard: guardMode, risk }))
        // 本机 shell / 本机文件操作：无论档位与自动审批都必须人工确认（fail-closed；&& 优先于 ||，既有语义不变）
        || onceOnly;
      if (needHumanConfirm && (onceOnly || (!sessionAllowedBySettings && !exec.confirmGate.isSessionAllowed(call.name)))) {
        call._confirmOnceOnly = onceOnly;
        const request = formatConfirmationRequest({
          name: call.name, args: call.args,
          reason: risk.reasons[0] || '', impact: undefined,
          reversibility: call.name === 'curl' || risk.irreversible || remoteGit ? '可能产生不可自动恢复或撤销的操作' : undefined,
        }) + (call.name === 'run_git' ? `\n本次 Git 命令（仅本次授权）：\n${String(call.args?.command || '')}` : '') + (call.name === 'local_desktop' ? `\n本次桌面操作（仅本次授权）：\n${JSON.stringify(call.args, null, 2).slice(0, 4000)}` : '') + (call.name === 'execute_sql' ? `\n本次 SQL（仅本次授权）：\n${String(call.args?.sql || '').slice(0, 4000)}` : '') + (requiresRetryConfirmation && call.name === 'generate_image' ? `\n本次生图提示词（最多展示前 2000 字）：\n${String(call.args?.prompt || '').slice(0, 2000)}` : '') + (requiresRetryConfirmation ? '\n用户声明已核验上次操作未生效；再次提交仍可能产生重复费用或副作用，请逐次确认。' : '') + (call.name === 'run_shell' ? `\n本次命令（仅本次授权）：\n${String(call.args?.command || '')}` : '') + (call.name === 'curl' ? `\n完整请求参数（会发送至中继与目标）：\n${JSON.stringify(call.args, null, 2)}` : '')
          + (call.name === 'local_files' ? `\n本次本机操作（仅本次授权）：\n${JSON.stringify({ action: call.args?.action, path: call.args?.path || '.', dest: call.args?.dest, encoding: call.args?.encoding, overwrite: call.args?.overwrite, recursive: call.args?.recursive, sandbox_path: call.args?.sandbox_path, content_preview: typeof call.args?.content === 'string' ? call.args.content.slice(0, 2000) : undefined, content_truncated: typeof call.args?.content === 'string' && call.args.content.length > 2000 }, null, 2)}` : '');
        const confirmKey = `cf-${exec.execCtx.turnId}-${call.id || call.name}`;
        exec.machine.audit.record('confirmation-requested', { name: call.name, key: confirmKey, riskLevel: risk.level, guardMode, reasons: risk.reasons });
        const decisionPending = exec.confirmGate.wait({ key: confirmKey, tool: call.name, requestText: request, onceOnly });
        emit('onConfirmationRequest', call, request, confirmKey);
        const decisionRec = await decisionPending;
        exec.machine.audit.record('confirmation-decision', {
          name: call.name, key: confirmKey, decision: decisionRec.decision,
          reason: decisionRec.reason || '', waitedMs: decisionRec.waitedMs,
        });
        emit('onConfirmationResolved', call, decisionRec);
        if (decisionRec.decision !== CONFIRMATION_DECISIONS.ALLOW_ONCE && (decisionRec.decision !== CONFIRMATION_DECISIONS.ALLOW_SESSION || onceOnly)) {
          recordBlocked(call, {
            reason: `用户未放行（${decisionRec.decision}）`,
            failure: { kind: 'PERMISSION', label: '未获确认', handling: '不执行：用户未允许该高风险操作', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '不要重试该调用；如确实需要，请说明影响并请用户明确同意。' },
            risk, idempotencyKey: pre.idempotencyKey, notes: [`confirm-${decisionRec.decision}`],
          });
          return `⏸ ${formatConfirmationDecision(decisionRec)}：${call.name} 未执行。请不要重复请求同一操作（除非用户明确要求）。`;
        }
        risk.confirmed = true;
        risk.confirmationDecision = decisionRec.decision;
        if (decisionRec.decision === 'allow-session' && call.name !== 'curl') {
          // 「本会话允许该工具」写进设置层：既能跨轮生效，也能被用户显式撤销（settings.toolApprovals）
          store.state.settings.toolApprovals = { ...(store.state.settings.toolApprovals || {}), [call.name]: 'allow-session' };
        }
        emit('onToolEvent', call, { status: 'running', note: `用户已放行（${decisionRec.decision}）` });
      }

      // ④ 预算扣减：工具调用 /（如有）外部副作用 —— 扣减失败即拒绝，不再执行
      const spendTool = exec.budgetGov.spend('toolCalls', 1, { tool: call.name });
      if (!spendTool.ok) {
        recordBlocked(call, {
          reason: '工具调用预算耗尽',
          failure: { kind: 'ENVIRONMENT', label: '预算耗尽', handling: '不重试：本轮预算已用尽', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '给出阶段性结论并披露未完成部分。' },
          risk, idempotencyKey: pre.idempotencyKey, notes: ['budget-tool-calls-exhausted'],
        });
        return `⛔ 执行内核：${spendTool.reason}。请立即收敛结论并如实披露未完成的部分。\n${formatBudgetLedger(exec.budgetGov)}\n${formatBudgetRecovery('toolCalls', exec.budgetGov)}`;
      }
      exec.machine.audit.record('budget-spend', {
        channel: 'toolCalls', amount: 1, spent: spendTool.spent,
        limit: exec.budgetGov.budget.maxToolCalls, tool: call.name,
      });
      if (risk.hasExternalSideEffect) {
        const spendExt = exec.budgetGov.spend('externalSideEffects', 1, { tool: call.name });
        if (!spendExt.ok) {
          // P2 修正：外部副作用预算耗尽之前只是「不记账、照发」——等于预算声明挂空。
          // 跨边界调用一旦发出就无法收回，必须在扣减失败时当场拒绝，而不是事后才发现超支。
          recordBlocked(call, {
            reason: '外部副作用预算耗尽',
            failure: { kind: 'ENVIRONMENT', label: '预算耗尽', handling: '不重试：本轮外部副作用额度已用尽', retryable: false, maxRetries: 0, verifyFirst: false, guidance: '不要改参数重试该调用；给出阶段性结论并说明还有哪些外部动作未执行。' },
            risk, idempotencyKey: pre.idempotencyKey, notes: ['budget-external-side-effects-exhausted'],
          });
          return `⛔ 执行内核：${spendExt.reason}。该调用跨越外部边界，发出即不可撤回，已在本轮额度用尽时拦下。\n${formatBudgetLedger(exec.budgetGov)}\n${formatBudgetRecovery('externalSideEffects', exec.budgetGov)}`;
        }
        exec.machine.audit.record('budget-spend', {
          channel: 'externalSideEffects', amount: 1, spent: spendExt.spent,
          limit: exec.budgetGov.budget.maxExternalSideEffects, tool: call.name,
        });
      }

      if (turn.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const freshRisk = classifyToolRisk({ name: call.name, args: checkedArgs, contract: pre.contract, fs, userText: exec.execCtx.userIntent });
      const revoked = store.state.settings.toolApprovals?.[call.name] === 'deny';
      const raised = JSON.stringify(fileFingerprint()) !== approvedFiles || ['L0', 'L1', 'L2', 'L3'].indexOf(freshRisk.level) > ['L0', 'L1', 'L2', 'L3'].indexOf(risk.level) || (freshRisk.irreversible && !risk.irreversible);
      if (revoked || raised) {
        const message = revoked ? '等待期间工具授权已撤销' : '等待期间目标状态变化，风险已升高；请重新评估并确认';
        recordBlocked(call, { reason: message, failure: { kind: 'PERMISSION', label: '执行前状态变化', retryable: false }, risk: freshRisk, idempotencyKey: pre.idempotencyKey });
        return `⛔ ${message}，本次未执行。`;
      }
      if (journaled) {
        try {
          if (requiresRetryConfirmation && journalEntry?.key && journalEntry.key !== opKey) exec.effectJournal.settle(journalEntry.key, 'failed');
          exec.effectJournal.begin({ key: opKey, tool: call.name, turnId: exec.execCtx.turnId, sessionId: exec.execCtx.sessionId, fingerprint: effectFingerprint });
        }
        catch (error) {
          const message = `外部操作未执行：无法写入防重复日志（${error.message || error}）`;
          recordBlocked(call, { reason: message, failure: { kind: 'ENVIRONMENT', label: '日志不可用', retryable: false }, risk, idempotencyKey: pre.idempotencyKey });
          return `⛔ ${message}`;
        }
      }
      // ⑤ 执行 + 调用后核验（含契约允许的退避重试，绝不盲目重试）
      const run = exec.machine.beginToolRun({
        callId: call.id, name: call.name, args: call.args,
        reason: `契约允许（${pre.contract ? pre.contract.sideEffect : 'unknown'} 副作用 · 超时 ${pre.contract ? pre.contract.timeoutMs : '-'}ms）· 风险 ${risk.level}`,
        risk, idempotencyKey: pre.idempotencyKey,
      });
      const toolCtx = { ...toolCtxFor(call, turn, exec), execution: exec.execCtx, localFileApproved: call.name === 'local_files' && risk.confirmed === true && risk.confirmationDecision === 'allow-once' };
      // 幂等账本：执行前登记（in-flight），并发同键调用会命中上面的复用分支
      exec.ledger.claim(opKey, { tool: call.name, turnId: exec.execCtx.turnId, argsSummary: summarizeArgs(call.name, call.args) });
      // 快照必须在启动执行之前取（否则 await 之前的同步写入会让前后快照一致，diff 为空）
      const auditFs = call.args?.scope === 'project' ? toolCtx.projectFs : fs;
      let filesBefore = auditFs.export();
      let fsBefore = fsDigest(filesBefore);
      // P2 故障注入（默认不装配）：只在显式开启时给这一次调用挂上故障
      const injectedFault = exec.faultInjector ? exec.faultInjector.beforeToolCall({ name: call.name, args: call.args }) : null;
      let execError = null;
      const inflightPromise = (async () => {
        try {
          const raw = String(await executeTool(call.name, checkedArgs, toolCtx));
          if (injectedFault && exec.faultInjector) {
            const mutated = exec.faultInjector.afterToolResult({ fault: injectedFault, result: raw, name: call.name });
            if (mutated.error) throw mutated.error;
            exec.faultNote = [exec.faultNote, mutated.note].filter(Boolean).join('\n');
            return mutated.result;
          }
          return raw;
        } catch (err) {
          execError = err;
          return `工具执行失败: ${err && err.message ? err.message : String(err)}`;
        }
      })();
      exec.inflight.set(opKey, inflightPromise);
      const t0 = Date.now();
      const waitMark = taskClockMark();
      let result = '';
      try {
        result = await inflightPromise;
      } catch (err) {
        execError = err;
        result = `工具执行失败: ${err && err.message ? err.message : String(err)}`;
      } finally {
        exec.inflight.delete(opKey);
      }
      let filesAfter = auditFs.export();
      let fsAfter = fsDigest(filesAfter);
      let delta = diffFileState(filesBefore, filesAfter);
      let post = validateToolResultPost({
        name: call.name, args: call.args, contract: pre.contract, result, ok: !execError && call.sandboxOk !== false && call.status !== 'error',
        durationMs: Date.now() - t0, fsBefore, fsAfter, error: execError,
        timedOut: !call.sandboxBootstrapFailed && /超时|timed out|timeout/i.test(String(result)),
      });
      let failure = post.failureKind;
      let retried = false;
      let retryNote = '';

      // 契约允许（幂等 + 可退避）的暂时性失败：内核有限退避重试一次；否则交给模型决策
      if (failure && failure.retryable && exec.budgetGov.canSpend('retries', 1).ok) {
        exec.machine.transition(EXECUTION_STATES.RETRY_PENDING, `${call.name} 判定为${failure.label}，按契约退避重试（幂等键 ${pre.idempotencyKey}）`);
        const spendRetry = exec.budgetGov.spend('retries', 1, { tool: call.name });
        if (spendRetry.ok) {
          exec.machine.audit.record('budget-spend', {
            channel: 'retries', amount: 1, spent: spendRetry.spent,
            limit: exec.budgetGov.budget.maxRetries, tool: call.name,
          });
        }
        emit('onToolEvent', call, { status: 'running', note: `第 1 次失败（${failure.label}），按契约自动重试 1 次` });
        await sleep(600);
        exec.machine.transition(EXECUTION_STATES.TOOL_RUNNING, `${call.name} 重试第 1 次`);
        const tR = Date.now();
        filesBefore = auditFs.export();
        fsBefore = fsDigest(filesBefore);
        try {
          result = await executeTool(call.name, checkedArgs, toolCtx);
          execError = null;
        } catch (err) {
          execError = err;
          result = `工具执行失败: ${err && err.message ? err.message : String(err)}`;
        }
        filesAfter = auditFs.export();
        fsAfter = fsDigest(filesAfter);
        delta = diffFileState(filesBefore, filesAfter);
        post = validateToolResultPost({
          name: call.name, args: call.args, contract: pre.contract, result, ok: !execError && call.sandboxOk !== false && call.status !== 'error',
          durationMs: Date.now() - tR, fsBefore, fsAfter, error: execError,
          timedOut: !call.sandboxBootstrapFailed && /超时|timed out|timeout/i.test(String(result)),
        });
        failure = post.failureKind;
        retried = true;
        retryNote = `\n[执行内核] 首次调用被判定为暂时性失败，已按契约幂等重试 1 次（幂等键 ${pre.idempotencyKey}）`;
      } else if (failure && failure.retryable) {
        exec.machine.audit.record('tool-retry-deferred', { name: call.name, idempotencyKey: pre.idempotencyKey, reason: '重试预算已用尽' });
      }

      const status = (execError || post.failureSignalled || post.failureKind) ? 'failed' : 'succeeded';
      // 把结论写回 call 本身：工具芯片重建（合并到同轮最后一条消息 / 刷新页面）后仍能显示 成功 / 失败 与耗时
      call.status = status === 'failed' ? 'error' : 'ok';
      call.durationMs = Math.max(1, Date.now() - t0 - taskClockSpan(waitMark));   // 本地小工具常在 1ms 内结束：记 1ms 而不是 0，界面上才有耗时可显示
      if (status === 'failed') call.errorNote = String((execError && execError.message) || '').slice(0, 200); // 不把失败归类标签当提示
      const closed = exec.machine.endToolRun(run, {
        status,
        failure,
        postValidation: post,
        fsDigestBefore: fsBefore.digest,
        fsDigestAfter: fsAfter.digest,
        recovered: retried && status === 'succeeded',
        notes: [
          ...(risk.confirmed ? ['confirmed'] : []),
          ...(retried ? ['auto-retry'] : []),
          ...post.issues.map((i) => i.id),
        ],
      });
      waveRuns.push(closed);
      exec.seenIdempotency.set(pre.idempotencyKey, {
        status: failure && failure.verifyFirst ? 'uncertain' : (status === 'failed' ? 'failed' : 'succeeded'),
        index: closed.index,
      });
      // P1 幂等账本落定：记录结果摘要与「本步产物」摘要，供下轮做复用/拦截裁决
      const primaryPath = delta.touched.length ? delta.touched[0] : extractFilePath(call.args);
      closed.changedFiles = delta.touched;
      closed.opKey = opKey;
      exec.ledger.settle(opKey, {
        status: failure && failure.verifyFirst ? 'uncertain' : (status === 'failed' ? 'failed' : 'succeeded'),
        tool: call.name,
        turnId: exec.execCtx.turnId,
        resultDigest: digestResultText(result).slice(0, 16),
        artifactPath: primaryPath || '',
        artifactDigest: primaryPath && Object.prototype.hasOwnProperty.call(filesAfter, primaryPath)
          ? digestArtifact(filesAfter[primaryPath]).digest : '',
        reason: failure ? `${failure.label}${failure.verifyFirst ? '（副作用不确定）' : ''}` : '',
      });
      if (journaled) {
        try { exec.effectJournal.settle(opKey, failure?.verifyFirst ? 'uncertain' : status); }
        catch (error) { exec.machine.audit.record('effect-journal-settle-error', { name: call.name, reason: String(error.message || error).slice(0, 160) }); }
      }
      exec.completedSteps.push({
        name: call.name,
        status,
        argsSummary: closed.argsSummary,
        artifacts: delta.touched,
        at: closed.startedAt,
      });
      for (const f of delta.added.concat(delta.changed)) {
        if (!exec.artifacts.some((a) => a.path === f.path)) exec.artifacts.push({ path: f.path, step: call.name });
      }
      exec.changedPaths.push(...delta.touched);

      // ⑥ 结果回喂模型：失败归类 + 恢复路径 + 副作用不确定的硬提示（禁止盲目重试）
      // 状态类故障（外部改文件 / 中途撤销授权）先落地：模拟真实世界里「工具说自己成功了，
      // 但环境已经变了 / 用户改主意了」——这类变化必须出现在回喂内容里，而不是等下一轮才发现
      if (exec.faultInjector) {
        const applied = exec.faultInjector.afterToolCall({ store, index: closed.index, name: call.name, fs });
        if (applied.length) exec.faultNote = [exec.faultNote, `[故障注入] ${applied.map((a) => a.kind).join('、')}`].filter(Boolean).join('\n');
      }
      let notes = exec.faultNote ? `${exec.faultNote}\n` : '';
      exec.faultNote = '';
      if (failure && failure.verifyFirst) {
        notes += `\n\n⚠️ 执行内核：该调用可能已经产生了副作用但结果丢失（幂等键 ${pre.idempotencyKey}）。${failure.guidance}`;
      } else if (failure) {
        notes += `\n\n[执行内核] 失败归类：${failure.label}（${failure.handling}）。${failure.guidance || ''}`;
      }
      const highIssues = post.issues.filter((i) => i.severity === 'high');
      for (const issue of highIssues) {
        if (!(failure && failure.verifyFirst)) notes += `\n\n⚠️ 执行内核：${issue.detail}`;
      }
      if (risk.level === 'L3') notes += `\n\n[执行内核] 本次操作风险等级 L3（${risk.levelLabel}）：${risk.reasons.join('；')}`;
      if (retryNote) notes += retryNote;
      if (status === 'succeeded' && pre.contract && pre.contract.sideEffect === 'none') rememberPure(opKey, result, fsAfter.digest);
      if (status === 'succeeded' && call.name === 'skill_library') notes += skillFollowUp(result);
      if (status === 'succeeded' && call.name === 'tool_library') notes += toolLibraryFollowUp(result);
      const left = exec.budgetGov.remaining('toolCalls');
      if (Number.isFinite(left) && left <= 1) notes += `\n\n⚠️ 执行内核：本轮工具调用预算即将用尽（剩余 ${left}），后续调用会被拒绝，请尽快收敛结论。`;
      return `${String(result)}${notes}`;
    };

    // Per-call settlement is emitted immediately, NOT at Promise.all/wave completion.
    // The UI may queue it for launch-order presentation; execution stays concurrent.
    const runOne = async (call) => {
      if (turn.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      call.settled = false;
      const started = Date.now();
      const startedMark = taskClockMark();
      const result = await runCall(call);
      if (turn.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      call.settled = true;
      if (!['ok', 'error'].includes(call.status)) call.status = 'ok';
      call.durationMs ??= Math.max(1, Date.now() - started - taskClockSpan(startedMark));
      if (call.status === 'ok') captureEditPreviewSnapshot(call, call.args?.scope === 'project' ? createProjectFS(store) : getFs());
      emit('onToolEvent', call, { status: call.status, settled: true, durationMs: call.durationMs,
        note: call.errorNote || '', finalOutput: String(result) });
      return result;
    };

    for (const b of planToolWaves(calls)) {
      if (b.kind === 'serial') {
        out[b.indices[0]] = await runOne(calls[b.indices[0]]);
        continue;
      }
      if (b.kind === 'dispatch') {
        const limit = DISPATCH_CONCURRENCY;
        for (let k = 0; k < b.indices.length; k += limit) {
          const group = b.indices.slice(k, k + limit);
          exec.budgetGov.spend('parallelTasks', group.length, { batch: b.kind });
          const rs = await Promise.allSettled(group.map((n) => runOne(calls[n])));
          const rejected = rs.find(item => item.status === 'rejected');
          if (rejected) throw rejected.reason;
          group.forEach((n, m) => { out[n] = rs[m].value; });
        }
        continue;
      }
      // parallel：整波一起下发，但按类别限流（网络 ≤ 4 / 本地 ≤ 8）
      const items = b.indices.map((n) => ({ index: n, name: calls[n].name }));
      exec.budgetGov.spend('parallelTasks', plannedConcurrency(items.map((it) => it.name)), { batch: b.kind });
      const rs = await runWithCategoryLimits(items, (n) => runOne(calls[n]));
      b.indices.forEach((n, m) => { out[n] = rs[m]; });
    }

    // 波次收尾：工具态必须闭环到 TOOL_SUCCEEDED / TOOL_FAILED（绝不停留在 RUNNING），
    // 再把「下一步」显式标注为 RECOVERY_PENDING（副作用不确定）或 RETRY_PENDING（可重试但预算/次数已尽）。
    const failedRuns = waveRuns.filter((r) => r.status === 'failed' || r.status === 'blocked');
    const uncertainRuns = failedRuns.filter((r) => r.failure && r.failure.verifyFirst);
    const deferrableRuns = failedRuns.filter((r) => r.failure && r.failure.retryable && !r.recovered);
    if (failedRuns.length) {
      exec.machine.transition(EXECUTION_STATES.TOOL_FAILED,
        `${failedRuns.length}/${waveRuns.length} 次调用未成功：${failedRuns.map((r) => `${r.name}(${(r.failure && r.failure.label) || '失败'})`).join('、')}`);
      if (uncertainRuns.length) {
        exec.machine.transition(EXECUTION_STATES.RECOVERY_PENDING,
          `副作用状态不确定：${uncertainRuns.map((r) => r.name).join('、')}。恢复路径=先核验目标状态再决定是否重发`,
          { idempotencyKeys: uncertainRuns.map((r) => r.idempotencyKey) });
      } else if (deferrableRuns.length) {
        exec.machine.transition(EXECUTION_STATES.RETRY_PENDING,
          `可重试失败待重发：${deferrableRuns.map((r) => r.name).join('、')}（退避重试次数/预算已用尽，交由下一轮决定）`,
          { idempotencyKeys: deferrableRuns.map((r) => r.idempotencyKey) });
      }
    } else {
      exec.machine.transition(EXECUTION_STATES.TOOL_SUCCEEDED, `${waveRuns.length} 次调用全部成功`);
    }

    // P1 检查点：本波结束后落盘「已完成步骤 / 待完成步骤 / 产物摘要 / 状态摘要」，
    // 刷新或中断后据此判断哪些步骤可复用、哪些必须先核验。
    const cp = exec.checkpoints.record(buildCheckpoint({
      turnId: exec.execCtx.turnId,
      sessionId: exec.execCtx.sessionId,
      executionState: exec.machine.state,
      completedSteps: exec.completedSteps,
      pendingStep: `完成用户请求：${exec.execCtx.userIntent.slice(0, 60) || '（未记录）'}`,
      artifacts: exec.artifacts,
      files: fs.export(),
      messages: store.state.messages,
      memory: store.state.memory,
      budget: exec.budgetGov.snapshot(),
      riskLevel: deriveTurnRiskLevel(waveRuns),
      idempotencyKeys: waveRuns.map((r) => r.idempotencyKey).filter(Boolean),
      note: `${waveRuns.length} 次调用：${waveRuns.map((r) => `${r.name}(${r.status})`).join('、')}`,
    }));
    cp.capabilityCode = exec.capabilities.capCode;
    cp.pendingNeedsSandbox = waveRuns.some((r) => r.status === 'failed' || r.status === 'blocked');
    exec.lastCheckpoint = cp;
    store.state.executionCheckpoints = exec.checkpoints.toJSON();
    exec.machine.audit.record('checkpoint', {
      checkpointId: cp.checkpointId, stateDigest: cp.stateDigest, filesDigest: cp.filesDigest,
      completedSteps: cp.completedSteps.length, artifacts: cp.artifacts.length, riskLevel: cp.riskLevel,
    });
    return out;
  }

  // 本波最高风险等级（检查点用：L3 的续跑点必须重新确认）
  function deriveTurnRiskLevel(runs) {
    const order = ['L0', 'L1', 'L2', 'L3'];
    return (runs || []).reduce((acc, r) => {
      const lv = (r.risk && r.risk.level) || 'L0';
      return order.indexOf(lv) > order.indexOf(acc) ? lv : acc;
    }, 'L0');
  }
  return { runToolCalls, toolCtxFor };
}
