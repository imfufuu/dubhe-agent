#!/usr/bin/env node
// 取回 ORT 的 JSEP（WebGPU/WebNN）运行时到 assets/vendor/。
//
// 为什么不在仓库里：`ort-wasm-simd-threaded.jsep.wasm` 约 28MB，是审核模型（3MB）的 9 倍；
// 只有真正要开 WebGPU 推理时才需要。跑完这个脚本，`js/moderation.js` 的
// resolveExecutionProviders() 会自动探测到资源并把 NudeNet 会话切到 ['webgpu','wasm']；
// 想强制关掉也可以在设置里把 GPU 加速设为 off。
//
// 用法：
//   node tools/fetch-gpu-runtime.mjs            # 下载并落盘
//   node tools/fetch-gpu-runtime.mjs --check    # 只看当前状态，不下载
//   node tools/fetch-gpu-runtime.mjs --version 1.30.0
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'assets/vendor');
const FILES = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'];

// 与 assets/vendor/ort.min.js 必须是同一版本，否则胶水和 wasm 对不上
const installedVersion = (() => {
  try {
    const head = fs.readFileSync(path.join(vendor, 'ort.min.js'), 'utf8').slice(0, 400);
    return (head.match(/ONNX Runtime Web v([\d.]+)/) || [])[1] || '';
  } catch { return ''; }
})();

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const versionArg = (() => { const i = args.indexOf('--version'); return i >= 0 ? args[i + 1] : ''; })();
const version = versionArg || installedVersion || '1.30.0';

const present = () => FILES.map((f) => ({ f, ok: fs.existsSync(path.join(vendor, f)), size: fs.existsSync(path.join(vendor, f)) ? fs.statSync(path.join(vendor, f)).size : 0 }));

const state = present();
console.log(`ORT 版本：${installedVersion || '(未知)'}${versionArg ? ` → 目标 ${versionArg}` : ''}`);
for (const s of state) console.log(`  ${s.ok ? '✓' : '✗'} ${s.f}${s.ok ? ` · ${(s.size / 1048576).toFixed(1)}MB` : ''}`);
if (state.every((s) => s.ok)) { console.log('WebGPU 运行时已就绪：审核会话会自动切到 [webgpu, wasm]。'); process.exit(0); }
if (checkOnly) { console.log('缺少 JSEP 运行时 → 当前只能用 wasm（像素化/视频编码仍是浏览器 GPU 合成）。'); process.exit(0); }
if (installedVersion && versionArg && installedVersion !== versionArg) {
  console.error(`版本不一致：仓库里的 ort.min.js 是 ${installedVersion}，不能配 ${versionArg} 的胶水。请先对齐 ort.min.js。`);
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'ort-jsep-'));
try {
  console.log(`\n下载 onnxruntime-web@${version}（只需其中两个文件）…`);
  execFileSync('npm', ['pack', `onnxruntime-web@${version}`, '--silent'], { cwd: tmp, stdio: ['ignore', 'ignore', 'inherit'] });
  const tgz = fs.readdirSync(tmp).find((f) => f.endsWith('.tgz'));
  if (!tgz) throw new Error('npm pack 没有产出 tgz');
  for (const f of FILES) {
    execFileSync('tar', ['-xzf', path.join(tmp, tgz), '-C', tmp, `package/dist/${f}`], { stdio: 'inherit' });
    const src = path.join(tmp, 'package/dist', f);
    if (!fs.existsSync(src)) throw new Error(`包里没有 ${f}`);
    fs.copyFileSync(src, path.join(vendor, f));
    console.log(`  → assets/vendor/${f} · ${(fs.statSync(src).size / 1048576).toFixed(1)}MB`);
  }
  console.log('\n完成。刷新页面后审核日志里会出现「执行后端: webgpu>wasm」。');
} catch (err) {
  console.error(`失败：${err && err.message || err}`);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
