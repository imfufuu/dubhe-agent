/* 导航页顶栏：决不换行，放不下就折成菜单
 *
 * 规则只有一条：品牌 + 导航链接 + 外观 + 打开工作台 必须在同一行放下。
 * 放不下时不把链接挤到第二行（那会把首屏整体往下推、还和滚动锚点打架），
 * 而是收起行内链接、亮出菜单按钮；点开后是贴右上角平滑弹入的面板。
 * 折叠时「外观」跟着进面板，把宽度让给「打开工作台」这个主行动按钮。
 *
 * 判定用实测宽度而不是写死断点：不同语言（中/英/日…）的链接宽度差很多，
 * 断点法必然在某些语言下换行。测量时临时恢复展开态读一次布局，再决定要不要折叠，
 * 全程在同一个任务里完成，浏览器不会画出中间帧。
 *
 * 减弱动效（系统偏好或应用内「关」）时面板直接显示/隐藏，不做缩放位移。
 */

export function installNavMenu(doc = globalThis.document, view = doc?.defaultView) {
  if (!doc || !view) return () => {};
  const nav = doc.querySelector('.nav');
  const focus = doc.getElementById('nav-focus');
  const btn = doc.getElementById('nav-menu-btn');
  const menu = doc.getElementById('nav-menu');
  if (!nav || !focus || !btn || !menu) return () => {};

  const root = doc.documentElement;
  const actions = nav.querySelector('.nav-actions');
  const themeBtn = doc.getElementById('theme-toggle');
  // 折叠时「外观」被搬进面板，这里留一个占位符记住它原来的位置
  const themeSlot = doc.createComment('nav-theme-slot');
  let themeParked = false;

  const parkTheme = (parked) => {
    if (!themeBtn || themeParked === parked) return;
    if (parked) {
      themeBtn.parentNode?.insertBefore(themeSlot, themeBtn);
      menu.appendChild(themeBtn);
    } else if (themeSlot.parentNode) {
      themeSlot.parentNode.insertBefore(themeBtn, themeSlot);
      themeSlot.remove();
    }
    themeParked = parked;
  };

  const reduced = () => {
    const flag = root.dataset.motion;
    if (flag === 'off') return true;
    if (flag === 'on') return false;
    return !!view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  };

  let open = false;
  const setOpen = (next, { animate = true } = {}) => {
    if (next === open) return;
    open = next;
    btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    btn.setAttribute('aria-label', next ? '关闭菜单' : '打开菜单');
    menu.classList.remove('is-closing');
    if (next) {
      // 落地页 CSP 是 style-src 'self'：不能写 style 属性，动效开关一律走类名
      menu.classList.toggle('no-anim', !animate || reduced());
      menu.hidden = false;
      return;
    }
    const close = () => {
      menu.hidden = true;
      menu.classList.remove('is-closing');
      menu.classList.remove('no-anim');
    };
    if (!animate || reduced() || typeof menu.animate !== 'function') { close(); return; }
    menu.classList.add('is-closing');
    view.setTimeout(close, 180);
  };

  /* 测量：导航链接是 flex:1 的弹性项，会吃掉所有剩余空间，直接量它的宽度永远「刚好放得下」。
     所以先给它套一层 nav-measure（等同于折叠态的绝对定位，宽度收缩到内容），
     量出「品牌 + 链接真实宽度 + 右侧动作」的合计，再决定要不要折叠。
     「外观」是否在面板里不影响这次判定，先搬回来再量。 */
  const measure = () => {
    parkTheme(false);
    nav.classList.remove('nav-collapsed');
    nav.classList.add('nav-measure');
    const cs = view.getComputedStyle(nav);
    const pad = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
    const gap = parseFloat(cs.columnGap || '0') || 0;
    const brand = nav.querySelector('.brand');
    const w = (el) => (el ? el.getBoundingClientRect().width : 0);
    const need = w(brand) + w(focus) + w(actions) + pad + gap * 2 + 2;
    nav.classList.remove('nav-measure');
    const collapsed = need > nav.clientWidth;
    nav.classList.toggle('nav-collapsed', collapsed);
    btn.hidden = !collapsed;
    if (collapsed) parkTheme(true);
    else setOpen(false, { animate: false });
    return collapsed;
  };

  const schedule = () => {
    if (schedule.queued) return;
    schedule.queued = true;
    (view.requestAnimationFrame || view.setTimeout)(() => { schedule.queued = false; measure(); });
  };
  schedule.queued = false;

  btn.addEventListener('click', (event) => {
    event.preventDefault();
    setOpen(!open);
  });
  // 菜单里点了跳转/锚点就收起来，别让面板挡着内容
  menu.addEventListener('click', (event) => {
    if (event.target?.closest?.('a')) setOpen(false);
  });
  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    setOpen(false);
    btn.focus?.();
  });
  doc.addEventListener('pointerdown', (event) => {
    if (!open || nav.contains(event.target)) return;
    setOpen(false);
  }, { passive: true });
  view.addEventListener('pagehide', () => setOpen(false, { animate: false }));

  if (typeof view.ResizeObserver === 'function') new view.ResizeObserver(schedule).observe(nav);
  view.addEventListener('resize', schedule);
  doc.addEventListener('dubhe:language', schedule);   // 换语言后链接宽度变了，重新判定
  view.addEventListener('load', schedule);
  schedule();

  return () => setOpen(false, { animate: false });
}

if (typeof globalThis.document !== 'undefined' && typeof globalThis.window !== 'undefined') {
  const boot = () => installNavMenu(globalThis.document, globalThis.window);
  if (globalThis.document.readyState === 'loading') globalThis.document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
