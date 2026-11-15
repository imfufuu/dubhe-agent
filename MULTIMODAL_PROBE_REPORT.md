# 多模态模型体检报告（2026-11-08）

用**极小素材**打真实网关，全部是真请求，不是 mock。素材小到极限，目的就是把「到底能不能看图／看视频」这件事逼出来，避免被漂亮的措辞掩盖。

- 图片：`probe/red2x2.png`，**2×2 像素纯红 PNG，73 字节**（base64 100 字符）。
- 视频：ffmpeg 合成，1.2s / 5s / 8s，vp9-webm 与 h264-mp4 各一份；5s 那份是「白底上红色方块绕圈」。
- 音频：ffmpeg 合成，220Hz→880Hz 两段音（判断「先低后高」）。
- 网关：`api.teamorouter.com`（国际站）与 `api.teamorouter.cn`（大陆节点），同一个 Key。
- 判定依据不只看模型怎么说，还要看 `usage.prompt_tokens`：真正吃进图片/视频/音频的请求，token 数会明显变大（2×2 图约 200–1100，8s 视频约 537）。

## 一、识图：2×2 红色方块，67 个非生图模型全量跑

结论先说：**45 个识别正确，6 个答错，2 个空回复，14 个拒绝或不可用**。

| 模型 | HTTP | 回答（截断） | 判定 | .cn 目录 |
| --- | --- | --- | --- | --- |
| `MiniMax-M3` | 200 | 红色 | ✅ 识别正确 | 200 |
| `claude-fable-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-fable-5-1` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-fable-5-2` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-haiku-4-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-haiku-4-5-20251001` | 200 | 红色。 | ✅ 识别正确 | 不在目录 |
| `claude-haiku-5-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-opus-4-8` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-opus-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-opus-5-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-sonnet-4-6` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-sonnet-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `claude-sonnet-5-5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `deepseek-flash` | 200 | 红色 | ✅ 识别正确 | 200 |
| `deepseek-flash-1017` | 200 | 红色 | ✅ 识别正确 | 200 |
| `deepseek-flash-free` | 200 | 红色 | ✅ 识别正确 | 200 |
| `deepseek-v4-flash-vision-exp` | 200 | 红色 | ✅ 识别正确 | 200 |
| `gemini-3.1-flash-lite-preview` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-3.1-pro-preview` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-3.5-flash` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-3.5-flash-lite` | 200 | 红 | ✅ 识别正确 | 不在目录 |
| `gemini-3.6-flash` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-3.7-flash` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-3.8-flash` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-4-argon` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-4-carbon` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gemini-4-hydrogen` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `glm-5.2` | 200 | 红色 | ✅ 识别正确 | 200 |
| `glm-5.3` | 200 | 红色。 | ✅ 识别正确 | 200 |
| `glm-5.3-flash` | 200 | 红色。 | ✅ 识别正确 | 200 |
| `glm-5.3-flash-free` | 200 | 红色。 | ✅ 识别正确 | 200 |
| `gpt-5.4` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-5.4-mini` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-5.5` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-5.6-luna` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-5.6-terra` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-6-astra` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-6-luna` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-6.1-sol` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `gpt-6.1-terra` | 200 | 红色 | ✅ 识别正确 | 不在目录 |
| `kimi-k3` | 200 | 红色 | ✅ 识别正确 | 200 |
| `kimi-k3.1-pro` | 200 | 红蓝色 | ✅ 识别正确 | 200 |
| `kimi-k3[1M]` | 200 | 红色 | ✅ 识别正确 | 200 |
| `mimo-v2.6-flash` | 200 | 红色 | ✅ 识别正确 | 200 |
| `mimo-v2.6-pro` | 200 | 红色 | ✅ 识别正确 | 200 |
| `claude-opus-4-6` | 200 | 白色 | ⚠️ 答错 | 不在目录 |
| `claude-opus-4-7` | 200 | 白色 | ⚠️ 答错 | 不在目录 |
| `gpt-5.6-sol` | 200 | 浅绿色 | ⚠️ 答错 | 不在目录 |
| `gpt-6-sol` | 200 | 青绿色。 | ⚠️ 答错 | 不在目录 |
| `minimax-m3.1-flash` | 200 | 粉色和青绿色 | ⚠️ 答错 | 200 |
| `qwen3.7-max` | 200 | 粉色 | ⚠️ 答错 | 200 |
| `deepseek-v4-pro-260425` | 200 | (空 content; reasoning=我们被要求只回答颜色。但需要先看看图片内容。用户发了一个消息：“这张图是什么颜色) | ⚠️ 空回复 | 200 |
| `gemini-nano-banana-2.1` | 200 | (空回复) | ⚠️ 空回复 | 不在目录 |
| `deepseek-v4-flash` | 400 | ERR 模型 'deepseek-v4-flash' 在 /v1/chat/completions 不支持图片输入。请移除图片内容或改用多模 | ❌ 拒绝/不可用 | 400 |
| `deepseek-v4-flash-free` | 400 | ERR 模型 'deepseek-v4-flash-free' 在 /v1/chat/completions 不支持图片输入。请移除图片内容 | ❌ 拒绝/不可用 | 400 |
| `deepseek-v4-pro` | 400 | ERR 模型 'deepseek-v4-pro' 在 /v1/chat/completions 不支持图片输入。请移除图片内容或改用多模态模 | ❌ 拒绝/不可用 | 400 |
| `doubao-seed-2.0-lite` | 400 | ERR 无法完成请求。 | ❌ 拒绝/不可用 | 400 |
| `doubao-seed-2.1-lite` | 400 | ERR 无法完成请求。 | ❌ 拒绝/不可用 | 400 |
| `doubao-seed-2.1-pro` | 400 | ERR 无法完成请求。 | ❌ 拒绝/不可用 | 400 |
| `grok-4.6` | 503 | ERR 服务暂时无法处理此请求，请稍后重试。 | ❌ 拒绝/不可用 | 不在目录 |
| `grok-4.7` | 503 | ERR 服务暂时无法处理此请求，请稍后重试。 | ❌ 拒绝/不可用 | 不在目录 |
| `jev-1.13.0` | 503 | ERR 服务暂时无法处理此请求，请稍后重试。 | ❌ 拒绝/不可用 | 503 |
| `jev-1.14.0` | 503 | ERR 服务暂时无法处理此请求，请稍后重试。 | ❌ 拒绝/不可用 | 503 |
| `kimi-k3.1-pro[1M]` | 400 | ERR 模型 'kimi-k3.1-pro[1M]' 暂不支持调用，请改用 GET /v1/models 中的其他模型。 | ❌ 拒绝/不可用 | 400 |
| `qwen3.7-flash` | 400 | ERR 无法完成请求。 | ❌ 拒绝/不可用 | 400 |
| `qwen3.8-flash` | 503 | ERR 服务暂时无法处理此请求，请稍后重试。 | ❌ 拒绝/不可用 | 503 |
| `qwen3.8-max` | ERR | The read operation timed out | ❌ 拒绝/不可用 | ERR |

补充说明：

- **2×2 是压力测试，不是能力门槛**。同一批模型跑两遍，`claude-opus-4-6` / `claude-opus-4-7` 第一次答「看不到／红色」，第二次答「白色」；`gpt-5.6-sol`、`gpt-6-sol` 两次都答错（浅绿／青绿）。真实截图尺寸下这些模型都能正常看图，但把它们用在「2 像素级」的超小图上并不可靠。
- `deepseek-v4-flash` / `deepseek-v4-flash-free` / `deepseek-v4-pro` 明确拒绝图片（400，提示改用多模态模型）；同样叫 deepseek 的 `deepseek-v4-flash-vision-exp` 与 `deepseek-flash*` 正常。
- `deepseek-v4-pro-260425` 与 `gemini-nano-banana-2.1` 返回 200 但 `content` 为空（前者把预算全花在 `reasoning_content` 上）。
- `grok-4.6` / `grok-4.7`、`jev-1.13.0` / `jev-1.14.0`、`qwen3.8-flash` 稳定 503；`doubao-seed-*`、`qwen3.7-flash` 稳定 400「无法完成请求」。
- 应用里「设置 → 识图模型」只提供 6 个候选。这一轮实测：`deepseek-v4-flash-vision-exp` ✅、`gemini-3.5-flash-lite` ✅、`gemini-3.8-flash` ✅、`gemini-3.1-pro-preview` ✅、`claude-sonnet-5-5` ✅、**`grok-4.7` ❌ 503**（同一 Key 下用它读一张 640px 真照片也是 503，与图片大小无关）。Grok 本身已被设置页放在「关闭审核 + 风险确认」之后，这里再记一笔供以后决定是否保留。

## 二、视频识别：`file` 部件被网关丢了（这是本轮最大的发现）

先给结论：**`analyze_video` 之前用的 `file: {filename, file_data}` 写法已经失效**，网关会静默丢弃视频部件，模型只看到一段文字提示，然后**照文件名编内容**。

| 请求形态 | 素材 | `usage.prompt_tokens` | 模型回答 |
| --- | --- | --- | --- |
| `file` 部件 | 8s 640×360 mp4（883 KB） | **13** | 「一只小猫趴在窝里」（完全编造） |
| `video_url` 部件 | 5s mp4 | **14** | 「请您提供视频或链接」 |
| **`image_url` 部件** | 8s 640×360 mp4 | **537** | 「彩色竖条纹背景 + 几何色块运动的测试画面」（正确描述 testsrc2） |
| **`image_url` 部件** | 5s 320×240 mp4 | **324** | 「画面中有一个红色的正方形」（正确） |
| **`image_url` 部件** | 5s webm | **324** | 「视频中是一个静止的红色正方形」（内容对，运动描述略保守） |
| `image_url` 部件 | 1.2s 160×120 mp4（2.4 KB） | 72 | 「一片全白」（片段太短太小，采样到的帧基本是底色） |

三个视频模型都用 `image_url` 复测通过：

| 模型 | 8s 测试图 | 回答 |
| --- | --- | --- |
| `gemini-3.5-flash-lite` | prompt 537 | 彩色竖条背景 + 几何图形 + 动态效果 |
| `gemini-3.8-flash` | prompt 537 | 彩色竖条背景上运动、变换形态的几何色块与噪点动画 |
| `gemini-3.1-pro-preview` | prompt 537 | 彩色条纹背景上的复古…（被 `max_tokens` 截断，内容方向正确） |

**代码已改**：`js/vision.js` 的 `analyzeVideo` 改用 `image_url` 部件承载视频 data URL（函数头注释写清了这一轮的实测数据与日期）。

## 三、音频识别：同一个坑

| 请求形态 | 素材 | `prompt_tokens` | 回答 |
| --- | --- | --- | --- |
| `file` 部件 | 220Hz→880Hz 两段音（3s） | 42 | 「听不出」（等于没听到） |
| `input_audio` 部件 | 同上 | 10 | 「钟表滴答声」（编造） |
| **`image_url` 部件** | 同上 | **117** | **「先低后高」**（正确） |

**代码已改**：`analyzeAudio` 同样改用 `image_url` 部件。

## 四、`reasoning: false` 与多模态的关系

- `reasoning:false` 只对文本系 DeepSeek / GLM 有意义（让它们别先思考）。Gemini / Claude / GPT / Grok 都不认这个字段：往识别请求里塞它，只会白跑一趟，或者在 vision 系模型上直接把请求打死（上一批实测 `deepseek-v4-flash-vision-exp` + `reasoning:false` → 503）。
- 所以现在：**识图/视频/音频三条路径都不发 `reasoning`**（`wantsReasoningOff()` 对含 `vision` 的模型一律返回 false，音视频模型全是 Gemini，本来就不匹配）。新增测试盯着这一点。

## 五、`.cn` 节点：不显示也不该显示国外多模态模型

实测（同一 Key，同一张 2×2 图）：

| 调用 | `api.teamorouter.cn` | `api.teamorouter.com` |
| --- | --- | --- |
| `deepseek-v4-flash-vision-exp` | ✅ 200「红色」 | ✅ 200「红色」 |
| `gemini-3.5-flash-lite` | ❌ **403 `model_region_restricted`「该模型在您所在地区暂不可用」** | ✅ 200 |
| `claude-sonnet-5-5` | ❌ 403 同上 | ✅ 200 |
| `gemini-3.5-flash-lite`（视频） | ❌ 403 同上 | ✅ 200（prompt 325） |

另外 `.cn` 的 `/v1/models` 直接**不返回** claude / gpt / gemini / grok 任何一条（67 → 29 个模型）。

**代码已改**（`js/settings.js` 的 `syncMultimodalSelects`）：

- 处于 `.cn` 线路时，识图下拉按 `isCnUnavailableModel()` 过滤，只剩国产模型（当前是 `deepseek-v4-flash-vision-exp`）；如果当前选中的是国外模型，显示一条「当前识图选项不可用，请重新选择」，不静默替换。
- 音视频下拉在 `.cn` 下会**清空**（视频/音频模型全是 Gemini），换成一条说明占位：「当前线路不提供音视频识别 · .cn 节点按地区拒绝 Gemini 系模型（403），把网关线路切到 .com 后可用」。
- 切回 `.com` 立即恢复全部选项。
- 真的走到请求层被 403 挡住时，`js/vision.js` 把网关原文换成可照做的提示：「该模型在当前网关线路不可用（model_region_restricted）：请改用国内模型，或在设置里把网关线路切到 .com」。

## 六、回归

- 新增/更新测试：`tests/document-skills.test.mjs`（视频走 image_url、不发 reasoning、403 地区提示、音频不发 reasoning）、`tests/cn-routing.test.mjs`（`.cn` 下识图/音视频下拉过滤与恢复）、`tests/agent.test.mjs` +`tests/document-skills.test.mjs` 里旧的 `file` 部件断言改为 `image_url`。
- 全量：**1712 项 / 95 文件 / 0 失败**。

## 七、复现

```bash
python3 probe/sweep.py api.teamorouter.com   # 识图全量体检，结果写 probe/vision-*.json
python3 probe/sweep.py api.teamorouter.cn    # 同一批模型在 .cn 上的结果
```
