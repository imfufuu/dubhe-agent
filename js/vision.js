import { normalizeAudioData } from './audio-format.js';
// 识图 / 视频识别工具专用通道：对话模型全部按纯文本发送，图片与视频只走这里。
// 模型由设置页「多模态模型」决定（config.js VISION_MODELS / VIDEO_MODELS），默认仍是 deepseek-v4-flash-vision-exp。
// 独立文件，避免给 api.js 新增具名导出（Pages 混版缓存会白屏）。
import { authHeaders, gatewayRequest } from './api.js?v=2026.10.25.1';
import { svgDataUrl } from './svg-safety.js';
import { DEFAULT_VISION_MODEL, DEFAULT_VIDEO_MODEL, GROK_SENSITIVE_VISION_MODEL, resolveVisionModel, resolveVideoModel, DEFAULT_AUDIO_MODEL, resolveAudioModel } from './config.js?v=2026.10.25.1';
import { protocolOf } from './config.js?v=2026.10.25.1';
import { DEFAULT_GATEWAY_ID, getGateway, gatewayPath, defaultVisionModelForGateway } from './gateway-registry.js?v=2026.10.25.1';

export const VISION_TOOL_MODEL = DEFAULT_VISION_MODEL;
export const VIDEO_TOOL_MODEL = DEFAULT_VIDEO_MODEL;
// 网关对 OpenAI 兼容接口未传 max_tokens 时经常默认 1k/4k，OCR 会被 finish_reason=length 砍半截。
const VISION_MAX_TOKENS = 16384;
const VISION_CONTINUES = 4;
const DEFAULT_VISION_PROMPT = '请完整分析这张图片：按阅读顺序转录全部可见文字（OCR，一个字都不要省略、不要总结成摘要），表格按行列写出，并说明关键物体、布局、数字与图表。文字多就全部写完。';

function anthropicVisionPayload(body) {
  const messages = (body.messages || []).map((message) => {
    if (message.role !== 'user' || !Array.isArray(message.content)) return { role: message.role, content: String(message.content || '') };
    const content = [];
    for (const part of message.content) {
      if (part && part.type === 'text') content.push({ type: 'text', text: String(part.text || '') });
      else if (part && part.type === 'image_url') {
        const url = String(part.image_url && part.image_url.url || '');
        const hit = /^data:(image\/[\w.+-]+);base64,([\s\S]+)$/i.exec(url);
        if (!hit) throw new Error('Anthropic 直连识图只接受 base64 图片；请先将远程 URL 下载到沙箱后重试。');
        content.push({ type: 'image', source: { type: 'base64', media_type: hit[1].toLowerCase(), data: hit[2] } });
      } else if (part && part.type === 'file') {
        throw new Error('Anthropic 直连尚不支持当前 file-part 视频/音频分析。');
      }
    }
    return { role: message.role, content };
  });
  return {
    model: body.model, max_tokens: body.max_tokens || VISION_MAX_TOKENS, stream: false,
    messages, ...(body.system ? { system: body.system } : {}),
  };
}

async function postChat(body, apiKey, signal, { gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '', noReplay = false } = {}) {
  const spec = getGateway(gatewayId);
  if (gatewayId !== DEFAULT_GATEWAY_ID && (body.messages || []).some((m) => Array.isArray(m.content) && m.content.some((part) => part && part.type === 'file'))) {
    throw new Error(`${spec.name} 直连尚未验证当前视频/音频 file-part 协议；为避免错发密钥，请改用该网关支持的原生文件端点。`);
  }
  const protocol = spec.protocol === 'auto' ? protocolOf(body.model) : spec.protocol;
  const requestBody = protocol === 'anthropic' ? anthropicVisionPayload(body) : body;
  const path = gatewayPath(gatewayId, protocol === 'anthropic' ? 'messages' : 'chat');
  const headers = { 'Content-Type': 'application/json', ...authHeaders(protocol, apiKey, gatewayId) };
  return gatewayRequest(path, { method: 'POST', headers, body: JSON.stringify(requestBody), signal, gatewayId, gatewayBaseUrl, noReplay });
}

function extractChoiceText(json) {
  const choice = json && json.choices && json.choices[0];
  const msg = (choice && choice.message) || {};
  let c = msg.content;
  if (Array.isArray(c)) {
    c = c.map((p) => {
      if (typeof p === 'string') return p;
      if (p && typeof p.text === 'string') return p.text;
      if (p && typeof p.content === 'string') return p.content;
      return '';
    }).join('');
  }
  c = c == null ? '' : String(c);
  if (!c.trim()) {
    const alt = msg.reasoning_content || msg.reasoning || (choice && choice.text);
    if (alt) c = String(alt);
  }
  const finishReason = String((choice && (choice.finish_reason || choice.finishReason)) || '');
  return { text: c, finishReason };
}

