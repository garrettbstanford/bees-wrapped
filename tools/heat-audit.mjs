// What keeps a phone working while a chapter of the college-football recap sits on screen: the frames the page
// produces, what each one costs (style, layout, paint, raster, script), which loops ask for them, which animations run
// forever, what media plays and how much the layers hold. Heat comes from this steady work, not from the first second
// of a chapter, so each chapter is measured after its entrance has settled. Needs the dev server running.
//   node tools/heat-audit.mjs [--url=http://localhost:3000/college-football/] [--perf=high|mid|low|auto]
//        [--settle=3000] [--window=3000] [--only=cover,s-games] [--json=out.json] [--cpu=1] [--headful]
// Headless Chrome composites in software and is not Safari: compare builds and chapters with it, and confirm on a phone
// with ?perfhud.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { headlessChrome } from './headless-chrome.mjs';

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = name => process.argv.includes(`--${name}`);
const base = option('url', 'http://localhost:3000/college-football/');
const perf = option('perf', 'high'), settle = Number(option('settle', 3000)), windowMs = Number(option('window', 3000));
const cpu = Number(option('cpu', 1)), only = option('only', '').split(',').filter(Boolean), out = option('json', '');
const bin = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/chromium'].find(existsSync);
const url = new URL(base);
if (perf !== 'auto') url.searchParams.set('perf', perf);

const profile = mkdtempSync(join(tmpdir(), 'heat-audit-'));
const port = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(bin, [...(flag('headful') ? [] : ['--headless=new']), `--user-data-dir=${profile}`, '--mute-audio',
  `--remote-debugging-port=${port}`, '--window-size=390,844', '--autoplay-policy=no-user-gesture-required', '--no-first-run',
  '--enable-gpu-rasterization', 'about:blank'], { stdio: 'ignore' });
