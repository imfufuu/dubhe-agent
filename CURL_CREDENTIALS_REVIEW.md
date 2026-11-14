# curl 工具与敏感请求头：调研与结论（2026-11-14）

> 结论先写：**默认继续禁止，不做「一键传凭据」**。理由不是「不会写」，而是这条链路会把
> API Key / Cookie 同时写进对话历史、导出 JSON 和 Worker 日志。要支持凭据调用，
> 正确做法是让凭据留在本地（server.py / 本机进程），而不是经过模型和云端中继。
> 本文给出威胁模型、现状实测、以及如果将来必须做，最小可行的改造方案与前置条件。

## 1. 现状（已实测）

| 层 | 行为 | 位置 |
| --- | --- | --- |
| 客户端工具描述 | 明确写「不支持凭据」「不要传密码、令牌或私人信息」 | `js/tools.js` `name: 'curl'` |
| 客户端参数 | `headers: object<string,string>`，无白名单 | `js/tools.js` |
| 客户端发送 | `relayCurl({url, method, headers, body})` | `js/tools.js` case `'curl'` |
| 中继 Worker | 名字黑名单 + 值级敏感词正则，命中直接 `400 禁止敏感或受限请求头` | `relay/worker.js` `CURL_FORBIDDEN_HEADERS` |
| 中继 Worker | 不跟随重定向（`redirect: 'manual'`），不接收 `Set-Cookie`，响应只回 7 个白名单头 | 同上 |
| 开关 | `CURL_ENABLED=true` + Turnstile 人机验证才可用 | `curlEnabled()` |

黑名单（名字）：`authorization, proxy-authorization, cookie, set-cookie, host, connection,
content-length, transfer-encoding, upgrade, forwarded, x-forwarded-*, x-real-ip, x-api-key,
api-key, cf-*`；另有值级正则 `/(token|secret|password|credential|api[-_]?key)/i`。

本次补的一层：客户端在调用前就检查同样的名字集合，命中直接返回可执行的理由，
不再把请求（和凭据）发到中继、也不再白烧一次 Turnstile 消耗。行为可被
`node tools/run-tests.mjs` 覆盖（见 `tests/v190-fixes.test.mjs`）。

## 2. 为什么「把 Authorization 透传上去」不是加个白名单就完事

1. **凭据会落盘三份**：`messages[].toolCalls[].args` 会进 `localStorage`
   （`slimState`）、进「导出会话 JSON」（`buildSessionExport`）、进聊天记录渲染。
   一次 `Authorization: Bearer sk-…` 至少三处可被截图、被导出、被同步。
2. **模型是凭据的中间人**：模型要先「看到」密钥才能写进参数。也就是说密钥必然经过
   上游模型供应商的策略与日志，等于把第三方凭据交给第四方。
3. **中继是最不该放凭据的地方**：Cloudflare Worker 的请求日志（`wrangler tail`、
   Logpush）默认记录 URL 与部分头；即便我们改代码，运维侧仍可能出现明文。
4. **重定向 / 跨源回放**：一旦允许凭据，就必须重新审视 `redirect: 'manual'` 之外的
   每条路径（Location 跨源、预检、Cookie 作用域），否则等于送出一个 SSRF/凭据回放面。
5. **与既有鉴权纪律冲突**：项目已有的约束是「客户端 JS 不出现硬编码 bearer/admin
   token，鉴权交给网关」；把用户 token 塞进对话输出正好反着走。

## 3. 用户真实需求的三种形态（分开对待）

| 需求 | 正确解法 | 是否要改 curl |
| --- | --- | --- |
| 「测一下我自己的 API 能不能通」 | 本地 `server.py` / `curl` CLI，凭据只在本机 shell 里 | 不需要 |
| 「帮我调这个需要 app key 的公开 API」 | 用户在设置里配置**自定义中继**，由中继持有 key（`set-relay`），客户端只发空头 | 不需要 |
| 「临时带一次 Cookie 抓内网页」 | `fetch_url` + 自带 Cookie 的本地中继；或在浏览器里手动操作 | 不需要 |

也就是说，90% 的场景用「本地/自建中继持有凭据」就能满足，而且凭据永远不进对话。

## 4. 如果将来必须支持：最小可行设计（需要三重前置条件）

> 以下改动**当前未实现**，只在需要时按此执行。

1. **配置门（运维）**：Worker 增加 `CURL_CREDENTIAL_HEADERS=true`（默认 false）。
   未开启时行为与今天完全一致。
2. **允许名单（代码）**：仅放行 `authorization`、`cookie`、`x-api-key`，最多 2 个；
   其余名字照旧 400。值长度上限 4096，禁止 CR/LF（防头注入）。
3. **用户门（交互）**：新增设置项「允许 curl 发送凭据（高风险，默认关闭）」；
   每次实际使用都要走执行内核的高风险确认卡（`riskLevel: 'L3'`，
   `requiresConfirmation`），卡片上显示**目标域名**与**头名**，但**不显示值**。
4. **脱敏（必须同批落地）**：
   - `relayCurl` 返回值与工具输出里，头值替换为 `•••（已脱敏）`；
   - `messages[].toolCalls[].args.headers` 在落盘前用同一个脱敏函数处理
     （`redactSensitiveHeaders()`，单元测试断言 `sk-`/`Bearer` 不出现在 state）；
   - `buildSessionExport()` 同样调用它，导出文件里不留凭据；
   - 错误信息、`emit` 的 note、轨迹日志（`trajectoryLog`）都只出现头名。
5. **不跟随重定向**保持现状；若目标 3xx 需要凭据，直接失败并提示，不跨源重放。
6. **审计**：每次使用写一条 `policySnapshot` 记录（域名、头名、时间），供 `AUTH_MATRIX.md` 核对。

## 5. 结论

- 现在：**不做**。默认路径（本地/自建中继持有凭据）已经覆盖主要需求，风险收益不成比例。
- 已落地：客户端提前拦截 + 可执行提示 + 单测，避免用户/模型把凭据发给云端中继。
- 若要反悔：按第 4 节六个步骤一次性做全（配置门、名单、用户门、脱敏、禁重定向、审计），
  任一步缺失都会退回「凭据进对话历史」的现状。
