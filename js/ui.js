import { syncMessageRhythm } from './ui-message-rhythm.js?v=2026.10.25.1';
import { animateMessageSend } from './ui-send-animation.js?v=2026.10.25.1';
import { installCaretEffect } from './ui-caret.js';
import { publicPlanHtml } from './ui-publicplan.js';
import { installChoiceHandler, choiceSummaryHtml } from './ui-choices.js?v=2026.10.25.1';
import { installSharing } from './ui-share.js?v=2026.10.25.1';
import { uiText as localeText, getLanguage, onLanguageChange } from './locale.js';
import { formatDate, formatDateTime, formatNumber, formatTime, pluralize, t } from './i18n.js?v=2026.10.25.1';
import { installFeedback } from './ui-feedback.js';
import { installSpeechInput } from './ui-speech.js';
import { createToolPresentation, presentationCallSettled, turnToolResults } from './toolpresentation.js?v=2026.10.25.1';
import { paintEditFoldContent, syncEditingFold, toggleEditingFold } from './ui-editpreview.js?v=2026.10.25.1';
import { updateChipProgress, exploringInFlight, paintOrderedAssistant, renderToolChipDetail, paintCommandRows, groupCommandCalls, collapseStickyToolMenus, paintKnowledgeFold, webGroupLabel, hasMediaTaskRunning, syncToolMenuCursor, ownerOfTool, paintVisibleTurn, activeToolOwner, persistTurnTiming, paintWebActivity, syncChecklistBlock, placeChecklistCompletion, installChecklistPanel } from './ui-toolflow.js?v=2026.10.25.1';
import { classifyToolResult, toolResultFailed } from './toolwindows.js?v=2026.10.25.1';
import { adjacentToolMessages, appendToolStream, toolFamily, commandRunFor, displayParts } from './toolflow.js?v=2026.10.25.1';
import { createRollbackFx } from './ui-rollback-fx.js?v=2026.10.25.1';
import { motionAllowed } from './page-fx.js?v=2026.10.25.1';
// ─── UI 层：渲染 / 交互 / 动画 ─────────────────────────────────────────
import { providerOf, supportsFastMode, DEFAULT_IMAGE_MODEL, APP_VERSION, APP_RELEASE } from './config.js?v=2026.10.25.1';
import { DEFAULT_GATEWAY_ID, getGateway } from './gateway-registry.js?v=2026.10.25.1';
import { syncGatewayKeyModal, validateGatewayKey } from './ui-gateway-key.js?v=2026.10.25.1';
import { isSmartRouter, ROUTER_ICON_SVG, SMART_ROUTER_LABEL, modelDisplayName } from './smartrouter.js?v=2026.10.25.1';
import { REASONING_LEVELS, normalizeReasoningLevel, reasoningLevelHint, reasoningLevelI18nLabel } from './reasoning.js?v=2026.10.25.1';
import { isGptModel, reasoningSummaryItems } from './reasoning-summary.js';
import { fileBytesFromValue, withExtension, mimeFromPath } from './zip.js';
import { getTransport } from './api.js?v=2026.10.25.1';
import { isOfflineModelId, OFFLINE_MODEL_DISPLAY_NAME } from './offline-model-config.js';
import { gatewayBase, gatewayChosenBy, setGatewayBase, otherGatewayBase } from './endpoint.js';
import { estimateTokens } from './context.js';
import { providerIcon, APP_LOGO, ICON, LOCAL_PROVIDER_ICON_SVG } from './icons.js';
import { reasoningMarkdownSource, localModelLabel, keyDraftFrom, restorableComposerText, unansweredUserTurn, turnPlainText, installComposerDraft } from './ui-draft.js';
import { readThemePreference, writeThemePreference, THEME_STORAGE_KEY } from './theme.js';
import { autoTitle } from './titler.js';
import { pickSuggestionCards } from './suggestions.js';
import { revealChunks, replacePreservingEffects } from './ui-chunks.js?v=2026.10.25.1';
import { unlockAdminKey, adminUnlocked, isAdminAlias, adminExpiresAt, adminPhraseVerified } from './adminkey.js';
import { shortSuggest } from './commands.js';
import { getOrCreateUserSalutation, buildWelcomeGreeting } from './user-salutation.js';
import { installShiftEnterGuard } from './composer-newline-guard.js';
import { copyText } from './copy-text.js';
import { THINKING_LABEL, thinkingChipLabel } from './thinking-labels.js';
import { pauseTaskClock, resumeTaskClock, resetTaskClock, taskClockWaitingMs, taskClockMark, taskClockPauseReason } from './task-clock.js';
import { installChatModeUI, installFinalReportOpener, toggleChatThinking, chatModeThinkingTitle, sendChatTurn } from './ui-chat-mode.js';
import { installWelcomeMotion } from './ui-welcome-motion.js?v=2026.10.25.1';
import { paintReasoningBlocks } from './ui-reasoning-motion.js?v=2026.10.25.1';
import { summarizeTurnCost, formatCcy, turnCostTitle, turnCostTipParts } from './pricing.js';
import { installLanguageCostRefresh } from './ui-language-costs.js';
import { installSessionTransfer } from './ui-session-io.js';
import { createAssistantFootPainter } from './ui-foot.js?v=2026.10.25.1';
import { settleTurnToolbars } from './ui-turn-toolbar.js?v=2026.10.25.1';
import { relayAvailable, relaySupports, currentRelay, resetRelayProbe, relayState } from './net.js';
// P3：编辑直播预览模块单独版本化；缺失时不影响核心对话。
import { buildEditPreview, editFoldLabel, pathsOfEdits, PREVIEW_REFRESH_MS, findTurnTempCommit, discardedForFold, discardedFoldLabel, turnRange } from './editpreview.js?v=2026.10.25.1';
import { historyWindowStart, previousHistoryWindowStart, countHistoryTurns, HISTORY_WINDOW_MAX_CHARS } from './history.js?v=2026.10.25.1';
import { installLightbox } from './ui-lightbox.js?v=2026.10.25.1';
import { installFilesPanel } from './ui-files-panel.js?v=2026.10.25.1';
import { sessionsEmptyState } from './sess-empty-art.js?v=2026.10.25.1';
import { createMessageScrollManager } from './ui-message-scroll.js?v=2026.10.25.1';
import { installAttachments } from './ui-attachments.js?v=2026.10.25.1';
import { installCapabilityPanel } from './ui-capability.js?v=2026.10.25.1';
import { installModelPicker } from './ui-model-picker.js?v=2026.10.25.1';
import { installComposerOffset } from './ui-composer-offset.js?v=2026.10.25.1';
import { installSystemCommandComplete } from './ui-system-complete.js?v=2026.10.25.1';
import { installPopovers } from './ui-popovers.js?v=2026.10.25.1';
import { installCommandPalette } from './ui-command-palette.js?v=2026.10.25.1';
import { installSystemCommands } from './ui-system-commands.js?v=2026.10.25.1';
import { decorateGeoMap, installMapInteractions } from './quickmap.js?v=2026.10.25.1';
// 预览窗刷新节流：直播时每 ~50ms 合并更新（换文件/收尾立即刷）
const EDIT_PREVIEW_REFRESH_MS = PREVIEW_REFRESH_MS;
// P4：Markdown / 消息片段渲染与 DOM 小工具已拆到 ui-markdown.js（纯函数，不依赖 mountUI 闭包）
import {
  $, $$, el, esc, safeImgSrc, sanitizeSvgRaw, hydrateSandboxMedia, bindFoldRows,
  fmtSize, fmtSpan, contextBudgetLabel, videoBlobUrl, renderAttachments, highlightCode, sysReplyHtml, renderMarkdown, choiceBoxHtml,
} from './ui-markdown.js?v=2026.10.25.1';
export { renderMarkdown, videoBlobUrl, choiceBoxHtml }; // 兼容旧导入路径（tests / 外部调用方）
import { renderGeoMapSvg } from './quickviz.js?v=2026.10.25.1';
import { toast, MAX_TOAST_STACK } from './ui-common.js?v=2026.10.25.1';
export { toast, MAX_TOAST_STACK };
// 这些工具不进 Ran Commands，而是各自的文件折叠（Explored / Edited File(s)）
const FILE_FOLD_TOOLS = new Set(['write_file', 'read_file', 'analyze_image', 'analyze_pdf', 'analyze_svg', 'analyze_video', 'analyze_audio', 'knowledge_search']);
const SESSION_TURN_FORMS = {
  zh: '{count} 轮', en: { one: '{count} turn', other: '{count} turns' }, ja: '{count} 回',
  es: { one: '{count} turno', other: '{count} turnos' }, fr: { one: '{count} tour', other: '{count} tours' },
  de: { one: '{count} Runde', other: '{count} Runden' }, ko: '{count}회',
  ru: { one: '{count} раунд', few: '{count} раунда', many: '{count} раундов', other: '{count} раунда' },
  ar: { zero: '{count} جولة', one: '{count} جولة', two: '{count} جولتان', few: '{count} جولات', many: '{count} جولة', other: '{count} جولة' },
};
export function mountUI(store, agent) {
  let feedbackUI, sharingUI;
  const msgList = $('#messages');
  const paintAssistantFoot = createAssistantFootPainter(store);
  function paintFoot(wrap, m) { return paintAssistantFoot(wrap, m); }
  const composer = $('#composer-input');
  const welcomeMotion = installWelcomeMotion({ main: $('.main'), messages: msgList, composerWrap: $('.composer-wrap'), composer, isEmptyChat: () => !store.state.messages.length });
  installComposerOffset({ main: $('.main'), wrap: $('.composer-wrap') });
  let pendingSendOrigin = null, sendAnimation = null;
  const jumpBtn = $('#jump-bottom');
  const { captureMessageScroll, restoreMessageScroll, jumpToBottom, scrollToBottom } = createMessageScrollManager({
    msgList, jumpBtn, isAnimating: () => Boolean(sendAnimation),
    isEmpty: () => !store.state.messages || store.state.messages.length === 0 || Boolean($('.empty-state', msgList)),
  });
  installCaretEffect(composer);
  const sendBtn = $('#send-btn');
  let attachmentsRef = null; // 附件模块就绪后再赋值；发送按钮状态可能早于它被刷新
  const statusDot = $('#status-dot');
  const statusText = $('#status-text');
  const msgNodes = new Map();
  // 执行中的工具调用 id（onToolEvent 维护）：消息重绘时据此恢复 running，折叠块不会在执行途中被收起
  const liveToolCallIds = new Set();
  const commandToggle = new Map();
  const callToggle = new Map();
  const fileToggle = new Map();
  const toolResultBuffer = new Map();
  const deferredAssistantIds = new Set();
  let presentationScope = '', presentationStopped = false;
  const toolPresentation = createToolPresentation({
    readMessage: (id) => store.state.messages.find((m) => m.id === id),
    resultIds: () => new Set(toolResults().keys()),
    // 只用 setTimeout：标签页隐藏时 requestAnimationFrame 会暂停，揭示计时器停住后正文会一直被延后，直到刷新。
    schedule: (fn, ms) => setTimeout(fn, ms),
    cancel: (timer) => clearTimeout(timer),
    onAdvance: (m) => {
      syncPresentationScope();
      const wrap = msgNodes.get(m.id);
      if (wrap) paintAssistant(wrap, m);
      flushDeferredAssistants(); scrollToBottom();
    },
  });
  function syncPresentationScope() {
    const user = store.state.messages.findLast((m) => m.role === 'user' && !m.silent);
    const scope = `${store.state.activeSessionId || ''}:${user?.id || ''}`;
    if (scope !== presentationScope) {
      presentationScope = scope; toolPresentation.clear(); toolResultBuffer.clear();
      deferredAssistantIds.clear(); liveToolCallIds.clear(); presentationStopped = false;
    }
  }
  function toolResults(ownerId) {
    const msgs = store.state.messages;
    const at = ownerId == null ? msgs.length - 1 : msgs.findIndex((m) => m.id === ownerId);
    const current = at >= msgs.findLastIndex((m) => m.role === 'user' && !m.silent);
    return new Map([...(current ? toolResultBuffer : []), ...turnToolResults(msgs, ownerId)]);
  }
  function displayedMessages() {
    const messages = store.state.messages;
    return messages.map((m) => m.role !== 'assistant' ? m : (toolPresentation.deferred(m, messages)
      ? { ...m, text: '', toolCalls: [], tempCommit: null, webSearch: null } : toolPresentation.project(m, { advance: false })));
  }
  // 回合结束：释放工具呈现队列，并重绘本回合的助手消息（含尚未上屏的总结）。 否则逐个揭示的计时器若未触发，总结会一直被延后，屏上停在最后一次绘制（光标持续闪烁）。
  function settleTurn() {
    toolPresentation.release();
    const msgs = store.state.messages;
    const userAt = msgs.findLastIndex((m) => m.role === 'user' && !m.silent);
    for (const m of msgs.slice(userAt + 1)) {
      if (m.role !== 'assistant') continue;
      const wrap = msgNodes.get(m.id);
      if (wrap) paintAssistant(wrap, m);
      else appendMessage(m, { scroll: false });
    }
    syncCompletedToolFolds(); flushDeferredAssistants(); scrollToBottom(); // 回合结束：先重算折叠的执行态（清掉残留的 live），再锚定到底部
  }
  function flushDeferredAssistants() {
    if (presentationStopped) return;
    for (const m of store.state.messages) {
      if (!deferredAssistantIds.has(m.id)) continue;
      if (toolPresentation.deferred(m, store.state.messages)) break;
      deferredAssistantIds.delete(m.id); appendMessage(m);
    }
  }
  function syncFileFold(node) {
    const autoCollapsed = syncEditingFold(node, { messages: store.state.messages, visibleMessages: displayedMessages(),
      resultIds: new Set(toolResults(node?.dataset.ownerId).keys()),
      busy: getBusy() && !presentationStopped });
    if (autoCollapsed && node?._toggleKey) fileToggle.set(node._toggleKey, false);
  }
  function syncCompletedToolFolds() {
    for (const fold of $$('.ran-commands', msgList)) syncRanCommandsFold(fold);
    for (const fold of $$('.edited-files, .explored-files, .searched-library, .web-activity', msgList)) syncFileFold(fold);
  }
  // 未决的高风险确认卡（每个回合结束时由 agent 作废；重绘消息时一并清掉，避免残留旧卡）
  const confirmNodes = new Map();
  const clearConfirmCards = () => {
    for (const n of confirmNodes.values()) { try { n.remove(); } catch { /* 忽略 */ } }
    confirmNodes.clear();
  };
  // ── 固定状态能力行 + 设置页工具表：见 ui-capability.js。直达开关是惰性闭包，点击时才使用。
  const { syncCapLine } = installCapabilityPanel({
    store, agent, toast,
    setReasoning: (lv) => { store.state.settings.thinking = true; store.state.settings.reasoningLevel = normalizeReasoningLevel(lv); store.notify(); syncThinking(); },
    toggleWeb: () => { const b = $('#web-toggle'); if (b && store.state.settings.webEnabled === false) b.click(); },
    toggleSandbox: () => { const b = $('#sandbox-toggle'); if (b && !store.state.settings.sandboxEnabled) b.click(); },
    reprobeRelay: async () => {
      store.state.relayOk = null; syncWeb(); resetRelayProbe();
      let ok = false; try { ok = await relayAvailable(); } catch { ok = false; }
      store.state.relayOk = ok; if (ok) store.state.settings.webEnabled = true; store.notify(); syncWeb(); },
  });
  let rafPending = false;
  const pendingPaints = new Map();
  const schedulePaint = (m) => {
    if (!m || !msgNodes.get(m.id)) return;
    pendingPaints.set(m.id, m);
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      const queue = [...pendingPaints.values()]; pendingPaints.clear();
      for (const msg of queue) { const w = msgNodes.get(msg.id); if (w) paintAssistant(w, msg); }
      flushDeferredAssistants(); scrollToBottom();
    });
  };
  // ── 主题 ──
  const SUN_SVG = '<svg class="pill-ico ico-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m4.93 19.07 1.41-1.41"/><path d="m17.66 6.34 1.41-1.41"/></svg>';
  const MOON_SVG = '<svg class="pill-ico ico-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>';
  function syncThemeToggle() {
    const t = store.state.settings.theme;
    const btn = $('#theme-toggle');
    if (!btn) return;
    // app.html 版：双图标，只显示当前状态对应的一个
    const sun = btn.querySelector('.ico-sun');
    const moon = btn.querySelector('.ico-moon');
    if (sun && moon) {
      sun.style.display = t === 'dark' ? '' : 'none';
      moon.style.display = t === 'light' ? '' : 'none';
      btn.title = t === 'dark' ? '切换到浅色' : '切换到深色';
      btn.setAttribute('aria-label', btn.title);
    } else {
      // index.html（落地页）：文字按钮 → 同步文字标签
      if (!btn.querySelector('.pill-ico')) {
        btn.textContent = t === 'dark' ? '浅色' : '深色';
        btn.title = t === 'dark' ? '切换到浅色主题' : '切换到深色主题';
      }
    }
  }
  store.state.settings.theme = readThemePreference(store.state.settings.theme || 'light');
  // ── 顶部系统状态栏取色（iOS Safari / Android Chrome 读 <meta name="theme-color">）── 页面自己的遮罩（沙箱面板浮层 / 设置与 Key 弹窗 / 图片灯箱）只盖住 viewport，系统状态栏那条不归 CSS 管：
  // 之前没有 theme-color，面板一开整页变暗、状态栏还是亮白，像没刷新。这里按「主题底色 × 遮罩透明度」算出同样的颜色写进去。
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const themeOverlayNodes = () => ['#overlay-backdrop', '#key-modal', '#settings-modal', '#img-lightbox'].map((sel) => $(sel)).filter(Boolean);
  function syncThemeColor() {
    if (!themeColorMeta) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    const base = dark ? [11, 11, 11] : [250, 249, 245];
    // Alpha values mirror styles.css for the backdrop, modal, and lightbox.
    let overlay = null;
    const lb = $('#img-lightbox');
    if (lb && !lb.hidden) overlay = [8, 8, 8, 0.88];
    else if ($$('.modal.open').length) overlay = [10, 10, 10, 0.4];
    else if (($('#overlay-backdrop') || {}).classList?.contains('show')) overlay = [10, 10, 10, 0.35]; // backdrop 常量在后面才定义（初始化时 applyTheme 已在跑）
    const rgb = overlay ? base.map((c, i) => Math.round(c * (1 - overlay[3]) + overlay[i] * overlay[3])) : base;
    const hex = `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    if (themeColorMeta.getAttribute('content') !== hex) themeColorMeta.setAttribute('content', hex);
  }
  const applyTheme = ({ persist = true } = {}) => {
    const theme = store.state.settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    if (persist) writeThemePreference(theme);
    syncThemeToggle();
    syncThemeColor();
  };
  applyTheme();
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    store.state.settings.theme = readThemePreference(event.newValue || store.state.settings.theme);
    applyTheme({ persist: false });
    if (typeof store.save === 'function') store.save();
  });
  const themeBtn = $('#theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', () => {
    store.state.settings.theme = store.state.settings.theme === 'light' ? 'dark' : 'light';
    applyTheme(); store.notify();
  });
  const { inSystem, isSystemIsolated, leaveSystemChannel, selectModel, chatModels, updateModelBtn, renderModelMenu, refreshModels, syncGateway } = installModelPicker({
    store, agent, toast, getBusy, openKeyModal, rebuildMessages, renderSessions, renderFiles: () => renderFiles(), updateStats, syncCapLine, syncWeb: () => syncWeb(),
  });
  // ── 开关 ──
  const sandboxToggle = $('#sandbox-toggle');
  const syncSandbox = () => { sandboxToggle.classList.toggle('on', store.state.settings.sandboxEnabled); syncCapLine(); };
  sandboxToggle.addEventListener('click', () => {
    store.state.settings.sandboxEnabled = !store.state.settings.sandboxEnabled;
    syncSandbox(); store.notify();
    toast(store.state.settings.sandboxEnabled
      ? '沙箱已开启：Agent 可执行 JS/Python/C++ 代码'
      : '代码沙箱已关闭：不再执行代码，文件读写、生图与子智能体委派仍可用');
  });
  syncSandbox();
  // 联网：需探测到可用 relay（本地 server.py 或 Worker）才可开；搜索/爬虫工具按 Worker health 特性单独裁剪。 原生网页搜索请求字段仍关闭，网页检索走显式 Worker 工具。
  const GLOBE_SVG = '<svg class="pill-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.2 9.5h17.6"/><path d="M3.2 14.5h17.6"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/></svg>';
  const webToggle = $('#web-toggle');
  const hasRelay = () => store.state.relayOk === true;
  const syncWeb = () => {
    if (!webToggle) return;
    webToggle.innerHTML = GLOBE_SVG + '联网';
    if (!hasRelay()) {
      const checking = store.state.relayOk == null;
      webToggle.disabled = checking;
      webToggle.classList.remove('on');
      webToggle.classList.toggle('relay-checking', checking);
      webToggle.classList.toggle('degraded-off', !checking);
      webToggle.setAttribute('aria-pressed', 'false');
      webToggle.dataset.webCapabilities = '';
      webToggle.removeAttribute('aria-disabled');
      const rs = (() => { try { return relayState(); } catch { return null; } })();
      const left = rs && rs.retryInMs > 0 ? Math.ceil(rs.retryInMs / 1000) : 0;
      webToggle.title = checking
        ? '正在检查同源中继与 Cloudflare Worker…'
        : `中继不可用${rs && rs.lastError ? `（${rs.lastError}）` : ''}：点此立即重新探测${left ? `；不点的话 ${left} 秒后下次网页工具调用会自动重探` : ''}。也可在设置 → 中继地址填自建 Worker，或本地运行 python3 server.py`;
      syncCapLine();
      return;
    }
    webToggle.disabled = false;
    webToggle.classList.remove('degraded-off', 'relay-checking');
    webToggle.removeAttribute('aria-disabled');
    const on = store.state.settings.webEnabled !== false;
    webToggle.classList.toggle('on', on);
    webToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    const rel = currentRelay();
    const relName = rel ? (rel.label === 'origin' ? '同源' : rel.base) : '中继';
    const capabilities = ['fetch_url'];
    if (relaySupports('search')) capabilities.push('search_web');
    if (relaySupports('crawl')) capabilities.push('crawl_site');
    webToggle.dataset.webCapabilities = capabilities.join(' ');
    const capabilityLabels = capabilities.map((name) => ({ fetch_url: '单页抓取', search_web: '搜索', crawl_site: '站点抓取' })[name]);
    webToggle.title = on
      ? `联网已开：${relName}可用；工具表能力：${capabilityLabels.join('、')}。再点关闭。`
      : `联网已关。${relName}可用；可恢复能力：${capabilityLabels.join('、')}。点此开启。`;
    syncCapLine();
  };
  // net.js 在探测结果变化 / 网页工具网络错误触发重探时广播：顶栏胶囊与 store 跟着走，恢复不再只靠设置页
  window.addEventListener('dubhe:relay-status', (e) => {
    const d = (e && e.detail) || {};
    if (d.ok === true) {
      const was = store.state.relayOk;
      store.state.relayOk = true;
      if (was === false || d.recovered) { store.state.settings.webEnabled = store.state.settings.webEnabled !== false; toast('✓ 网页中继已恢复，联网工具重新可用', 'ok', 3200); }
    } else if (d.ok === false) {
      if (store.state.relayOk !== false) toast(`网页中继不可达：${Math.round((d.ttlMs || 60000) / 1000)} 秒后自动重探；点顶栏「联网」可立即重试`, 'warn', 5200);
      store.state.relayOk = false;
    } else if (d.reprobing) {
      store.state.relayOk = null;
    }
    store.notify();
    syncWeb();
  });
  if (webToggle) {
    webToggle.addEventListener('click', async () => {
      if (!hasRelay()) {
        if (store.state.relayOk == null) return;
        store.state.relayOk = null;
        syncWeb();
        resetRelayProbe();
        let liveOk = false;
        try { liveOk = await relayAvailable(); } catch { liveOk = false; }
        store.state.relayOk = liveOk;
        if (liveOk) {
          store.state.settings.webEnabled = true;
          store.notify();
          syncWeb();
          const rel = currentRelay();
          toast(`✓ 已探测到可用中继（${rel && rel.base || '同源'}），联网抓取已开启`, 'ok', 3600);
          return;
        }
        syncWeb();
        toast(localeText('未检测到可用中继（公共 Cloudflare Worker 或本地 server.py 都不可达），联网抓取暂不可用', 'No reachable relay (both the public Cloudflare Worker and local server.py are unreachable) — web fetching is unavailable for now'), 'warn', 4200);
        return;
      }
      store.state.settings.webEnabled = store.state.settings.webEnabled === false;
      store.notify();
      syncWeb();
      toast(store.state.settings.webEnabled !== false
        ? '联网已开：可经中继抓取网页'
        : '联网已关', store.state.settings.webEnabled !== false ? 'ok' : 'warn');
    });
    syncWeb();
  }
  // 思考模式：关闭 或 Mini/Low/Medium/High/Max/Ultra（按模型家族映射协议参数）
  const thinkingToggle = $('#thinking-toggle');
  const thinkMenu = $('#think-menu');
  const thinkPicker = $('#think-picker');
  const closeThinkMenu = () => {
    if (thinkMenu) thinkMenu.classList.remove('open');
    if (thinkingToggle) thinkingToggle.setAttribute('aria-expanded', 'false');
  };
  const syncThinking = () => {
    const on = store.state.settings.thinking !== false;
    thinkingToggle.classList.toggle('on', on);
    thinkingToggle.classList.toggle('ultra', on && normalizeReasoningLevel(store.state.settings.reasoningLevel) === 'ultra');
    thinkingToggle.title = on
      ? localeText(`思考强度：${reasoningLevelI18nLabel(store.state.settings.reasoningLevel)} · 点击调整`, `Reasoning: ${reasoningLevelI18nLabel(store.state.settings.reasoningLevel)} · Click to adjust`)
      : localeText('思考已关闭 · 点击开启', 'Reasoning off · Click to enable');
    if (document.documentElement.getAttribute('data-chat-mode') === '1') thinkingToggle.title = chatModeThinkingTitle(localeText);
    syncCapLine();
  };
  const renderThinkMenu = () => {
    if (!thinkMenu) return;
    const on = store.state.settings.thinking !== false;
    const cur = normalizeReasoningLevel(store.state.settings.reasoningLevel);
    const shortEn = { mini: 'Fastest', low: 'Light', medium: 'Balanced', high: 'Deep', max: 'Delegation', ultra: 'Multi-expert review' };
    const rows = [`<button type="button" class="think-item${on ? '' : ' active'}" data-think="off"><span class="think-lab">Off</span><span class="think-hint">${localeText('关闭思考增强', 'Reasoning off')}</span></button>`];
    for (const lv of REASONING_LEVELS) {
      const hint = localeText(reasoningLevelHint(lv), shortEn[lv]);
      rows.push(`<button type="button" class="think-item${on && cur === lv ? ' active' : ''}" data-think="${lv}"><span class="think-lab">${reasoningLevelI18nLabel(lv)}</span><span class="think-hint">${esc(hint)}</span></button>`);
    }
    thinkMenu.innerHTML = rows.join('');
  };
  const openThinkMenu = () => {
    renderThinkMenu();
    const r = thinkingToggle.getBoundingClientRect();
    thinkMenu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 200))}px`;
    thinkMenu.style.top = `${r.bottom + 6}px`;
    thinkMenu.style.width = '196px';
    thinkMenu.classList.add('open');
    thinkingToggle.setAttribute('aria-expanded', 'true');
  };
  thinkingToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    // 对话模式：按下切换思考开关（再按一下关闭）；Agent 模式：展开分级菜单（彩蛋）。
    if (document.documentElement.getAttribute('data-chat-mode') === '1') { toggleChatThinking({ store, syncThinking, closeThinkMenu }); return; }
    if (thinkMenu && thinkMenu.classList.contains('open')) closeThinkMenu();
    else openThinkMenu();
  });
  if (thinkMenu) {
    thinkMenu.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-think]');
      if (!btn) return;
      const v = btn.getAttribute('data-think');
      if (v === 'off') {
        store.state.settings.thinking = false;
        toast(localeText('思考 Off', 'Reasoning off'));
      } else {
        store.state.settings.thinking = true;
        store.state.settings.reasoningLevel = normalizeReasoningLevel(v);
        toast(`${t('推理级别')} ${reasoningLevelI18nLabel(v)}`);
      }
      store.notify();
      syncThinking();
      closeThinkMenu();
    });
  }
  document.addEventListener('click', (e) => {
    if (thinkPicker && !thinkPicker.contains(e.target)) closeThinkMenu();
  });
  window.addEventListener('resize', closeThinkMenu);
  syncThinking();
  const fastToggle = $('#fast-toggle');
  const syncFast = () => {
    fastToggle.classList.toggle('on', store.state.settings.fastMode);
    fastToggle.disabled = !supportsFastMode(store.state.model, store.state.gatewayId || DEFAULT_GATEWAY_ID);
  };
  fastToggle.addEventListener('click', () => {
    store.state.settings.fastMode = !store.state.settings.fastMode;
    syncFast(); store.notify();
    toast(store.state.settings.fastMode ? '快速模式开启（service_tier=fast，2x 计费，仅 GPT 系列）' : '快速模式关闭');
  });
  syncFast();
  // ── API Key 弹窗（role=dialog + Esc 关闭 + 焦点圈定，a11y P2-3）──
  const keyModal = $('#key-modal');
  const keyInput = $('#key-input');
  const adminPhraseWrap = $('#key-admin-phrase-wrap');
  const adminPhraseInput = $('#key-admin-phrase');
  const syncAdminPhraseField = () => {
    const needed = isAdminAlias(keyInput.value.trim()) && (store.state.gatewayId || DEFAULT_GATEWAY_ID) === DEFAULT_GATEWAY_ID && !adminPhraseVerified();
    if (adminPhraseWrap) adminPhraseWrap.hidden = !needed;
    if (!needed && adminPhraseInput) adminPhraseInput.value = '';
  };
  let modalReturnFocus = null;
  let keyDraft = null, composerDraftAwaitingKey = null; // 未保存的 Key 草稿；发送被 API Key 拦下的原文（核对后放回）
  window.openKeyModal = openKeyModal;
  function openKeyModal() {
    modalReturnFocus = document.activeElement;
    syncGatewayKeyModal(store.state.gatewayId || DEFAULT_GATEWAY_ID, keyInput, $('#key-modal-title'), $('#key-desc'));
    keyInput.value = keyDraft ? keyDraft.key : store.state.apiKey; if (adminPhraseInput) adminPhraseInput.value = keyDraft ? keyDraft.phrase : '';
    syncAdminPhraseField();
    keyModal.classList.add('open');
    setTimeout(() => (adminPhraseWrap && !adminPhraseWrap.hidden ? adminPhraseInput : keyInput).focus(), 100);
  }
  function closeKeyModal() {
    if (!keyModal.classList.contains('open')) return;
    keyDraft = keyDraftFrom(keyInput.value, adminPhraseInput ? adminPhraseInput.value : '', store.state.apiKey);
    keyModal.classList.remove('open');
    if (adminPhraseInput) adminPhraseInput.value = '';
    // 归还焦点，键盘用户不迷失
    if (modalReturnFocus && modalReturnFocus.focus) modalReturnFocus.focus();
    modalReturnFocus = null;
  }
  $('#key-btn').addEventListener('click', () => {
    if (getGateway(store.state.gatewayId).noKey) $('#settings-btn')?.click();
    else openKeyModal();
  });
  $('#key-close').addEventListener('click', closeKeyModal);
  // 点击遮罩区域关闭
  keyModal.addEventListener('click', (e) => { if (e.target === keyModal) closeKeyModal(); });
  document.addEventListener('keydown', (e) => {
    if (!keyModal.classList.contains('open')) return;
    if (e.key === 'Escape') { closeKeyModal(); return; }
    // 焦点圈定：Tab 只在弹窗内循环
    if (e.key === 'Tab') {
      const focusables = [$('#key-close'), keyInput, ...(adminPhraseWrap && !adminPhraseWrap.hidden ? [adminPhraseInput] : []), $('#key-save')];
      const idx = focusables.indexOf(document.activeElement);
      if (idx < 0) return;
      if (e.shiftKey && idx === 0) { e.preventDefault(); focusables[focusables.length - 1].focus(); }
      else if (!e.shiftKey && idx === focusables.length - 1) { e.preventDefault(); focusables[0].focus(); }
    }
  });