const closeChrome = headlessChrome(chrome, profile, port);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let targets;
for (let tries = 0; !targets && tries < 60; tries++) {
  await sleep(250);
  targets = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => null);
}
const socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let id = 0, traceEvents = [], traceDone = null;
const pending = new Map(), problems = new Set();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') problems.add(message.params.exceptionDetails.exception?.description?.slice(0, 300));
  if (message.method === 'Tracing.dataCollected') traceEvents.push(...message.params.value);
  if (message.method === 'Tracing.tracingComplete') traceDone?.();
  if (pending.has(message.id)) { pending.get(message.id)(message.result ?? message.error); pending.delete(message.id); }
};
const send = (method, params = {}) => new Promise(resolve => { pending.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable');
await send('Network.enable');
await send('Network.setBlockedURLs', { urls: ['*__reload*'] });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setUserAgentOverride', { userAgent:
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
// Count who asks for frames and timers, by the line that asked, while a window is open.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const read = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) { return String(key).startsWith('wrapped:intro-watched:') ? '1' : read.call(this, key); };
  const H = window.__heat = { on: false, raf: {}, timers: {}, intervals: {} };
  const site = () => {
    const lines = (new Error().stack || '').split('\\n').slice(3);
    for (const line of lines) {
      const m = line.match(/\\/([\\w.-]+\\.js):(\\d+)/);
      if (m && !/heat|perf\\.js/.test(m[1])) return m[1] + ":" + m[2];
    }
    return '?';
  };
  const wrap = (name, bucket) => {
    const real = window[name];
    window[name] = function (fn, ...rest) {
      if (H.on) { const s = site(); H[bucket][s] = (H[bucket][s] || 0) + 1; }
      return real.call(this, fn, ...rest);
    };
  };
  wrap('requestAnimationFrame', 'raf'); wrap('setTimeout', 'timers'); wrap('setInterval', 'intervals');
})();` });

await send('Page.navigate', { url: url.href });
for (let tries = 0; tries < 300; tries++) {
  await sleep(200);
  if (await evaluate('!document.documentElement.classList.contains("is-loading") && !!document.querySelector(".choice")') === true) break;
}
await sleep(800);
if (cpu > 1) await send('Emulation.setCPUThrottlingRate', { rate: cpu });

const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
// What runs forever on the page right now, where, and whether anyone can see it
const census = `(() => {
  const active = document.querySelector('#frame .slide.active');
  const seen = el => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  const label = el => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string'
    ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')).slice(0, 48);
  const forever = [];
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue;
    const t = a.effect?.getComputedTiming?.();
    if (!t || t.iterations !== Infinity) continue;
    const target = a.effect.target;
    const props = [...new Set(a.effect.getKeyframes().flatMap(Object.keys))]
      .filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k));
    const box = target.getBoundingClientRect();
    const cover = Math.max(0, Math.min(innerWidth, box.right) - Math.max(0, box.left)) * Math.max(0, Math.min(innerHeight, box.bottom) - Math.max(0, box.top)) / (innerWidth * innerHeight);
    forever.push({ name: a.animationName || a.id || a.constructor.name, target: label(target) + (a.effect.pseudoElement || ''), cover: +cover.toFixed(2),
      blend: getComputedStyle(target, a.effect.pseudoElement).mixBlendMode, filter: getComputedStyle(target, a.effect.pseudoElement).filter,
      props: props.join(','), visible: seen(target), inActive: !!active?.contains(target),
      paints: props.some(p => !/^(transform|opacity|translate|scale|rotate|offset.*)$/.test(p)) });
  }
  const running = document.getAnimations().filter(a => a.playState === 'running').length;
  const media = [...document.querySelectorAll('video,audio')].filter(m => !m.paused)
    .map(m => label(m) + ' ' + (m.videoWidth ? m.videoWidth + 'x' + m.videoHeight : '') + ' ' + (m.currentSrc || '').split('/').pop());
  const canvases = [...document.querySelectorAll('canvas')].map(c => ({ c: label(c), px: c.width * c.height, seen: seen(c) }))
    .filter(c => c.px > 1).sort((a, b) => b.px - a.px);
  const canvasMB = canvases.reduce((sum, c) => sum + c.px * 4, 0) / 1048576;
  const liveCanvasMB = canvases.filter(c => c.seen).reduce((sum, c) => sum + c.px * 4, 0) / 1048576;
  const blurs = [...(active || document).querySelectorAll('*')].filter(el => {
    const s = getComputedStyle(el);
    return (s.backdropFilter && s.backdropFilter !== 'none') || /blur\\(/.test(s.filter);
  }).filter(seen).map(el => label(el) + ' ' + (getComputedStyle(el).backdropFilter !== 'none' ? 'backdrop:' + getComputedStyle(el).backdropFilter : getComputedStyle(el).filter)).slice(0, 12);
  return { running, forever, media, canvases: canvases.slice(0, 8), canvasMB: +canvasMB.toFixed(1), liveCanvasMB: +liveCanvasMB.toFixed(1),
    blurs, perf: document.documentElement.dataset.perf, nodes: document.getElementsByTagName('*').length };
})()`;

async function trace(ms) {
  traceEvents = [];
  await send('Tracing.start', { transferMode: 'ReportEvents', categories:
    'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,viz,cc,gpu,benchmark,audio,webaudio' });
  await sleep(ms);
  const done = new Promise(resolve => { traceDone = resolve; });
  await send('Tracing.end');
  await done;
  return traceEvents;
}

function digest(events, ms) {
  // Busy time of the threads that composite and draw: the GPU process's main thread, the display compositor and the
  // page's compositor. The top-level tasks on each, so nested ones aren't counted twice.
  const names = new Map(events.filter(e => e.name === 'thread_name').map(e => [`${e.pid}:${e.tid}`, e.args?.name]));
  const busy = {};
  if (process.env.HEAT_THREADS) {
    const t = {};
    for (const e of events) if (e.ph === 'X' && e.dur) { const k = names.get(`${e.pid}:${e.tid}`) + ' ' + e.name; t[k] = (t[k] || 0) + e.dur; }
    console.log(Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${(v / 1000).toFixed(0)}ms ${k}`).join('\n'));
  }
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur || e.name !== 'RunTask') continue;
    const thread = names.get(`${e.pid}:${e.tid}`);
    if (!/^(CrGpuMain|VizCompositorThread|Compositor)$/.test(thread)) continue;
    busy[thread] = (busy[thread] || 0) + e.dur;
  }
  const renderer = new Set(events.filter(e => e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map(e => `${e.pid}:${e.tid}`));
  const rasterThreads = new Set(events.filter(e => e.name === 'thread_name' && /Raster|Compositor/.test(e.args?.name)).map(e => `${e.pid}:${e.tid}`));
  const sum = {}, count = {};
  let mainBusy = 0;
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    const key = `${e.pid}:${e.tid}`;
    if (renderer.has(key)) {
      if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') mainBusy += e.dur;
      sum[e.name] = (sum[e.name] || 0) + e.dur; count[e.name] = (count[e.name] || 0) + 1;
    } else if (rasterThreads.has(key)) {
      sum['raster:' + e.name] = (sum['raster:' + e.name] || 0) + e.dur; count['raster:' + e.name] = (count['raster:' + e.name] || 0) + 1;
    }
  }
  const frames = events.filter(e => e.name === 'PipelineReporter' && (e.ph === 'b' || e.ph === 'X') && !e.args?.chrome_frame_reporter?.frame_dropped
    && e.args?.chrome_frame_reporter?.state !== 'STATE_NO_UPDATE_DESIRED').length;
  const drawn = events.filter(e => e.name === 'DrawFrame' || e.name === 'Graphics.Pipeline.DrawAndSwap').length;
  const paints = count.Paint || 0, paintMs = (sum.Paint || 0) / 1000;
  const raster = Object.entries(sum).filter(([k]) => /^raster:(RasterTask|TaskGraphRunner::RunTask|RasterBufferProvider)/.test(k))
    .reduce((s, [, v]) => s + v, 0) / 1000;
  const per = v => +(v / (ms / 1000)).toFixed(1);
  return {
    gpuPct: +((busy.CrGpuMain || 0) / 1000 / ms * 100).toFixed(1), vizPct: +((busy.VizCompositorThread || 0) / 1000 / ms * 100).toFixed(1),
    ccPct: +((busy.Compositor || 0) / 1000 / ms * 100).toFixed(1),
    frames: per(frames), drawn: per(drawn), mainPct: +(mainBusy / 1000 / ms * 100).toFixed(1),
    paintsPerS: per(paints), paintMsPerS: per(paintMs), rasterMsPerS: per(raster),
    stylePerS: per(count.UpdateLayoutTree || 0), styleMsPerS: per((sum.UpdateLayoutTree || 0) / 1000),
    layoutPerS: per(count.Layout || 0), scriptMsPerS: per(((sum.FunctionCall || 0) + (sum.EvaluateScript || 0)) / 1000),
    audioMsPerS: per(events.filter(e => e.ph === 'X' && /^AudioOutputDevice::FireRenderCallback$/.test(e.name))
      .reduce((s, e) => s + e.dur, 0) / 1000),
    rafPerS: per(count.FireAnimationFrame || 0), timerPerS: per(count.TimerFire || 0),
    decodeMsPerS: per(Object.entries(sum).filter(([k]) => /Decode/i.test(k)).reduce((s, [, v]) => s + v, 0) / 1000),
  };
}

