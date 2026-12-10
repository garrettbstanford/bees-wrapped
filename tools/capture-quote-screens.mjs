// Photographs each screen of the Southern Utah demo recap for the quote page's screen wheel
// (public/college-football/art/screens/*.webp). Needs the dev server running and Google Chrome.
//   node tools/capture-quote-screens.mjs [--url=http://localhost:3000/college-football/] [--only=kickoff,team-merchandise]
//                                        [--out=<folder>]
// The intro is captured as the film comes back after "The memories". Every other screen is captured a set time after
// it opens, or after its button is tapped, so check the new images before committing them.
// Chrome is found on macOS; elsewhere set CHROME_BIN to a Chrome or Chromium binary.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { headlessChrome } from './headless-chrome.mjs';
import { fileURLToPath } from 'node:url';

// [image name, recap chapter, ms after the screen opens (or after the tap), button to tap once it is ready]
const shots = [
  ['intro-video', 'intro', 600],
  ['kickoff', 's-kickoff', 1800],
  ['games-attended', 's-games', 7000],
  ['gameday-photos', 's-photos', 1800],
  ['scoreboard', 's-numbers', 7000],
  ['trading-card-pack', 's-pack', 1800],
  ['personalized-jersey', 's-jersey', 7000],
  ['gameday-loadout', 's-loadout', 8300, '.loadout-intro-continue'],
  ['featured-win', 's-moment', 1800],
  ['game-day-heroes', 's-heroes', 2800, '.heroes-reveal'],
  ['fan-type', 's-fan', 7000],
  ['post-of-the-season', 's-social', 5000],
  ['coach-message', 's-coach', 4000],
  ['member-thank-you', 's-thanks', 6500],
  ['member-clubhouse', 's-locker', 1800],
  ['next-season', 's-next', 1800],
  ['team-merchandise', 's-merch', 7000],
];
const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const only = option('only', '').split(',').filter(Boolean);
const wanted = shots.filter(([name]) => !only.length || only.includes(name));
const output = option('out', fileURLToPath(new URL('../public/college-football/art/screens/', import.meta.url)));
// The donor demo shows the member screens; Gameday Photos and Game Day Heroes are switched on for the photos.
const url = new URL('?perf=high#demo=donor', option('url', 'http://localhost:3000/college-football/'));
const bin = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!bin) { console.error('Set CHROME_BIN to a Chrome or Chromium binary.'); process.exit(1); }

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = mkdtempSync(join(tmpdir(), 'quote-screens-'));
const chrome = spawn(bin, ['--headless=new', `--user-data-dir=${profile}`, '--mute-audio', '--remote-debugging-port=9335',
  '--window-size=390,844', '--autoplay-policy=no-user-gesture-required', '--no-first-run', ...(process.env.CHROME_BIN ? ['--no-sandbox'] : []),
  'about:blank'], { stdio: 'ignore' });
const closeChrome = headlessChrome(chrome, profile, 9335);
let targets;
for (let tries = 0; !targets && tries < 40; tries++) {
  await sleep(250);
  targets = await fetch('http://127.0.0.1:9335/json').then(response => response.json()).catch(() => null);
}
const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let id = 0;
const pending = new Map();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (pending.has(message.id)) { pending.get(message.id)(message.result); pending.delete(message.id); }
};
const send = (method, params = {}) => new Promise(resolve => { pending.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value;
const chapterOf = `(slide => (slide?.className.match(/\\bs-[a-z0-9-]+/) || [slide ? 'intro' : 'none'])[0])`;
const current = () => evaluate(`${chapterOf}(document.querySelector('.slide.active'))`);
async function waitFor(expression, timeout = 20000) {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(50)) if (await evaluate(expression) === true) return true;
  return false;
}

async function load({ skipIntro }) {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    ${skipIntro ? `const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) { return String(key).startsWith('wrapped:intro-watched:') ? '1' : read.call(this, key); };` : ''}
    let season;
    Object.defineProperty(window, 'footballSeason', { configurable: true, get: () => season,
      set: value => { value.chapters = { ...value.chapters, gamedayHeroes: true, eventPhotos: true }; season = value; } });` });
  await send('Page.navigate', { url: url.href });
  await sleep(1000);
  for (let tries = 0; tries < 300; tries++) {
    await sleep(200);
    if (await evaluate('!document.documentElement.classList.contains("is-loading") && !!document.querySelector(".choice")') === true) break;
  }
  await sleep(1500);
  await evaluate(`document.querySelector('.choice').click()`);
}

async function capture(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 72 });
  writeFileSync(join(output, `${name}.webp`), Buffer.from(data, 'base64'));
  console.log(`${name}.webp`);
}

await send('Page.enable');
await send('Runtime.enable');
// 560 image pixels across a 390-point phone screen: sharp at the wheel's size on a 3x phone.
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 560 / 390, mobile: true,
  screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

const intro = wanted.find(([, chapter]) => chapter === 'intro');
if (intro) {
  await load({ skipIntro: false });
  const memories = `!!document.querySelector('.opening-card-story.is-showing')`;
  if (await waitFor(memories, 30000) && await waitFor(`!${memories}`)) {
    await sleep(intro[2]);
    await capture(intro[0]);
  } else console.error(`${intro[0]}: the opening film did not reach "The memories"`);
}
const chapters = wanted.filter(([, chapter]) => chapter !== 'intro');
if (chapters.length) {
  await load({ skipIntro: true });
  await sleep(1200);
  for (let tries = 0; tries < 40 && await current() === 'intro'; tries++) {
    await evaluate(`(skip => { if (skip && !skip.hidden) skip.click(); })(document.getElementById('intro-skip'))`);
    await sleep(300);
  }
  for (const [name, chapter, delay, tap] of chapters) {
    for (let tries = 0; tries < 6 && await current() !== chapter; tries++) {
      await evaluate(`document.querySelectorAll('#progress .seg')[[...document.querySelectorAll('#frame .slide')]
        .findIndex(slide => slide.classList.contains(${JSON.stringify(chapter)}))]?.click()`);
      await sleep(400);
    }
    if (await current() !== chapter) { console.error(`${name}: ${chapter} did not open`); continue; }
    if (tap) {
      const button = `document.querySelector('.${chapter} ${tap}')`;
      const ready = `(button => !!button && !button.hidden && !button.disabled && !!button.offsetParent
        && getComputedStyle(button).visibility !== 'hidden')(${button})`;
      if (!await waitFor(ready)) { console.error(`${name}: ${tap} never became ready`); continue; }
      await sleep(500);
      await evaluate(`${button}.click()`);
    }
    await sleep(delay);
    if (await current() !== chapter) { console.error(`${name}: ${chapter} ended before ${delay} ms`); continue; }
    await capture(name);
  }
}
socket.close();
await closeChrome();
