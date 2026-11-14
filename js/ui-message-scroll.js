// Message-list scroll ownership. Keeps the reader's anchor during repaints and only follows
// the stream while the reader is at the tail; isolated from ui.js so that policy is testable.
export function createMessageScrollManager({ msgList, jumpBtn, isAnimating = () => false, isEmpty = () => false } = {}) {
  let followLatest = true;
  let lastMessageScrollTop = msgList?.scrollTop || 0;

  function jumpToBottom() {
    if (!msgList) return;
    followLatest = true;
    msgList.scrollTop = msgList.scrollHeight;
    lastMessageScrollTop = msgList.scrollTop;
  }

  function captureMessageScroll() {
    if (!msgList) return null;
    const distance = msgList.scrollHeight - msgList.scrollTop - msgList.clientHeight;
    const boxTop = msgList.getBoundingClientRect().top;
    const firstVisible = [...msgList.querySelectorAll('.msg')].find((node) => node.getBoundingClientRect().bottom > boxTop);
    const rect = firstVisible?.getBoundingClientRect();
    return {
      follow: followLatest,
      top: msgList.scrollTop,
      anchorId: firstVisible?.dataset.id || '',
      anchorOffset: rect ? rect.top - boxTop : 0,
    };
  }

  function restoreMessageScroll(snapshot) {
    if (!msgList) return;
    if (!snapshot || snapshot.follow) { jumpToBottom(); return; }
    let restored = false;
    if (snapshot.anchorId) {
      const anchor = msgList.querySelector(`[data-id="${CSS.escape(snapshot.anchorId)}"]`);
      if (anchor) {
        const boxTop = msgList.getBoundingClientRect().top;
        const newOffset = anchor.getBoundingClientRect().top - boxTop;
        msgList.scrollTop += newOffset - snapshot.anchorOffset;
        restored = true;
      }
    }
    if (!restored) {
      const maxTop = Math.max(0, msgList.scrollHeight - msgList.clientHeight);
      msgList.scrollTop = Math.max(0, Math.min(snapshot.top, maxTop));
    }
    followLatest = false;
    lastMessageScrollTop = msgList.scrollTop;
  }

  function scrollToBottom(force, behavior = 'auto') {
    if (!msgList || isAnimating()) return;
    if (force) followLatest = true;
    if (!(force || followLatest)) return;
    if (behavior === 'smooth') { msgList.scrollTo({ top: msgList.scrollHeight, behavior: 'auto' }); lastMessageScrollTop = msgList.scrollTop; }
    else {
      msgList.scrollTop = msgList.scrollHeight;
      lastMessageScrollTop = msgList.scrollTop;
    }
  }

  msgList?.addEventListener('scroll', () => {
    const top = msgList.scrollTop;
    const dist = msgList.scrollHeight - top - msgList.clientHeight;
    if (dist <= 48) followLatest = true;
    else if (Math.abs(top - lastMessageScrollTop) > 0.5) followLatest = false;
    lastMessageScrollTop = top;
    if (isEmpty()) { jumpBtn?.classList.remove('show'); return; }
    jumpBtn?.classList.toggle('show', dist > 240);
  }, { passive: true });
  // 第 21 条：点「最新输出」要真的滑动到底部。
  // scrollTo({behavior:'smooth'}) 在流式输出时会被浏览器打断（且部分环境禁用）
  // 这里用 rAF + ease-out 自己走一遍，尊重 prefers-reduced-motion。
  function animatedToBottom() {
    if (!msgList) return;
    const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const start = msgList.scrollTop;
    const target = Math.max(0, msgList.scrollHeight - msgList.clientHeight);
    if (reduce || Math.abs(target - start) < 4) { msgList.scrollTop = target; lastMessageScrollTop = msgList.scrollTop; return; }
    const began = (globalThis.performance?.now?.() ?? Date.now());
    const duration = Math.min(520, 180 + Math.abs(target - start) / 12);
    const step = (now) => {
      const p = Math.min(1, ((now ?? Date.now()) - began) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      msgList.scrollTop = start + (target - start) * eased;
      lastMessageScrollTop = msgList.scrollTop;
      if (p < 1) globalThis.requestAnimationFrame?.(step);
      else { followLatest = true; lastMessageScrollTop = msgList.scrollTop; }
    };
    globalThis.requestAnimationFrame?.(step) ?? (msgList.scrollTop = target);
  }
  jumpBtn?.addEventListener('click', () => {
    jumpBtn.classList.remove('show');
    followLatest = true;
    animatedToBottom();
  });

  return { captureMessageScroll, restoreMessageScroll, jumpToBottom, scrollToBottom };
}
