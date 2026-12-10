// Walks the college-football recap chapter by chapter in headless Chrome, as a phone (430 × 932, three pixels to the
// point), and after each chapter clears away what nothing holds any more and lists what is still kept: drawing
// surfaces (canvases, WebGL), bitmaps, video players with a source, decoded sound, and decoded pictures, each under
// the chapter it sits in or the file that made it. Needs the dev server running (npm run dev -- --no-reload).
//   node tools/memory-ledger.mjs [--url=http://localhost:3000/college-football/] [--dwell=5000] [--perf=high]
//                                [--revisit] [--budget=40] [--json=out.json] [--detail]
// Phones reload a page that outgrows the memory its tab is given, so what matters is that a chapter gives back what it
// took once the viewer has moved on. "Fixed" memory is what the browser can't drop by itself: surfaces, bitmaps,
// players and sound. Pictures it can decode again, and Safari drops them from memory when it runs short.
// The run fails when the fixed memory held by chapters other than the one showing passes --budget MB (sound, held
// for the whole visit, is listed apart). --revisit walks the story a second time, so a chapter that takes more on
// each visit shows. Headless Chrome isn't a phone: the numbers compare one build with another.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = name => process.argv.includes(`--${name}`);
const base = option('url', 'http://localhost:3000/college-football/');
const dwell = Number(option('dwell', 5000)), perf = option('perf', 'high'), budget = Number(option('budget', 40));
const jsonFile = option('json', '');
const bin = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!bin) { console.error('Set CHROME_BIN to a Chrome or Chromium binary.'); process.exit(1); }
const url = new URL(base);
if (perf !== 'auto') url.searchParams.set('perf', perf);
if (!await fetch(url).then(response => response.ok, () => false)) {
  console.error(`Nothing answered at ${url.origin}. Start the dev server first: npm run dev -- --no-reload`);
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), 'memory-ledger-'));
const port = 9344;
const chrome = spawn(bin, ['--headless=new', `--user-data-dir=${profile}`, '--mute-audio', `--remote-debugging-port=${port}`,
  '--window-size=430,932', '--autoplay-policy=no-user-gesture-required', '--no-first-run',
  ...(process.env.CHROME_BIN ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let targets;
for (let tries = 0; !targets && tries < 40; tries++) {
  await sleep(250);
  targets = await fetch(`http://127.0.0.1:${port}/json`).then(response => response.json()).catch(() => null);
}
const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let id = 0;
const pending = new Map(), problems = new Set();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') problems.add(message.params.exceptionDetails.exception?.description?.slice(0, 300));
  if (pending.has(message.id)) { pending.get(message.id)(message.result ?? message.error); pending.delete(message.id); }
};
const send = (method, params = {}) => new Promise(resolve => { pending.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.value;

await send('Page.enable'); await send('Runtime.enable'); await send('HeapProfiler.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 3, mobile: true });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A136U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36' });

// Runs in the recap and in the finale page inside it, before their own scripts. Everything that can hold pixels or
// samples is noted when it is made, with the file and line that made it, and looked at again when asked.
const instrument = `(() => {
  const read = Storage.prototype.getItem;
  Storage.prototype.getItem = function (key) { return String(key).startsWith('wrapped:intro-watched:') ? '1' : read.call(this, key); };
  const made = { canvases: [], images: [], bitmaps: [], audio: [] }, noted = new WeakSet();
  const keep = (list, thing, site) => { if (!thing || noted.has(thing)) return thing; noted.add(thing); thing.__site = site; list.push(new WeakRef(thing)); return thing; };
  const site = () => {
    for (const line of (new Error().stack || '').split('\\n').slice(2)) {
      const match = line.match(/\\/([\\w.-]+\\.(?:js|mjs|html))(?:\\?[^:]*)?:(\\d+)/);
      if (match) return match[1] + ':' + match[2];
    }
    return 'page';
  };
  const createElement = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, ...rest) {
    const element = createElement.call(this, tag, ...rest), name = String(tag).toLowerCase();
    if (name === 'canvas') keep(made.canvases, element, site());
    if (name === 'img') keep(made.images, element, site());
    return element;
  };
  const NativeImage = window.Image;
  function Image(width, height) { return keep(made.images, new NativeImage(width, height), site()); }
  Image.prototype = NativeImage.prototype;
  window.Image = Image;
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (context && !this.__context) { this.__context = type; this.__contextSite = site(); }
    return context;
  };
  const createImageBitmap = window.createImageBitmap;
  window.createImageBitmap = function (...args) {
    const where = site();
    return createImageBitmap.apply(this, args).then(bitmap => keep(made.bitmaps, bitmap, where));
  };
  const Audio = window.BaseAudioContext || window.AudioContext;
  if (Audio) {
    const decode = Audio.prototype.decodeAudioData;
    Audio.prototype.decodeAudioData = function (...args) {
      const where = site(), note = buffer => keep(made.audio, buffer, where);
      if (typeof args[1] === 'function') { const done = args[1]; args[1] = buffer => done(note(buffer)); }
      const result = decode.apply(this, args);
      result?.then?.(note, () => {});
      return result;
    };
  }
  const chapterOf = element => {
    if (!element?.isConnected) return null;
    const slide = element.closest('.slide');
    if (!slide) return 'page';
    return (slide.className.match(/\\bs-[a-z0-9-]+/) || [slide.classList.contains('intro-film') ? 'intro' : 'slide'])[0];
  };
  const alive = list => list.map(ref => ref.deref()).filter(Boolean);
  window.__memoryLedger = () => {
    const rows = [];
    const add = (kind, fixed, element, site, width, height, bytes, name = '') => {
      if (bytes > 0) rows.push({ kind, fixed, where: chapterOf(element), site, width, height, bytes, name });
    };
    for (const canvas of new Set([...document.querySelectorAll('canvas'), ...alive(made.canvases)])) {
      if (!canvas.__context) continue;   // no context: no pixels yet
      const webgl = /webgl/.test(canvas.__context);
      add(webgl ? 'webgl' : 'canvas', true, canvas, canvas.__contextSite, canvas.width, canvas.height,
        canvas.width * canvas.height * 4 * (webgl ? 2 : 1), String(canvas.className || ''));
    }
    for (const bitmap of alive(made.bitmaps)) add('bitmap', true, null, bitmap.__site, bitmap.width, bitmap.height, bitmap.width * bitmap.height * 4);
    for (const video of document.querySelectorAll('video')) {
      if (!video.getAttribute('src') || video.readyState < 2) continue;
      // A player with a frame up holds a few decoded frames.
      add('video', true, video, 'page', video.videoWidth, video.videoHeight, video.videoWidth * video.videoHeight * 4 * 3,
        (video.currentSrc || '').split('/').pop().split('?')[0]);
    }
    for (const buffer of alive(made.audio)) {
      add('sound', true, null, buffer.__site, buffer.numberOfChannels, buffer.length, buffer.numberOfChannels * buffer.length * 4,
        buffer.duration.toFixed(1) + ' s');
    }
    // A picture is decoded once however many elements show it.
    const pictures = new Map();
    for (const image of new Set([...document.images, ...alive(made.images)])) {
      const src = image.currentSrc || image.src;
      if (!image.complete || !image.naturalWidth || !src) continue;
      const known = pictures.get(src);
      if (!known || (!known.isConnected && image.isConnected)) pictures.set(src, image);
    }
    for (const [src, image] of pictures) {
      add('picture', false, image, image.__site || 'page', image.naturalWidth, image.naturalHeight,
        image.naturalWidth * image.naturalHeight * 4, src.startsWith('data:') ? 'inline picture' : src.split('/').pop().split('?')[0]);
    }
    return { active: chapterOf(document.querySelector('.slide.active')), rows };
  };
})();`;
await send('Page.addScriptToEvaluateOnNewDocument', { source: instrument });
await send('Page.navigate', { url: url.href });
for (let tries = 0; tries < 300; tries++) {
  await sleep(200);
  if (await evaluate('!document.documentElement.classList.contains("is-loading") && !!document.querySelector(".choice")') === true) break;
}
await sleep(1200);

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
  return await current() === chapter;
}

const MB = bytes => (bytes / 1048576).toFixed(1);
const samples = [];
let over = 0;
async function sample(name) {
  await send('HeapProfiler.collectGarbage');
  await sleep(300);
  await send('HeapProfiler.collectGarbage');
  const ledger = await evaluate('window.__memoryLedger()');
  // The finale is a page of its own inside the recap: what it holds counts as its chapter's.
  const finale = await evaluate(`(() => { try { return document.querySelector('iframe')?.contentWindow?.__memoryLedger?.() ?? null; } catch { return null; } })()`);
  if (finale) {
    const host = await evaluate(`${chapterOf}(document.querySelector('iframe')?.closest('.slide'))`);
    for (const row of finale.rows) ledger.rows.push({ ...row, where: host, site: 'finale ' + row.site });
  }
  // Kept by a script rather than shown ("loose"), a surface counts as left behind wherever the story is: a chapter's
  // own working copies are expected while it shows, and are within the budget.
  const rows = ledger.rows.map(row => ({ ...row, where: row.where ?? 'loose' }));
  const sum = test => rows.filter(test).reduce((total, row) => total + row.bytes, 0);
  const elsewhere = row => row.where !== ledger.active && row.where !== 'page';
  const leftBehind = sum(row => row.fixed && row.kind !== 'sound' && elsewhere(row));
  const record = {
    name, active: ledger.active,
    fixed: sum(row => row.fixed && row.kind !== 'sound'), sound: sum(row => row.kind === 'sound'),
    pictures: sum(row => row.kind === 'picture'), leftBehind, rows,
  };
  samples.push(record);
  if (leftBehind > budget * 1048576) over++;
  console.log(`${name.padEnd(18)} ${MB(record.fixed).padStart(7)} ${MB(leftBehind).padStart(12)}${leftBehind > budget * 1048576 ? '!' : ' '}` +
    ` ${MB(record.sound).padStart(6)} ${MB(record.pictures).padStart(9)}`);
  if (flag('detail')) {
    for (const row of rows.filter(row => row.fixed && row.kind !== 'sound' && elsewhere(row)).sort((a, b) => b.bytes - a.bytes).slice(0, 8)) {
      console.log(`${''.padEnd(20)}${MB(row.bytes).padStart(6)} ${row.kind.padEnd(7)} ${String(row.where ?? 'loose').padEnd(12)} ` +
        `${(row.width + '×' + row.height).padEnd(11)} ${row.site} ${row.name}`);
    }
  }
}

console.log(`${url.href}\nMB after each chapter, cleared of what nothing holds. Budget for fixed memory left behind: ${budget} MB`);
console.log('chapter'.padEnd(18), 'fixed'.padStart(7), 'left behind'.padStart(12), 'sound'.padStart(7), 'pictures'.padStart(9));
await sample('cover');
await evaluate(`document.querySelector('.choice').click()`);
await sleep(12000);
await sample('opening');
const chapters = JSON.parse(await evaluate(`JSON.stringify([...document.querySelectorAll('#frame .slide')]
  .filter(slide => !slide.hidden && getComputedStyle(slide).display !== 'none').map(${chapterOf}).filter(name => name !== 'intro'))`));
for (const pass of flag('revisit') ? [1, 2] : [1]) {
  for (const chapter of chapters) {
    const opened = await open(chapter);
    await sleep(dwell);
    await sample((pass > 1 ? 'again ' : '') + chapter + (opened ? '' : ' (not opened)'));
  }
}
if (jsonFile) writeFileSync(jsonFile, JSON.stringify(samples, null, 1));
for (const problem of problems) console.log('exception:', problem);
socket.close();
chrome.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
if (over) {
  console.log(`\n${over} chapter${over === 1 ? '' : 's'} left more than ${budget} MB of fixed memory behind (marked !). Run with --detail to see what.`);
  process.exitCode = 1;
}
