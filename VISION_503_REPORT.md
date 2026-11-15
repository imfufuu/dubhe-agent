# 识图 503 复现与修复报告（2026-11-08）

用真实图片、真实网关、用户在对话里提供的 Key 做的实测，不是 mock。

## 1. 素材与通道

- 图片：`https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=640&q=80`（HTTP 200，55,894 字节 JPEG，progressive）。
- 网关：`https://api.teamorouter.com/v1/chat/completions`（`api.teamorouter.cn` 同样 200）。
- 请求：`messages[0].content = [text, image_url(data:image/jpeg;base64,…)]`，`stream:false`。
- `/v1/models` 返回 80 个模型；其中 deepseek 系为 `deepseek-flash`、`deepseek-flash-1017`、`deepseek-flash-free`、`deepseek-v4-flash`、`deepseek-v4-flash-free`、`deepseek-v4-flash-vision-exp`、`deepseek-v4-pro`、`deepseek-v4-pro-260425`。

## 2. 实测结果

| 模型 | 请求形态 | HTTP | 结果 |
| --- | --- | --- | --- |
| `deepseek-v4-flash-vision-exp` | 不带 `reasoning` | 200 | `reasoning_content` 正常输出（"主体：一只虎斑猫（狸花猫）…"） |
| `deepseek-v4-flash-vision-exp` | `reasoning:false` | **503** | `{"type":"service_unavailable","code":503}`，trace `e695b380` |
| `deepseek-v4-flash-vision-exp` | `reasoning:false` + `max_tokens:1200` | **503** | 同上，trace `4dd4a9a2` — 与 max_tokens 无关 |
| `gemini-3.5-flash-lite` | 常规 | 200 | "这只虎斑猫正趴在浅色的沙发上，用亮晶晶的眼睛注视着前方。" |
| `gemini-3.5-flash` | 常规 + `max_tokens:80` | 200 | 被截断（推理吃掉了预算），`finish_reason:length` |
| `deepseek-v4-flash` | 带图 | 400 | `模型 'deepseek-v4-flash' 在 /v1/chat/completions 不支持图片输入` |
| `deepseek-chat` / `deepseek-v3.2` / `deepseek-v4` | 任意 | 400 | `model_not_available`（网关已下线这些 id） |

结论：**503 是 `reasoning:false` 触发的**，与图片大小、max_tokens、网关线路都无关；换个模型或去掉该字段立刻 200。

## 3. 代码里为什么会发这个字段

`js/vision.js` 的 `wantsReasoningOff()` 原本是「deepseek / glm 系一律发 `reasoning:false`，让它们别先思考」，而默认识图模型正是 `deepseek-v4-flash-vision-exp`。原来的容错只在「400 且报错里提到 reasoning/thinking」时才重发一次，503 直接被抛给用户，于是看到的就是「识图接口 503」。

## 4. 修复

1. `wantsReasoningOff()`：模型 id 里含 `vision` 的一律不发该字段（识别专用模型不需要、也不接受它）。
2. 新增 `shouldDropReasoning(err)` 作为回落判定：`400 / 422` 且报错提到 reasoning/thinking，或 `503`，都重发一次且不带该字段；每次调用最多回落一次（`disableReasoning` 置 false，不会循环）。
3. 非 reasoning 相关错误（如 401）不重发，`tests/agent.test.mjs` 里有断言守着。

## 5. 回归

- `tests/agent.test.mjs`：原有断言 `bodies[0].reasoning === false` 改成 `'reasoning' in bodies[0] === false`（vision-exp 不许再发）；新增 2 项（503 回落重发成功、401 不重发）。
- 全量：**1709 项 / 95 文件 / 0 失败**。

## 6. 附带发现（未改代码，留作后续判断）

- `deepseek-v4-flash-vision-exp` 会先输出 `reasoning_content`，`max_tokens` 给小了会只拿到推理、`content` 为空；代码里已有「length 续写」和「content 空则取 reasoning」的兜底，实测可覆盖。
- 该系列模型的 `finish_reason:length` 在 `max_tokens:80` 就出现，说明推理预算不小；识图默认 `VISION_MAX_TOKENS = 16384` 是合适的。
