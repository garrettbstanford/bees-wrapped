// Plays the college-football recap chapter by chapter in headless Chrome, as a phone with a slowed-down processor,
// and prints each chapter's frame rate, late frames and how busy the main thread was. Needs the dev server running.
//   node tools/profile-story.mjs [--url=http://localhost:3000/college-football/] [--cpu=6] [--perf=high|mid|low|auto]
//                                [--dwell=6000] [--only=cover,opening,s-games,s-numbers]
// --perf holds the recap at one drawing level (college-football/perf.js); "auto" lets it choose and step down as it
// would on a real phone. Chrome is found on macOS; elsewhere set CHROME_BIN to a Chrome or Chromium binary.
// Headless Chrome composites in software, so the numbers compare one build with another rather than predict a phone.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { headlessChrome } from './headless-chrome.mjs';

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const base = option('url', 'http://localhost:3000/college-football/');
const cpu = Number(option('cpu', 6)), dwell = Number(option('dwell', 6000)), perf = option('perf', 'high');
const only = option('only', '')?.split(',').filter(Boolean);
const bin = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!bin) { console.error('Set CHROME_BIN to a Chrome or Chromium binary.'); process.exit(1); }
const url = new URL(base);
if (perf !== 'auto') url.searchParams.set('perf', perf);

const profile = mkdtempSync(join(tmpdir(), 'story-profile-'));
const chrome = spawn(bin, ['--headless=new', `--user-data-dir=${profile}`, '--mute-audio', '--remote-debugging-port=9333',
  '--window-size=412,915', '--autoplay-policy=no-user-gesture-required', '--no-first-run', ...(process.env.CHROME_BIN ? ['--no-sandbox'] : []),
  'about:blank'], { stdio: 'ignore' });
const closeChrome = headlessChrome(chrome, profile, 9333);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let targets;
for (let tries = 0; !targets && tries < 40; tries++) {
  await sleep(250);
  targets = await fetch('http://127.0.0.1:9333/json').then(response => response.json()).catch(() => null);
}
const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let id = 0;
const pending = new Map(), problems = new Set();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') problems.add(message.params.exceptionDetails.exception?.description?.slice(0, 300));
  if (pending.has(message.id)) { pending.get(message.id)(message.result); pending.delete(message.id); }
};
const send = (method, params = {}) => new Promise(resolve => { pending.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Performance.enable');
await send('Network.setBlockedURLs', { urls: ['*__reload*'] });
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A136U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36' });
// Frame times and long tasks, filed under whatever the script is measuring. The recap offers "Skip intro" once its
// opening film has been watched, which lets the script move straight to a chapter.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const read = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) { return String(key).startsWith('wrapped:intro-watched:') ? '1' : read.call(this, key); };
  window.__frames = {}; window.__measuring = '';
  let previous = 0;
  const bucket = () => (window.__frames[window.__measuring] ??= { frames: 0, ms: 0, late: 0, stalls: 0, worst: 0, long: 0 });
  const tick = time => {
    if (previous && window.__measuring) {
      const delta = time - previous, b = bucket();
      b.frames++; b.ms += delta; if (delta > 34) b.late++; if (delta > 100) b.stalls++; if (delta > b.worst) b.worst = Math.round(delta);
    }
    previous = time; requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new PerformanceObserver(list => { if (window.__measuring) bucket().long += list.getEntries().length; }).observe({ type: 'longtask' });` });
await send('Page.navigate', { url: url.href });
for (let tries = 0; tries < 300; tries++) {
  await sleep(200);
  if (await evaluate('!document.documentElement.classList.contains("is-loading") && !!document.querySelector(".choice")') === true) break;
}
await sleep(1200);
await send('Emulation.setCPUThrottlingRate', { rate: cpu });

const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).metrics.map(metric => [metric.name, metric.value]));
const rows = [];
async function measure(name, ms, during) {
  await evaluate(`window.__measuring = ${JSON.stringify(name)}`);
  const from = Date.now(), before = await metrics();
  const note = await during?.();
  await sleep(Math.max(0, ms - (Date.now() - from)));
  const after = await metrics(), seconds = (Date.now() - from) / 1000;
  const frames = JSON.parse(await evaluate(`window.__measuring = ''; JSON.stringify(window.__frames[${JSON.stringify(name)}] || {})`));
  const share = key => Math.round((after[key] - before[key]) / seconds * 100);
  rows.push({ name, ...frames, fps: frames.frames ? frames.frames / frames.ms * 1000 : 0, note,
    task: share('TaskDuration'), script: share('ScriptDuration'), style: share('RecalcStyleDuration'), layout: share('LayoutDuration') });
}
const chapterOf = `(slide => (slide?.className.match(/\\bs-[a-z0-9-]+/) || [slide ? 'intro' : 'none'])[0])`;
const current = () => evaluate(`${chapterOf}(document.querySelector('.slide.active'))`);
async function open(chapter) {
  for (let tries = 0; tries < 40 && await current() === 'intro'; tries++) {
    await evaluate(`(skip => { if (skip && !skip.hidden) skip.click(); })(document.getElementById('intro-skip'))`);
    await sleep(300);
  }
  for (let tries = 0; tries < 4 && await current() !== chapter; tries++) {
    await evaluate(`document.querySelectorAll('#progress .seg')[[...document.querySelectorAll('#frame .slide')].findIndex(slide => slide.classList.contains(${JSON.stringify(chapter)}))]?.click()`);
    await sleep(350);
  }
  return await current() === chapter ? '' : 'did not open';
}
const wanted = name => !only.length || only.includes(name);

if (wanted('cover')) await measure('cover', Math.min(dwell, 4000));
await evaluate(`document.querySelector('.choice').click()`);
if (wanted('opening')) await measure('opening', 12000); else await sleep(800);
const chapters = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('#frame .slide')].filter(slide => !slide.hidden && getComputedStyle(slide).display !== 'none').map(${chapterOf}).filter(name => name !== 'intro'))`));
for (const chapter of chapters) if (wanted(chapter)) await measure(chapter, dwell, () => open(chapter));

const level = await evaluate('document.documentElement.dataset.perf || ""');
console.log(`${url.href}\nprocessor slowed ${cpu}x, drawing level ${perf}${level && level !== perf ? ` (ended at ${level})` : ''}; main thread columns are % of the time measured`);
console.log('chapter'.padEnd(16), 'fps  >34ms >100ms   worst  long tasks  main thread  script  style  layout');
for (const row of rows) {
  const cell = (value, width) => String(value ?? '-').padStart(width);
  console.log(row.name.padEnd(16), cell(row.fps.toFixed(0), 3), cell(row.late, 6), cell(row.stalls, 6), cell(row.worst, 5) + 'ms', cell(row.long, 11),
    cell(row.task + '%', 12), cell(row.script + '%', 7), cell(row.style + '%', 6), cell(row.layout + '%', 7), row.note ? ' ' + row.note : '');
}
for (const problem of problems) console.log('exception:', problem);
socket.close();
await closeChrome();