const rows = [];
async function measure(name) {
  await sleep(settle);
  await evaluate('(() => { const H = window.__heat; H.raf = {}; H.timers = {}; H.intervals = {}; H.on = true; })()');
  const before = await metrics();
  const events = await trace(windowMs);
  const after = await metrics();
  const calls = JSON.parse(await evaluate('(() => { const H = window.__heat; H.on = false; return JSON.stringify({ raf: H.raf, timers: H.timers, intervals: H.intervals }); })()'));
  const where = await evaluate(census);
  const layered = null;
  const top = bucket => Object.entries(bucket).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([k, v]) => `${k}×${(v / (windowMs / 1000)).toFixed(0)}/s`);
  const row = { name, ...digest(events, windowMs), ...where, raf: top(calls.raf), timers: top(calls.timers), intervals: top(calls.intervals),
    jsHeapMB: +(after.JSHeapUsedSize / 1048576).toFixed(1), layers: layered,
    styleRecalcs: after.RecalcStyleCount - before.RecalcStyleCount };
  rows.push(row);
  print(row);
}
function print(r) {
  console.log(`\n=== ${r.name} [${r.perf}]  frames ${r.frames}/s (drawn ${r.drawn}/s)  main ${r.mainPct}% gpu ${r.gpuPct}% viz ${r.vizPct}% cc ${r.ccPct}%  style ${r.stylePerS}/s ${r.styleMsPerS}ms/s` +
    `  paint ${r.paintsPerS}/s ${r.paintMsPerS}ms/s  raster ${r.rasterMsPerS}ms/s  script ${r.scriptMsPerS}ms/s  layout ${r.layoutPerS}/s` +
    `  decode ${r.decodeMsPerS}ms/s  audio ${r.audioMsPerS}ms/s  raf ${r.rafPerS}/s timers ${r.timerPerS}/s`);
  const moving = r.forever.filter(f => f.visible).reduce((sum, f) => sum + f.cover, 0);
  console.log(`   looping cover ${moving.toFixed(1)} screens`);
  console.log(`   anims running ${r.running}, forever ${r.forever.length} (seen ${r.forever.filter(f => f.visible).length}, unseen ${r.forever.filter(f => !f.visible).length}, painting ${r.forever.filter(f => f.paints).length})` +
    `  canvas ${r.canvasMB}MB (seen ${r.liveCanvasMB}MB)  heap ${r.jsHeapMB}MB  nodes ${r.nodes}`);
  if (r.media.length) console.log('   media:', r.media.join(' | '));
  if (r.raf.length) console.log('   raf:', r.raf.join('  '));
  if (r.timers.length) console.log('   timers:', r.timers.join('  '));
  if (r.intervals.length) console.log('   intervals:', r.intervals.join('  '));
  const groups = {};
  for (const f of r.forever) {
    const key = `${f.visible ? 'SEEN  ' : 'unseen'} ${f.paints ? 'PAINT' : 'comp '} ${String(Math.round(f.cover * 100)).padStart(3)}% ${f.name} [${f.props}] ${f.target}${f.blend !== 'normal' ? ' blend:' + f.blend : ''}${f.filter !== 'none' ? ' filter:' + f.filter.slice(0, 40) : ''}`;
    groups[key] = (groups[key] || 0) + 1;
  }
  for (const [k, v] of Object.entries(groups).sort()) console.log(`   ${v > 1 ? v + '× ' : ''}${k}`);
  if (r.blurs.length) console.log('   blurs:', r.blurs.join(' | '));
}

