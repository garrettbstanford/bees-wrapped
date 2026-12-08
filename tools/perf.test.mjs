// The recap's drawing levels (public/college-football/perf.js): the level a device starts at, the frame gate
// chapters pace their canvases with, and the governor that steps down when frames keep arriving late.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/college-football/perf.js', import.meta.url), 'utf8');
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 13; SM-A136U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const ANDROID_FIREFOX = 'Mozilla/5.0 (Android 13; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// A page just big enough for perf.js: a clock the test advances, and frames it hands out one at a time.
function boot({ ua = ANDROID_CHROME, memory, cores = 8, saveData, search = '', stored, ratio = 3, probeMs = 0, host } = {}) {
  let now = 1000, timerId = 0;
  const timers = new Map(), frames = [], windowListeners = {}, frameListeners = {}, changes = [];
  const storage = new Map(stored ? [['wrapped:perf', stored]] : []);
  const classes = new Set();
  const root = { dataset: {}, classList: { contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name) } };
  const on = (table, type, listener) => (table[type] ??= []).push(listener);
  const document = {
    documentElement: root, hidden: false,
    getElementById: id => id === 'frame' ? { addEventListener: (type, listener) => on(frameListeners, type, listener) } : null,
    addEventListener() {},
    createElement: () => ({ style: {} }),
    body: { append() {} },
  };
  const window = {
    document, devicePixelRatio: ratio,
    navigator: { userAgent: ua, deviceMemory: memory, hardwareConcurrency: cores, connection: saveData ? { saveData: true } : undefined },
    location: { search },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)) },
    // Each reading moves the clock by probeMs, which is how long the processor check then appears to take.
    performance: { now: () => (now += probeMs) },
    requestAnimationFrame: callback => frames.push(callback),
    setTimeout: (callback, delay = 0) => { timers.set(++timerId, { at: now + delay, callback }); return timerId; },
    addEventListener: (type, listener) => on(windowListeners, type, listener),
    dispatchEvent: event => { for (const listener of windowListeners[event.type] || []) listener(event); },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    MutationObserver: class { observe() {} disconnect() {} },
    URLSearchParams, Float32Array, Math, Set, Promise,
  };
  window.window = window;
  window.parent = host ? { storyPerf: host } : window;
  vm.runInNewContext(source, window);
  const perf = window.storyPerf;
  if (!host) perf.onChange(detail => changes.push(detail));
  function runTimers() {
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.callback(); }
  }
  // Advance the clock by ms and show one frame.
  function frame(ms) {
    now += ms;
    runTimers();
    for (const callback of frames.splice(0)) callback(now);
  }
  return {
    perf, root, changes, storage, window,
    ready() { for (const listener of windowListeners.DOMContentLoaded || []) listener(); },
    enter() { for (const listener of frameListeners.slideenter || []) listener({}); },
    frame,
    play(ms, count) { for (let i = 0; i < count; i++) frame(typeof ms === 'function' ? ms(i) : ms); },
  };
}

test('a device starts at the level its hints suggest', () => {
  assert.equal(boot({ memory: 8 }).perf.tier, 'high');
  assert.equal(boot({ memory: 4 }).perf.tier, 'mid');
  assert.equal(boot({ memory: 2 }).perf.tier, 'low');
  assert.equal(boot({ memory: 8, cores: 4 }).perf.tier, 'mid');
  assert.equal(boot({ memory: 8, saveData: true }).perf.tier, 'low');
  assert.equal(boot({ ua: ANDROID_FIREFOX }).perf.tier, 'mid', 'Firefox for Android reports no memory');
  assert.equal(boot({ ua: IPHONE, cores: 4 }).perf.tier, 'high', 'iPhones are judged by their frames, not their hints');
  assert.equal(boot({ ua: 'Mozilla/5.0 (Macintosh)', cores: 2 }).perf.tier, 'high');
  assert.equal(boot({ memory: 8 }).root.dataset.perf, 'high');
});

test('?perf holds one level, and a session keeps the level it stepped down to', () => {
  const forced = boot({ memory: 8, search: '?perf=low' });
  assert.equal(forced.perf.tier, 'low');
  const held = boot({ memory: 2, search: '?s=games&perf=high' });
  assert.equal(held.perf.tier, 'high');
  assert.equal(held.perf.lower('frames'), false);
  assert.equal(held.perf.tier, 'high');
  assert.equal(boot({ memory: 8, search: '?perf=ultra' }).perf.tier, 'high', 'an unknown value is ignored');
  assert.equal(boot({ memory: 8, stored: 'mid' }).perf.tier, 'mid');
  const page = boot({ memory: 8 });
  page.perf.lower('frames');
  assert.equal(page.storage.get('wrapped:perf'), 'mid');
});

test('the level only steps down, and says so', () => {
  const page = boot({ memory: 8 });
  const events = [];
  page.window.addEventListener('storyperf', event => events.push(event.detail));
  assert.equal(page.perf.lower('frames'), true);
  assert.equal(page.root.dataset.perf, 'mid');
  assert.equal(page.perf.lower('frames', 2), false, 'never back up');
  assert.equal(page.perf.lower('frames'), true);
  assert.equal(page.perf.lower('frames'), false, 'nothing below low');
  assert.deepEqual(page.changes.map(change => [change.previous, change.tier]), [['high', 'mid'], ['mid', 'low']]);
  assert.deepEqual(events.map(detail => detail.tier), ['mid', 'low']);
  assert.equal(page.perf.low, true);
});