function isLengthStop(reason) {
  return /^(length|max_tokens|max_output_tokens)$/i.test(String(reason || ''));
}

async function oneShot(body, apiKey, signal, { gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '', noReplay = false } = {}) {
  const res = await postChat(body, apiKey, signal, { gatewayId, gatewayBaseUrl, noReplay });
  const raw = await res.text();
  if (!res.ok) {
    let msg = raw.slice(0, 400);
    let code = '';
    try {
      const j = JSON.parse(raw);
      msg = (j.error && j.error.message) || msg;
      // 网关把原因放在 type（model_region_restricted），code 只是数字 403
      code = String((j.error && (j.error.type || j.error.code)) || '');
    } catch { /* 原文 */ }
    // .cn 节点会按地区拒绝国外多模态模型（实测 403 model_region_restricted），说清楚「换模型/换线路」，
    // 别让人以为是网络问题反复重试。
    if (res.status === 403 && /region|地区/i.test(code + msg)) {
      const err = new Error(`该模型在当前网关线路不可用（${code || 'region_restricted'}）：请改用国内模型，或在设置里把网关线路切到 .com。原始信息：${msg}`);
      err.status = res.status;
      err.body = raw;
      err.regionBlocked = true;
      throw err;
    }
    const err = new Error(`识图接口 ${res.status}：${msg}`);
    err.status = res.status;
    err.body = raw;
    throw err;
  }
  let json;
  try { json = JSON.parse(raw); } catch { throw new Error('识图接口返回了非 JSON'); }
  const protocol = getGateway(gatewayId).protocol === 'auto' ? protocolOf(body.model) : getGateway(gatewayId).protocol;
  const { text, finishReason } = protocol === 'anthropic'
    ? { text: (json.content || []).filter((part) => part && part.type === 'text').map((part) => part.text || '').join(''), finishReason: json.stop_reason || '' }
    : extractChoiceText(json);
  if (json?.choices?.[0]?.message?.refusal) throw new Error(`识图服务商拒绝处理：${String(json.choices[0].message.refusal).slice(0, 300)}`);
  // 2026-11-09 实测：DeepSeek 识图可能 HTTP 200 但 content 为空，输出预算全花在隐藏思考上。
  // 先把 reasoning_content 作为兜底，再交给 runVisionTurns 做一次「关闭思考」重发。
  const msg = json?.choices?.[0]?.message || json || {};
  const reasoning = String(msg.reasoning_content || msg.reasoning || json?.reasoning_content || '').trim();
  const u = json && json.usage ? {
    input: Number(json.usage.prompt_tokens ?? json.usage.input_tokens ?? 0) || 0,
    output: Number(json.usage.completion_tokens ?? json.usage.output_tokens ?? 0) || 0,
  } : null;
  return { text, finishReason, usage: u, reasoning };
}

// 视觉接口兼容 MIME 白名单（DeepSeek/OpenAI/Claude/Gemini 共通支持的格式）：
//   image/jpeg, image/png, image/gif, image/webp
// 其它格式（bmp/ico/tiff/avif/heic/apng/svg）在此函数里先转成 image/png，避免 400。
const VISION_COMPAT_MIME = /^image\/(jpe?g|png|gif|webp)$/i;
async function normalizeForVision(u, xaiImage = false) {
  let sourceUrl = String(u || '');
  if (!/^data:image\//i.test(sourceUrl)) return sourceUrl; // http(s) URL 原样传
  const mm = /^data:([^;,]+)(?:;[^,]*)?,/i.exec(sourceUrl);
  const mime = mm ? mm[1].toLowerCase() : '';
  const isSvg = mime === 'image/svg+xml';
  if (isSvg) {
    try { sourceUrl = svgDataUrl(sourceUrl); }
    catch (err) { throw new Error(`SVG 安全检查失败：${err.message || err}`); }
  }
  if (VISION_COMPAT_MIME.test(mime) && (!xaiImage || /^image\/(?:jpeg|jpg|png)$/i.test(mime))) return sourceUrl.replace(/^data:image\/jpg([;,])/i, 'data:image/jpeg$1');
  // 不在白名单里 → 先清理 SVG，再在本机栅格化为 PNG；绝不把原始 SVG 源码直接发给视觉模型。
  try {
    const dataURL = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          // 限制最大边 2048，省 token 又避免 OOM
          const maxSide = 2048;
          let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const r = Math.min(maxSide / w, maxSide / h);
            w = Math.round(w * r); h = Math.round(h * r);
          }
          canvas.width = Math.max(1, w); canvas.height = Math.max(1, h);
          const ctx = canvas.getContext('2d');
          if (isSvg) ctx.fillStyle = '#fff'; // SVG 透明底填白，避免黑底
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error('图片无法解码为 PNG（可能是不支持的容器）'));
      img.src = sourceUrl;
    });
    return dataURL;
  } catch (err) {
    if (xaiImage) throw new Error(`图片无法转换成 Grok 支持的 PNG/JPEG：${err.message || err}`);
    if (isSvg) throw new Error(`SVG 安全栅格化失败：${err.message || err}`);
    // 非 SVG 解码失败时保留既有兼容回退；SVG 从不以未栅格化的原文透传。
    console.warn('[vision] normalize image failed, fall through:', err);
    return sourceUrl;
  }
}