const fmtAdminExp = (ms) => {
  const d = new Date(Number(ms) || 0);
  if (!Number.isFinite(d.getTime()) || !ms) return '未知时间';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
  $('#key-save').addEventListener('click', async () => {
    const typed = keyInput.value.trim();
    const gatewayId = store.state.gatewayId || DEFAULT_GATEWAY_ID;
    const chk = validateGatewayKey(typed, gatewayId, isAdminAlias);
    if (!chk.ok) { toast(localeText('Key 格式错误：', 'Invalid key format: ') + chk.reason, 'err', 5000); keyInput.focus(); keyInput.select(); return; }
    // 管理员别名：先用口令解封（解不开就拒绝保存，避免存进去一把用不了的 key）
    if (isAdminAlias(typed)) {
      toast(localeText('正在校验管理员口令与暗号…', 'Verifying admin key and phrase…'), 'ok', 1500);
      const phrase = adminPhraseInput ? adminPhraseInput.value : '';
      const r = await unlockAdminKey(typed, { phrase, skipPhrase: adminPhraseVerified() });
      if (!r.ok) {
        const why = r.reason === 'bad-password' ? localeText('管理员口令不正确（admin- 开头的密钥会被当作管理员口令）', 'Incorrect admin key (values starting with admin- are treated as admin aliases)')
          : r.reason === 'bad-phrase' ? localeText('管理员暗号不正确', 'Incorrect admin phrase')
            : r.reason === 'expired' ? localeText(`管理员密钥已于 ${fmtAdminExp(r.exp)} 过期：口令正确也无法再使用，请联系管理员换发`, `Admin key expired on ${fmtAdminExp(r.exp)}: the key is correct but can no longer be used. Ask the admin to reissue it.`)
              : localeText('管理员密钥不可用', 'Admin key unavailable');
        if (r.reason === 'bad-phrase') adminPhraseInput && adminPhraseInput.focus();
        return toast(why, 'err', 6000);
      }
      store.state.apiKey = typed;
      store.state.gatewayKeys = store.state.gatewayKeys || {};
      delete store.state.gatewayKeys[gatewayId];
      store.notify();
      keyDraft = null; closeKeyModal(); restoreComposerDraft();
      toast(localeText(`管理员密钥已启用（有效期至 ${fmtAdminExp(r.exp)}）：请求会用管理员密钥发出，明文不落盘、不上屏`, `Admin key enabled (valid until ${fmtAdminExp(r.exp)}). Requests use the admin key; the plaintext is never saved or shown.`), 'ok', 5200);
      updateKeyBtn(); updateTransportBadge();
      refreshModels({ silent: true });
      return;
    }
    store.state.apiKey = typed;
    store.state.gatewayKeys = store.state.gatewayKeys || {};
    if (typed) store.state.gatewayKeys[gatewayId] = typed;
    else delete store.state.gatewayKeys[gatewayId];
    store.notify();
    keyDraft = null; closeKeyModal(); restoreComposerDraft();
    toast(store.state.apiKey ? 'API Key 已保存（仅存于本机浏览器）' : 'API Key 已清除', 'ok');
    updateKeyBtn(); updateTransportBadge();
    if (typed) refreshModels({ silent: true });
  });
  // 底部「API Key」按钮的文案：管理员模式下明确标出来（但不显示密钥任何片段）；切换语言时同步刷新
  onLanguageChange(() => updateKeyBtn());
  function updateKeyBtn() {
    const b = $('#key-btn');
    if (!b) return;
    const gateway = getGateway(store.state.gatewayId || DEFAULT_GATEWAY_ID);
    const admin = isAdminAlias(store.state.apiKey) && gateway.id === DEFAULT_GATEWAY_ID;
    const configured = (gateway.noKey ? !!(store.state.gatewayBaseUrls || {})[gateway.id] : !!store.state.apiKey) && !admin;
    b.textContent = gateway.noKey ? 'Worker URL' : admin ? localeText('管理员', 'Admin') : configured ? localeText('已配置', 'Configured') : 'API Key';
    b.classList.toggle('admin-mode', admin);
    b.classList.toggle('configured-mode', configured);
    b.title = gateway.noKey ? localeText('打开设置配置 Workers AI 地址', 'Open settings to configure the Workers AI URL') : admin
      ? (adminUnlocked() ? localeText(`管理员密钥已启用（有效期至 ${fmtAdminExp(adminExpiresAt())}，明文不落盘）`, `Admin key active (valid until ${fmtAdminExp(adminExpiresAt())}; never stored in plain text)`) : localeText('管理员密钥未解封或已过期：点开重新输入口令和暗号', 'Admin key locked or expired: open to re-enter the key and phrase'))
      : configured
        ? localeText(`${gateway.name} API Key 已配置并保存在本机，点击可管理`, `${gateway.name} API key is stored locally; click to manage`)
        : localeText(`填入 ${gateway.name} API Key`, `Enter a ${gateway.name} API key`);
  }
  updateKeyBtn();
  keyInput.addEventListener('input', syncAdminPhraseField);
  keyInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#key-save').click(); });
  if (adminPhraseInput) adminPhraseInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#key-save').click(); });
  // ── 会话记录（侧栏只做记录与切换；回滚全部在对话区）─────────────────
  function sessionActivityAt(s) {
    const msgs = (s && Array.isArray(s.messages)) ? s.messages : [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const ts = Number(msgs[i] && msgs[i].ts);
      if (ts > 0) return ts;
    }
    return Number((s && (s.createdAt || s.updatedAt)) || Date.now());
  }
  function startOfDay(ts) {
    const d = new Date(ts || Date.now());
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function sessionSpanLabel(ts) {
    const days = Math.floor((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
    if (days <= 0) return t('今天');
    if (days === 1) return t('昨天');
    if (days === 2) return t('前天');
    if (days <= 6) return t('7天内');
    if (days <= 29) return t('30天内');
    return t('更早');
  }
  function sessionMeta(s) {
    const n = (s.messages || []).filter((m) => m.role === 'user').length;
    const activity = new Date(sessionActivityAt(s));
    const sameDay = activity.toDateString() === new Date().toDateString();
    const time = sameDay ? formatTime(activity) : formatDate(activity);
    return `${pluralize(n, SESSION_TURN_FORMS)} · ${time}`;
  }
  let memSelected = new Set();
  function syncMemDelBtn() {
    const btn = $('#memory-del');
    if (!btn) return;
    const n = memSelected.size;
    btn.disabled = n === 0;
    btn.textContent = n ? `删除 ${n}` : '删除';
  }
// Memory empty state uses the same line-art style as the Files panel.
const MEM_EMPTY_ART = `<svg class="files-empty-art mem-empty-art" viewBox="0 0 160 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs><linearGradient id="meg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".10"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
  <ellipse cx="80" cy="98" rx="52" ry="7" fill="url(#meg)"/>
  <g class="fe-back" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" opacity=".5" transform="rotate(-6 80 60)">
    <rect x="50" y="34" width="60" height="44" rx="5" fill="var(--bg)"/>
    <path d="M60 46h26M60 55h38M60 64h20" stroke-opacity=".6" stroke-linecap="round"/>
  </g>
  <g class="fe-stack" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
    <rect x="44" y="44" width="68" height="48" rx="5" fill="var(--bg)"/>
    <path d="M96 44v16l-5-4-5 4V44" fill="var(--bg)" stroke-opacity=".9"/>
    <path d="M54 58h26M54 67h42M54 76h30" stroke-opacity=".5" stroke-linecap="round"/>
    <circle cx="50" cy="51" r="1.5" fill="currentColor" stroke="none" opacity=".6"/>
  </g>
  <g class="fe-drop" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M124 18l2.6 6.4 6.4 2.6-6.4 2.6L124 36l-2.6-6.4-6.4-2.6 6.4-2.6Z" fill="var(--bg)"/>
    <path d="M113 40l1.3 3.2 3.2 1.3-3.2 1.3L113 49l-1.3-3.2-3.2-1.3 3.2-1.3Z" fill="var(--bg)" stroke-opacity=".7"/>
  </g>
  <g class="fe-sparks" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".5">
    <path d="M30 30v6M27 33h6"/><path d="M136 62v4M134 64h4"/><circle cx="26" cy="70" r="1.4" fill="currentColor" stroke="none"/>
  </g>
</svg>`;
  onLanguageChange(() => { if ($('#memory-list')) renderMemory(); });
  function renderMemory() {
    const box = $('#memory-list');
    if (!box) return;
    const list = Array.isArray(store.state.memory) ? store.state.memory : [];
    box.innerHTML = '';
    memSelected = new Set([...memSelected].filter((i) => i >= 0 && i < list.length));
    if (!list.length) {
      // 空状态：与文件面板同一套「插画 + 一句话 + 补充说明」；说清它是什么、谁来写、能在这里做什么
      const empty = el('div', 'files-empty mem-empty');
      empty.setAttribute('aria-label', localeText('暂无长效记忆', 'No long-term memory yet'));
      empty.innerHTML = `${MEM_EMPTY_ART}<p class="files-empty-text">${localeText('智能体会把值得长期记住的事记在这里，并在之后的每个会话里带上', 'Anything worth remembering long-term is kept here and carried into every later conversation.')}</p><p class="files-empty-sub">${localeText('例如你的称呼、偏好的语言与格式、长期项目背景。由智能体在对话中自行记录，这里只做查看与多选删除', 'For example, your name, preferred language and format, or long-running project context. The agent records these during chats; here you can only view them or select and delete.')}</p>`;
      box.innerHTML = '';
      box.appendChild(empty);
      memSelected = new Set();
      syncMemDelBtn();
      return;
    }
    for (const [i, f] of list.entries()) {
      const text = String((f && (f.text || f)) || '').trim();
      if (!text) continue;
      const bubble = el('button', 'mem-bubble' + (memSelected.has(i) ? ' selected' : ''));
      bubble.type = 'button';
      bubble.setAttribute('role', 'listitem');
      bubble.dataset.mem = String(i);
      bubble.setAttribute('aria-pressed', memSelected.has(i) ? 'true' : 'false');
      bubble.title = localeText('点击选中，可多选后删除', 'Click to select; select several to delete');
      bubble.textContent = text;
      box.appendChild(bubble);
    }
    syncMemDelBtn();
  }
  function commitMemory(next) {
    store.state.memory = Array.isArray(next) ? next : [];
    if (typeof store.save === 'function') store.save(true);
    renderMemory();
  }
  const memListEl = $('#memory-list');
  if (memListEl) memListEl.addEventListener('click', (e) => {
    const bubble = e.target.closest('[data-mem]');
    if (!bubble || !memListEl.contains(bubble)) return;
    const i = Number(bubble.getAttribute('data-mem'));
    if (!Number.isInteger(i) || i < 0) return;
    if (memSelected.has(i)) memSelected.delete(i);
    else memSelected.add(i);
    bubble.classList.toggle('selected', memSelected.has(i));
    bubble.setAttribute('aria-pressed', memSelected.has(i) ? 'true' : 'false');
    syncMemDelBtn();
  });
  const memDel = $('#memory-del');
  if (memDel) memDel.addEventListener('click', () => {
    if (!memSelected.size) return;
    const cur = Array.isArray(store.state.memory) ? store.state.memory : [];
    const n = memSelected.size;
    if (!confirm(`删除选中的 ${n} 条长效记忆？不可恢复。`)) return;
    const next = cur.filter((_, i) => !memSelected.has(i));
    memSelected = new Set();
    commitMemory(next);
  });
  onLanguageChange(() => { if ($('#session-list')) renderSessions(); });
  // 侧栏只列「有内容的」会话：空的「新对话」草稿在用户发出第一条消息之前不进列表 （store.listableSessions 负责过滤，「＋ 新建」也会复用空草稿，不堆 invisible 记录）
  function renderSessions() {
    const box = $('#session-list'); box.innerHTML = '';
    const list = store.listableSessions ? store.listableSessions() : store.sortedSessions();
    if (!list.length) {
      box.appendChild(sessionsEmptyState());
      return;
    }
    let lastSpan = '';
    for (const s of list) {
      const span = sessionSpanLabel(sessionActivityAt(s));
      if (span !== lastSpan) {
        const sep = el('div', 'sess-date-sep');
        sep.textContent = span;
        box.appendChild(sep);
        lastSpan = span;
      }
      const node = el('div', 'sess-item' + (s.id === store.state.activeSessionId && store.state.model !== '__system__' ? ' active' : ''));
      node.innerHTML = `<span class="sess-main"><span class="sess-title">${esc(s.title || '新对话')}</span><span class="sess-meta">${sessionMeta(s)}</span></span>`
        + `<button class="sess-rename" type="button" title="重命名会话">${ICON.pencil || ''}</button>`
        + `<button class="sess-del" type="button" title="删除会话" aria-label="删除会话「${esc(s.title || '新对话')}」">${ICON.x}</button>`;
      node.addEventListener('click', () => switchToSession(s.id));
      const del = $('.sess-del', node);
      if (del) del.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasActive = s.id === store.state.activeSessionId;
        const busyAtDelete = getBusy();
        if (busyAtDelete && wasActive) return toast(localeText('当前会话正在输出，不能删这一条', 'This session is still streaming; it cannot be deleted now'), 'warn');
        if (!confirm(`删除会话「${s.title || '新对话'}」？不可恢复。`)) return;
        // 删除会话不改变用户当前选择的网关与模型（会话级恢复只在主动切换时发生）。
        const keptGateway = store.state.gatewayId, keptModel = store.state.model; store.deleteSession(s.id); store.state.gatewayId = keptGateway; store.state.model = keptModel;
        if (wasActive) {
          // 删除当前会话后，若自动落到另一个有内容的会话，则切回空白草稿；非当前会话绝不打断正在运行的任务。
          if ((store.state.messages || []).length && typeof store.ensureDraft === 'function') store.ensureDraft();
          loadComposerDraft(); agent.loadFiles(store.state.files);
          wrapLazyInit = false; lazyLoadedFrom = 0;
          rebuildMessages({ scroll: 'bottom' }); renderFiles(); renderTimeStats();
          syncThinking(); syncCapLine();
        }
        // 删除会触发 store.hydrate()（按会话恢复网关/模型），顶栏与能力行必须同步刷新， 否则随后切到其他会话时显示的仍是上一次的网关/模型。
        updateModelBtn(); syncCapLine(); renderSessions(); updateStats();
        setPanelCollapsed(true);
        if (!busyAtDelete) setStatus('idle');
        toast(wasActive ? '会话已删除，已回到新对话' : '会话已删除');
      });
      const rename = $('.sess-rename', node);
      if (rename) {
        rename.addEventListener('click', (e) => { e.stopPropagation(); startRename(node, s); });
        // 双击标题也进改名（桌面用户的直觉路径）
        $('.sess-title', node).addEventListener('dblclick', (e) => { e.stopPropagation(); startRename(node, s); });
      }
      box.appendChild(node);
    }
    renderMemory();
  }
  // 就地改名：Enter 提交、Esc 取消、失焦提交；改名后 titleSource='user'， Agent 的自动总结不再覆盖它
  function startRename(node, s) {
    const span = $('.sess-title', node);
    if (!span || $('.sess-rename-input', node)) return;
    const input = el('input', 'sess-rename-input');
    input.type = 'text';
    input.value = s.title || '';
    input.maxLength = 48;
    input.setAttribute('aria-label', '重命名会话');
    span.replaceWith(input);
    input.focus(); input.select();
    let closed = false;
    const done = (commit) => {
      if (closed) return;
      closed = true;
      const v = input.value.trim();
      input.replaceWith(span);
      if (commit && v && v !== (s.title || '') && typeof store.renameSession === 'function') {
        store.renameSession(s.id, v);
        toast(localeText('会话已重命名', 'Session renamed'), 'ok', 1400);
      }
      renderSessions();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); done(true); }
      else if (e.key === 'Escape') { e.preventDefault(); done(false); }
    });
    input.addEventListener('blur', () => done(true));
    input.addEventListener('click', (e) => e.stopPropagation());
  }
  function switchToSession(id) {
    if (id === store.state.activeSessionId) return;
    if (getBusy()) return toast(localeText('请等待当前回合结束再切换会话', 'Wait for the current turn to end before switching sessions'), 'warn');
    if (inSystem()) leaveSystemChannel(); // 退出 /system 通道，切到该会话最后使用的模型
    saveComposerDraft();
    store.switchSession(id);
    loadComposerDraft();
    agent.loadFiles(store.state.files);
    // 切换会话时重置懒加载窗口
    wrapLazyInit = false; lazyLoadedFrom = 0;
    // 模型随会话恢复：切回来后模型按钮显示该会话自己的模型，而不是上一次的全局选择
    rebuildMessages({ scroll: 'bottom' }); renderSessions(); renderFiles(); updateStats(); renderTimeStats(); updateModelBtn();
    syncThinking(); syncCapLine();
  }
  $('#new-session').addEventListener('click', () => {
    if (getBusy()) return toast(localeText('请等待当前回合结束', 'Wait for the current turn to finish'), 'warn');
    if (inSystem()) leaveSystemChannel(); // 退出 /system 通道，切回进入前的模型
    // 当前已是空会话（没有消息、没有沙箱文件）：不重建视图，只提示——避免整页重绘闪一下
    const emptyNow = !(store.state.messages || []).length && !Object.keys(store.state.files || {}).length;
    if (emptyNow) { composer.focus(); return toast(localeText('已在新对话中', 'Started a new chat'), 'ok', 1800); }
    saveComposerDraft();
    (store.ensureDraft ? store.ensureDraft() : store.createSession());
    loadComposerDraft();
    agent.loadFiles({});
    rebuildMessages({ scroll: 'bottom' }); renderSessions(); renderFiles(); updateStats(); renderTimeStats(); updateModelBtn();
    syncThinking(); syncCapLine();
    composer.focus();
  });
  // 一键清除所有会话记录（含各自的沙箱文件与检查点）：不可恢复，所以必须确认
  $('#clear-sessions').addEventListener('click', () => {
    if (getBusy()) return toast(localeText('请等待当前回合结束', 'Wait for the current turn to finish'), 'warn');
    const n = (store.listableSessions ? store.listableSessions() : store.sortedSessions()).length;
    if (!n) { toast(localeText('当前没有任何会话记录', 'There are no saved sessions')); return; }
    if (!confirm(`清除全部 ${n} 条会话记录？所有消息、检查点与沙箱文件都会被删除，且不可恢复。`)) return;
    if (!confirm('再次确认：此操作不可恢复。确定清空全部会话？')) return;
    if (typeof store.clearAllSessions !== 'function') {
      return toast(localeText('浏览器缓存了旧版本代码，请硬刷新（Ctrl/Cmd + Shift + R）后再用「清空」', 'The browser cached old code; hard refresh (Ctrl/Cmd + Shift + R) and then clear'), 'warn', 5000);
    }
    const removed = store.clearAllSessions();
    loadComposerDraft(); agent.loadFiles({});
    rebuildMessages({ scroll: 'bottom' }); renderSessions(); renderFiles(); updateStats(); renderTimeStats(); updateModelBtn();
    toast(`已清除 ${removed || n} 条会话记录`, 'ok');
    composer.focus();
  });
  renderSessions();
  // ── 回滚撤销浮条（对话区内，回滚后出现 8 秒）+ 粒子粉碎动画（Requirement 6）──
  const undoPill = $('#undo-pill');
  let undoTimer = null;
  const { disintegrateMessageNodes, cancel: cancelRollbackAnim } = createRollbackFx(msgList);
  function showUndoPill() {
    undoPill.classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => undoPill.classList.remove('show'), 8000);
  }
  undoPill.addEventListener('click', () => {
    cancelRollbackAnim();
    undoPill.classList.remove('show');
    if (store.undoRollback()) { rebuildMessages(); renderSessions(); updateStats(); toast(localeText('已撤销回滚', 'Rollback undone')); }
  });
  function doRollback(m) {
    if (getBusy()) return toast(localeText('请等待当前回合结束', 'Wait for the current turn to finish'));
    if (!confirm('回滚到本轮对话之前？该轮及其后的消息将被移除（可撤销）。')) return;
    const msgs = store.state.messages || [];
    const idx = msgs.findIndex((x) => x.id === m.id);
    let userIdx = idx;
    while (userIdx >= 0 && msgs[userIdx].role !== 'user') userIdx--;
    const targetCount = userIdx >= 0 ? userIdx : idx;
    const discardedIds = new Set(targetCount >= 0 ? msgs.slice(targetCount).map((x) => x.id) : [m.id]);
    const discardedNodes = $$('.msg', msgList).filter((n) => discardedIds.has(n.dataset.id));
    store.rollbackBeforeMessage(m.id);
    renderSessions(); updateStats(); showUndoPill();
    toast(localeText('已回滚，可点击「撤销回滚」恢复', 'Rolled back; use “Undo rollback” to restore'), 'ok');
    if (discardedNodes.length) {
      disintegrateMessageNodes(discardedNodes, () => rebuildMessages());
    } else {
      rebuildMessages();
    }
  }
  // ── 侧栏 & 沙箱面板收起体系 ─────────────────────────────────────────── 右面板 ≥761px 停靠；侧栏 ≤860px 抽屉；手机面板全屏。
  const sidebar = $('.sidebar');
  const panel = $('#sandbox-panel');
  const backdrop = $('#overlay-backdrop');
  const fab = $('#sidebar-fab');
  const mqSidebar = window.matchMedia('(max-width: 860px)');
  const mqPanel = window.matchMedia('(max-width: 760px)');
  function updateBackdrop() {
    const show = (mqSidebar.matches && sidebar.classList.contains('sidebar-open'))
      || (mqPanel.matches && !panel.classList.contains('collapsed'));
    backdrop.classList.toggle('show', show);
    syncThemeColor();
  }
  // 跨模块弹层统一同步状态栏取色。
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => syncThemeColor());
    for (const n of themeOverlayNodes()) mo.observe(n, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  let viewerCloser = null; // 由下方 installFilesPanel 赋值。
  function setPanelCollapsed(v) {
    panel.classList.toggle('collapsed', v);
    // 收起时停止预览媒体。
    if (v && viewerCloser) viewerCloser();
    // 保留统一 SVG 胶囊，只切状态与提示。
    const btn = $('#panel-toggle');
    btn.classList.toggle('on', !v);
    btn.setAttribute('aria-pressed', v ? 'false' : 'true');
    btn.title = v ? '沙箱面板已收起（文件树 / 下载 / 清空）：点开' : '沙箱面板已展开：点此收起';
    if (typeof syncCapLine === 'function') syncCapLine();
    // 打开面板时先关闭侧栏抽屉。
    if (!v && mqSidebar.matches) sidebar.classList.remove('sidebar-open');
    updateBackdrop();
  }
  function setSidebarOpen(open) {
    sidebar.classList.toggle('sidebar-open', open);
    const t = $('#sidebar-toggle');
    if (t) {
      t.title = mqSidebar.matches ? '关闭侧栏' : '收起侧栏';
      t.setAttribute('aria-label', t.title);
      t.setAttribute('aria-expanded', mqSidebar.matches ? String(open) : String(!sidebar.classList.contains('collapsed')));
    }
    if (open && mqPanel.matches && !panel.classList.contains('collapsed')) setPanelCollapsed(true);
    else updateBackdrop();
  }
  $('#panel-toggle').addEventListener('click', () => setPanelCollapsed(!panel.classList.contains('collapsed')));
  $('#panel-close')?.addEventListener('click', () => setPanelCollapsed(true)); installChecklistPanel(store);
  const animatePanelTab = (pane) => {
    if (!pane || !motionAllowed(document)) return;
    pane.classList.remove('panel-tab-enter');
    void pane.offsetWidth; // Restart only this panel's local transition; never opt into cross-document view transitions.
    pane.classList.add('panel-tab-enter');
  };
  $$('[data-panel-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.dataset.panelTab;
      const changed = !b.classList.contains('on');
      $$('[data-panel-tab]').forEach((x) => x.classList.toggle('on', x.dataset.panelTab === id));
      const files = $('#tab-files');
      const mem = $('#tab-memory');
      if (files) files.hidden = id !== 'files';
      if (mem) mem.hidden = id !== 'memory';
      if (id === 'memory') { viewerCloser?.(); renderMemory(); } // 打开记忆标签时总是重绘，保证空状态与列表都在
      if (changed) animatePanelTab(id === 'memory' ? mem : files);
    });
  });
  $('#sidebar-toggle').addEventListener('click', () => {
    if (mqSidebar.matches) setSidebarOpen(false);
    else sidebar.classList.add('collapsed');
  });
  fab.addEventListener('click', () => {
    if (mqSidebar.matches) setSidebarOpen(!sidebar.classList.contains('sidebar-open'));
    else sidebar.classList.remove('collapsed');
  });
  const dismissDrawers = () => {
    setSidebarOpen(false);
    if (mqPanel.matches) setPanelCollapsed(true);
    else updateBackdrop();
  };
  backdrop.addEventListener('click', dismissDrawers);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (keyModal.classList.contains('open')) return;
    if (sidebar.classList.contains('sidebar-open') || (mqPanel.matches && !panel.classList.contains('collapsed'))) {
      e.preventDefault();
      dismissDrawers();
    }
  });
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!mqSidebar.matches) sidebar.classList.remove('sidebar-open');
      updateBackdrop();
    }, 120);
  });
  // 初始：面板默认收起；侧栏宽屏展开、窄屏隐藏（由 fab 打开）
  setPanelCollapsed(true);
  updateBackdrop();
  // 品牌图标加载失败兜底（捕获阶段监听资源错误）：替换为首字母徽章
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.classList && t.classList.contains('p-icon')) {
      const span = document.createElement('span');
      span.className = 'p-icon-fallback';
      span.textContent = (t.alt || '?').slice(0, 1);
      t.replaceWith(span);
    }
  }, true);
  // ── 沙箱文件面板：见 ui-files-panel.js（文件树 / 下载 ZIP / 单文件 / 预览窗）──
  const { renderFiles, openFileViewer, closeViewer } = installFilesPanel({ store, agent, toast, fmtSize, highlightCode, sanitizeSvgRaw, safeImgSrc });
  viewerCloser = closeViewer;
  const openMessageFile = (path) => {
    if (!path || typeof openFileViewer !== 'function') return;
    setPanelCollapsed(false);
    const filesTab = $('[data-panel-tab="files"]');
    if (filesTab && !filesTab.classList.contains('on')) filesTab.click();
    openFileViewer(path);
  };
  const chatModeUI = installChatModeUI({ store, thinkingToggle, thinkMenu, syncThinking, getAttachments: () => attachmentsRef, $ });
  installFinalReportOpener({ setPanelCollapsed, openFileViewer }); renderFiles();
  // ── 消息渲染 ──────────────────────────────────────────────────────────
  function loadLastSuggest() {
    try { return JSON.parse(sessionStorage.getItem('dubhe.suggest.last') || '[]'); } catch { return []; }
  }
  function saveLastSuggest(picks) {
    try { sessionStorage.setItem('dubhe.suggest.last', JSON.stringify((picks || []).map((x) => x.text))); } catch { /* 无 storage */ }
  }
  // 空状态一次展示更多示例（配合「换一批」轮换 36 条池子）。
  const SUGGEST_VISIBLE = 3;
  // 换一批只换卡片区，不重绘整个空状态
  function pickEmptyPicks() {
    const picks = pickSuggestionCards(loadLastSuggest(), SUGGEST_VISIBLE);
    saveLastSuggest(picks);
    return picks;
  }
  function suggestCardsHtml(picks) {
    return picks.map((x) => {
      const shown = x.title || (mqPanel.matches ? shortSuggest(x.text) : x.text);
      return `<button class="suggest" type="button" data-prompt="${esc(x.text)}">${esc(shown)}</button>`;
    }).join('');
  }
  function bindSuggestCards(root) {
    $$('.suggest', root).forEach((b) => b.addEventListener('click', () => {
      composer.value = b.dataset.prompt || b.textContent;
      composer.focus(); autoGrow({ follow: true }); welcomeMotion.sync();
    }));
  }
  function paintWelcomeGreeting() {
    const heading = $('#welcome-greeting', msgList);
    if (!heading) return;
    const settings = store.state.settings || (store.state.settings = {});
    const salutation = getOrCreateUserSalutation(settings.userSalutation, { language: getLanguage() });
    settings.userSalutation = salutation;
    const copy = buildWelcomeGreeting(salutation, getLanguage());
    welcomeMotion.setGreeting(copy.title, copy.prompt);
  }
  function renderWelcomePrompts(picks) {
    const box = $('#welcome-quick-prompts');
    if (!box) return;
    const shuffleLabel = localeText('换一批', 'Shuffle');
    const paint = (next) => {
      box.innerHTML = `${suggestCardsHtml(next)}<button class="suggest-shuffle" type="button" title="${esc(localeText('换一批任务示例', 'Shuffle ideas'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg>${shuffleLabel}</button>`;
      bindSuggestCards(box);
      $('.suggest-shuffle', box)?.addEventListener('click', () => paint(pickEmptyPicks()));
    };
    box.hidden = false;
    paint(picks);
  }
  function renderEmpty() {
    if (store.state.messages.length) return;
    const jb = $('#jump-bottom');
    if (jb) jb.classList.remove('show');
    msgList.appendChild(el('div', 'empty-state', `<div class="welcome-heading"><span class="welcome-mark">${APP_LOGO}</span><h2 id="welcome-greeting"></h2></div><p id="welcome-prompt"></p>`));
    paintWelcomeGreeting();
    renderWelcomePrompts(pickEmptyPicks());
    welcomeMotion.sync({ empty: true });
  }
  function clearEmpty() {
    const e = $('.empty-state', msgList); if (e) e.remove();
    const quick = $('#welcome-quick-prompts');
    if (quick) { quick.hidden = true; quick.replaceChildren(); }
    welcomeMotion.sync({ empty: false });
  }
  window.addEventListener('dubhe:user-salutation-changed', () => { if (!store.state.messages.length) paintWelcomeGreeting(); });
  function messageNode(m) {
    const wrap = el('div', `msg msg-${m.role} enter`);
    wrap.dataset.id = m.id;
    if (m.transientModeration || (m.moderation && m.moderation.blocked)) wrap.classList.add('msg-moderation');
    if (m.role === 'user') {
      wrap.innerHTML = `<div class="bubble md-body">${renderMarkdown(String(m.text || '').replace(/^\n+|\n+$/g, ''), { userBreaks: true })}${renderAttachments(m.attachments)}</div>
        <div class="msg-user-bar">
        ${m.jev && m.jev.summary ? `<div class="jev-chip" title="TypeSafe Jev 对本轮的校准分类">Jev · ${esc(m.jev.summary)}</div>` : ''}
        <div class="msg-actions msg-actions-user">
          <button class="act" data-act="copy" title="复制这条消息">${ICON.copy || ''}<span>复制</span></button>
        </div>
        </div>`;
      bindFoldRows($(':scope > .md-body', wrap) || wrap);
      $$('.act', wrap).forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.act === 'copy') {
          // 优先从已渲染的 DOM 取纯文本（浏览器自动解码 HTML 实体 / URI 编码，避免 %20/&amp; 等直接进入剪贴板）； 如果 body 尚未渲染再回落到原始 m.text。
          const plain = turnPlainText(store, m, wrap);
          copyText(plain).then((ok) => (ok ? toast('已复制', 'ok', 1200) : toast('复制失败：浏览器拒绝了剪贴板权限', 'err')));
        }
      }));
    } else {
      // 模型名/头像每轮（一次 user 提问开始的回合）只显示一次：
      // 仅当上一条消息是 user 时渲染 msg-head，工具循环产生的后续 assistant 消息不再重复
      const idx = store.state.messages.findIndex((x) => x.id === m.id);
      const prev = idx > 0 ? store.state.messages[idx - 1] : null;
      const moderationNotice = !!(m.transientModeration || (m.moderation && m.moderation.blocked));
      // 审核拦截消息自带 Moderator 头像与名称：它前面不是 user（用户气泡已被移除），
      // 旧逻辑 showHead 会判 false 导致「无图标无审核员」，这里强制显示
      const showHead = moderationNotice || !prev || prev.role === 'user';
      // 用这条消息生成时实际使用的模型（而不是当前选择），切换会话/换模型后回看不再张冠李戴
      // 智能路由器：消息头显示路由图标 + smart_router（不暴露真实模型）
      const headIsRouter = isSmartRouter(m.userModel);
      const headModel = m.model || store.state.model;
      let headName, headIcon;
      if (isOfflineModelId(headModel)) { headName = localModelLabel(store, OFFLINE_MODEL_DISPLAY_NAME); headIcon = LOCAL_PROVIDER_ICON_SVG; }
      else if (headModel === '__system__') {
        headName = 'system-commands';
        headIcon = `<span class="sys-gear">${ICON.system || '⚙'}</span>`;
      } else if (headModel === 'Moderator') {
        headName = 'moderator';
        headIcon = providerIcon(providerOf(headModel));
      } else if (headIsRouter) {
        headName = SMART_ROUTER_LABEL;
        headIcon = `<span class="router-ico">${ROUTER_ICON_SVG}</span>`;
      } else {
        headName = headModel;
        headIcon = providerIcon(providerOf(headModel));
      }
      wrap.innerHTML = `
        ${showHead ? `<div class="msg-head"><span class="avatar">${headIcon}</span><span class="msg-model mono">${esc(headName)}</span><span class="msg-meta"></span></div>` : ''}
        <div class="md-body"></div>
        <div class="tool-chips"></div>
        <div class="msg-toolbar"${moderationNotice ? ' hidden' : ''}>
        <div class="msg-actions">
          <button class="act" data-act="copy" title="${localeText('复制本轮回复', 'Copy this reply')}" aria-label="${localeText('复制本轮回复', 'Copy this reply')}">${ICON.copy || ''}</button>
          <button class="act act-danger" data-act="rollback" title="${localeText('回滚到本轮之前（将移除该轮及其后的消息）', 'Roll back to before this turn (removes this turn and later messages)')}" aria-label="${localeText('回滚', 'Roll back')}">${ICON.rollback || ''}</button>
          <button class="act act-regen" data-act="regen" title="${localeText('重新生成并覆盖最近这一条回答（更早的回答请先「回滚」再重新提问）', 'Regenerate and replace this latest answer (for older answers, roll back first, then ask again)')}" aria-label="${localeText('重新生成', 'Regenerate')}">${ICON.regen || ''}</button>
        </div>
        <div class="msg-foot mono" hidden></div>
        </div>`;
      $$('.act', wrap).forEach((b) => b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'copy') {
          // 取渲染后纯文本，自动解码 HTML 实体/URI 编码，避免 %20/&amp; 等进入剪贴板
          const plain = turnPlainText(store, m, wrap);
          copyText(plain).then((ok) => (ok ? toast('已复制', 'ok', 1200) : toast('复制失败：浏览器拒绝了剪贴板权限', 'err')));
        }
        if (act === 'rollback') doRollback(m);
        if (act === 'regen') {
          if (getBusy()) return;
          // 「重新生成」= 覆盖这一次的回答：先把旧回答从会话与视图里一起抹掉，再重跑同一轮。
          // 之前只调 agent.regenerate()：store 里旧消息删了，但 DOM 节点还挂在消息区，
          // 新回答又追加在下面 → 看起来像「没重新生成」或「生成了两条」。
          const removed = store.dropLastAssistantTurn();
          if (removed) { rebuildMessages(); toast(localeText('已覆盖上一次回答，正在重新生成…', 'Replaced the previous answer, regenerating…'), 'ok', 1600); }
          agent.regenerate();
        }
      }));
    }
    return wrap;
  }
  // ── 「重试并联网检索」：上游模型偶发不调用服务端搜索（直接回「我上不了网」）时的补救 ──
  // 真机对照实验里，提问里写明「先联网检索再回答」能明显提高命中率，所以这里一键改写重问；
  // 不放在通用 .act 处理器里 —— 提示条是在动作条之后才挂上去的，那时监听器已经绑定完了。
  function doWebRetry(m) {
    if (getBusy()) return;
    const i = store.state.messages.findIndex((x) => x.id === m.id);
    const um = i > 0 ? store.state.messages[i - 1] : null;
    if (!um || um.role !== 'user') { toast(localeText('找不到对应的提问，请手动重新提问', 'The original question was not found; please ask again manually'), 'err', 2200); return; }
    if (i !== store.state.messages.length - 1) { toast(localeText('这条不是最近一轮，请先「回滚」再重问', 'This is not the latest turn; roll back first, then ask again'), 'err', 2400); return; }
    if (/先联网(检索|查|搜索)/.test(um.text || '')) { toast(localeText('这一轮已经要求过「先联网检索」了 —— 建议换个模型（Claude / GPT 系列）再试', 'This turn already asked for a web-first answer — try a different model (Claude / GPT family) instead'), 'err', 2800); return; }
    store.dropLastAssistantTurn();   // 覆盖式重试：别把没检索到的旧回答留在上面
    store.updateMessage(um.id, { text: '先联网检索再回答：' + (um.text || '') });
    rebuildMessages();
    toast(localeText('已改写提问（先联网检索再回答），正在重试…', 'Rewrote the question to search the web first, retrying…'), 'ok', 1800);
    agent.regenerate();
  }
  const BUDGET_CHANNEL_LABEL = { toolCalls: '工具调用', retries: '重试次数', durationMs: '墙钟时长', parallelTasks: '并发任务', memoryWrites: '记忆写入', externalSideEffects: '外部副作用', tokens: 'Token 消耗' };
  function toolIds(chip) {
    return String(chip && (chip.dataset.callIds || chip.dataset.callId) || '').split(',').filter(Boolean);
  }
  function hasToolOutput(chip, id) {
    return !!chip && !!chip._outs && Object.prototype.hasOwnProperty.call(chip._outs, id);
  }
  function toolCallSettled(chip, id) {
    const status = chip && chip._toolStates && chip._toolStates[id] && chip._toolStates[id].status;
    return chip?._toolStates?.[id]?.settled !== false && (hasToolOutput(chip, id) || status === 'ok' || status === 'error');
  }
  function toolCallFailed(chip, id) {
    const state = chip?._toolStates?.[id];
    return state?.status === 'error' || state?.noOutput || (hasToolOutput(chip, id) && toolResultFailed(chip._outs[id]))
      || (state?.status === 'ok' && !hasToolOutput(chip, id) && state.settled !== false);
  }
  function syncRanCommandsFold(fold) {
    if (!fold) return;
    const children = $$('.tool-call-chip', fold);
    if (!children.length) return;
    const total = children.reduce((n, chip) => n + toolIds(chip).length, 0);
    const settled = children.reduce((n, chip) => {
      const ids = toolIds(chip);
      return n + (chip.classList.contains('done') ? ids.length : ids.filter((id) => toolCallSettled(chip, id)).length);
    }, 0);
    const allDone = children.every((chip) => chip.classList.contains('done'));
    const cancelled = children.some((chip) => chip.dataset.cancelled === 'true');
    const failed = children.some((chip) => chip.classList.contains('fail'));
    // Completed tools fold even before the next assistant text arrives; manual choice wins.
    const anyRunning = children.some((chip) => chip.classList.contains('running'));
    const autoOpen = getBusy() && !allDone && !cancelled;
    // 第 28 条：跑完不立刻收起主菜单；标记 sticky 保持展开，等下一段正文到来再收（collapseStickyToolMenus）。
    const hasNextOutput = (() => {
      const msgEl = fold.closest('.msg');
      if (!msgEl) return false;
      let cur = fold.nextElementSibling;
      while (cur) {
        if (!cur.classList.contains('ran-commands') && cur.offsetParent !== null) return true;
        cur = cur.nextElementSibling;
      }
      let nextMsg = msgEl.nextElementSibling;
      while (nextMsg) {
        if (nextMsg.classList.contains('msg')) return true;
        nextMsg = nextMsg.nextElementSibling;
      }
      return false;
    })();
    if (allDone && !cancelled && getBusy() && fold._userToggle == null && !hasNextOutput) fold.dataset.sticky = '1';
    if (hasNextOutput && fold._userToggle == null) delete fold.dataset.sticky;
    const label = $('.chip-name', fold);
    if (label) label.textContent = allDone ? (total === 1 ? 'Ran command' : `Ran commands ${total}`) : (total === 1 ? 'Running command' : `Running commands ${total}`);
    fold.classList.toggle('done', allDone);
    fold.classList.toggle('live', getBusy() && anyRunning && fold._userToggle !== false);
    fold.classList.toggle('is-working', getBusy() && anyRunning && !cancelled);
    fold.classList.toggle('ok', allDone && !failed && !cancelled);
    fold.classList.toggle('fail', allDone && failed);
    // 失败条数 + 总耗时（各命令耗时之和；拿不到耗时的不计）
    let failedCount = 0;
    let totalMs = 0;
    for (const chip of children) {
      for (const id of toolIds(chip)) {
        const st = chip._toolStates && chip._toolStates[id];
        if (toolCallFailed(chip, id)) failedCount += 1;
        if (st && Number.isFinite(Number(st.durationMs))) totalMs += Number(st.durationMs);
      }
    }
    const timeHtml = totalMs > 0 ? ` <span class="chip-time">${fmtSpan(totalMs)}</span>` : '';
    // 折叠头只是「菜单」：不写成功 / 失败，只给总耗时（成败在展开后的每条命令上以 ✓ / ✗ 图标标注，不出现中文字样；失败数放进 title）
    const state = $('.chip-state', fold);
    if (state) {
      state.classList.remove('bad');
      if (allDone && cancelled) {
        state.textContent = '已停止'; state.title = '';
      } else if (allDone) {
        if (state.innerHTML !== timeHtml.trim()) state.innerHTML = timeHtml.trim();
        state.title = `${total} 条命令${failedCount ? ` · ${failedCount} 条失败` : ''}${totalMs > 0 ? ` · 总耗时 ${fmtSpan(totalMs)}` : ''}`;
      } else {
        state.textContent = anyRunning ? (settled ? `执行中 ${settled}/${total}` : '执行中…') : '等待参数 / 执行';
        state.title = '';
      }
    }
    if (fold._userToggle == null) fold.classList.toggle('expanded', autoOpen || (allDone && fold.dataset.sticky === '1'));
    else fold.classList.toggle('expanded', fold._userToggle);
  }
  function syncToolChip(chip, { cancelled = false } = {}) {
    if (!chip) return;
    if (!chip._toolStates) chip._toolStates = {};
    if (!chip._outs) chip._outs = {};
    if (cancelled) chip.dataset.cancelled = 'true';
    const ids = toolIds(chip);
    const terminal = (id) => {
      const status = chip._toolStates[id] && chip._toolStates[id].status;
      return chip._toolStates[id]?.settled !== false && (hasToolOutput(chip, id) || status === 'ok' || status === 'error');
    };
    const allDone = chip.dataset.cancelled === 'true' || (ids.length > 0 && ids.every(terminal));
    const failed = chip.dataset.cancelled !== 'true' && ids.some((id) => toolCallFailed(chip, id));
    const settled = ids.filter(terminal).length;
    const running = ids.map((id) => chip._toolStates[id]).find((x) => x && (x.status === 'running' || (x.settled === false && (x.status === 'error' || x.status === 'ok'))));
    chip.classList.toggle('done', allDone);
    chip.classList.toggle('live', getBusy() && !allDone && chip._userToggle !== false);
    chip.classList.toggle('running', !allDone && !!running);
    chip.classList.toggle('is-working', getBusy() && !allDone && chip.dataset.cancelled !== 'true');
    chip.classList.toggle('ok', allDone && !failed && chip.dataset.cancelled !== 'true');
    chip.classList.toggle('fail', allDone && failed);
    const state = $('.chip-state', chip);
    if (state) {
      if (chip.dataset.cancelled === 'true') {
        state.textContent = '已停止'; state.title = ''; state.classList.remove('bad');
      } else if (allDone && failed) {
        const failId = ids.find((id) => toolCallFailed(chip, id));
        const item = chip._toolStates[failId] || {};
        const errTxt = String(item.note || chip._outs[failId] || '工具失败').slice(0, 400);
        const durF = ids.map((id) => chip._toolStates[id] && chip._toolStates[id].durationMs).filter((x) => Number.isFinite(Number(x))).reduce((a, b) => a + Number(b), 0);
        const stateHtml = `<span class="chip-fail" role="img" aria-label="失败" title="${esc(errTxt)}">✗</span>${durF > 0 ? `<span class="chip-time">${fmtSpan(durF)}</span>` : ''}`;
        if (state.innerHTML !== stateHtml) state.innerHTML = stateHtml;
        state.title = errTxt; state.classList.add('bad');
      } else if (allDone) {
        const dur = ids.map((id) => chip._toolStates[id] && chip._toolStates[id].durationMs).filter((x) => Number.isFinite(Number(x))).reduce((a, b) => a + Number(b), 0);
        const stateHtml = `<span class="chip-ok" role="img" aria-label="成功">✓</span>${dur > 0 ? `<span class="chip-time">${fmtSpan(dur)}</span>` : ''}`;
        if (state.innerHTML !== stateHtml) state.innerHTML = stateHtml;
        state.title = ''; state.classList.remove('bad');
      } else {
        // 仅真实进度（Python/C++ 资源加载等）才显示进度条；progress 为 null 时 Number(null) 为 0，曾导致所有命令都出现 0% 条。
        const raw = running && running.progress != null && Number.isFinite(Number(running.progress)) ? Number(running.progress) : null;
        // -1 = 启动阶段（尚无字节数）：不确定进度条（滑动动画）；0~1 = 确定进度
        const pct = raw == null || raw < 0 ? null : Math.min(1, raw);
        if (raw === -1 || pct != null) {
          updateChipProgress(state, running, pct);
        } else {
          state.textContent = running ? (running.note || '执行中…') : (settled ? `${settled}/${ids.length}` : '…');
        }
        state.title = running ? (running.note || '') : ''; state.classList.remove('bad');
      }
    }
    if (chip._userToggle == null) {
      // 第 28 条：主菜单 sticky 期间子项跟着展开，收的时候一起收
      const stickyParent = chip.closest('.ran-commands')?.dataset.sticky === '1';
      chip.classList.toggle('expanded', (getBusy() && !allDone && chip.dataset.cancelled !== 'true') || (allDone && stickyParent));
    } else chip.classList.toggle('expanded', chip._userToggle);
    syncRanCommandsFold(chip.closest('.ran-commands'));
  }
  // 2026.10.9.1（第 4 条）：详情 = COMMAND / STDOUT / STDERR 三窗口（见 toolwindows.js），每个窗口右上角一枚复制按钮。
  // 一条命令一个芯片（不再按工具名合并）；chip._win 保存三段原文，复制按钮直接读它，不从 DOM 里抠文本。
  // 只有真实且可展示的思考内容才作为命令分组分隔。
  const reasoningVisible = (x) => {
    if (!x || x.reasoningLevel === 'off' || typeof x.reasoning !== 'string' || !x.reasoning.trim()) return false;
    const model = x.model || store.state.model;
    return !isGptModel(model) || reasoningSummaryItems(x.reasoning, model).length > 0;
  };
  function paintAssistant(wrap, m) {
    if (!m._displayFragment) {
      syncPresentationScope();
      // 未决（deferred）时这条不重画，但已经在屏上的节点仍要归位：停止后动作条常常就卡在中间
      if (toolPresentation.deferred(m, store.state.messages)) { syncCancelledTail(wrap, m); settleTurnToolbars(msgList, store.state.messages); return; }
      m = toolPresentation.project(m);
    }
    // 清单胶囊只挂在顶层消息节点：多段消息的片段会继承整条消息的字段，不能各画一份
    if (m._displayFragment) wrap.querySelectorAll(':scope > .agent-checklist').forEach((n) => n.remove());
    else syncChecklistBlock(wrap, m);
    if (paintOrderedAssistant(wrap, m, {
      paintPart: paintAssistant, paintMeta: paintTurnMeta, paintFoot, syncShell: syncAssistantShell,
      syncFolds: syncCompletedToolFolds,
      refreshActions: refreshActionVisibility,
    })) { placeChecklistCompletion(wrap, m); syncCancelledTail(wrap, m); syncAssistantShell(wrap); refreshActionVisibility(); settleTurnToolbars(msgList, store.state.messages); return; }
    wrap.classList.toggle('cancelled', !!m.cancelled);
    const body = $(':scope > .md-body', wrap); // 只取本消息正文：思考详情 .think-full-text 也带 md-body 类
    let html = publicPlanHtml(m.publicPlan);
    const noOutputYet = !m.text && !m.reasoning && !(m.toolCalls && m.toolCalls.length);
    // 光标/连接动画只属于「正在跑的这一条」。导入的历史回复没有 done 字段，
    // 不能靠 !m.done 一直闪烁 —— 必须叠上本轮忙碌状态。
    const live = !m.done && getBusy();
    const toolMenuBusy = live && (m.toolCalls || []).some((t) => t && toolFamily(t) === 'commands'
      && (liveToolCallIds.has(String(t.id)) || t.status === 'running'));
    // 思考内容：Off 本轮不画；空标记不展示菜单，GPT 仅展示 **…** 摘要。
    const thinkOn = m.reasoningLevel !== 'off';
    const showThink = thinkOn && typeof m.reasoning === 'string' && !!m.reasoning.trim();
    if (live && noOutputYet && !thinkOn) {
      // 连接动画：请求已发出但首字未到（网关排队 / TTFB 慢），明确提示当前状态
      html += `<div class="connect-line"><span class="connect-dot" aria-hidden="true"></span><span>正在连接 <b class="mono">${esc(isOfflineModelId(m.model || store.state.model) ? localModelLabel(store) : modelDisplayName(m.model || store.state.model))}</b>，等待首个响应…</span></div>`;
    }
    html += m.model === '__system__' ? sysReplyHtml(m.text) : renderMarkdown(m.text || '', { streaming: live });
    // 下一段正文到了 → 收起刚才保持展开的主工具菜单
    if (String(m.text || '').trim()) collapseStickyToolMenus(msgList);
    if (live && !noOutputYet && !toolMenuBusy && String(m.text || '').trim()) { const tail = /<\/(p|li|h[1-6]|blockquote|td|th)>\s*$/.exec(html); html = tail ? html.slice(0, tail.index) + '<span class="cursor"></span>' + tail[0] : html + '<span class="cursor"></span>'; }
    // Cancellation is a tail after text AND tool/file output, never a prefix.
    const lengthCapped = /^(length|max_tokens|max_output_tokens)$/i.test(String(m.finishReason || ''));
    const after = store.state.messages.slice(store.state.messages.findIndex(x => x.id === m.id) + 1);
    const nextUser = after.findIndex(x => x.role === 'user');
    const laterAssistant = after.slice(0, nextUser < 0 ? undefined : nextUser).some(x => x.role === 'assistant');
    if (!m._displayFragment && !getBusy() && !laterAssistant && m.done && !m.cancelled && !String(m.text || '').trim() && !(m.toolCalls && m.toolCalls.length) && !m.error) {
      html += lengthCapped
        ? localeText('<div class="trunc-note">输出在长度上限前结束，未收到可见正文。请点击「重新生成」重试。</div>', '<div class="trunc-note">Output stopped at the length cap before any visible text arrived. Click “Regenerate” to retry.</div>')
        : localeText('<div class="trunc-note">模型未返回可见答复。请点击「重新生成」重试。</div>', '<div class="trunc-note">The model returned no visible answer. Click “Regenerate” to retry.</div>');
    }
    replacePreservingEffects(body, html);
    // 正文新增字符淡入
    revealChunks(body, body._chunk || (body._chunk = {}), live && !m.done && document.documentElement.dataset.motion !== 'off');
    body.classList.toggle('empty', !String(html || '').trim());
    hydrateSandboxMedia(body, agent.fs);
    bindFoldRows(body);
    const msgs = store.state.messages;
    const idx = msgs.findIndex((x) => x.id === m.id);
    const followedByUser = idx >= 0 && msgs.slice(idx + 1).some((x) => x.role === 'user' && !x.silent);
    // 选择框来自 ask_choice 工具（m.choiceRequest），不再解析正文语法
    const choiceGroups = Array.isArray(m.choiceRequest) ? m.choiceRequest : [];
    if (choiceGroups.length) {
      let host = body.querySelector(':scope > .choice-tool');
      if (!host) { host = document.createElement('div'); host.className = 'choice-tool'; }
      host.innerHTML = choiceBoxHtml(choiceGroups);
      if (!host.isConnected) body.append(host);
      body.classList.remove('empty');
    } else {
      body.querySelectorAll(':scope > .choice-tool').forEach((n) => n.remove());
    }
    const choiceOffset = 0;
    $$('.choice-box', body).forEach((box, i) => {
      if (choiceGroups.length) {
        if (followedByUser && m.done && !m.cancelled && !m.error) {
          const items = (msgs[idx]?.choiceResults || m.choiceResults)?.[i];
          box.classList.add('choice-result');
          const questions = $$('.choice-q', box).map(q => ({ question: q.textContent.trim() }));
          box.innerHTML = choiceSummaryHtml(items || questions, !items);
        } else if (m.cancelled || m.error) box.remove();
        return;
      }
      if (followedByUser && m.done && !m.cancelled && !m.error && !(m.toolCalls && m.toolCalls.length)) {
        const items = (msgs[idx]?.choiceResults || m.choiceResults)?.[choiceOffset + i];
        box.classList.add('choice-result');
        const questions = $$('.choice-q', box).map(q => ({ question: q.textContent.trim() }));
        box.innerHTML = choiceSummaryHtml(items || questions, !items);
      } else if (!m.done || m.cancelled || m.error || (m.toolCalls && m.toolCalls.length) || getBusy()) box.remove();
    });
    // GPT only: parse its chained-bold summary markers. Other models show their complete reasoning as escaped plain text.
    const owner = String(m.id);
    const reasoningModel = m.model || store.state.model;
    const gptSummaryOnly = isGptModel(reasoningModel);
    const summaryItems = showThink && gptSummaryOnly ? reasoningSummaryItems(m.reasoning, reasoningModel) : [];
    const displayableThink = showThink && (!gptSummaryOnly || summaryItems.length > 0);
    const thinkRunning = !(m.thinkDone ?? m.done) && getBusy();
    let reason = [...wrap.querySelectorAll('.reasoning')].find((n) => n.dataset.owner === owner) || null;
    if (displayableThink) {
      if (!reason) {
        reason = el('div', 'reasoning'); reason.dataset.owner = owner;
        reason.setAttribute('role', 'button'); reason.tabIndex = 0;
        const toggleReason = () => {
          const expanded = !reason.classList.contains('expanded');
          reason._user = expanded;
          reason.classList.toggle('expanded', expanded);
          reason.setAttribute('aria-expanded', String(expanded));
          reason.title = expanded
            ? localeText('点击收起思考进度', 'Click to collapse reasoning progress')
            : localeText('点击展开思考进度', 'Click to expand reasoning progress');
        };
        reason.addEventListener('click', (e) => {
          if (e.target.closest('.reason-detail, a, button, .chip-copy')) return;
          toggleReason();
        });
        reason.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault(); toggleReason();
        });
        reason.innerHTML = `<span class="think-ico">${ICON.thinking || ''}</span><span class="mono chip-name"></span><span class="chip-state"></span><div class="chip-detail reason-detail"><div class="fold-inner" id="reason-detail-${owner.replace(/[^a-zA-Z0-9_-]/g, '-')}"></div></div>`;
        reason.setAttribute('aria-controls', `reason-detail-${owner.replace(/[^a-zA-Z0-9_-]/g, '-')}`);
        wrap.insertBefore(reason, body);
      }
      const chipLabel = thinkingChipLabel({ running: thinkRunning, ms: m.reasoningMs, levelLabel: '', spanText: m.reasoningMs ? fmtSpan(m.reasoningMs) : '' });
      const nameEl = $('.chip-name', reason);
      const stateEl = $('.chip-state', reason);
      if (nameEl) nameEl.textContent = chipLabel.title;
      if (stateEl) {
        const span = thinkRunning ? (chipLabel.state || '') : '';
        const html = span ? `<span class="think-span">${esc(span)}</span>` : '';
        if (stateEl.dataset.html !== html) { stateEl.dataset.html = html; stateEl.innerHTML = html; }
      }
      const inner = $('.fold-inner', reason);
      const summaryMarkup = `<div class="think-summary-list" aria-live="polite"></div><div class="think-hidden think-summary-empty">${esc(localeText('等待 GPT 返回摘要标记…', 'Waiting for GPT summary markers…'))}</div>`;
      const detail = gptSummaryOnly ? summaryMarkup : '<div class="think-full-text md-body"></div>';
      const sig = `${thinkRunning ? 'live' : 'done'}:visible:${gptSummaryOnly ? 'gpt' : 'full'}`;
      if (inner && inner.dataset.sig !== sig) {
        inner.dataset.sig = sig;
        inner.innerHTML = detail;
      }
      if (inner && displayableThink && gptSummaryOnly) {
        const list = $('.think-summary-list', inner);
        const empty = $('.think-summary-empty', inner);
        const items = (Array.isArray(summaryItems) ? summaryItems : []).map((item) => String(item ?? '')).filter(Boolean);
        const count = paintReasoningBlocks(list, items.map((item) => `<div class="think-summary-item">${esc(item)}</div>`).join(''), { animate: thinkRunning });
        if (empty) empty.hidden = count > 0;
      }
      if (inner && displayableThink && !gptSummaryOnly) {
        const full = $('.think-full-text', inner);
        if (full) paintReasoningBlocks(full, renderMarkdown(reasoningMarkdownSource(m.reasoning)), { animate: thinkRunning });
      }
      const thinkLive = thinkRunning && displayableThink && !m.text && !(m.toolCalls && m.toolCalls.length);
      const expanded = reason._user == null ? thinkLive : !!reason._user;
      // Live reasoning is visible by default; a deliberate user collapse wins until this turn ends.
      reason.classList.toggle('live', thinkLive && expanded);
      reason.classList.toggle('expanded', expanded);
      reason.setAttribute('aria-expanded', String(expanded));
      reason.title = expanded
        ? localeText('点击收起思考进度', 'Click to collapse reasoning progress')
        : localeText('点击展开思考进度', 'Click to expand reasoning progress');
    } else if (reason) {
      reason.remove();
    }
    if (m.webSearch) body.appendChild(webNote(m.webSearch));
    if (m.error) {
      // 网关 401 / 5xx：给「切换 .com / .cn 节点并重试」入口（GATEWAY_HOSTS 本来就有两个，之前只缺在失败处的按钮）
      const gw = /HTTP (401|5\d\d)\b/.test(String(m.error));
      const other = gw ? otherGatewayBase().replace(/^https?:\/\//, '') : '';
      body.innerHTML += `<div class="err-box">⚠ ${esc(m.error)}${gw ? `<div class="err-actions"><button type="button" class="err-action" data-switch-gateway="1">切换到 ${esc(other)} 节点并重试</button></div>` : ''}</div>`;
    }
    // Text and file operations are timeline barriers; merge adjacent commands only.
    const chips = $('.tool-chips', wrap);
    const msgsAll = displayedMessages();
    const idxA = msgsAll.findIndex((x) => x.id === m.id);
    // 分开但连续的 Ran command 块（跨消息、中间没有任何可见内容）合并成一块，由最后一段承载
    const ownCalls = ((m && m.toolCalls) || []).filter((t) => t && toolFamily(t) === 'commands');
    const run = ownCalls.length ? commandRunFor(msgsAll, m.id, m._displayFragment ? (m._partIndex || 0) : 0, { reasoningVisible }) : null;
    const mergedCalls = !run ? ownCalls : (run.isHost ? run.calls.filter((t) => t && toolFamily(t) === 'commands') : []);
    if (run?.isHost) for (const seg of run.segments.slice(0, -1)) {
      const w = msgNodes.get(seg.id), frag = w && [...w.querySelectorAll('.assistant-fragment')].find((n) => n.dataset.part === String(seg.part));
      const oldChips = w && $('.tool-chips', frag || w);
      if (oldChips?.firstChild) { oldChips.innerHTML = ''; oldChips.dataset.sig = ''; syncAssistantShell(w); }
    }
    // 第 27 条：同一工具名的连续调用合并成一行（展开后仍是逐条 COMMAND / STDOUT 窗口）
    const groups = groupCommandCalls(mergedCalls);
    const sig = groups.map((g) => `${g.name}:${g.items.map((t) => t.id).join('+')}`).join('|');
    const scope = String(msgsAll[turnRange(msgsAll, idxA)[0]]?.id || m.id);
    paintCommandRows(chips, { groups, sig, scope, ownerId: m.id, commandToggle, callToggle, liveToolCallIds });
    const menuCaretLive = toolMenuBusy && mergedCalls.some((t) => t && (liveToolCallIds.has(String(t.id)) || t.status === 'running'));
    syncToolMenuCursor(chips, menuCaretLive);
    const fold = $('.ran-commands', chips);
    if (fold) {
      const resultById = toolResults(m.id);
      for (const g of groups) {
        const ids = g.items.map((t) => String(t.id || '')).filter(Boolean);
        const child = $$('.tool-call-chip', fold).find((x) => String(x.dataset.callIds || '') === ids.join(','));
        if (!child) continue;
        child._items = g.items.map((t) => ({ id: t.id, args: t.args, name: t.name, liveOutput: t.liveOutput }));
        child._args = g.items.length === 1 ? g.items[0].args : g.items.map((t) => t.args);
        for (const id of ids) {
          const t = g.items.find((x) => String(x && x.id) === id) || {};
          const tm = resultById.get(id);
          if (tm) {
            const body = String(tm.content == null ? '' : tm.content);
            child._outs[id] = body;
            const previous = child._toolStates[id] || {};
            child._toolStates[id] = {
              ...previous, settled: true, ...classifyToolResult(body, t, previous),
              durationMs: Number.isFinite(Number(previous.durationMs)) ? previous.durationMs : (Number.isFinite(Number(t.durationMs)) ? Number(t.durationMs) : undefined),
            };
          } else if (t.status || Number.isFinite(Number(t.durationMs))) {
            const previous = child._toolStates[id] || {};
            child._toolStates[id] = { ...previous, status: t.status || previous.status, settled: t.settled, note: t.errorNote || t.progressNote || previous.note || '', progress: t.status === 'running' ? (t.progress ?? previous.progress ?? null) : null, durationMs: Number.isFinite(Number(previous.durationMs)) ? previous.durationMs : Number(t.durationMs) };
          }
        }
        if (m.cancelled) {
          syncToolChip(child, { cancelled: true });
        } else {
          if (m.done && !getBusy()) {
            for (const id of ids) if (!toolCallSettled(child, id)) child._toolStates[id] = { status: 'error', note: '工具结果缺失' };
          }
          syncToolChip(child);
        }
        renderToolChipDetail(child);
      }
      syncRanCommandsFold(fold);
    }
    // 连续 Edited / Explored File 合并到同一轮最后一条对应工具的助手消息，避免连着两块
    const pathsOf = (msg, name) => [...new Set((msg && msg.toolCalls || []).filter((c) => c.name === name).map((c) => String(c.args?.path || decodeRawJsonString(String(c.args?.__raw || ''), 'path'))).filter(Boolean))];
    const imagePaths = (() => {
      try {
        return (agent && agent.fs && agent.fs.list ? agent.fs.list() : [])
          .map((f) => String(f && f.path || ''))
          .filter((p) => /\.(?:png|jpe?g|webp|gif)$/i.test(p));
      } catch { return []; }
    })();
    const decodeRawJsonString = (raw, key) => {
      const re = new RegExp('"' + key + '"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"');
      const match = re.exec(raw);
      if (!match) return '';
      try { return JSON.parse('"' + match[1] + '"'); } catch { return match[1]; }
    };
    const pathsOfAnalyze = (msg) => {
      const out = [];
      for (const call of (msg && msg.toolCalls || [])) {
        if (call.name !== 'analyze_image') continue;
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        const raw = String(args.__raw || '');
        let declared = [];
        if (Array.isArray(args.paths)) declared = args.paths.map(String);
        else if (args.path) declared = [String(args.path)];
        if (!declared.length && raw) {
          const rawPaths = /"paths"\s*:\s*\[([\s\S]*?)(?:\]|$)/.exec(raw);
          if (rawPaths) {
            for (const q of rawPaths[1].matchAll(/"((?:\\.|[^"\\])*)"/g)) {
              try { declared.push(String(JSON.parse('"' + q[1] + '"'))); } catch { /* incomplete stream fragment */ }
            }
          }
          if (!declared.length) {
            const path = decodeRawJsonString(raw, 'path');
            if (path) declared = [path];
          }
        }
        const prefix = String(args.prefix || decodeRawJsonString(raw, 'prefix') || '');
        if (!declared.length && prefix) declared = imagePaths.filter((path) => path.startsWith(prefix));
        const toolMsg = (store.state.messages || []).find((x) => x.role === 'tool' && String(x.toolCallId) === String(call.id));
        const result = String(toolMsg && toolMsg.content != null ? toolMsg.content : '');
        const found = /^\[识图完成\][^\n]*?· 文件 (.*?) · 全文 \d+ 字/.exec(result);
        if (found) declared = found[1].split('、').map((path) => path.trim()).filter(Boolean);
        else if (!declared.length && imagePaths.length === 1) declared = [imagePaths[0]];
        for (const path of declared) {
          const page = /^(.*)-p\d+(\.[^.]+)$/i.exec(path);
          if (page) {
            const siblings = imagePaths.filter((candidate) => {
              const match = /^(.*)-p\d+(\.[^.]+)$/i.exec(candidate);
              return match && match[1] === page[1] && match[2].toLowerCase() === page[2].toLowerCase();
            }).sort((a, b) => Number((/-p(\d+)\./i.exec(a) || [])[1] || 0) - Number((/-p(\d+)\./i.exec(b) || [])[1] || 0));
            out.push(...(siblings.length ? siblings : [path]));
          } else out.push(path);
        }
      }
      return [...new Set(out)];
    };
    // analyze_pdf：path 省略时工具自己挑最近的 PDF，所以优先从结果头部回读真实文件名
    const pathsOfAnalyzePdf = (msg) => {
      const out = [];
      for (const call of (msg && msg.toolCalls || [])) {
        if (call.name !== 'analyze_pdf') continue;
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        const toolMsg = (store.state.messages || []).find((x) => x.role === 'tool' && String(x.toolCallId) === String(call.id));
        const result = String(toolMsg && toolMsg.content != null ? toolMsg.content : '');
        const found = /^\[PDF 分析完成\] mode=\w+ · 文件 (.*?) · /.exec(result);
        let path = found ? found[1].trim() : (args.path ? String(args.path) : decodeRawJsonString(String(args.__raw || ''), 'path'));
        if (!path) {
          try {
            const pdfs = (agent && agent.fs && typeof agent.fs.list === 'function' ? agent.fs.list() : [])
              .map((f) => String(f && f.path || '')).filter((p) => /\.pdf$/i.test(p));
            if (pdfs.length) path = pdfs[pdfs.length - 1];
          } catch { /* noop */ }
        }
        if (path) out.push(path);
      }
      return [...new Set(out)];
    };
    const pathsOfAnalyzeSvg = (msg) => {
      const out = [];
      for (const call of (msg && msg.toolCalls || [])) {
        if (call.name !== 'analyze_svg') continue;
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        const toolMsg = (store.state.messages || []).find((x) => x.role === 'tool' && String(x.toolCallId) === String(call.id));
        const result = String(toolMsg && toolMsg.content != null ? toolMsg.content : '');
        const found = /^\[SVG 识图完成\] 模型 \S+ · 文件 (.*?) · /.exec(result)
          || /^\[SVG 安全源码\] (.*?) · /.exec(result)
          || /^\[SVG 文本提取完成\] 文件 (.*?) · /.exec(result);
        let path = found ? found[1].trim() : (args.path ? String(args.path) : decodeRawJsonString(String(args.__raw || ''), 'path'));
        if (!path) {
          try {
            const svgs = (agent && agent.fs && typeof agent.fs.list === 'function' ? agent.fs.list() : [])
              .map((f) => String(f && f.path || '')).filter((p) => /\.svg$/i.test(p));
            if (svgs.length) path = svgs[svgs.length - 1];
          } catch { /* noop */ }
        }
        if (path) out.push(path);
      }
      return [...new Set(out)];
    };
    const pathsOfAnalyzeVideo = (msg) => {
      const out = [];
      for (const call of (msg && msg.toolCalls || [])) {
        if (!['analyze_video', 'analyze_audio'].includes(call.name)) continue;
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        const toolMsg = (store.state.messages || []).find((x) => x.role === 'tool' && String(x.toolCallId) === String(call.id));
        const result = String(toolMsg && toolMsg.content != null ? toolMsg.content : '');
        const found = /^\[(?:视频|音频)识别完成\] 模型 \S+ · 文件 (.*?) · /.exec(result);
        let path = found ? found[1].trim() : (args.path ? String(args.path) : decodeRawJsonString(String(args.__raw || ''), 'path'));
        if (!path) {
          try {
            const vids = (agent && agent.fs && typeof agent.fs.list === 'function' ? agent.fs.list() : [])
              .map((f) => String(f && f.path || '')).filter((p) => /\.(mp4|webm|mov|m4v|mp3|wav|m4a|aac|ogg|opus|flac|weba)$/i.test(p));
            if (vids.length) path = vids[vids.length - 1];
          } catch { /* noop */ }
        }
        if (path) out.push(path);
      }
      return [...new Set(out)];
    };
    const pathsOfExplored = (msg) => [...new Set([...pathsOf(msg, 'read_file'), ...pathsOfAnalyze(msg), ...pathsOfAnalyzePdf(msg), ...pathsOfAnalyzeSvg(msg), ...pathsOfAnalyzeVideo(msg)])];
    // P3：写文件类的路径要走 editpreview —— 流式期间 args 是半截 JSON（{__raw}），
    // 只有它能从「还没写完的文本」里把 path 扫出来，否则直播行会一直空着直到整段写完。
    const pathsOfEdit = (msg) => {
      const calls = (msg && msg.toolCalls) || [];
      if (!calls.length) return [];
      try {
        if (agent && typeof agent.getEditPaths === 'function') return agent.getEditPaths(calls);
      } catch { /* 旧内核没有该 API → 用界面自己加载的纯函数兜底 */ }
      return pathsOfEdits(calls);
    };
    const fileCluster = (name) => m._displayFragment ? [m] : adjacentToolMessages(msgsAll, m.id,
      (t) => name === 'write_file' ? t.name === 'write_file' : toolFamily(t) === 'explored');
    const mergedPaths = (name, extractor = (msg) => pathsOf(msg, name)) => {
      const cluster = fileCluster(name);
      if (cluster.length && cluster[cluster.length - 1].id !== m.id) return [];
      return [...new Set((cluster.length ? cluster : [m]).flatMap(extractor))];
    };
    const dropEarlierFold = (cls) => {
      if (m._displayFragment) return;
      const cluster = fileCluster(cls === 'edited-files' ? 'write_file' : 'read_file');
      if (!cluster.length || cluster[cluster.length - 1].id !== m.id) return;
      for (const x of cluster.slice(0, -1)) { const w = msgNodes.get(x.id), old = w && $(`.${cls}`, w); if (old) { old.remove(); syncAssistantShell(w); } }
    };
    const fileToggleKey = (cls) => {
      const cluster = fileCluster(cls === 'edited-files' ? 'write_file' : 'read_file');
      const first = (cluster.length ? cluster : [m]).flatMap((x) => x.toolCalls || []).find((c) => toolFamily(c) === (cls === 'edited-files' ? 'edited' : 'explored'));
      const [lo] = turnRange(msgsAll, idxA);
      return `${msgsAll[lo]?.id || m.id}:${cls}:${first?.id || m.id}`;
    };
    const paintPathFold = (cls, name, icon, one, many, afterEl, extractor = (msg) => pathsOf(msg, name), liveLabels = null) => {
      const paths = mergedPaths(name, extractor);
      let node = $(`.${cls}`, wrap);
      if (paths.length) {
        if (!node) {
          node = el('div', cls);
          node._toggleKey = fileToggleKey(cls); node._userToggle = fileToggle.get(node._toggleKey) ?? null;
          node.addEventListener('click', (e) => {
            if (e.target.closest('a, button, .chip-copy')) return;
            node.classList.toggle('expanded');
            node._userToggle = node.classList.contains('expanded');
            fileToggle.set(node._toggleKey, node._userToggle);
          });
          afterEl.after(node);
        } else if (node.previousElementSibling !== afterEl) {
          afterEl.after(node);
        }
        const exploring = !!liveLabels && getBusy() && exploringInFlight(fileCluster(name).length ? fileCluster(name) : [m], store.state.messages);
        const label = exploring ? (paths.length === 1 ? liveLabels[0] : `${liveLabels[1]} ${paths.length}`) : (paths.length === 1 ? one : `${many} ${paths.length}`);
        // Keep the reading header/list alive during output deltas; rebuilding them
        // would restart the text-polish animation on every streamed chunk.
        const pathSig = JSON.stringify(paths);
        if (node._pathSig !== pathSig) {
          node.innerHTML = `<span class="chip-ico think-ico">${icon || ''}</span><span class="mono chip-name">${esc(label)}</span><div class="chip-detail"><div class="fold-inner"><ul>${paths.map((x) => `<li class="mono">${esc(x)}</li>`).join('')}</ul></div></div>`;
          node._pathSig = pathSig;
        } else $('.chip-name', node).textContent = label;
        node.dataset.ownerId = m.id;
        node._activeCalls = fileCluster(name).flatMap((x) => x.toolCalls || []).filter((c) => toolFamily(c) === 'explored');
        syncFileFold(node);
        dropEarlierFold(cls, extractor);
      } else if (node && !(liveLabels && getBusy() && exploringInFlight(fileCluster(name), store.state.messages))) node.remove();
      return $(`.${cls}`, wrap) || afterEl;
    };
    // 联网 / 生成类工具（搜索、抓取、生图、生视频）：与 Explored File(s) 同样的折叠行，逐条列出调用。
    // 只由同一簇的最后一条消息绘制（与路径折叠一致）；结果折在每行的「结果」里，不再逐条占用命令芯片。
    const WEB_LABELS = { curl: ['HTTP request', 'HTTP request'], search_web: ['Web search', 'Searching'], fetch_url: ['Fetched page', 'Fetching page'], generate_image: ['Generated image', 'Generating image'], generate_video: ['Generated video', 'Generating video'] };
    const webIcon = (name) => ({ curl: ICON.globe, search_web: ICON.globe, fetch_url: ICON.globe, generate_image: ICON.image, generate_video: ICON.video })[name] || ICON.globe || '';
    const paintWebFold = (afterEl) => {
      let node = $('.web-activity', wrap);
      const cluster = m._displayFragment ? [m] : adjacentToolMessages(msgsAll, m.id, (t) => toolFamily(t) === 'web');
      const hostIsLast = !cluster.length || cluster[cluster.length - 1].id === m.id;
      const calls = hostIsLast ? (cluster.length ? cluster : [m]).flatMap((x) => x.toolCalls || []).filter((c) => c && toolFamily(c) === 'web') : [];
      if (!m._displayFragment) {
        for (const x of cluster.slice(0, -1)) { const w = msgNodes.get(x.id), old = w && $('.web-activity', w); if (old) { old.remove(); syncAssistantShell(w); } }
      }
      if (!calls.length) { if (node) node.remove(); return $('.web-activity', wrap) || afterEl; }
      const results = toolResults(m.id);
      const rows = calls.map((c) => {
        const tm = results.get(String(c.id));
        const body = tm ? String(tm.content == null ? '' : tm.content) : '';
        const status = c.status === 'error' || (tm && toolResultFailed(body)) ? 'error'
          : (c.status === 'ok' || tm) ? 'ok' : 'running';
        const a = c.args && typeof c.args === 'object' ? c.args : {};
        const fullArg = String(a.query || a.url || a.prompt || '').trim(), cut = /^(search_web|generate_(image|video))$/.test(c.name) ? Infinity : 140, summary = [...fullArg].length > cut ? [...fullArg].slice(0, cut).join('') + '…' : fullArg;
        const videoPath = c.name === 'generate_video' ? (/\[视频已生成\] (outputs\/[^\s]+\.mp4)/.exec(body) || [])[1] || '' : '';
        return { id: String(c.id), name: c.name, summary, status, body, videoPath };
      });
      const label = webGroupLabel(rows, rows.some((r) => r.status === 'running'));
      const working = rows.some((r) => r.status === 'running') && getBusy() && !m.cancelled;
      const stateText = (s) => ({ ok: localeText('完成', 'Done'), error: localeText('失败', 'Failed'), running: localeText('进行中', 'Running') })[s];
      const sig = JSON.stringify(rows.map((r) => [r.id, r.status, r.body.length]));
      if (!node) {
        node = el('div', 'web-activity');
        const [lo] = turnRange(msgsAll, idxA);
        node._toggleKey = `${msgsAll[lo]?.id || m.id}:web-activity:${rows[0]?.id || m.id}`;
        node._userToggle = fileToggle.get(node._toggleKey) ?? null;
        node.addEventListener('click', (e) => {
          if (e.target.closest('a, button, .chip-copy, details')) return;
          node.classList.toggle('expanded');
          node._userToggle = node.classList.contains('expanded');
          fileToggle.set(node._toggleKey, node._userToggle);
        });
        afterEl.after(node);
      } else if (node.previousElementSibling !== afterEl) afterEl.after(node);
      node.dataset.ownerId = m.id;
      node._activeCalls = calls;
      paintWebActivity(node, { rows, label, icon: webIcon(rows[0]?.name) || '', labels: WEB_LABELS, stateText, readFile: (p) => agent.fs.read(p) });
      syncFileFold(node);
      return $('.web-activity', wrap) || afterEl;
    };
    // Editing shows only changed lines. Its stable shell is never rebuilt for a parameter delta.
    const paintEditFold = (afterEl, liveNow) => {
      const edited = mergedPaths('write_file', pathsOfEdit);
      const tempCommit = liveNow ? null : findTurnTempCommit(msgsAll, idxA, pathsOfEdit);
      const discardedSet = new Set(discardedForFold(tempCommit, { editedCount: edited.length, hostHasCommit: !!(m && m.tempCommit) }));
      const paths = edited.slice();
      for (const path of discardedSet) if (!paths.includes(path)) paths.push(path);
      const calls = fileCluster('write_file').flatMap((x) => x.toolCalls || []).filter((c) => c.name === 'write_file');
      let node = $('.edited-files', wrap);
      if (paths.length) {
        if (!node) {
          node = el('div', 'edited-files');
          node._toggleKey = fileToggleKey('edited-files'); node._userToggle = fileToggle.get(node._toggleKey) ?? null;
          node.addEventListener('click', (e) => {
            if (e.target.closest('a, button, .chip-copy, .edit-preview, .edit-path-fold')) return;
            node._userToggle = toggleEditingFold(node);
            fileToggle.set(node._toggleKey, node._userToggle);
          });
          afterEl.after(node);
        } else if (node.previousElementSibling !== afterEl) afterEl.after(node);
        node.dataset.ownerId = m.id; node._activeCalls = calls;
        const now = Date.now(), last = calls.at(-1);
        const pathChanged = node._previewPath !== (pathsOfEdit({ toolCalls: last ? [last] : [] })[0] || '');
        const statusChanged = node._previewLive !== liveNow || node._previewCallId !== last?.id;
        const due = pathChanged || statusChanged || !liveNow || node._previewAt == null || now - node._previewAt >= EDIT_PREVIEW_REFRESH_MS;
        if (due) {
          if (node._previewTimer != null) clearTimeout(node._previewTimer); node._previewTimer = null;
          let preview = null;
          try { preview = agent.getEditPreview?.(calls, { preferDisk: last?.status === 'ok' }); } catch { /* legacy kernel */ }
          node._preview = preview || buildEditPreview(calls);
          node._previewAt = now; node._previewPath = node._preview?.path || '';
          node._previewLive = liveNow; node._previewCallId = last?.id;
        } else if (node._previewTimer == null) {
          // A final small delta inside the throttle window must not disappear forever.
          node._previewTimer = setTimeout(() => {
            node._previewTimer = null;
            if (!node.isConnected) return;
            const latest = store.state.messages.find((x) => x.id === m.id);
            if (latest && !latest.cancelled) schedulePaint(latest);
          }, Math.max(1, EDIT_PREVIEW_REFRESH_MS - (now - node._previewAt)));
        }
        const label = edited.length ? editFoldLabel(edited.length, { live: liveNow }) : discardedFoldLabel(paths.length);
        const state = liveNow ? (calls.some((c) => c.args?.__raw) ? '内容生成中…' : (calls.some((c) => c.status === 'running') ? '写入中…' : '参数已就绪')) : (last?.status === 'error' ? '写入失败' : ((m.cancelled || presentationStopped) && last && !presentationCallSettled(last, resultIds) ? '未完成' : ''));
        paintEditFoldContent(node, { icon: ICON.edited || '', label, paths, discarded: discardedSet,
          preview: node._preview, live: liveNow, state });
        syncFileFold(node); dropEarlierFold('edited-files', pathsOfEdit);
      } else if (node) {
        if (node._previewTimer != null) clearTimeout(node._previewTimer);
        node.remove();
      }
      return $('.edited-files', wrap) || afterEl;
    };
    const afterKnowledge = paintKnowledgeFold(wrap, m, chips, { msgsAll, msgNodes, syncFileFold, syncAssistantShell, decodeRawJsonString });
    const afterRead = paintPathFold('explored-files', 'read_file', ICON.file, 'Explored file', 'Explored files', afterKnowledge, pathsOfExplored, ['Exploring file', 'Exploring files']);
    const afterWeb = paintWebFold(afterRead);
    const currentTurn = idxA >= msgsAll.findLastIndex((x) => x.role === 'user' && !x.silent);
    const resultIds = new Set(toolResults(m.id).keys());
    const writing = currentTurn && getBusy() && !m.cancelled && !presentationStopped && fileCluster('write_file').flatMap((x) => x.toolCalls || []).some((c) => c.name === 'write_file' && !presentationCallSettled(c, resultIds));
    paintEditFold(afterWeb, !!writing);
    const read = (m.toolCalls || []).filter((c) => c.name === 'read_file').at(-1);
    const readNode = $('.explored-files', wrap);
    if (read && readNode) {
      const tm = toolResults(m.id).get(String(read.id));
      const active = currentTurn && getBusy() && !m.cancelled && !tm && (read.status === 'running' || live);
      const label = $('.chip-name', readNode); if (active && label) label.textContent = read.status === 'running' ? 'Reading file' : 'Preparing read';
      syncFileFold(readNode);
    }
    syncCancelledTail(wrap, m);
    syncCompletedToolFolds();
    // meta（无 msg-head 的续消息没有该节点；多轮工具调用时汇总整轮 token 与官方预估价格到本轮首条 msg-head）
    paintTurnMeta(wrap, m);
    if (!m._displayFragment) placeChecklistCompletion(wrap, m);
    paintFoot(wrap, m);
    syncAssistantShell(wrap);
    // 复制/回滚/重新生成的显隐统一交给 refreshActionVisibility（回合结束才显示）
    refreshActionVisibility(); settleTurnToolbars(msgList, store.state.messages);
  }
  function syncAssistantShell(w) {
    if (!w || !w.classList.contains('msg-assistant')) return;
    const hasHead = !!$('.msg-head', w);
    const bodyEl = $(':scope > .md-body', w);
    // 流式分段：命令块被合并到后续消息后，原分段会变空——空分段隐藏，整条都空时与普通空壳一样折叠
    let hasFlow = false;
    for (const frag of w.querySelector(':scope > .assistant-flow')?.children || []) {
      const b = frag.querySelector(':scope > .md-body');
      const empty = !frag.querySelector(':scope > .reasoning, :scope > .explored-files, :scope > .web-activity, :scope > .edited-files, :scope > .searched-library')
        && !frag.querySelector(':scope > .tool-chips')?.children.length && !(b && !b.classList.contains('empty') && b.innerHTML.trim());
      frag.classList.toggle('frag-empty', empty);
      hasFlow ||= !empty;
    }
    const hasBody = hasFlow || !!(bodyEl && !bodyEl.classList.contains('empty') && String(bodyEl.innerHTML || '').trim());
    const hasReason = !!$('.reasoning', w);
    const chipsEl = $('.tool-chips', w);
    const hasChips = !!(chipsEl && chipsEl.children.length > 0);
    const hasExplored = !!$('.explored-files', w) || !!$('.web-activity', w);
    const hasEdited = !!$('.edited-files', w);
    const hasSearched = !!$('.searched-library', w);
    const footEl = $('.msg-foot', w);
    const hasFoot = !!(footEl && !footEl.hidden && String(footEl.textContent || '').trim());
    const hasTail = !!$('.message-tail', w);
    const emptyShell = !hasHead && !hasBody && !hasReason && !hasChips && !hasExplored && !hasEdited && !hasSearched && !hasFoot && !hasTail;
    w.classList.toggle('msg-collapsed', emptyShell);
  }
  function collectTurnCostInfo(m) {
    const msgs = store.state.messages || [];
    const idx = msgs.findIndex((x) => x.id === m.id);
    const gatewayId = m.gatewayId || store.state.gatewayId || '';
    if (idx < 0) {
      const c = summarizeTurnCost({ messages: [m], model: m.model || store.state.model, fastMode: !!(m.fastMode ?? store.state.settings.fastMode), gatewayId });
      return { headMsg: m, turnDone: !!m.done, hasUsage: !!m.usage, summary: c };
    }
    let start = idx;
    while (start > 0 && msgs[start - 1].role !== 'user') start--;
    const turnAssistants = [];
    for (let i = start; i < msgs.length; i++) {
      if (i > start && msgs[i].role === 'user') break;
      if (msgs[i].role === 'assistant') turnAssistants.push(msgs[i]);
    }
    const headMsg = turnAssistants[0] || m;
    const lastA = turnAssistants[turnAssistants.length - 1] || m;
    const turnDone = turnAssistants.length > 0
      && turnAssistants.every((x) => !!x.done)
      && (!getBusy() || !(lastA.toolCalls && lastA.toolCalls.length));
    const hasExplicitUsage = turnAssistants.some((x) => x.usage && (x.usage.input != null || x.usage.output != null));
    const toolCosts = [];
    for (const a of turnAssistants) {
      for (const tc of a.toolCalls || []) {
        if (!tc) continue;
        if (tc.billing) {
          toolCosts.push({ ...tc.billing, id: tc.id });
        } else if (tc.name === 'generate_image') {
          const args = tc.args || {};
          toolCosts.push({
            kind: 'image',
            model: args.model || store.state.imageModel || DEFAULT_IMAGE_MODEL,
            size: (tc.width && tc.height) ? `${tc.width}x${tc.height}` : (args.size || '1024x1024'),
            quality: args.quality || 'auto',
            count: Number(args.n) || 1,
          });
        } else if (tc.name === 'analyze_image' || tc.name === 'analyze_pdf' || tc.name === 'analyze_video') {
          const tm = msgs.find((x) => x.role === 'tool' && x.toolCallId === tc.id);
          const content = String(tm && tm.content || '');
          const outChars = content.length || 600;
          const shot = tc.name === 'analyze_pdf' ? Number((/识图 (\d+) 页/.exec(content) || [])[1] || 0) : 1;
          if (!shot) continue;
          const mFound = /^\[(?:识图|视频识别|PDF 分析)完成\].*?模型 (\S+)/.exec(content);
          toolCosts.push({
            kind: 'vision',
            media: tc.name === 'analyze_video' ? 'video' : undefined,
            model: mFound ? mFound[1] : (tc.name === 'analyze_video' ? 'gemini-3.8-flash' : 'deepseek-v4-flash-vision-exp'),
            usage: { input: tc.name === 'analyze_video' ? 4200 : 1600 * shot, output: Math.max(120, Math.ceil(outChars / 2)) },
            imageCount: shot,
          });
        }
      }
    }
    const normalizedAssistants = turnAssistants.map((a) => {
      if (a.usage && (a.usage.input != null || a.usage.output != null)) return a;
      if (!a.done || a.model === 'Moderator' || a.model === '__system__') return a;
      if (!a.text && !a.reasoning && !(a.toolCalls && a.toolCalls.length)) return a;
      const prevMsgs = msgs.slice(0, msgs.indexOf(a));
      const estIn = Math.max(64, estimateTokens(prevMsgs));
      const estOut = Math.max(1, estimateTokens([{ role: 'assistant', text: (a.text || '') + (a.reasoning || '') }]));
      return { ...a, usage: { input: estIn, output: estOut }, _estimatedUsage: true };
    });
    const hasAnyUsage = hasExplicitUsage || normalizedAssistants.some((a) => !!a.usage) || toolCosts.length > 0;
    const summary = summarizeTurnCost({
      messages: normalizedAssistants,
      model: headMsg.model || store.state.model,
      fastMode: !!(headMsg.fastMode ?? store.state.settings.fastMode),
      toolCosts,
      jevUsage: headMsg.jevUsage,
      gatewayId: headMsg.gatewayId || gatewayId,
    });
    return { headMsg, turnDone: turnDone || (!!m.done && !getBusy()), hasUsage: hasAnyUsage, summary };
  }
  function paintTurnMeta(wrap, m) {
    const info = collectTurnCostInfo(m);
    const targetWrap = (info.headMsg && msgNodes.get(info.headMsg.id)) || wrap;
    const meta = $('.msg-meta', targetWrap);
    if (!meta) return;
    const headModel = (info.headMsg && info.headMsg.model) || m.model || '';
    if (headModel === 'Moderator' || headModel === '__system__') {
      meta.innerHTML = '';
      return;
    }
    const parts = [];
    // 智能路由器：任务完成后显示芯片，点击显示服务商（不暴露具体模型）
    const routerInfo = info.headMsg && info.headMsg.router ? info.headMsg.router : (m.router || null);
    if (routerInfo) {
      parts.push(`<button type="button" class="router-chip" data-router-info="1" title="${esc(localeText('智能路由器选择的服务商 · 点击查看具体模型', 'Provider picked by the smart router · click for the concrete model'))}">${ROUTER_ICON_SVG}<span>${esc(routerInfo.chosenProvider)}</span></button>`);
    }
    if (info.hasUsage) {
      const s = info.summary;
      const costReady = info.turnDone;
      const costHtml = costReady ? ` · <span class="tok-cost" title="${esc(turnCostTitle(s))}">${esc(s.formatted)}</span>` : '';
      const usageLine = localeText(
        `本轮 API 用量：输入 ${s.inputTokens} tok / 输出 ${s.outputTokens} tok${s.reasoningTokens ? `（含推理 ${s.reasoningTokens} tok）` : ''}`,
        `This turn: ${s.inputTokens} tok in / ${s.outputTokens} tok out${s.reasoningTokens ? ` (incl. ${s.reasoningTokens} reasoning)` : ''}`,
      );
      const tipParts = [usageLine];
      if (costReady) tipParts.push(...turnCostTipParts(s));
      parts.push(`<button type="button" class="tok-btn" title="${esc(tipParts.join(' · '))}">↑${s.inputTokens} ↓${s.outputTokens} tok${costHtml}</button>`);
    }
    const tr = (info.headMsg && info.headMsg.transport) || m.transport;
    if (tr) parts.push(tr === 'proxy' ? '中继' : '直连');
    meta.innerHTML = parts.join(' · ');
    const tb = $('.tok-btn', meta);
    if (tb) tb.addEventListener('click', (e) => { e.stopPropagation(); showTokBreak(tb, info); });
  }

  // 操作条显隐规则：
  //   ① 复制 / 重新生成 只出现在「本轮末尾」的 assistant 消息上（每轮一次）
  //   ② 整轮输出没结束（流式、工具执行、子智能体跑着）时，本轮所有按钮一律不显示
  //      —— 用户要的是「输出完了再动手」，半截输出上点复制/回滚都不是想要的结果
  // 联网来源条：搜索由模型服务端完成，这里只把「查了什么、来自哪儿」亮出来（含引用链接）
  function webNote(w) {
    const box = el('div', 'web-note');
    const sources = (w.sources || []).filter((x) => x && x.url).slice(0, 6);
    if (w.status === 'searching') box.innerHTML = localeText('<span class="web-dot"></span><span>联网检索中…</span>', '<span class="web-dot"></span><span>Searching the web…</span>');
    else if (w.status === 'error') {
      // 上游检索服务不可用（如 Anthropic 的 error_code:"unavailable"）：如实说清，不显示「0 条来源」
      box.innerHTML = `<span class="web-fail">联网检索未成功</span><span class="mono">${esc(String(w.message || '上游未返回结果').slice(0, 90))}</span>`
        + (sources.length ? '' : localeText('<span class="web-hint">可稍后重试，或换用其它支持原生联网的模型</span>', '<span class="web-hint">Retry later, or switch to a model with native web search</span>'));
    }
    else {
      // 各家原生格式给的计数字段不一致（有的只给 sources），取两者较大值，别显示「0 条来源」
      const n = Math.max(Number(w.results) || 0, sources.length);
      const q = (w.queries || []).slice(0, 2).map((x) => `「${String(x).slice(0, 40)}」`).join(' ');
      box.innerHTML = `<span class="web-tag">联网</span><span>${q ? esc(q) + ' · ' : ''}服务端检索到 ${n} 条来源</span>`;
      if (sources.length) {
        const ul = el('div', 'web-srcs');
        for (const x of sources) {
          const a = el('a', 'web-src'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
          a.textContent = String(x.title || x.url).slice(0, 90);
          ul.appendChild(a);
        }
        box.appendChild(ul);
      }
    }
    return box;
  }

  // Keep the stopped marker above the per-turn toolbar; toolbar placement is delegated to ui-turn-toolbar.js.
  function syncCancelledTail(wrap, m) {
    // 片段行（.assistant-fragment）不画标记：整轮的「已停止」挂在消息底部，避免同一条回答出现两个
    if (wrap.classList.contains('assistant-fragment')) return;
    let tail = wrap.querySelector(':scope > .message-tail');
    if (!m.cancelled) { tail?.remove(); return; }
    if (!tail) { tail = el('div', 'message-tail'); wrap.append(tail); }
    if (tail.innerHTML !== localeText('<span class="cancelled-tag">已停止</span>', '<span class="cancelled-tag">Stopped</span>')) tail.innerHTML = localeText('<span class="cancelled-tag">已停止</span>', '<span class="cancelled-tag">Stopped</span>');
    const bar = wrap.querySelector(':scope > .msg-toolbar');
    if (bar) wrap.insertBefore(tail, bar); else wrap.append(tail);
  }

  function refreshActionVisibility() {
    const msgs = store.state.messages;
    const busy = getBusy();
    const turnStartOf = (i) => {
      while (i > 0 && msgs[i].role !== 'user') i--;
      return msgs[i] && msgs[i].role === 'user' ? i : -1;
    };
    const readyByStart = new Map();
    const turnReady = (start) => {
      if (start < 0) return false;
      if (readyByStart.has(start)) return readyByStart.get(start);
      let anyAssistant = false, allDone = true;
      for (let k = start + 1; k < msgs.length && msgs[k].role !== 'user'; k++) {
        if (msgs[k].role === 'assistant') { anyAssistant = true; if (!msgs[k].done) allDone = false; }
      }
      const v = !busy && anyAssistant && allDone;
      readyByStart.set(start, v);
      return v;
    };
    // 每轮末尾的 assistant（按轮起点记住）+ 整个会话最后一条 assistant（「重新生成」才给）
    const lastAssistantOfTurn = new Map();
    for (let i = 0; i < msgs.length; i++) {
      if (msgs[i].role !== 'assistant') continue;
      const st = turnStartOf(i);
      if (st >= 0) lastAssistantOfTurn.set(st, msgs[i].id);
    }
    const lastOverall = [...msgs].reverse().find((x) => x.role === 'assistant');
    for (const wrap of $$('.msg-user, .msg-assistant', msgList)) {
      const idx = msgs.findIndex((x) => x.id === wrap.dataset.id);
      if (idx < 0) continue;
      const m = msgs[idx];
      const start = m.role === 'user' ? idx : turnStartOf(idx);
      const ready = turnReady(start);
      const show = m.role === 'user' ? ready : ready && lastAssistantOfTurn.get(start) === m.id;
      wrap.classList.toggle('actions-pending', !show);
      const regen = $('.act-regen', wrap);
      if (regen) regen.style.display = show && lastOverall && lastOverall.id === m.id ? '' : 'none';
      if (m.role === 'assistant') syncAssistantShell(wrap);
    }
    syncMessageRhythm(msgList);
  }
  function appendMessage(m, { scroll = true } = {}) {
    syncPresentationScope();
    if (m.role === 'assistant' && toolPresentation.deferred(m, store.state.messages)) {
      deferredAssistantIds.add(m.id); return;
    }
    deferredAssistantIds.delete(m.id);
    if (msgNodes.has(m.id)) return;
    clearEmpty();
    const wrap = messageNode(m);
    msgNodes.set(m.id, wrap);
    wrap._msg = m;
    if (m.role === 'assistant') {
      // 新 assistant 消息重置流式计数，避免跨消息泄漏
      wrap._streamRevealAt = 0;
      paintAssistant(wrap, m);
    }
    msgList.appendChild(wrap);
    if (m.role === 'assistant') { refreshActionVisibility(); settleTurnToolbars(msgList, store.state.messages); }
    if (scroll) scrollToBottom();
  }

  // 长会话分页入口（.36 重做）：居中的「对话接缝」——两侧发丝线 + 中间胶囊，落在与消息同一条
  // min(760px,100%) 中轴线上。以前是 inline-flex + margin:auto 直接挂在 .messages 里，
  // 既不在中轴线上（贴左边缘），观感也和整站的胶囊 / 幽灵键不是一套语言。
  function renderLazySeam(skipped) {
    const btn = el('button', 'lazy-load-more', `${ICON.chevRight || ''}<span>更早的消息</span>`);
    btn.type = 'button';
    btn.title = localeText(`加载更早的对话（每段约 ${formatNumber(LAZY_MAX_CHARS)} 字，完整任务不拆分）`, `Load earlier conversations (about ${formatNumber(LAZY_MAX_CHARS)} characters per section; turns stay together)`);
    const badge = el('span', 'lazy-load-count', skipped > 99 ? '99+' : String(skipped));
    badge.setAttribute('aria-hidden', 'true');
    btn.appendChild(badge);
    btn.setAttribute('aria-label', localeText(`加载更早的 ${skipped} 轮对话`, `Load ${skipped} earlier conversation turns`));
    btn.addEventListener('click', () => {
      // 记住当前滚动位置的锚点消息，展开后保持视觉位置不跳
      const firstMsg = msgList.querySelector('.msg-user, .msg-assistant');
      const anchorId = firstMsg ? firstMsg.dataset.id : null;
      const anchorOffset = firstMsg ? firstMsg.getBoundingClientRect().top : 0;
      lazyLoadedFrom = previousHistoryWindowStart(store.state.messages, lazyLoadedFrom, LAZY_MAX_CHARS);
      rebuildMessages();
      // 锚点回位
      requestAnimationFrame(() => {
        if (anchorId) {
          const anchor = msgList.querySelector(`[data-id="${CSS.escape(anchorId)}"]`);
          if (anchor) {
            const newTop = anchor.getBoundingClientRect().top;
            msgList.scrollTop += newTop - anchorOffset;
          }
        }
        // 如果已加载全部，移除接缝（按钮连同两侧发丝线一起收起）
        if (lazyLoadedFrom <= 0) {
          const seam = $('.lazy-seam', msgList);
          if (seam) seam.remove();
        }
      });
    });
    const seam = el('div', 'lazy-seam');
    seam.appendChild(el('span', 'lazy-seam-line'));
    seam.appendChild(btn);
    seam.appendChild(el('span', 'lazy-seam-line'));
    return seam;
  }

  // ── 长会话分段加载 ─────────────────────────────────────────────
  const LAZY_MAX_CHARS = HISTORY_WINDOW_MAX_CHARS;
  let lazyLoadedFrom = 0;   // 已加载的消息数组起始下标
  let wrapLazyInit = false; // 标记 rebuildMessages 是否已做过首次窗口计算

  function rebuildMessages({ scroll = 'preserve' } = {}) {
    const scrollSnapshot = captureMessageScroll();
    pendingSendOrigin = null; sendAnimation?.cancel(); sendAnimation = null;
    cancelRollbackAnim();
    const pendingCards = getBusy() ? [...confirmNodes.values()].filter(n => !n.classList.contains('resolved')) : [];
    if (!pendingCards.length) clearConfirmCards(); syncPresentationScope(); pendingPaints.clear();
    for (const node of $$('.edited-files', msgList)) if (node._previewTimer != null) clearTimeout(node._previewTimer);
    msgNodes.clear(); msgList.innerHTML = '';
    clearEmpty();
    renderEmpty();
    // 首屏按正文预算分段，整轮任务不会被拆开（超长任务可超过预算）。
    if (!wrapLazyInit) {
      lazyLoadedFrom = historyWindowStart(store.state.messages, LAZY_MAX_CHARS);
      wrapLazyInit = true;
    }
    // 如果还有更早的消息没渲染，顶部放"展开更早对话"按钮
    if (lazyLoadedFrom > 0) {
      // 一轮完整任务在计数中也只算一次。
      const skipped = countHistoryTurns(store.state.messages.slice(0, lazyLoadedFrom));
      const seam = renderLazySeam(skipped);
      msgList.appendChild(seam);
    }
    for (let i = lazyLoadedFrom; i < store.state.messages.length; i++) {
      const m = store.state.messages[i];
      if (m.role === 'tool' || m.silent || m.choiceReply) continue;
      appendMessage(m);
    }
    for (const card of pendingCards) msgList.appendChild(card);
    for (const n of $$('.msg', msgList)) n.classList.remove('enter');
    // 把 tool 结果回填到芯片（需要在可见范围内查找）
    for (const m of store.state.messages) if (m.role === 'tool') attachToolResult(m);
    settleTurnToolbars(msgList, store.state.messages);
    refreshActionVisibility();
    if (scroll === 'bottom') jumpToBottom();
    else restoreMessageScroll(scrollSnapshot);
  }
  // Session changes scroll to the tail; repaints preserve the reader's anchor.
  function attachToolResult(toolMsg) {
    const id = String(toolMsg && toolMsg.toolCallId != null ? toolMsg.toolCallId : '');
    if (!id) return;
    const owner = ownerOfTool(store.state.messages, { id }, toolMsg);
    const scope = owner && msgNodes.get(owner.id);
    const chip = scope && $$('.tool-call-chip', scope).find((c) => toolIds(c).includes(id));
    if (!chip) return;
    const body = String(toolMsg.content == null ? '' : toolMsg.content);
    if (!chip._outs) chip._outs = {};
    if (!chip._toolStates) chip._toolStates = {};
    chip._outs[id] = body; // 空字符串也是已收到的出参，不能被当成「结果还没回来」
    liveToolCallIds.delete(id); // 结果已回来：不再是「执行中」
    const previous = chip._toolStates[id] || {};
    chip._toolStates[id] = {
      ...previous, settled: true, ...classifyToolResult(body, toolMsg, previous),
      durationMs: Number.isFinite(Number(toolMsg.durationMs)) ? Number(toolMsg.durationMs) : previous.durationMs,
    };
    syncToolChip(chip);
    renderToolChipDetail(chip);
  }

  // ── 状态栏（连接/生成过程可见化：脉冲状态点 + 跳动点 + 实时耗时）──────
  // 状态栏文案全部走 i18n 目录（zh/en/ja/es/fr/de/ko/ru/ar），不写死中文、也不再只做中英二选一。
  const STATUS = {
    idle: ['', 'ok'],
    moderating: ['连接模型中', 'busy'],  // 对用户只显示「连接模型中」，不暴露审核过程（避免心理负担）；fail-closed 拦截时气泡会说明
    connecting: ['连接模型中', 'busy'],
    thinking: ['思考中', 'busy'], streaming: ['生成中', 'busy'],
    executing: ['沙箱执行中', 'busy'], done: ['完成', 'ok'], error: ['出错', 'err'], cancelled: ['已停止', 'warn'],
  };
  const statusLabel = (s) => { const [key] = STATUS[s] || STATUS.idle; return key ? t(key) : ''; };
  const DOTS = '<span class="sdots" aria-hidden="true"><i></i><i></i><i></i></span>';
  let busySince = 0;
  let busyWaitMark = 0;   // 进入 busy 时的累计暂停值；等待确认/人机验证的时间不计入任务耗时
  let busyTimer = null;
  const stopBusyTicker = () => { if (busyTimer) { clearInterval(busyTimer); busyTimer = null; } };
  let activeToolLabel = '';
  const TOOL_STATUS_LABELS = {
    generate_image: ['正在生成图像', 'Generating image'],
    analyze_image: ['正在识图', 'Analyzing image'],
    analyze_video: ['正在分析视频', 'Analyzing video'],
    analyze_audio: ['正在分析音频', 'Analyzing audio'],
    analyze_pdf: ['正在解析 PDF', 'Analyzing PDF'],
    fetch_url: ['正在抓取网页', 'Fetching page'],
    web_search: ['正在联网检索', 'Searching web'],
    dispatch_subagent: ['正在委派子智能体', 'Running subagent'],
  };
  function paintStatus(s) {
    const baseLabel = (s === 'executing' && activeToolLabel) ? activeToolLabel : statusLabel(s);
    const label = [...confirmNodes.values()].some(n => !n.classList.contains('resolved')) ? t('等待执行权限确认') : (taskClockPauseReason() === 'human' ? t('等待人机验证') : baseLabel);
    statusText.innerHTML = `${esc(label)}${DOTS}<span class="selapsed mono"></span>`;
    paintElapsed();
  }
  // 只刷新耗时文本，绝不重建 DOTS 节点——之前 ticker 每 200ms 重写整个 innerHTML，
  // CSS 弹跳动效每帧被重置，三个点看起来一卡一卡（.17 修复）
  function paintElapsed() {
    if (!busySince) return;
    const el = statusText.querySelector('.selapsed');
    if (!el) return;
    const secs = (performance.now() - busySince - (taskClockWaitingMs() - busyWaitMark)) / 1000;
    el.textContent = secs >= 0.8 ? `${secs.toFixed(1)}s` : '';
  }
  function setStatus(s) {
    feedbackUI?.refresh(); sharingUI?.refresh();
    if (s === 'done') { const last = store.state.messages.findLast(x => x.role === 'assistant'); if (last) schedulePaint(last); }
    const label = statusLabel(s), [, cls] = STATUS[s] || STATUS.idle;
    const busy = ['moderating', 'connecting', 'thinking', 'streaming', 'executing'].includes(s);
    if (busy && presentationStopped) { presentationScope = ''; syncPresentationScope(); }
    if (busy) {
      if (!busySince) { resetTaskClock(); busySince = performance.now(); busyWaitMark = taskClockMark(); }
      statusDot.className = `dot busy ${s}`;
      if (!busyTimer) busyTimer = setInterval(paintElapsed, 100);
      paintStatus(s);
    } else {
      busySince = 0; busyWaitMark = 0; resumeTaskClock('confirm'); stopBusyTicker();
      statusDot.className = 'dot ' + cls;
      // 完成态短暂回显后清空，避免状态栏留白显得突兀
      if (s === 'done') {
        statusText.textContent = label;
        setTimeout(() => { if (agent.getStatus() === 'done') statusText.textContent = ''; }, 1600);
        const lastA = [...(store.state.messages || [])].reverse().find((x) => x && x.role === 'assistant');
        if (lastA) {
          const w = msgNodes.get(lastA.id);
          if (w && typeof paintTurnMeta === 'function') paintTurnMeta(w, lastA);
        }
      } else {
        statusText.textContent = label;
      }
    }
    if (typeof refreshActionVisibility === 'function') refreshActionVisibility();
    sendBtn.classList.toggle('stop-mode', busy);
    $('#send-ico').textContent = busy ? '■' : '↑';
    sendBtn.title = busy ? localeText('停止', 'Stop') : localeText('发送', 'Send');
    syncSendButton();
    // 顶栏不确定进度条：连接阶段更快，让用户一眼看出「正在等模型响应」
    const bar = $('#turn-bar');
    if (bar) bar.classList.toggle('on', busy);
    if (bar) bar.classList.toggle('connecting', s === 'connecting' || s === 'moderating');
  }
  function getBusy() { return ['moderating', 'connecting', 'thinking', 'streaming', 'executing'].includes(agent.getStatus()); }

  function updateTransportBadge() {
    const b = $('#transport-badge');
    const proxy = getTransport() === 'proxy';
    const host = gatewayBase().replace(/^https?:\/\//, '');
    // 徽章要一眼看出「现在走哪个域名」：国内用户最关心的就是这一格（完整域名在悬停提示里）
    const short = (host.match(/teamorouter\.(com|cn)/) || [])[1] ? '.' + host.match(/teamorouter\.(com|cn)/)[1] : host;
    b.textContent = `${proxy ? '中继' : '直连'} · ${short}`;
    const by = gatewayChosenBy();
    const why = by === 'probe' ? '启动探测自动选择' : by === 'failover' ? '直连失败后自动切换' : by === 'manual' ? '手动选择' : by === 'stored' ? '沿用上次选择' : '默认';
    b.title = proxy
      ? `浏览器直连失败，已通过本地服务器代理转发（目标 ${host}）`
      : `浏览器直连 ${host}（${why}）· 点这里可切换到另一个域名（国内网络建议用 api.teamorouter.cn）`;
    syncCapLine();
  }
  // 点传输徽章 = 手动切换接入点（国内网络下用户可能知道哪个更快）
  $('#transport-badge').addEventListener('click', () => {
    const from = gatewayBase();
    const to = setGatewayBase(null, 'manual');
    updateTransportBadge();
    renderModelMenu();
    toast(`网关接入点已切换：${to.replace(/^https?:\/\//, '')}（原 ${from.replace(/^https?:\/\//, '')}）`, 'ok', 3200);
  });
  // 请求期发生自动切换（直连失败→换域名）时提示一次
  window.addEventListener('dubhe:endpoint-switched', (e) => {
    updateTransportBadge();
    renderModelMenu();
    const to = e && e.detail && e.detail.to ? e.detail.to.replace(/^https?:\/\//, '') : '';
    toast(`直连域名不可达，已自动切换到 ${to}`, 'warn', 5000);
  });

  // ── 输出用时（本轮 / 会话累计，随会话持久化）────────────────────────
  const fmtDur = (ms) => {
    if (!(ms > 0)) return '—';
    if (ms < 1000) return `${ms}ms`;
    const s = ms / 1000;
    return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
  };
  function renderTimeStats() {
    const st = store.state.stats || {};
    $('#time-stats').textContent = st.totalMs ? t('本轮 {turn} · 累计 {total}', { turn: fmtDur(st.lastMs), total: fmtDur(st.totalMs) }) : '';
  }

  // ── 会话统计 & 导出 ───────────────────────────────────────────────────
  // Token / 路由弹层：见 ui-popovers.js（P4 拆分）
  const { hideTokPop, placeTokPop, showRouterPop, showTokBreak } = installPopovers({
    store,
  });
  function updateStats() {
    updateKeyBtn();
    const msgs = store.state.messages;
    const n = msgs.filter((m) => m.role !== 'tool').length;
    const stats = $('#conv-stats');
    if (!n) { if (stats) stats.textContent = ''; hideTokPop(); return; }
    const tk = estimateTokens(msgs);
    const budget = contextBudgetLabel(store.state.model);
    stats.textContent = `${n} 条 · ~${tk >= 1000 ? (tk / 1000).toFixed(1) + 'k' : tk} tok / ${budget}`;
    stats.title = '点击查看 token 构成（系统 / 历史 / 工具结果 / 本轮）';
    const pop = $('#tok-pop');
    if (pop && !pop.hidden) {
      pop.hidden = true;
      showTokBreak(stats);
    }
  }
  // ── 附件：见 ui-attachments.js（按钮 / 相机 / 拖拽 / 粘贴 → addFiles；发送时 takePending()）──
  const attachments = installAttachments({ composer, toast, safeImgSrc, fmtSize, onChange: () => syncSendButton() }); attachmentsRef = attachments; chatModeUI.sync();

  // ── 输入区 ────────────────────────────────────────────────────────────
  let composerFollowFrame = 0;
  function autoGrow({ follow = false } = {}) {
    const shell = composer.closest('.composer');
    const previousScroll = composer.scrollTop;
    shell?.classList.remove('is-multiline'); // measure at the compact width, not the expanded grid width
    composer.style.height = 'auto';
    const compactStyle = getComputedStyle(composer);
    const compactLineHeight = Number.parseFloat(compactStyle.lineHeight) || 24;
    const compactContentHeight = Math.max(compactLineHeight, composer.scrollHeight || compactLineHeight);
    const multiline = /[\r\n]/u.test(composer.value) || compactContentHeight > compactLineHeight + 1;
    shell?.classList.toggle('is-multiline', multiline);
    composer.style.height = 'auto';
    const style = getComputedStyle(composer);
    const lineHeight = Number.parseFloat(style.lineHeight) || compactLineHeight;
    const minHeight = Math.max(lineHeight, Number.parseFloat(style.minHeight) || 0);
    const contentHeight = Math.max(minHeight, composer.scrollHeight || minHeight);
    const maxHeightValue = String(style.maxHeight || '');
    const viewportLimit = /([\d.]+)\s*d?vh\b/i.exec(maxHeightValue);
    const pixelLimit = /([\d.]+)\s*px\b/i.exec(maxHeightValue);
    let maxHeight = viewportLimit && pixelLimit
      ? Math.min(window.innerHeight * Number(viewportLimit[1]) / 100, Number(pixelLimit[1]))
      : viewportLimit
        ? window.innerHeight * Number(viewportLimit[1]) / 100
        : Number.parseFloat(maxHeightValue);
    if (!Number.isFinite(maxHeight) || maxHeight <= 0) maxHeight = window.innerHeight * 0.42;
    maxHeight = Math.max(minHeight, maxHeight);
    const clipped = contentHeight > maxHeight + 1;
    composer.style.height = Math.min(contentHeight, maxHeight) + 'px';
    composer.style.overflowY = clipped ? 'auto' : 'hidden';
    if (composerFollowFrame) window.cancelAnimationFrame?.(composerFollowFrame);
    composerFollowFrame = 0;
    if (follow) {
      const scrollToBottom = () => { if (composer.isConnected) composer.scrollTop = composer.scrollHeight; };
      scrollToBottom();
      if (typeof window.requestAnimationFrame === 'function') {
        composerFollowFrame = window.requestAnimationFrame(() => { composerFollowFrame = 0; scrollToBottom(); });
      }
    } else if (!clipped) composer.scrollTop = 0;
    else composer.scrollTop = Math.min(previousScroll, composer.scrollHeight);
  }
  const { save: saveComposerDraft, load: loadComposerDraft } = installComposerDraft(store, composer, () => { autoGrow(); syncSendButton(); });
  // 导出 / 导入会话：逻辑在 ui-session-io.js（第 13 条版本摘要 + 跨版本确认）
  installSessionTransfer({ store, agent, toast, getBusy, saveComposerDraft, loadComposerDraft, rebuildMessages, renderSessions, renderFiles, updateStats, renderTimeStats });
  const shiftEnterGuard = installShiftEnterGuard(composer, () => { autoGrow({ follow: composer.selectionEnd >= composer.value.length }); welcomeMotion.sync(); }); // 光标在文末才跟随
  autoGrow();
  const composerShell = composer.closest('.composer');
  if (typeof ResizeObserver === 'function' && composerShell) {
    let previousWidth = 0;
    const composerSizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width || 0;
      if (!width || Math.abs(width - previousWidth) < 1) return;
      previousWidth = width;
      autoGrow();
    });
    composerSizeObserver.observe(composerShell);
  } else {
    window.addEventListener('resize', autoGrow, { passive: true });
  }
  // /system 通道：输入 / 时的实时命令候选（↑↓ 选择，Tab/Enter 补全，Esc 关闭）
  const sysComplete = installSystemCommandComplete({
    composer, wrap: $('.composer-wrap'),
    isActive: () => store.state.model === '__system__',
    getModelIds: () => chatModels().map((m) => m.id),
  });
  composer.addEventListener('input', () => sysComplete.refresh());
  composer.addEventListener('keydown', (e) => {
    if (sysComplete.handleKeydown(e)) return;
    if (e.key !== 'Enter' || e.isComposing) return;
    shiftEnterGuard.capture(); // Enter 只换行（与 Shift+Enter 相同的守卫）；发送只能点击发送按钮
  });
  composer.addEventListener('input', () => syncSendButton());
  sendBtn.addEventListener('click', () => { // 生图 / 生视频是计费任务：运行中点停止前二次确认
    if (getBusy()) {
      if (hasMediaTaskRunning(store.state.messages, liveToolCallIds) && !window.confirm(localeText(
        '正在生成图片或视频。停止后，已提交的生成任务可能仍会计费，且结果不会返回。确定停止吗？',
        'An image or video is still being generated. Stopping now may still be billed for the submitted job, and its result will not be returned. Stop anyway?'))) return;
      agent.abort(); return;
    }
    doSend();
  });
  // API Key 核对完成后，把被拦下的原文放回输入框（输入框已被用户改动时不覆盖）
  function restoreComposerDraft() {
    const next = restorableComposerText(composer.value, composerDraftAwaitingKey); composerDraftAwaitingKey = null;
    if (next != null) { composer.value = next; autoGrow(); composer.focus(); }
  }
  // 发送按钮：运行中（停止态）始终可点；空闲时输入为空且无附件则禁用（灰色）
  function syncSendButton() { if (sendBtn) sendBtn.disabled = !getBusy() && !(composer.value.trim() || attachmentsRef?.hasPending()); }
  function doSend() {
    let text = composer.value.trim();
    if (!text && !attachments.hasPending()) return;
    if (store.state.model === '__system__') {
      if (getBusy()) return;
      composer.value = ''; autoGrow(); sysComplete.close(); saveComposerDraft();
      handleSystemCommand(text);
      welcomeMotion.sync();
      return;
    }
    if (!store.state.apiKey && !getGateway(store.state.gatewayId).noKey && !isOfflineModelId(store.state.model)) { composerDraftAwaitingKey = text; openKeyModal(); toast(localeText('请先配置 TeamoRouter API Key（输入内容已保留，保存后自动放回）', 'Configure a TeamoRouter API key first (your input is kept and restored after saving)'), 'warn'); return; }
    if (getBusy()) return;
    pendingSendOrigin = composer.getBoundingClientRect();
    composer.value = ''; saveComposerDraft(); autoGrow();
    const atts = attachments.takePending();
    if (document.documentElement.getAttribute('data-chat-mode') === '1') sendChatTurn({ text, atts, send: (t, a) => agent.send(t, a) });
    else agent.send(text, atts);
  }

  // ── /system 隐藏通道：命令识别器见 ui-system-commands.js（P4 拆分）──
  const { handleSystemCommand } = installSystemCommands({
    store, agent, toast, inSystem, isSystemIsolated, chatModels, selectModel, applyTheme, rebuildMessages, renderSessions, renderFiles: () => renderFiles(), updateStats, scrollToBottom,
  });

  const handleChoiceEvent = installChoiceHandler({ root: msgList, store, agent, getBusy, openKeyModal, toast });

  // :::chart map — 地理边界按需拉取（assets/geo/world|china.json，约 70–80 KB），拿到后用 renderGeoMapSvg 替换占位 <svg>
  const GEO_CACHE = new Map();
  const loadGeo = (id) => {
    if (!GEO_CACHE.has(id)) {
      GEO_CACHE.set(id, fetch(`assets/geo/${id}.json?v=${APP_VERSION}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`geo ${id} ${r.status}`)))).catch((err) => { GEO_CACHE.delete(id); throw err; }));
    }
    return GEO_CACHE.get(id);
  };
  function hydrateGeoMaps(root) {
    if (typeof fetch !== 'function' || !root) return;
    for (const box of $$('.md-chart-map[data-map]:not([data-map-state])', root)) {
      box.dataset.mapState = 'loading';
      let rows = [];
      try { rows = JSON.parse(box.dataset.rows || '[]'); } catch { rows = []; }
      const mapId = box.dataset.map === 'china' ? 'china' : 'world';
      loadGeo(mapId).then((geo) => {
        const svg = box.querySelector('.md-chart-svg');
        if (!svg || !box.isConnected) { delete box.dataset.mapState; return; }
        svg.outerHTML = renderGeoMapSvg(geo, rows, box.dataset.mapTitle || '地图', mapId);
        decorateGeoMap(box, rows); // 2026.10.9.1（第 2 条）：缩放控件 + 前五名排行
        box.dataset.mapState = 'ready';
      }).catch(() => {
        box.dataset.mapState = 'error';
        const t = box.querySelector('.md-chart-map-loading');
        if (t) t.textContent = '地图边界加载失败，稍后重试';
      });
    }
  }
  if (typeof MutationObserver === 'function') {
    let geoTick = 0;
    new MutationObserver(() => {
      if (geoTick) return;
      geoTick = requestAnimationFrame(() => { geoTick = 0; hydrateGeoMaps(msgList); });
    }).observe(msgList, { childList: true, subtree: true });
  }
  // 复制代码块按钮（事件委托）
  // 用户气泡里的视频附件：点击 → 就地替换成 <video controls>（捕获阶段处理，不让图片灯箱接手）
  msgList.addEventListener('click', (e) => {
    const btn = e.target.closest('.att-video');
    if (!btn || !msgList.contains(btn)) return;
    e.preventDefault(); e.stopPropagation();
    if (btn.classList.contains('is-off')) { toast(localeText('该视频内容未持久化（已省略），无法播放', 'This video was not persisted (omitted), so it cannot play'), 'info'); return; }
    const msgEl = btn.closest('.msg[data-id]');
    const msg = msgEl ? (store.state.messages || []).find((x) => String(x.id) === String(msgEl.dataset.id)) : null;
    const att = msg && Array.isArray(msg.attachments) ? msg.attachments[Number(btn.dataset.attIdx)] : null;
    const url = att ? videoBlobUrl(att.dataUrl) : '';
    if (!url) { toast(localeText('视频数据不可用', 'Video data unavailable'), 'err'); return; }
    const v = document.createElement('video');
    v.className = 'att-video-player';
    v.controls = true; v.autoplay = true; v.playsInline = true; v.preload = 'metadata';
    v.src = url; v.title = att.name || '';
    v.addEventListener('emptied', () => { try { URL.revokeObjectURL(url); } catch { /* noop */ } }, { once: true });
    btn.replaceWith(v);
  }, true);
  msgList.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-switch-gateway]');
    if (sw) {
      if (getBusy()) { toast(localeText('当前仍在生成，先停止再切换', 'Still generating — stop it before switching'), 'info'); return; }
      const from = gatewayBase();
      const to = setGatewayBase(null, 'manual');
      updateTransportBadge();
      renderModelMenu();
      toast(`网关接入点已切换：${to.replace(/^https?:\/\//, '')}（原 ${from.replace(/^https?:\/\//, '')}），正在重试…`, 'ok', 3200);
      agent.regenerate();
      return;
    }
    // 图表选中态：点击空白处（不在任何 datum、tooltip、按钮内）→ 清空所有图表的激活态
    const inDatum = e.target.closest('[data-chart-label], .md-chart-tooltip, button, a');
    if (!inDatum) {
      $$('.md-chart [data-chart-label].is-active, .md-diagram [data-chart-label].is-active', msgList).forEach((n) => n.classList.remove('is-active'));
      $$('.md-chart .md-chart-tooltip.show', msgList).forEach((t) => t.classList.remove('show'));
    }
    const btn = e.target.closest('.copy-code');
    if (btn) {
      const block = btn.closest('.code-block') || btn.parentElement;
      const code = block.querySelector('code');
      if (!code) return;
      copyText(code.textContent).then((ok) => { btn.textContent = ok ? '已复制' : '复制失败'; setTimeout(() => (btn.textContent = '复制'), 1500); });
      return;
    }
    const jump = e.target.closest('a.md-jump, a[href^="#"]');
    if (jump && jump.getAttribute('href') && jump.getAttribute('href').startsWith('#')) {
      const wrap = jump.closest('.md-body, .msg');
      const id = decodeURIComponent(jump.getAttribute('href').slice(1));
      const target = wrap && id ? wrap.querySelector(`#${CSS.escape(id)}`) : null;
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (handleChoiceEvent(e)) return;
    const chartDatum = e.target.closest('[data-chart-label]');
    if (chartDatum) {
      const chartBox = chartDatum.closest('.md-chart');
      if (chartBox) {
        const wasActive = chartDatum.classList.contains('is-active');
        chartBox.querySelectorAll('[data-chart-label].is-active').forEach((n) => n.classList.remove('is-active'));
        if (!wasActive) {
          chartDatum.classList.add('is-active');
          showChartDatumTooltip(chartBox, chartDatum);
        } else {
          hideChartDatumTooltip(chartBox);
        }
      }
      return;
    }
    const routerChip = e.target.closest('[data-router-info]');
    if (routerChip) {
      e.preventDefault(); e.stopPropagation();
      // 找到对应的 assistant 消息以拿到路由详情
      const wrap = routerChip.closest('.msg');
      let ri = null;
      if (wrap && wrap._msg && wrap._msg.router) {
        ri = wrap._msg.router;
      } else {
        const mid = wrap && wrap.dataset && wrap.dataset.id;
        for (const mm of store.state.messages) {
          if (mm.role === 'assistant' && mm.router && mid === mm.id) { ri = mm.router; break; }
        }
        if (!ri) {
          // 退而求其次：从最近一条带 router 的消息取
          for (let i = store.state.messages.length - 1; i >= 0; i--) {
            if (store.state.messages[i].role === 'assistant' && store.state.messages[i].router) { ri = store.state.messages[i].router; break; }
          }
        }
      }
      // 点服务商芯片 → 弹出路由详情（服务商 / 具体模型；任务类型与难度属系统内部信息，不在对话区展示），复用 token 弹层的壳
      const headMsg = (wrap && wrap._msg) || (() => { const mid = wrap && wrap.dataset && wrap.dataset.id; return store.state.messages.find((mm) => mm.id === mid) || null; })();
      const realModel = (headMsg && headMsg.model) || (ri && ri.chosenModel) || '';
      showRouterPop(routerChip, ri, realModel);
      return;
    }
    // 文件小卡片（[[file:路径]]）：点开沙箱文件查看器
    const sbOpen = e.target.closest('[data-sb-open]');
    if (sbOpen) {
      e.preventDefault();
      const path = sbOpen.getAttribute('data-sb-open') || '';
      openMessageFile(path);
      return;
    }
    const dl = e.target.closest('[data-sb-dl]');
    if (dl) {
      e.preventDefault();
      const path = dl.getAttribute('data-sb-dl') || '';
      let raw = '';
      try { raw = agent.fs.read(path); } catch { raw = ''; }
      if (!raw) return;
      const { bytes, mime: detectedMime } = fileBytesFromValue(raw);
      const mime = (detectedMime && !detectedMime.startsWith('text/plain')) ? detectedMime : mimeFromPath(path);
      const blob = new Blob([bytes], { type: mime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const rawName = path.split('/').pop() || 'file';
      a.download = withExtension(rawName, detectedMime && detectedMime.startsWith('image/') ? detectedMime : '');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  });

  function showChartDatumTooltip(chartBox, datum) {
    if (!chartBox || !datum) return;
    let tip = chartBox.querySelector('.md-chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'md-chart-tooltip';
      chartBox.appendChild(tip);
    }
    const label = datum.getAttribute('data-chart-label') || '';
    const val = datum.getAttribute('data-chart-val') || '';
    const pct = datum.getAttribute('data-chart-pct') || '';
    const color = datum.getAttribute('data-chart-color') || '#4f46e5';
    tip.innerHTML = `<span class="md-chart-tip-dot" style="background:${esc(color)}"></span>`
      + `<strong class="md-chart-tip-label">${esc(label)}</strong>`
      + `<span class="md-chart-tip-val">${esc(val)}${pct ? ` (${esc(pct)})` : ''}</span>`;
    tip.hidden = false;
    const boxRect = chartBox.getBoundingClientRect();
    const dRect = datum.getBoundingClientRect();
    if (boxRect.width > 0 && dRect.width >= 0) {
      const left = Math.max(48, Math.min(boxRect.width - 48, (dRect.left - boxRect.left) + dRect.width / 2));
      const top = Math.max(28, (dRect.top - boxRect.top));
      tip.style.left = `${left.toFixed(1)}px`;
      tip.style.top = `${top.toFixed(1)}px`;
    }
    requestAnimationFrame(() => tip.classList.add('show'));
  }

  function hideChartDatumTooltip(chartBox) {
    if (!chartBox) return;
    const pinned = chartBox.querySelector('[data-chart-label].is-active');
    if (pinned) {
      showChartDatumTooltip(chartBox, pinned);
      return;
    }
    const tip = chartBox.querySelector('.md-chart-tooltip');
    if (tip) {
      tip.classList.remove('show');
    }
  }

  msgList.addEventListener('keydown', (e) => {
    const datum = e.target.closest && e.target.closest('[data-chart-label]');
    if (!datum || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    datum.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  });

  // 2026.10.9.1（第 1 项）：触摸没有「悬停」。触摸的 pointerover 出现在按下时、pointerout 出现在抬起后——
  // 旧逻辑在抬起后把 pinned（上一次点中的）datum 的浮层重新显示，于是「点 B」先闪出 A 的浮层，click 才切到 B。
  // 触摸只通过 click 切换选中，悬停预览仅服务鼠标 / 触控笔。
  msgList.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const datum = e.target.closest && e.target.closest('[data-chart-label]');
    if (!datum) return;
    const chartBox = datum.closest('.md-chart');
    if (chartBox) showChartDatumTooltip(chartBox, datum);
  });
  msgList.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const datum = e.target.closest && e.target.closest('[data-chart-label]');
    if (!datum) return;
    const chartBox = datum.closest('.md-chart');
    if (chartBox && (!e.relatedTarget || !datum.contains(e.relatedTarget))) {
      hideChartDatumTooltip(chartBox);
    }
  });


  const statsEl = $('#conv-stats');
  if (statsEl) {
    statsEl.addEventListener('click', (e) => { e.stopPropagation(); showTokBreak(statsEl); });
    statsEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showTokBreak(statsEl); } });
  }
  document.addEventListener('click', (e) => {
    const pop = $('#tok-pop');
    if (!pop || pop.hidden) return;
    if (pop.contains(e.target) || (statsEl && statsEl.contains(e.target)) || e.target.closest('.tok-btn')) return;
    hideTokPop();
  });
  window.addEventListener('resize', () => { const pop = $('#tok-pop'); if (pop && !pop.hidden) placeTokPop((pop._anchor && pop._anchor.isConnected) ? pop._anchor : $('#conv-stats')); });

  function syncComposerPh() {
    if (!composer) return;
    composer.placeholder = localeText('你出想法，Duhbe来实现', 'Ideas in. Software out.');
  }
  syncComposerPh();
  onLanguageChange(() => { syncComposerPh(); if (!store.state.messages.length) { clearEmpty(); renderEmpty(); } });
  installLanguageCostRefresh({ store, msgNodes, paintTurnMeta });
  if (mqPanel.addEventListener) mqPanel.addEventListener('change', () => { syncComposerPh(); if (!store.state.messages.length) { clearEmpty(); renderEmpty(); } });

  // ── 全屏预览：见 ui-lightbox.js（图片 / SVG / 图表全屏，缩放拖动，document 级事件委派）──
  installLightbox();
  installMapInteractions(msgList); // 地图缩放 / 平移 / 键盘：委托挂在消息列表上，一次即可

  // 三窗口复制按钮：COMMAND / STDOUT / STDERR 各自复制本窗口原文（不触发展开）
  msgList.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-copy');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const chip = btn.closest('.chip');
    if (!chip) return;
    const which = btn.dataset.which;
    // 三窗口各自的复制按钮：COMMAND / STDOUT / STDERR 复制本窗口原文（chip._win 由 renderToolChipDetail 写入）
    const payload = chip._win && Object.prototype.hasOwnProperty.call(chip._win, which) ? chip._win[which] : '';
    copyText(String(payload || '')).then((ok) => { if (!ok) { toast('复制失败', 'warn'); return; } const prev = btn.textContent; btn.textContent = '已复制'; setTimeout(() => (btn.textContent = prev), 1200); });
  });

  // ⌘K 命令面板 + 全局快捷键：见 ui-command-palette.js（P4 拆分）
  installCommandPalette({
    store, agent, toast, chatModels, selectModel, openFileViewer, setPanelCollapsed, handleSystemCommand,
  });

  // ── 初次渲染 ──
  rebuildMessages();
  setInterval(() => {
    for (const m of store.state.messages || []) {
      if (m.role !== 'assistant' || !m.done) continue;
      const wrap = msgNodes.get(m.id);
      if (wrap) paintFoot(wrap, m);
    }
  }, 30000);
  setStatus('idle');
  updateTransportBadge();
  updateStats();
  renderTimeStats();
  syncCapLine();
  // 构建标识：静态站点无法靠响应头保证刷新即最新，先把版本号亮出来便于自检
  const stampEl = $('#build-stamp');
  if (stampEl) {
    // 入口 index.html 自带 app-version meta；子资源 URL 没有版本参数（Pages 对所有静态文件统一回
    // cache-control: max-age=600），所以「入口已新、某个 js 还是旧的」是真实存在的窗口期
    //（这正是硬刷新后仍看到旧版本号的机制）。这里直接比对并把原因说出来。
    const entryVer = (document.querySelector('meta[name="app-version"]') || {}).content || '';
    const drifted = !!entryVer && entryVer !== APP_VERSION;
    const rel = `Dubhe Agent ${APP_RELEASE}`;
    stampEl.textContent = drifted ? `${rel} · v${APP_VERSION} / 入口 ${entryVer}` : `${rel} · v${APP_VERSION}`;
    stampEl.title = `${rel}（构建 ${APP_VERSION}）${drifted ? `；入口 index.html 是 ${entryVer}（两者应一致）` : ''} · 若看到的不是最新改动，请按 Ctrl/Cmd + Shift + R 强制刷新`;
    if (drifted) setTimeout(() => toast(`资源缓存不一致（入口 ${entryVer}，模块 ${APP_VERSION}）：请硬刷新或用无痕窗口打开`, 'warn', 9000), 700);
  }

  if (!store.state.apiKey && !getGateway(store.state.gatewayId).noKey && !isOfflineModelId(store.state.model)) setTimeout(openKeyModal, 600);

  // ── 暴露给 agent hooks ───────────────────────────────────────────────
  // 设置页改了开关后把会话区所有「镜像」同步一遍：四颗 pill、能力行、主题按钮（settings.js 不 import ui.js，经 main.js 回调进来）
  function syncToolbar() {
    try { syncSandbox(); } catch { /* noop */ }
    try { syncWeb(); } catch { /* noop */ }
    try { syncFast(); } catch { /* noop */ }
    try { syncThinking(); } catch { /* noop */ }
    try { syncThemeToggle(); syncThemeColor(); } catch { /* noop */ }
    try { syncCapLine(); } catch { /* noop */ }
  }
  sharingUI = installSharing({ store, agent, getBusy, root: msgList, toast });
  feedbackUI = installFeedback({ store, agent, getBusy, root: msgList, toast });
  installSpeechInput({ composer, toast, onInput: () => { autoGrow({ follow: true }); welcomeMotion.sync(); } });
  const ui = {
    setStatus,
    syncToolbar,
    refreshKeyBtn: updateKeyBtn,   // main.js 解封成功后刷新按钮文案
    refreshModels,
    syncGateway() {
      syncGateway();
      updateModelBtn();
      updateKeyBtn();
      updateTransportBadge();
      syncFast();
      syncCapLine();
      syncWeb();
    },
    // 刷新页面后：外置在 IndexedDB 的重数据取回来了 → 重绘消息（附件图片、芯片里的生成图）
    // 与文件面板（沙箱里的图），并把沙箱重新灌进 agent（createAgent 建 fs 时它们还没回来）
    afterHydrate() {
      try { agent.loadFiles(store.state.files); } catch { /* 忽略 */ }
      rebuildMessages(); renderFiles(); renderSessions(); updateStats(); updateTransportBadge();
    },
    updateTransportBadge,
    updateStats,
    renderSessions,
    renderFiles,
    switchSession: switchToSession,
    rebuildMessages, // 外部触发整段对话重绘（会话切换、示例卡刷新等）
    settleTurn,      // 回合结束：释放工具呈现队列并补齐本回合的最终正文
    // 用户消息入列后立刻上屏：否则要等本轮输出完（甚至切出再切回会话）才看得到自己说了什么
    onUserMessage(m) {
      // 兼容只传文本的旧调用方（缓存错配时会出现）：退化为「最近一条还没上屏的 user 消息」
      const msg = (m && m.id) ? m : [...store.state.messages].reverse().find((x) => x.role === 'user' && !msgNodes.has(x.id));
      if (!msg || !msg.id || msgNodes.has(msg.id)) return;
      if (!msg.silent) {
        for (const [id, wrap] of msgNodes) { const old = store.state.messages.find(x => x.id === id); if (old?.role === 'assistant' && wrap.querySelector('.choice-box')) paintAssistant(wrap, old); }
        const origin = pendingSendOrigin; pendingSendOrigin = null;
        if (msg.choiceReply) { refreshActionVisibility(); return; }
        appendMessage(msg, { scroll: !origin });
        if (origin) {
          const wrap = msgNodes.get(msg.id);
          jumpToBottom();
          wrap?.classList.remove('enter'); // do not combine popIn with the flight
          sendAnimation?.cancel();
          const flight = animateMessageSend(wrap?.querySelector('.bubble'), origin);
          sendAnimation = flight;
          flight?.finished.catch(() => {}).finally(() => {
            if (sendAnimation === flight) { sendAnimation = null; scrollToBottom(true); }
          });
        }
      }
      refreshActionVisibility();
    },
    onJevPlan(m) {
      const wrap = m && m.id ? msgNodes.get(m.id) : null;
      if (!wrap || !m.jev || !m.jev.summary) return;
      if ($('.jev-chip', wrap)) {
        $('.jev-chip', wrap).textContent = `Jev · ${m.jev.summary}`;
        return;
      }
      const chip = el('div', 'jev-chip', `Jev · ${esc(m.jev.summary)}`);
      chip.title = 'TypeSafe Jev 对本轮的校准分类';
      const bar = $('.msg-user-bar', wrap);
      const actions = $('.msg-actions-user', wrap);
      if (bar && actions) bar.insertBefore(chip, actions);
      else if (bar) bar.prepend(chip);
      else wrap.appendChild(chip);
    },
    onAssistantStart(m) { syncPresentationScope(); if (getBusy()) toolPresentation.watch(m); appendMessage(m); },
    onDelta(m) { schedulePaint(m); syncCompletedToolFolds(); },
    onReasoning(m) { schedulePaint(m); },
    onToolDelta(m) { schedulePaint(m); },
    onAssistantDone(m) {
      if (m.error) {
        pendingPaints.clear(); toolPresentation.freeze(); presentationStopped = true;
        paintVisibleTurn(store.state.messages, msgNodes, paintAssistant, m.id);
        if (!msgNodes.has(m.id)) appendMessage(m);
      }
      const wrap = msgNodes.get(m.id);
      if (wrap) paintAssistant(wrap, m);
      flushDeferredAssistants(); scrollToBottom();
      renderSessions(); // 刷新会话记录的轮数/时间
      refreshActionVisibility();
      updateTransportBadge();
    },
    onTurnTiming(ms) { persistTurnTiming(store, ms, msgNodes, paintFoot, syncAssistantShell, renderTimeStats); },
    // 回合结束后给会话起个标题（Agent 总结；用户手改过的不会被覆盖）
    // 联网：进度与来源（兼容解析模型服务端 web_search 事件）
    onWebSearch: (m) => {
      const wrap = msgNodes.get(m && m.id);
      if (!wrap) return;
      paintAssistant(wrap, store.state.messages.find((x) => x.id === m.id) || m);
    },
    onWebFallback: (model, why) => {
      toast(`联网已自动关闭（${String(why || '').slice(0, 120)}）`, 'warn', 7000);
      syncWeb();
    },
    // 起标题失败绝不能冒泡到回合流程（catch 掉，标题自然退回「首条消息截断」）
    autoTitle: () => autoTitle(store).then((r) => { if (r && r.ok) renderSessions(); return r; }, () => ({ ok: false, reason: 'view-error' })),
    onToolStart() { scrollToBottom(); },
    // 高风险操作：清晰呈现实际请求；放行后立即移除卡片，拒绝/超时保留结果。
    onConfirmationRequest(call, requestText, key) {
      const node = el('div', 'confirm-card');
      node.dataset.key = String(key || '');
      node.setAttribute('role', 'group');
      node.setAttribute('aria-label', localeText('操作权限请求', 'Permission request'));
      const title = localeText('需要你的确认', 'Your approval is needed');
      const detail = localeText('请检查以下操作与影响，确认后才会执行。', 'Review the action and its impact before allowing it.');
      const once = localeText('允许本次', 'Allow once');
      const session = localeText('本会话允许', 'Allow for session');
      const deny = localeText('拒绝', 'Deny');
      node.innerHTML = [
        '<div class="confirm-header"><span class="confirm-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 20 6v5c0 4.6-2.8 7.8-8 10-5.2-2.2-8-5.4-8-10V6l8-3Z"/><path d="M12 8v4m0 3h.01"/></svg></span>',
        `<div><div class="confirm-eyebrow">${esc(localeText('权限请求', 'PERMISSION REQUEST'))}</div><div class="confirm-title">${esc(title)}</div><div class="confirm-description">${esc(detail)}</div></div></div>`,
        `<pre class="confirm-body">${esc(requestText || '')}</pre>`,
        `<div class="confirm-note">${esc(localeText('未选择或超时将自动拒绝。', 'No action is taken if you do not respond.'))}</div>`,
        '<div class="confirm-actions">',
        `<button type="button" class="confirm-btn deny" data-decision="deny">${esc(deny)}</button>`,
        call?._confirmOnceOnly || call?.name === 'curl' || call?.name === 'local_files' ? '' : `<button type="button" class="confirm-btn allow-session" data-decision="allow-session">${esc(session)}</button>`,
        `<button type="button" class="confirm-btn allow" data-decision="allow-once">${esc(once)}</button>`,
        '</div>',
      ].join('');
      const settle = (decision, label) => {
        const res = (() => { try { return agent.resolveConfirmation(node.dataset.key, decision, label); } catch { return { ok: false }; } })();
        resumeTaskClock('confirm');
        if (res && res.ok !== false && decision !== 'deny') {
          confirmNodes.delete(node.dataset.key); node.remove(); paintStatus(agent.getStatus());
          return;
        }
        node.classList.add('resolved');
        node.querySelector('.confirm-header')?.remove();
        node.querySelector('.confirm-body')?.remove();
        node.querySelector('.confirm-actions')?.remove();
        node.querySelector('.confirm-note')?.remove();
        if (!res || res.ok === false) label = localeText('确认已过期，操作未执行', 'Confirmation expired; operation not executed');
        node.appendChild(el('div', 'confirm-result deny', esc(label)));
        paintStatus(agent.getStatus());
        if (!res || res.ok === false) toast(localeText('该确认已过期或回合已结束，操作未执行（默认拒绝）', 'This request expired; the action was not executed.'), 'warn', 4200);
        scrollToBottom();
      };
      node.querySelector('[data-decision="allow-once"]').addEventListener('click', () => settle('allow-once', localeText('已允许本次执行', 'Allowed once')));
      node.querySelector('[data-decision="allow-session"]')?.addEventListener('click', () => settle('allow-session', localeText('本会话内该工具不再逐次确认', 'Allowed for this session')));
      node.querySelector('[data-decision="deny"]').addEventListener('click', () => settle('deny', localeText('已拒绝执行', 'Denied')));
      msgList.appendChild(node);
      confirmNodes.set(node.dataset.key, node); pauseTaskClock('confirm');
      paintStatus(agent.getStatus());
      scrollToBottom(true);
    },
    onConfirmationResolved(call, rec) {
      resumeTaskClock('confirm');
      const node = confirmNodes.get(String(rec?.key || ''));
      if (!node || node.classList.contains('resolved')) return;
      if (rec?.decision === 'allow-once' || rec?.decision === 'allow-session') {
        confirmNodes.delete(node.dataset.key); node.remove(); paintStatus(agent.getStatus()); return;
      }
      node.classList.add('resolved');
      node.querySelector('.confirm-header')?.remove();
      node.querySelector('.confirm-body')?.remove();
      node.querySelector('.confirm-actions')?.remove();
      node.querySelector('.confirm-note')?.remove();
      node.appendChild(el('div', 'confirm-result deny', esc(rec?.decision === 'timeout' ? localeText('等待确认超时：未执行（默认拒绝）', 'Confirmation timed out; action not executed') : localeText('操作未获批准', 'Action not approved'))));
      paintStatus(agent.getStatus());
      scrollToBottom();
    },
    onToolResult(call, result) {
      const owner = activeToolOwner(store.state.messages, call, presentationStopped);
      if (!owner) return;
      toolResultBuffer.delete(String(call.id));
      renderFiles();
      updateStats();
      renderMemory();
      // 同步回填对话流中的工具芯片（成功 ✓ / 失败红点 + 耗时 + 展开详情）；
      // 耗时与成败以内核写回 call 的结论为准（所有工具都有，不依赖工具自己是否上报 durationMs）
      attachToolResult({ toolCallId: call.id, content: result, status: call.status, durationMs: call.durationMs, errorNote: call.errorNote });
      schedulePaint(owner);
    },
    // 用户点了「停止」：Agent 已把那条消息标成 cancelled+done，但视图不会自己重画 ——
    // 停止前若首字还没到，屏上会一直留着「正在连接」和转圈；这里显式重绘这一条（并收起未完成的工具芯片）。
    onCancelled() {
      pendingPaints.clear(); toolPresentation.freeze(); presentationStopped = true;
      for (const node of $$('.edited-files', msgList)) if (node._previewTimer != null) { clearTimeout(node._previewTimer); node._previewTimer = null; }
      const userAt = store.state.messages.findLastIndex((m) => m.role === 'user');
      const current = store.state.messages.slice(userAt + 1);
      const pending = unansweredUserTurn(store.state.messages); // 无答复即停止：消息回填输入框并撤下本轮（可撤销）
      if (pending) { store.rollbackBeforeMessage(pending.id); rebuildMessages(); renderSessions(); updateStats(); if (pending.text && !composer.value.trim()) { composer.value = pending.text; autoGrow(); syncSendButton(); composer.focus(); } return refreshActionVisibility(); }
      const last = current.slice().reverse().find((m) => m.role === 'assistant' && (m.cancelled || !m.done));
      if (last) {
        const wrap = msgNodes.get(last.id);
        if (wrap) paintAssistant(wrap, last);
        for (const chip of $$('.tool-call-chip', wrap || msgList)) {
          if (!chip.classList.contains('done')) syncToolChip(chip, { cancelled: true });
        }
        for (const fold of $$('.ran-commands', wrap || msgList)) syncRanCommandsFold(fold);
      }
      refreshActionVisibility();
      scrollToBottom();
      // 停止后的画面是最终态（不再重绘），这里必须把动作条与「已停止」标记一次性归位
      settleTurnToolbars(msgList, store.state.messages);
    },

    // 沙箱执行进度 → 回写到对应工具芯片的状态位（Pyodide 首次加载 10~30s、
    // C++ 远程编译、子智能体委派都需要可见的进度，否则界面看起来像卡死）
    onToolEvent(call, patch) {
      syncPresentationScope();
      const id = String(call?.id || '');
      const owner = activeToolOwner(store.state.messages, call, presentationStopped);
      if (!owner) return;
      if (['running', 'ok', 'error'].includes(patch.status)) call.status = patch.status;
      if (typeof patch.settled === 'boolean') call.settled = patch.settled;
      if (patch.note) call.progressNote = String(patch.note);
      if (Object.hasOwn(patch, 'progress')) call.progress = patch.progress == null ? null : Number(patch.progress);
      if (patch.status === 'running' || patch.status === 'ok') call.errorNote = '';
      if (patch.status === 'error') call.errorNote = String(patch.error?.message || patch.note || '工具失败').slice(0, 400);
      if (patch.durationMs != null) call.durationMs = Number(patch.durationMs);
      if (patch.stream && !patch.liveOutput) appendToolStream(call, patch);
      if (Object.hasOwn(patch, 'finalOutput')) toolResultBuffer.set(id, {
        role: 'tool', toolCallId: id, content: String(patch.finalOutput), status: call.status,
        durationMs: call.durationMs, errorNote: call.errorNote,
      });
      if (patch.status === 'running') liveToolCallIds.add(id);
      else if ((patch.status === 'ok' || patch.status === 'error') && call.settled !== false) liveToolCallIds.delete(id);
      // Hidden calls still receive their real state/media; don't drop patches just
      // because their widgets have not been created by the presentation queue yet.
      if (patch.image) {
        call.image = patch.image;
        if (patch.imagePath) call.imagePath = patch.imagePath;
        if (patch.width) call.width = patch.width;
        if (patch.height) call.height = patch.height;
        store.save();
      }
      if (owner) schedulePaint(owner);
      const scope = msgNodes.get(owner.id);
      const chip = scope && $$('.tool-call-chip', scope).find((node) => toolIds(node).includes(id));
      if (!chip) return;
      chip._toolStates ||= {};
      if (['running', 'ok', 'error'].includes(patch.status)) {
        const previous = chip._toolStates[id] || {};
        chip._toolStates[id] = { ...previous, status: patch.status, settled: call.settled,
          note: call.errorNote || patch.note || previous.note || '',
          progress: patch.status === 'running' || call.settled === false ? (Object.hasOwn(patch, 'progress') ? patch.progress : previous.progress) : null,
          durationMs: patch.durationMs != null ? Number(patch.durationMs) : previous.durationMs };
        syncToolChip(chip);
      }
      if (Object.hasOwn(patch, 'finalOutput')) attachToolResult(toolResultBuffer.get(id));
      if (patch.stream) {
        chip._items = (owner?.toolCalls || [call]).filter((c) => toolIds(chip).includes(String(c.id)));
        renderToolChipDetail(chip);
      }
      if (patch.status === 'running' || patch.image || patch.stream) scrollToBottom();
    },

    attachToolResult,
    // 用户附件已通过审核并复制到沙箱 uploads/ → 刷新文件面板并提示（可在面板内单个下载或整包 ZIP）
    onFsChange(paths) {
      renderFiles();
      if (paths && paths.length) toast(`附件已复制到沙箱：${paths.join('、')}`, 'ok', 4200);
    },
    // P2 修正：回合收尾挂上 tempCommit 后，重画同一回合的助手消息——Edited File(s) 折叠通常在更早一条（写文件那轮）上
    onTempCommit(m) {
      const msgs = store.state.messages;
      const [lo, hi] = turnRange(msgs, msgs.findIndex((x) => x.id === (m && m.id)));
      for (let i = lo; i <= hi; i++) { const w = msgs[i].role === 'assistant' && msgNodes.get(msgs[i].id); if (w) paintAssistant(w, msgs[i]); }
    },
    scrollToBottom: () => scrollToBottom(true),
    syncWeb,
  };
  // UI 挂载完成：同步取消启动超时，再淡出加载屏，避免慢网下先闪出误报。
  const bootGuard = window.__dubheBootGuard;
  if (bootGuard && typeof bootGuard.complete === 'function') bootGuard.complete();
  else requestAnimationFrame(() => {
    const boot = document.getElementById('boot-screen');
    if (!boot) return;
    boot.classList.add('fade-out');
    setTimeout(() => { boot.remove(); }, 500);
  });
  return ui;
}
