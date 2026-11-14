// 自注册「代码工具」的安全部门初审（静态审查，2026-11-09）。
// 这不是形式化验证：初审通过只是允许进入用户确认环节，执行仍受受限运行时约束。
export const TOOL_CODE_MAX_BYTES = 4000;

const FORBIDDEN = [
  /\beval\b/, /\bnew\s+Function\b/, /\bFunction\s*\(/, /\bimport\s*\(/, /\brequire\s*\(/,
  /\bfetch\b/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bimportScripts\b/, /\bnavigator\b/,
  /\bglobalThis\b/, /\bwindow\b/, /\bdocument\b/, /\bprocess\b/, /\bself\b/, /\bpostMessage\b/,
  /\blocalStorage\b/, /\bindexedDB\b/, /\bcookie\b/i, /\b__proto__\b/, /\bconstructor\b/,
  /\bprototype\b/, /\bReflect\b/, /\bProxy\b/, /\bSymbol\b/, /\bwhile\s*\(/, /\bfor\s*\(/,
  /\bsetTimeout\b/, /\bsetInterval\b/, /\bDate\b/, /\bMath\.random\b/, /\bdebugger\b/,
  /\basync\b/, /\bawait\b/, /\bclass\b/, /\bthis\b/, /\bthrow\b/, /\btry\b/, /\bcatch\b/,
];

/** 代码必须求值为一个函数：(args) => ... 或 function (args) { ... }。 */
export const TOOL_CODE_SHAPE_HINT = '代码必须是一个「求值为函数」的表达式，形如 (args) => args.text.toUpperCase() 或 function (args) { return args.n * 2; }；参数从 args 读取，可用 JSON / String / Number / Array / Object 的纯方法，禁止网络、DOM、定时器、循环与 async。';

/**
 * 模型写「裸函数体」（只有 return 语句、没有 function/=>）时不直接判死：包一层箭头函数即可，
 * 语义完全确定，静态初审仍在包裹后的源码上跑，安全边界不变。
 */
export function wrapBareToolBody(code) {
  const src = String(code ?? '');
  if (!src.trim()) return { code: src, wrapped: false };
  if (/\bfunction\b|\=>/.test(src)) return { code: src, wrapped: false };
  if (!/\breturn\b/.test(src)) return { code: src, wrapped: false };
  return { code: `(args) => { ${src} }`, wrapped: true };
}

export function reviewToolCode(code) {
  const src = String(code ?? '');
  const reasons = [];
  if (!src.trim()) reasons.push('代码为空');
  if (src.length > TOOL_CODE_MAX_BYTES) reasons.push(`代码超过 ${TOOL_CODE_MAX_BYTES} 字符上限`);
  const hits = [];
  for (const re of FORBIDDEN) {
    const m = src.match(re);
    if (m) hits.push(`${re.source}${m.index >= 0 ? `（第 ${m.index} 字符处）` : ''}`);
  }
  if (hits.length) reasons.push(`命中禁用语法 ${hits.slice(0, 3).join('、')}${hits.length > 3 ? ` 等 ${hits.length} 处` : ''}`);
  if (!/\bfunction\b|\=>/.test(src)) reasons.push(TOOL_CODE_SHAPE_HINT);
  const approved = reasons.length === 0;
  return { approved, reasons, checkedAt: new Date().toISOString(), bytes: src.length, policy: 'static-v1' };
}
