import { $, $$, esc, renderMarkdownInline } from './ui-markdown.js?v=2026.10.25.1';
import { getGateway } from './gateway-registry.js?v=2026.10.25.1';
import { isOfflineModelId } from './offline-model-config.js';
import { uiText as t } from './locale.js';

// Read-only summaries survive message repaint and session reload.
export function choiceSummaryHtml(items, ignored = false) {
  if (ignored) items = items.map(item => ({ ...item, answer: t('未回答', 'Not answered') }));
  // 第 12 条：摘要里的问题与答案都按行内 Markdown 渲染（**加粗**、`代码`、链接不再显示原文）
  return `<div class="choice-result-title">${esc(ignored ? t('未回答选择框', 'Choices not answered') : t('选择摘要', 'Choice summary'))}</div>` + items.map(item =>
    `<div class="choice-result-row"><div class="choice-result-question">${renderMarkdownInline(item.question)}</div><div class="choice-result-answer">${renderMarkdownInline(item.other || item.answer || t('未选择', 'Not selected'))}</div></div>`).join('');
}
const choiceReplyText = items => items.map(x => `${x.question}\n${x.other || x.answer || t('未选择', 'Not selected')}`).join('\n\n');
export function installChoiceHandler({ root, store, agent, getBusy, openKeyModal, toast }) {
  const read = box => { try { return JSON.parse(box.dataset.choiceAnswers || '[]'); } catch { return []; } };
  function setStep(box, step) {
    const blocks = $$('.choice-qblock', box), answers = read(box);
    const idx = Math.max(0, Math.min(blocks.length - 1, step));
    box.dataset.choiceStep = String(idx);
    blocks.forEach((b, i) => {
      b.classList.toggle('active', i === idx);
      for (const opt of $$('.choice-opt', b)) { const selected = b.dataset.choiceMulti === '1' ? String(answers[i] || '').split('|').includes(opt.dataset.choiceSend) : opt.dataset.choiceSend === answers[i]; opt.classList.toggle('selected', selected); opt.setAttribute('aria-pressed', String(selected)); }
    });
    $('[data-choice-back]', box).disabled = idx === 0;
    $('[data-choice-progress]', box).textContent = `${idx + 1} / ${blocks.length}`;
    $('[data-choice-next]', box).hidden = idx === blocks.length - 1;
    $('[data-choice-summary]', box).innerHTML = blocks.map((b, i) => answers[i] ? `<button type="button" class="choice-pill" data-choice-jump="${i}"><b>${i + 1}</b>${renderMarkdownInline(answers[i])}</button>` : '').join('');
    const dots = $('[data-choice-dots]', box);
    if (dots) [...dots.children].forEach((d, i) => { d.classList.toggle('on', i === idx); d.classList.toggle('done', !!String(answers[i] || '').trim()); });
  }
  // 第 17 条：键盘操作 —— 数字键选当前题的第 N 个选项，Enter 下一题/提交，Alt+←/→ 翻页
  root.addEventListener('keydown', e => {
    const box = e.target.closest?.('.choice-box');
    if (!box || !root.contains(box)) return;
    const blocks = $$('.choice-qblock', box);
    const idx = Number(box.dataset.choiceStep || 0);
    const block = blocks[idx];
    if (!block) return;
    if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const opts = $$('[data-choice-send]', block);
      const target = opts[Number(e.key) - 1];
      if (target) { e.preventDefault(); target.click(); }
      return;
    }
    if (e.key === 'Enter' && e.target.tagName !== 'INPUT') {
      e.preventDefault();
      const nextBtn = $('[data-choice-next]', box);
      if (nextBtn && !nextBtn.hidden) nextBtn.click(); else $('[data-choice-submit]', box)?.click();
      return;
    }
    if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const go = e.key === 'ArrowRight' ? $('[data-choice-next]', box) : $('[data-choice-back]', box);
      if (go && !go.disabled && !go.hidden) go.click();
    }
  });
  root.addEventListener('input', e => {
    const input = e.target.closest?.('.choice-other');
    if (!input || !root.contains(input) || !input.value.trim()) return;
    const block = input.closest('.choice-qblock'), box = block?.closest('.choice-box');
    if (!box) return;
    const answers = read(box); answers[Number(block.dataset.choiceIdx)] = '';
    box.dataset.choiceAnswers = JSON.stringify(answers);
    setStep(box, Number(box.dataset.choiceStep));
  });
  return e => {
    const box = e.target.closest('.choice-box');
    if (!box || !root.contains(box)) return false;
    const source = box.closest('.msg[data-id]');
    const owner = store.state.messages.find(x => String(x.id) === source?.dataset.id);
    // ask_choice 生成的选择框：该消息带工具调用（选择框本身），但答案仍需回传，不能因此禁用
    const viaTool = Array.isArray(owner?.choiceRequest) && owner.choiceRequest.length > 0;
    if (getBusy() || !owner || owner.role !== 'assistant' || owner.cancelled || owner.error || (owner.toolCalls?.length && !viaTool) || !owner.done) return true;
    const opt = e.target.closest('[data-choice-send]');
    if (opt) {
      const idx = Number(opt.closest('.choice-qblock').dataset.choiceIdx), answers = read(box);
      const block = opt.closest('.choice-qblock');
      if (block.dataset.choiceMulti === '1') {
        const picked = String(answers[idx] || '').split('|').filter(Boolean);
        const at = picked.indexOf(opt.dataset.choiceSend);
        if (at >= 0) picked.splice(at, 1); else picked.push(opt.dataset.choiceSend);
        answers[idx] = picked.join('|');
      } else {
        answers[idx] = answers[idx] === opt.dataset.choiceSend ? '' : opt.dataset.choiceSend;
        if (answers[idx]) $('.choice-other', block).value = '';
      }
      box.dataset.choiceAnswers = JSON.stringify(answers);
      setStep(box, idx);
      return true;
    }
    if (e.target.closest('[data-choice-back]')) { setStep(box, Number(box.dataset.choiceStep) - 1); return true; }
    if (e.target.closest('[data-choice-next]')) { const idx = Number(box.dataset.choiceStep); const block = $$('.choice-qblock', box)[idx]; if (!read(box)[idx] && !$('.choice-other', block).value.trim()) { toast(t('请先回答当前问题', 'Please answer this question first'), 'warn'); return true; } setStep(box, idx + 1); return true; }
    const jump = e.target.closest('[data-choice-jump]');
    if (jump) { setStep(box, Number(jump.dataset.choiceJump)); return true; }
    if (e.target.closest('[data-choice-submit]')) {
      const answers = read(box);
      const items = $$('.choice-qblock', box).map((b, i) => ({ question: $('.choice-q', b).textContent.trim(), answer: b.dataset.choiceMulti === '1' ? String(answers[i] || '').split('|').filter(Boolean).join('、') : (answers[i] || ''), other: $('.choice-other', b).value.trim() }));
      const missing = items.findIndex(x => !x.answer && !x.other);
      if (missing >= 0) { setStep(box, missing); toast(t('请回答每个问题后提交', 'Please answer every question before submitting'), 'warn'); return true; }
      if (!store.state.apiKey && !getGateway(store.state.gatewayId).noKey && !isOfflineModelId(store.state.model)) { openKeyModal(); toast(t('请先配置 API Key', 'Please configure an API key'), 'warn'); return true; }
      const boxes = $$('.choice-box', source);
      const resultIndex = boxes.indexOf(box);
      const results = { ...(owner.choiceResults || {}), [resultIndex]: items };
      store.updateMessage(owner.id, { choiceResults: results });
      const reply = choiceReplyText(items);
      agent.send(reply, [], { choiceReply: true });
      return true;
    }
    return false;
  };
}