/** 用识图模型看一张或多张图（data URL 或 http URL），返回模型文字。长度上限会自动续写。 */
export async function analyzeImage({ apiKey, prompt, dataUrl, dataUrls, model, signal, onUsage, beforeRequest, gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '' }) {
  if (!apiKey && !getGateway(gatewayId).noKey) throw new Error('未配置 API Key');
  const rawUrls = [];
  for (const u of (Array.isArray(dataUrls) ? dataUrls : [])) {
    if (u) rawUrls.push(u);
  }
  if (dataUrl && !rawUrls.includes(dataUrl)) rawUrls.unshift(dataUrl);
  if (!rawUrls.length) throw new Error('没有可分析的图片');
  if (typeof beforeRequest === 'function') beforeRequest();
  const resolvedModel = gatewayId === DEFAULT_GATEWAY_ID ? resolveVisionModel(model) : String(model || defaultVisionModelForGateway(gatewayId) || '').trim();
  const grokImage = resolvedModel === GROK_SENSITIVE_VISION_MODEL && (gatewayId === 'grok' || gatewayId === DEFAULT_GATEWAY_ID);
  // xAI supports PNG/JPEG only. Convert other formats locally before upload.
  const urls = await Promise.all(rawUrls.map(u => normalizeForVision(u, grokImage)));
  if (grokImage) for (const url of urls) {
    if (/^data:/i.test(url)) {
      const match = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(url);
      if (!match) throw new Error('Grok 识图仅接受 PNG/JPEG base64 图片。');
      if ((Math.floor(match[1].length * 3 / 4) - (match[1].endsWith('==') ? 2 : match[1].endsWith('=') ? 1 : 0)) > 20 * 1024 * 1024) throw new Error('Grok 图片超过 20 MiB 上限。');
    } else if (!/^https:\/\//i.test(url)) throw new Error('Grok 识图仅接受 HTTPS 图片或 PNG/JPEG data URL。');
  }
  const text = String(prompt || DEFAULT_VISION_PROMPT).trim() || DEFAULT_VISION_PROMPT;
  if (gatewayId === 'cloudflare') {
    if (urls.length !== 1) throw new Error('Cloudflare 识图每次只接受一张图片；请逐张提交。');
    const id = defaultVisionModelForGateway(gatewayId);
    if (model && model !== id) throw new Error('所选识图模型与 Cloudflare 网关不兼容。');
    if (typeof beforeRequest === 'function') beforeRequest();
    const res = await gatewayRequest('v1/vision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, prompt: text, image: urls[0] }), signal, gatewayId, gatewayBaseUrl, noReplay: true });
    const raw = await res.text();
    if (!res.ok) throw new Error(`识图接口 ${res.status}：${raw.slice(0, 400)}；请勿自动重试。`);
    let data; try { data = JSON.parse(raw); } catch { throw new Error('识图接口返回了非 JSON；请勿自动重试。'); }
    if (typeof data.text !== 'string' || !data.text.trim()) throw new Error('识图接口没有返回内容；请勿自动重试。');
    if (typeof onUsage === 'function' && data.usage) onUsage({ input: Number(data.usage.input_tokens) || 0, output: Number(data.usage.output_tokens) || 0 });
    return data.text;
  }
  const content = [{
    type: 'text',
    text: urls.length > 1 ? `${text}\n（共 ${urls.length} 张，按顺序分别分析每一张，用 Markdown 二级标题标出第几张。）` : text,
  }];
  for (const u of urls) content.push({ type: 'image_url', image_url: { url: u } });
  const modelId = resolvedModel;
  if (!modelId) throw new Error(`${getGateway(gatewayId).name} 尚未配置可用的识图模型`);
  return runVisionTurns({ model: modelId, content, apiKey, signal, onUsage, promptLen: text.length, imageCount: urls.length, gatewayId, gatewayBaseUrl, beforeRequest, noReplay: grokImage });
}

// 只有 DeepSeek / GLM 系默认会「先思考再答」且认 reasoning:false；Gemini / Claude 不认这个字段，
// 传了反而可能 400（会自动重试一次，但白跑一趟）。
// 例外：带 vision 的识别专用模型（如 deepseek-v4-flash-vision-exp）在网关侧收到 reasoning:false
// 会直接回 503 service_unavailable（2026-11 实测，trace e695b380），因此这类模型一律不发该字段。
function wantsReasoningOff(model) {
  const id = String(model || '');
  if (/vision/i.test(id)) return false;
  return /^(deepseek|glm)/i.test(id);
}

// reasoning:false 被服务端拒绝时的回落条件：400/422 且报错提到 reasoning/thinking，
// 或网关把不认识的字段折成 503 service_unavailable。每次调用最多回落一次。
function shouldDropReasoning(err) {
  const status = Number(err && err.status) || 0;
  const body = String((err && (err.body || err.message)) || '');
  if (status === 503) return true;
  if (status === 400 || status === 422) return /reasoning|thinking/i.test(body) || /service_unavailable/i.test(body);
  return false;
}

// 公共循环：发一轮，finish_reason=length 就续写，最多 VISION_CONTINUES 次；汇总 usage 回调计费。
async function runVisionTurns({ model, content, apiKey, signal, onUsage, promptLen = 0, imageCount = 0, videoSeconds = 0, audio = false, gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '', beforeRequest, noReplay = false }) {
  const messages = [{ role: 'user', content }];
  let disableReasoning = wantsReasoningOff(model);
  let emptyRetry = false;
  const parts = [];
  let totalInput = 0;
  let totalOutput = 0;
  let missingAudioUsage = false;
  for (let i = 0; i < VISION_CONTINUES; i++) {
    const body = {
      model,
      stream: false,
      max_tokens: VISION_MAX_TOKENS,
      messages,
    };
    if (disableReasoning) body.reasoning = false;
    let shot;
    try {
      if (typeof beforeRequest === 'function') beforeRequest();
      shot = await oneShot(body, apiKey, signal, { gatewayId, gatewayBaseUrl, noReplay });
    } catch (err) {
      if (disableReasoning && shouldDropReasoning(err)) {
        disableReasoning = false;
        i -= 1;
        continue;
      }
      throw err;
    }
    if (audio && (!shot.usage || !shot.usage.input)) missingAudioUsage = true;
    if (shot.usage) {
      totalInput += shot.usage.input;
      totalOutput += shot.usage.output;
    }
    let text = String(shot.text || '');
    if (!text.trim()) {
      if (String(shot.reasoning || '').trim()) text = String(shot.reasoning).trim();
      else if (!emptyRetry) {
        // 隐藏思考吃光输出预算：强制关闭思考并明确要求直接作答，只重试一次（避免重复计费式轮询）。
        emptyRetry = true; disableReasoning = true; i -= 1;
        messages[0] = { ...messages[0], content: [...(Array.isArray(messages[0].content) ? messages[0].content : []), { type: 'text', text: '请直接给出简短答案，不要只在内部思考。' }] };
        continue;
      } else throw new Error('识图接口只返回了隐藏思考、没有正文；已尝试关闭思考重发，请勿自动重试。');
    }
    parts.push(text);
    if (!isLengthStop(shot.finishReason)) break;
    messages.push({ role: 'assistant', content: text });
    messages.push({ role: 'user', content: '上次输出因长度上限被截断。请从中断处紧接着继续写完，不要重复已输出的内容，不要道歉或加前言。' });
  }
  const fullText = parts.join('');
  if (typeof onUsage === 'function') {
    // 没拿到 usage 时的估算：图 ≈1600 tok/张；视频 ≈ 70 tok/秒（Gemini 1fps 实测约 4200 tok/分钟）
    const estIn = totalInput || (audio ? 0 : (imageCount * 1600 + Math.ceil(videoSeconds * 70) + Math.ceil(promptLen / 2)));
    const estOut = totalOutput || Math.ceil(fullText.length / 2);
    try { onUsage({ model, input: estIn, output: estOut, imageCount, videoSeconds, inputUnavailable: audio && missingAudioUsage }); } catch { /* noop */ }
  }
  return fullText;
}

const DEFAULT_VIDEO_PROMPT = '请完整分析这段视频：按时间顺序描述画面内容、人物动作与场景变化（标注大致时间点，如 0:05）；逐字转录出现的字幕、屏幕文字与可听清的语音；最后用几句话概括视频主题。不要省略、不要只给摘要。';
const VIDEO_MIME = /^video\/(mp4|webm|quicktime|x-m4v)$/i;

/**
 * 用视频识别模型看一段视频（data:video/...;base64 URL）。
 *
 * 2026-11-08 真机复测（1.2s / 5s / 8s mp4 与 webm，实测 prompt_tokens 判定是否真的收到了文件）：
 *   · `file:{filename,file_data}` 已被网关**静默丢弃**（prompt_tokens 只有 13–14，模型照着文件名瞎编，例如编出「一只小猫趴在窝里」）；
 *   · `video_url` 同样被丢弃；
 *   · **`image_url` 部件才是真正被喂进视频的那个**（8s 640×360 → prompt_tokens 537，模型正确描述彩色条纹测试图；5s 红方块 → 324，答「画面中有一个红色的正方形」）。
 * 因此这里改用 image_url 承载视频 data URL（Gemini 侧按视频解析）。非 Gemini 模型仍会把非图片部件剥掉，所以模型表只收录 Gemini。
 */
export async function analyzeVideo({ apiKey, prompt, dataUrl, filename, model, signal, onUsage, durationSec = 0, gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '' }) {
  if (gatewayId !== DEFAULT_GATEWAY_ID) throw new Error(`${getGateway(gatewayId).name} 官方直连的视频 file-part 协议尚未验证；本次已阻止密钥跨网关发送。`);
  if (!apiKey) throw new Error('未配置 API Key');
  const u = String(dataUrl || '');
  const mm = /^data:([^;]+);base64,/.exec(u);
  if (!mm) throw new Error('视频不是 base64 data URL（请确认文件来自 uploads/ 附件）');
  let mime = mm[1].toLowerCase();
  if (!VIDEO_MIME.test(mime)) {
    // mov/m4v 浏览器常给 video/quicktime|x-m4v；其它一律按 mp4 送，网关按 MIME 识别容器
    mime = 'video/mp4';
  }
  const fileData = mime === mm[1].toLowerCase() ? u : u.replace(/^data:[^;]+;base64,/, `data:${mime};base64,`);
  const text = String(prompt || DEFAULT_VIDEO_PROMPT).trim() || DEFAULT_VIDEO_PROMPT;
  const content = [
    { type: 'text', text },
    // 视频走 image_url 部件：网关目前只认这个（详见函数头注释）。
    { type: 'image_url', image_url: { url: fileData } },
  ];
  return runVisionTurns({ model: resolveVideoModel(model), content, apiKey, signal, onUsage, promptLen: text.length, videoSeconds: durationSec, gatewayId, gatewayBaseUrl });
}

// Same gateway wire format as video: NOT input_audio or audio_url.
export async function analyzeAudio({ apiKey, prompt, dataUrl, filename, model, signal, onUsage, gatewayId = DEFAULT_GATEWAY_ID, gatewayBaseUrl = '' }) {
  if (gatewayId !== DEFAULT_GATEWAY_ID) throw new Error(`${getGateway(gatewayId).name} 官方直连的音频 file-part 协议尚未验证；本次已阻止密钥跨网关发送。`);
  if (!apiKey) throw Error('未配置 API Key');
  const media = normalizeAudioData(dataUrl, filename);
  const text = String(prompt || '转录可听清的语音，标注语言、近似时间点和说话人 A/B；标记听不清处，不猜测真实身份。另列摘要、待办和非语音声音。时间点与说话人区分不是强制对齐结果。').trim();
  // 音频同样只认 image_url 部件：2026-11-08 实测「先低后高」的两段音，image_url 答对（prompt_tokens 117），
  // file / input_audio 都被丢弃（42 / 10，答「听不出」或胡乱描述）。
  const content = [{ type: 'text', text }, { type: 'image_url', image_url: { url: media.dataUrl } }];
  return runVisionTurns({ model: resolveAudioModel(model), content, apiKey, signal, onUsage, promptLen: text.length, audio: true, gatewayId, gatewayBaseUrl });
}