test('canvas sharpness, counts and choices follow the level', () => {
  const page = boot({ memory: 8, ratio: 3 });
  assert.deepEqual([page.perf.ratio(), page.perf.ratio(1.5), page.perf.count(40), page.perf.pick('a', 'b', 'c')], [2, 1.5, 40, 'a']);
  page.perf.lower('frames');
  assert.deepEqual([page.perf.ratio(), page.perf.ratio(1.25), page.perf.count(40), page.perf.pick('a', 'b', 'c')], [1.5, 1.25, 28, 'b']);
  page.perf.lower('frames');
  assert.deepEqual([page.perf.ratio(), page.perf.count(40), page.perf.pick('a', 'b', 'c'), page.perf.pick('a')], [1, 18, 'c', 'a']);
  assert.equal(boot({ memory: 8, ratio: 1 }).perf.ratio(), 1, 'never sharper than the screen');
});

test('the frame gate holds a loop to its rate on any screen', () => {
  const drawn = (page, rate, hz, seconds = 1) => {
    const due = page.perf.pacer(rate);
    let count = 0;
    for (let i = 0; i < hz * seconds; i++) if (due(5000 + i * 1000 / hz)) count++;
    return count;
  };
  const high = boot({ memory: 8 });
  assert.equal(drawn(high, 'action', 60), 60);
  assert.equal(drawn(high, 'action', 120), 60, 'a 120 Hz screen draws canvases 60 times a second');
  assert.equal(drawn(high, 'ambient', 60), 60);
  assert.equal(drawn(high, 'action', 30), 30, 'a slower screen is never held back further');
  assert.equal(drawn(high, 24, 60), 20, 'a rate that does not divide the screen rounds down to one that does');
  const mid = boot({ memory: 4 });
  assert.equal(drawn(mid, 'action', 60), 60);
  assert.equal(drawn(mid, 'ambient', 60), 30);
  assert.equal(drawn(mid, 'ambient', 90), 30);
  const low = boot({ memory: 2 });
  assert.equal(drawn(low, 'action', 60), 30);
  assert.equal(drawn(low, 'action', 120), 30);
  assert.equal(drawn(low, () => 60, 60), 60, 'a chapter can ask for its own rate');
  // The gate reads the level as it runs, so a loop slows down the moment the level drops.
  const page = boot({ memory: 8 });
  const due = page.perf.pacer('action');
  let count = 0;
  for (let i = 0; i < 60; i++) { if (i === 30) { page.perf.lower('frames'); page.perf.lower('frames'); } if (due(9000 + i * 1000 / 60)) count++; }
  assert.equal(count, 45);
});

test('smooth frames leave the level alone', () => {
  const page = boot({ memory: 8 });
  page.ready();
  page.play(1000 / 60, 400);
  page.enter();
  page.play(i => i % 97 === 5 ? 180 : 1000 / 60, 400);   // an occasional hitch as a picture decodes
  assert.equal(page.perf.tier, 'high');
  assert.equal(page.changes.length, 0);
});

test('frames that keep arriving late step the level down, a chapter at a time', () => {
  const page = boot({ memory: 8 });
  page.ready();
  page.play(i => i % 3 ? 33.4 : 50, 150);   // about 26 frames a second, unevenly
  assert.equal(page.perf.tier, 'mid');
  assert.equal(page.changes[0].reason, 'frames');
  page.play(i => i % 3 ? 33.4 : 50, 300);
  assert.equal(page.perf.tier, 'low');
  page.play(100, 100);
  assert.equal(page.perf.tier, 'low');
});

test('a stall steps down at once, but coming back to the tab does not', () => {
  const stalled = boot({ memory: 8 });
  stalled.ready();
  stalled.play(90, 40);
  assert.notEqual(stalled.perf.tier, 'high');
  const back = boot({ memory: 8 });
  back.ready();
  back.play(1000 / 60, 20);
  back.frame(45000);   // the tab was in the background
  back.play(1000 / 60, 200);
  assert.equal(back.perf.tier, 'high');
});

test('a screen that shows a steady 30 frames a second to save power only trims to mid', () => {
  const iphone = boot({ ua: IPHONE, cores: 4 });
  iphone.ready();
  iphone.play(33.3, 300);
  iphone.enter();
  iphone.play(33.3, 300);
  assert.equal(iphone.perf.tier, 'mid');
  assert.equal(iphone.changes[0].reason, 'slow-display');
  iphone.enter();
  iphone.play(i => i % 2 ? 66 : 80, 200);   // and still steps down if it can't keep even that pace
  assert.equal(iphone.perf.tier, 'low');
  // Android has no such mode: a steady 30 there is a phone that can't keep up.
  const android = boot({ memory: 8 });
  android.ready();
  android.play(33.3, 300);
  android.enter();
  android.play(33.3, 300);
  assert.equal(android.perf.tier, 'low');
});

test('a slow processor lowers the starting level during the loading screen', () => {
  const run = probeMs => {
    const page = boot({ memory: 8, probeMs });
    page.frame(16);
    page.frame(100);
    return page.perf.tier;
  };
  assert.equal(run(1), 'high');
  assert.equal(run(10), 'mid');
  assert.equal(run(20), 'low');
});

test('a page shown inside the recap draws at the recap\'s level', () => {
  const recap = boot({ memory: 8 });
  const finale = boot({ memory: 2, host: recap.perf });
  assert.equal(finale.perf, recap.perf);
  assert.equal(finale.root.dataset.perf, 'high');
  recap.perf.lower('frames');
  assert.equal(finale.root.dataset.perf, 'mid');
});
