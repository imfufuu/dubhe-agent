// 会话导出 / 导入（2026-11-14 从 ui.js 抽出：ui.js 有 3000 行硬上限）。
// 第 13 条：导出文件带版本号与记录摘要；导入时若版本不同先弹确认，避免把别人的新字段硬塞进旧结构。
import { APP_VERSION, APP_RELEASE } from './config.js?v=2026.10.25.1';
import { uiText as localeText } from './locale.js';

const $ = (sel) => globalThis.document?.querySelector(sel);

/** 纯函数：把当前会话打包成可下载 JSON（供测试直接断言字段）。 */
export function buildSessionExport(store) {
  const active = store.state.sessions.find((s) => s.id === store.state.activeSessionId) || {};
  const toolCallCount = store.state.messages.reduce((n, m) => n + ((m.toolCalls && m.toolCalls.length) || 0), 0);
  return {
    app: 'Dubhe Agent',
    appVersion: APP_VERSION,
    appRelease: APP_RELEASE,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    model: store.state.model,
    imageModel: store.state.imageModel,
    title: active.title || '',
    summary: {
      messages: store.state.messages.length,
      userMessages: store.state.messages.filter((m) => m.role === 'user').length,
      toolCalls: toolCallCount,
      checkpoints: (store.state.checkpoints || []).length,
    },
    checkpoints: store.state.checkpoints,
    messages: store.state.messages.map((m) => ({
      role: m.role, text: m.text, content: m.content, toolCalls: m.toolCalls,
      toolCallId: m.toolCallId, name: m.name, usage: m.usage, ts: m.ts, tsEstimated: !!m.tsEstimated, model: m.model,
      userModel: m.userModel, router: m.router, transport: m.transport, fastMode: m.fastMode, gatewayId: m.gatewayId, jevUsage: m.jevUsage,
      done: m.done !== false, cancelled: !!m.cancelled, interrupted: !!m.interrupted,
      reasoning: m.reasoning, reasoningMs: m.reasoningMs, reasoningLevel: m.reasoningLevel,
      durationMs: m.durationMs, thinkingBlocks: m.thinkingBlocks, thoughtHidden: m.thoughtHidden,
      attachments: (m.attachments || []).map((a) => ({ kind: a.kind, name: a.name, size: a.size, stripped: !!a.stripped })),
    })),
  };
}

/** 导入前的一致性检查：返回 { fromVersion, summaryLine, mismatch }。 */
export function inspectImportRecord(data) {
  const fromVersion = String(data?.appVersion || data?.version || '').trim();
  const summary = data?.summary && typeof data.summary === 'object' ? data.summary : null;
  const summaryLine = summary
    ? localeText(`记录摘要：${summary.messages || 0} 条消息 · ${summary.toolCalls || 0} 次工具调用 · ${summary.checkpoints || 0} 个检查点`,
      `Record summary: ${summary.messages || 0} messages · ${summary.toolCalls || 0} tool calls · ${summary.checkpoints || 0} checkpoints`)
    : '';
  return { fromVersion, summaryLine, mismatch: !!fromVersion && fromVersion !== APP_VERSION };
}

export function installSessionTransfer({ store, agent, toast, getBusy, saveComposerDraft, loadComposerDraft, rebuildMessages, renderSessions, renderFiles, updateStats, renderTimeStats }) {
  $('#export-btn').addEventListener('click', () => {
    if (!store.state.messages.length) return toast(localeText('暂无可导出的对话', 'There is no conversation to export'));
    const data = buildSessionExport(store);
    toast(localeText(`导出摘要：${data.summary.messages} 条消息 · ${data.summary.toolCalls} 次工具调用 · 版本 ${data.appVersion}`,
      `Export summary: ${data.summary.messages} messages · ${data.summary.toolCalls} tool calls · version ${data.appVersion}`), 'ok', 4000);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dubhe-agent-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(localeText('已导出会话 JSON', 'Session JSON exported'), 'ok');
  });

  // ── 导入会话（兼容本应用导出的 JSON）────────────────────────────────
  $('#import-btn').addEventListener('click', () => $('#import-input').click());
  $('#import-input').addEventListener('change', async () => {
    const input = $('#import-input');
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    try {
      // 忙判定必须在改 store 之前：旧写法先 importSession 再判忙，
      // 回合进行中导入会把正在跑的对话数组换掉（半轮丢失 + 状态栏错乱）
      if (getBusy()) return toast(localeText('请等待当前回合结束再导入', 'Wait for the current turn to end before importing'), 'warn');
      const data = JSON.parse(await file.text());
      // 第 13 条：跨版本导入先给出双方版本号并请用户确认（同版本只提示摘要）
      const { fromVersion, summaryLine, mismatch } = inspectImportRecord(data);
      if (mismatch) {
        const ok = confirm([
          localeText('导入的记录来自另一个版本。', 'This record was exported by another version.'),
          localeText(`记录版本：${fromVersion}`, `Record version: ${fromVersion}`),
          localeText(`当前版本：${APP_VERSION}`, `Current version: ${APP_VERSION}`),
          summaryLine,
          localeText('跨版本字段可能对不上（工具状态、思考块、检查点可能丢字段）。仍要导入吗？', 'Fields may not line up across versions (tool states, thinking blocks and checkpoints can lose data). Import anyway?'),
        ].filter(Boolean).join('\n'));
        if (!ok) { input.value = ''; return toast(localeText('已取消导入', 'Import cancelled'), 'warn'); }
      } else if (summaryLine) {
        toast(summaryLine, 'ok', 4000);
      }
      saveComposerDraft();
      const s = store.importSession(data);
      if (!s) return toast(localeText('导入失败：文件里没有有效的 messages 数组', 'Import failed: the file has no valid messages array'), 'err');
      loadComposerDraft(); agent.loadFiles(store.state.files);
      rebuildMessages({ scroll: 'bottom' }); renderSessions(); renderFiles(); updateStats(); renderTimeStats();
      toast(`已导入会话「${s.title}」（${s.messages.length} 条消息）`, 'ok');
    } catch (err) {
      toast(localeText('导入失败：', 'Import failed: ') + err.message, 'err');
    }
  });

}
