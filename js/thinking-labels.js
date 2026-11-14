// 思考过程标签统一英文；时长格式按秒/分钟自动复数，不满一秒算一秒，整分钟不带秒。
export const THINKING_LABEL = 'Thinking…';
export function formatThoughtDuration(ms) {
  const total = Math.max(1, Math.ceil((Number(ms) || 0) / 1000));
  if (total < 60) return `Thought for ${total} second${total === 1 ? '' : 's'}`;
  const minutes = Math.floor(total / 60), seconds = total % 60;
  const m = `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return seconds ? `Thought for ${m} ${seconds} second${seconds === 1 ? '' : 's'}` : `Thought for ${m}`;
}

/**
 * 思考 chip 的标题与右侧状态串（唯一来源，ui.js 只做赋值）。
 * 进行中：Thinking… · 档位 · 已用时；结束后：Thought for {时长} · 档位——时长只出现一次。
 */
export function thinkingChipLabel({ running = false, ms = 0, levelLabel = '', spanText = '' } = {}) {
  const parts = [];
  if (levelLabel) parts.push(levelLabel);
  if (running) {
    const span = spanText || (ms ? formatThoughtDuration(ms).replace(/^Thought for\s*/, '') : '');
    if (span) parts.push(span);
    return { title: THINKING_LABEL, state: parts.join(' · ') };
  }
  if (ms) return { title: formatThoughtDuration(ms), state: parts.join(' · ') };
  return { title: THINKING_LABEL, state: parts.join(' · ') };
}