const chapterOf = `(slide => (slide?.className.match(/\\bs-[a-z0-9-]+/) || [slide ? 'intro' : 'none'])[0])`;
const current = () => evaluate(`${chapterOf}(document.querySelector('#frame .slide.active'))`);
async function open(chapter) {
  for (let tries = 0; tries < 40 && await current() === 'intro'; tries++) {
    await evaluate(`(skip => { if (skip && !skip.hidden) skip.click(); })(document.getElementById('intro-skip'))`);
    await sleep(300);
  }
  for (let tries = 0; tries < 4 && await current() !== chapter; tries++) {
    await evaluate(`document.querySelectorAll('#progress .seg')[[...document.querySelectorAll('#frame .slide')].findIndex(s => s.classList.contains(${JSON.stringify(chapter)}))]?.click()`);
    await sleep(350);
  }
  return await current() === chapter;
}
const wanted = name => !only.length || only.includes(name);

if (wanted('cover')) await measure('cover');
await evaluate(`document.querySelector('.choice').click()`);
if (flag('mute')) { await sleep(300); await evaluate(`document.getElementById('mute').click()`); }
if (wanted('opening')) { await measure('opening'); }
else await sleep(800);
const chapters = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('#frame .slide')].filter(s => !s.hidden && getComputedStyle(s).display !== 'none').map(${chapterOf}).filter(n => n !== 'intro'))`));
for (const chapter of chapters) {
  if (!wanted(chapter)) continue;
  if (!await open(chapter)) { console.log(`\n=== ${chapter}: did not open`); continue; }
  await measure(chapter);
}
for (const problem of problems) console.log('exception:', problem);
if (out) writeFileSync(out, JSON.stringify(rows, null, 2));
socket.close();
await closeChrome();
