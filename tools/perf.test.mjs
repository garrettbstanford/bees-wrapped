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
  let now = 1000, timerId = 0, frameId = 0, asked = 0;
  const timers = new Map(), frames = new Map(), windowListeners = {}, frameListeners = {}, documentListeners = {}, changes = [];
  const storage = new Map(stored ? [['wrapped:perf', stored]] : []);
  const classes = new Set();
  const root = { dataset: {}, classList: { contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name) } };
  const on = (table, type, listener) => (table[type] ??= []).push(listener);
  const document = {
    documentElement: root, hidden: false,
    getElementById: id => id === 'frame' ? { addEventListener: (type, listener) => on(frameListeners, type, listener) } : null,
    addEventListener: (type, listener) => on(documentListeners, type, listener),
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
    requestAnimationFrame: callback => { asked++; frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame: id => { frames.delete(id); showing?.delete(id); },
    setTimeout: (callback, delay = 0) => { timers.set(++timerId, { at: now + delay, callback }); return timerId; },
    clearTimeout: id => timers.delete(id),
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
  // The frames asked for run on the refresh, in order; one called off by an earlier one doesn't, and one asked for
  // during them comes on the next refresh.
  let showing = null;
  function showFrames(at) {
    showing = new Map(frames);
    frames.clear();
    for (const callback of showing.values()) callback(at);
    showing = null;
  }
  // Advance the clock by ms and show one frame.
  function frame(ms) {
    now += ms;
    runTimers();
    showFrames(now);
  }
  // A screen refreshing hz times a second, for ms: timers run in order at their time (or late ms after it, on a phone
  // too busy or saving power, or late(time) ms after it, on a page busy at some moments and not others), and a frame
  // asked for before a refresh comes on it, stamped with its time (or with stamp(time, refresh), as a browser that
  // rounds it or takes it a little early or late would). A page busy(refresh) misses that refresh: nothing runs until
  // the next one it takes. Returns how many frames were asked for.
  function refreshes(hz, ms, { late = 0, stamp = time => time, busy = () => false } = {}) {
    const period = 1000 / hz, end = now + ms, from = asked, lag = typeof late === 'function' ? late : () => late;
    // (the clock may end a run of another hz a hair off this one's refreshes)
    for (let next = (Math.floor(now / period + 1e-6) + 1) * period; next <= end + 1e-6; next += period) {
      const refresh = Math.round(next / period);
      if (busy(refresh)) continue;
      for (;;) {
        let first = null;
        for (const entry of timers) if (entry[1].at + lag(entry[1].at) < next && (!first || entry[1].at < first[1].at)) first = entry;
        if (!first) break;
        timers.delete(first[0]);
        now = Math.max(now, first[1].at + lag(first[1].at));
        first[1].callback();
      }
      now = next;
      showFrames(stamp(now, refresh));
    }
    now = end;
    return asked - from;
  }
  const visibility = hidden => {
    document.hidden = hidden;
    for (const listener of documentListeners.visibilitychange || []) listener();
  };
  return {
    perf, root, changes, storage, window,
    ready() { for (const listener of windowListeners.DOMContentLoaded || []) listener(); },
    enter() { for (const listener of frameListeners.slideenter || []) listener({}); },
    hide: () => visibility(true),
    show: () => visibility(false),
    pagehide() { for (const listener of windowListeners.pagehide || []) listener({ persisted: false }); },
    frame,
    play(ms, count) { for (let i = 0; i < count; i++) frame(typeof ms === 'function' ? ms(i) : ms); },
    refreshes,
    get waiting() { return frames.size + timers.size; },   // frames asked for and timers set, not yet run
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
  assert.equal(boot({ ua: IPHONE, ratio: 2 }).perf.tier, 'mid', 'an iPhone with a 2x screen has 4 GB or less');
  assert.equal(boot({ ua: IPHONE, ratio: 2 }).perf.ratio(), 1.5);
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

test('the frame gate keeps a rate in whole refreshes on any screen, evenly', () => {
  // Draws a second, and the refreshes between draws, for a gate shown every refresh of a screen at hz for two
  // seconds. Stamps can be exact (Chrome), a little early or late, or rounded to the millisecond (Firefox, Safari).
  const drawn = (page, rate, hz, stamp = t => t) => {
    const due = page.perf.pacer(rate);
    const gaps = new Set();
    let count = 0, last = null;
    for (let i = 0; i < hz * 2; i++) {
      if (!due(stamp(5000 + i * 1000 / hz, i))) continue;
      count++;
      if (last !== null) gaps.add(i - last);
      last = i;
    }
    return [Math.round(count / 2), ...gaps];
  };
  const high = boot({ memory: 8 }), mid = boot({ memory: 4 }), low = boot({ memory: 2 });
  for (const stamp of [undefined, (t, i) => t + Math.sin(i * 12.9898) * .3, Math.round]) {
    // 60 a second: every refresh up to 100 Hz (as without a gate), every second one at 120 and 144 Hz
    for (const [hz, fps, every] of [[60, 60, 1], [75, 75, 1], [90, 90, 1], [100, 100, 1], [120, 60, 2], [144, 72, 2], [165, 83, 2]]) {
      assert.deepEqual(drawn(high, 'action', hz, stamp), [fps, every], `action at ${hz} Hz`);
      assert.deepEqual(drawn(mid, 'action', hz, stamp), [fps, every], `action at ${hz} Hz, mid`);
    }
    // 30 a second: whole refreshes, never fewer than 30
    for (const [hz, fps, every] of [[60, 30, 2], [75, 38, 2], [90, 30, 3], [100, 34, 3], [120, 30, 4], [144, 36, 4], [165, 33, 5]]) {
      assert.deepEqual(drawn(high, 30, hz, stamp), [fps, every], `30 at ${hz} Hz`);
      assert.deepEqual(drawn(mid, 'ambient', hz, stamp), [fps, every], `ambient at ${hz} Hz, mid`);
      assert.deepEqual(drawn(low, 'action', hz, stamp), [fps, every], `action at ${hz} Hz, low`);
    }
  }
  assert.deepEqual(drawn(high, 'ambient', 60), [60, 1]);
  assert.deepEqual(drawn(high, 'action', 30), [30, 1], 'a slower screen is never held back further');
  assert.deepEqual(drawn(high, 24, 60), [30, 2], 'a rate that does not divide the screen is kept at the next one up');
  assert.deepEqual(drawn(low, () => 60, 60), [60, 1], 'a chapter can ask for its own rate');
  // The gate reads the level as it runs, so a loop slows down the moment the level drops.
  const page = boot({ memory: 8 });
  const due = page.perf.pacer('action');
  let count = 0;
  for (let i = 0; i < 60; i++) { if (i === 30) { page.perf.lower('frames'); page.perf.lower('frames'); } if (due(9000 + i * 1000 / 60)) count++; }
  assert.equal(count, 45);
});

test('a paced loop asks only for the frames it draws on, evenly', () => {
  // Draws a second, frames asked for a second, and the refreshes between draws, over three seconds of a loop
  const run = (page, rate, hz, options, kind) => {
    const loop = page.perf.loop(rate, kind);
    const stamps = [];
    const tick = now => { stamps.push(now); loop.next(tick); };
    page.refreshes(hz, 100);   // the processor check's frame
    loop.next(tick);
    const asked = page.refreshes(hz, 3000, options);
    loop.stop();
    const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * hz / 1000));
    return { drawn: Math.round(stamps.length / 3), asked: Math.round(asked / 3), gaps, left: page.waiting };
  };
  const high = () => boot({ memory: 8 });
  const check = (result, drawn, every, asked = drawn + 1, even = 1) => {
    assert.equal(result.drawn, drawn);
    assert.ok(result.gaps.filter(gap => gap === every).length >= result.gaps.length * even, `draws ${every} refreshes apart`);
    assert.ok(result.asked <= asked, `asked for ${result.asked} frames a second to draw ${drawn}`);
    assert.equal(result.left, 0, 'stopped, it leaves no frame or timer behind');
  };
  check(run(high(), 'action', 60), 60, 1, 60);
  check(run(high(), 'action', 120), 60, 2);
  check(run(high(), 'action', 90), 90, 1, 90);
  check(run(high(), 30, 60), 30, 2);
  check(run(boot({ memory: 4 }), 'ambient', 90), 30, 3);
  check(run(boot({ memory: 2 }), 'action', 144), 36, 4);
  check(run(high(), 'action', 30), 30, 1, 30);   // Safari saving power
  // Timers that run late would have the frame under way before it was asked for: it asks for each one instead,
  // and draws on time but for a frame each time it tries timers again (after one second, then two, four...).
  check(run(high(), 30, 60, { late: 20 }), 30, 2, 61, .97);
  // Decoration never asks ahead of its own frames: it sets its timer as much sooner as timers ran late, and still
  // draws on time.
  check(run(high(), 30, 60, { late: 20 }, { even: false }), 30, 2, 31, .97);
  check(run(high(), 30, 60, { late: 8 }, { even: false }), 30, 2, 31);
  check(run(high(), 30, 120, { late: 12 }, { even: false }), 30, 4, 31, .97);
  check(run(high(), 30, 60, {}, { even: false }), 30, 2);

  // Asked again while its frame is pending (a script seeing a class change in an earlier frame callback), a loop keeps
  // the frame the screen has been asked for: asked again, it would come a refresh later.
  const page = high(), loop = page.perf.loop('action'), stamps = [];
  const tick = now => { stamps.push(now); loop.next(tick); };
  const nudge = () => { loop.next(tick); page.window.requestAnimationFrame(nudge); };
  page.refreshes(60, 100);
  page.window.requestAnimationFrame(nudge);
  loop.next(tick);
  page.refreshes(60, 1000);
  assert.ok(stamps.length >= 59 && stamps.every((t, i) => !i || Math.round((t - stamps[i - 1]) * .06) === 1), 'drawn on every refresh');
  // frameAt(time) is shown the screen's first refresh at or after time, and asks for no other (the scoreboard's 41 ms
  // step: every third refresh at 60 Hz, every fifth at 120)
  for (const [hz, every] of [[60, 3], [120, 5]]) {
    const page = high(), stamps = [];
    let asked = 0;
    const step = now => { stamps.push(now); page.perf.frameAt(now + 41, step); };
    page.refreshes(hz, 100);
    page.perf.frameAt(0, step);
    page.refreshes(hz, 200);   // the screen's pace, learned from the frames after the first
    stamps.length = 0;
    asked = page.refreshes(hz, 2000);
    const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * hz / 1000));
    assert.ok(gaps.length > 30 && gaps.every(gap => gap === every), `every ${every} refreshes at ${hz} Hz`);
    assert.ok(asked <= stamps.length + 2, `asked for ${asked} frames to draw ${stamps.length}`);
  }
  // Firefox and Safari stamp frames to the millisecond, and a stamp can be a little early or late: one gap is then a
  // tenth of a refresh out at 120 Hz. Loops and frameAt still keep to whole refreshes, the same ones every time.
  const noise = i => (Math.sin(i * 12.9898) * 43758.5453) % 1;   // -1 to 1, fixed for each refresh
  for (const jitter of [0, .3, .5]) {
    const stamp = (time, i) => Math.round(time + noise(i) * jitter);
    for (const [hz, rate, level, every] of [[120, 30, 8, 4], [144, 30, 8, 4], [120, 'action', 8, 2], [144, 'action', 8, 2], [144, 'action', 2, 4], [165, 30, 8, 5], [90, 30, 8, 3]]) {
      const page = boot({ memory: level }), loop = page.perf.loop(rate), stamps = [];
      const tick = now => { stamps.push(now); loop.next(tick); };
      page.refreshes(hz, 100);
      loop.next(tick);
      page.refreshes(hz, 1000, { stamp });   // learning the screen's pace
      stamps.length = 0;
      page.refreshes(hz, 4000, { stamp });
      loop.stop();
      const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * hz / 1000));
      assert.ok(gaps.length > 50 && gaps.every(gap => gap === every), `${rate} at ${hz} Hz, ±${jitter} ms: every ${every} refreshes, not ${[...new Set(gaps)]}`);
    }
    for (const [hz, every] of [[60, 3], [90, 4], [120, 5], [144, 6], [165, 7]]) {
      const page = high(), stamps = [];
      const step = now => { stamps.push(now); page.perf.frameAt(now + 41, step); };
      page.refreshes(hz, 100);
      page.perf.frameAt(0, step);
      page.refreshes(hz, 1000, { stamp });
      stamps.length = 0;
      page.refreshes(hz, 4000, { stamp });
      const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * hz / 1000));
      assert.ok(gaps.length > 50 && gaps.every(gap => gap === every), `frameAt(now + 41) at ${hz} Hz, ±${jitter} ms: every ${every} refreshes, not ${[...new Set(gaps)]}`);
    }
  }
  // Two loops whose timers were both held back a long way at once (a long task, a tab put away) go back to asking
  // only for the frames they draw on once timers run on time again, not for every frame from then on.
  for (const [hz, held] of [[60, 100], [60, 1000], [120, 300]]) {
    const page = boot({ memory: 8 }), loops = [page.perf.loop(30), page.perf.loop(30)];
    let drawn = 0;
    const ticks = loops.map(loop => { const tick = () => { drawn++; loop.next(tick); }; return tick; });
    page.ready();
    page.refreshes(hz, 4000);
    loops.forEach((loop, i) => loop.next(ticks[i]));
    page.refreshes(hz, 2000);
    page.refreshes(hz, held * 2, { late: held });
    page.refreshes(hz, 4000);
    drawn = 0;
    const asked = page.refreshes(hz, 3000);
    assert.equal(drawn, 180, `${hz} Hz, timers held ${held} ms: drew ${drawn} in 3 s`);
    assert.ok(asked <= drawn + 8, `${hz} Hz, timers held ${held} ms: asked for ${asked} frames to draw ${drawn}`);
  }
  // A page busy for a few milliseconds after each refresh (the work of its frames) runs a timer due in that stretch at
  // its end. A loop and frameAt(now + 41) still draw on time and ask for few frames besides: a timer set sooner by as
  // much as the last ones ran late would fall further into the stretch before, run later still, and before long count
  // as late, and the page would ask for every frame.
  for (const [hz, work] of [[60, 8], [60, 12], [120, 4], [120, 6]]) {
    const period = 1000 / hz, late = time => Math.max(0, work - (time % period + period) % period);
    for (const kind of ['loop', 'frameAt']) {
      const page = boot({ memory: 8 }), loop = page.perf.loop(30);
      let drawn = 0, previous = 0;
      const tick = () => { drawn++; loop.next(tick); };
      const step = (now, due = true) => {
        if (previous && !due) { page.perf.frameAt(previous + 41, step, previous); return; }
        drawn++;
        previous = now;
        page.perf.frameAt(now + 41, step, now);
      };
      page.ready();
      page.refreshes(hz, 4000, { late });
      if (kind === 'loop') loop.next(tick); else page.perf.frameAt(0, step);
      page.refreshes(hz, 3000, { late });
      drawn = 0;
      const asked = page.refreshes(hz, 5000, { late });
      const label = `${kind} at ${hz} Hz, busy ${work} ms after each refresh`;
      assert.equal(drawn, kind === 'loop' ? 150 : Math.round(5000 / (Math.ceil(41 / period) * period)), `${label}: drew ${drawn} in 5 s`);
      assert.ok(asked <= drawn + 10, `${label}: asked for ${asked} frames to draw ${drawn}`);
    }
  }
  // One waiting on its timer for a slower rate is asked for at once when the rate quickens, at any point in the wait.
  for (let offset = 0; offset < 17; offset += 2) {
    const page = high();
    let fps = 30;
    const loop = page.perf.loop(() => fps), stamps = [];
    const tick = now => { stamps.push(now); loop.next(tick); };
    page.refreshes(60, 100);
    loop.next(tick);
    page.refreshes(60, 1000 + offset);
    const from = page.window.performance.now();
    fps = 60;
    loop.next(tick);
    page.refreshes(60, 100);
    loop.stop();
    assert.ok(stamps.find(stamp => stamp > from) - from <= 1000 / 60 + .01, `quickened ${offset} ms on`);
  }
});

test('the screen\'s pace is taken from the screen, not from a page that falls behind for a while', () => {
  // The governor watches a chapter open while the page takes only every second, third or fourth refresh, or misses one
  // now and then; then it takes every refresh again. A loop at 60 a second draws on every frame the page takes, and
  // one at 30 never on two refreshes running, and both keep to their refreshes as soon as the page does.
  const refreshesBetween = stamps => stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * .06));
  const patterns = { 'every 2nd': i => i % 2 > 0, 'every 3rd': i => i % 3 > 0, 'every 4th': i => i % 4 > 0,
    'every 3rd or 4th': i => i % 7 !== 0 && i % 7 !== 3, '1 in 6 missed': i => i % 6 === 0 };
  for (const [rate, every] of [[() => 60, 1], [30, 2]]) {
    for (const [name, busy] of Object.entries(patterns)) {
      const page = boot({ memory: 8 }), loop = page.perf.loop(rate), stamps = [];
      const tick = now => { stamps.push(now); loop.next(tick); };
      page.ready();
      page.refreshes(60, 1000);
      loop.next(tick);
      page.refreshes(60, 2000);
      page.enter();
      for (const behind of [true, false, true, false]) {
        stamps.length = 0;
        let taken = 0;
        page.refreshes(60, 1500, { busy: i => (busy(i) && behind) || (taken++, false) });
        const gaps = refreshesBetween(stamps).slice(1);
        if (every === 1) assert.ok(Math.abs(stamps.length - taken) <= 1, `${name}: drawn on ${stamps.length} of the ${taken} frames taken`);
        if (behind) assert.ok(gaps.every(gap => gap >= every), `${every === 1 ? 60 : 30} a second while ${name}: ${gaps.join('')}`);
        else assert.ok(gaps.every(gap => gap === every), `${every === 1 ? 60 : 30} a second after ${name}: ${gaps.join('')}`);
      }
    }
  }
  // A screen that does slow down is followed: Safari showing 30 frames a second to save power, from the start or from
  // partway through (stamps to the millisecond, timers held back), has the loops draw on every frame it shows and ask
  // for no others, and when it stops, they keep to the screen's own refreshes again at once.
  for (const [rate, every, kind] of [[() => 60, 1], [30, 2], [30, 2, { even: false }]]) {
    for (const from of [0, 2000]) {
      const page = boot({ ua: IPHONE }), loop = page.perf.loop(rate, kind), stamps = [];
      const tick = now => { stamps.push(now); loop.next(tick); };
      page.ready();
      page.refreshes(from ? 60 : 30, 4000);   // the governor's watch of the cover, which asks for every frame, ends
      loop.next(tick);
      page.refreshes(60, from);
      for (const [hz, each] of [[30, 1], [60, every]]) {
        stamps.length = 0;
        const asked = page.refreshes(hz, 3000, { late: hz === 30 ? 14 : 0, stamp: Math.round });
        // the first frame on the slower screen may come a refresh late (a timer held back); none on the quicker one
        const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * hz / 1000)).slice(hz === 30 ? 2 : 0);
        const label = `${every === 1 ? 60 : 30} a second${kind ? ', decoration,' : ''} at ${hz} Hz${from ? ', after 60' : ''}`;
        assert.ok(gaps.every(gap => gap === each), `${label}: every ${each}, not ${gaps.join('')}`);
        assert.ok(asked <= stamps.length + 4, `${label}: asked for ${asked} frames to draw ${stamps.length}`);
      }
    }
  }
  // On a screen that has only shown 30, a frame stamped late (Safari stamps a frame when the page's turn comes, and
  // a long task held it up: a gap of a refresh and a half, then half of one), or two running, isn't taken for a
  // return to 60.
  for (const delays of [[17], [17, 15]]) {
    for (const kind of [undefined, { even: false }]) {
      const page = boot({ ua: IPHONE }), loop = page.perf.loop(30, kind), stamps = [];
      const tick = now => { stamps.push(now); loop.next(tick); };
      page.ready();
      page.refreshes(30, 4000, { late: 14, stamp: Math.round });
      loop.next(tick);
      page.refreshes(30, 2000, { late: 14, stamp: Math.round });
      const held = Math.round(page.window.performance.now() * .03) + 3;
      stamps.length = 0;
      page.refreshes(30, 3000, { late: 14, stamp: (time, refresh) => Math.round(time + (delays[refresh - held] || 0)) });
      const label = `30 a second${kind ? ', decoration,' : ''} after ${delays.length > 1 ? 'two frames' : 'one frame'} stamped late`;
      assert.ok(stamps.length >= 87, `${label}: drew ${stamps.length} in 3 s`);
    }
  }
  // A phone that slows its screen partway through a chapter while timers run late (from 120 Hz to 60 or 90, from 60 to
  // 30 to save power) has decoration, which won't ask for every frame then, keep to the new pace within a few frames,
  // as other loops do, also with frames stamped as Safari stamps them: a few milliseconds after the refresh, when the
  // page's turn comes (three different spreads of that, 5 s each).
  for (const [from, to, late, delay] of [[120, 60, 10, 0], [90, 60, 10, 0], [120, 90, 10, 0], [60, 30, 10, 0],
    [60, 30, 25, 0], [60, 30, 14, 14], [60, 30, 0, 14]]) {
    for (const kind of [undefined, { even: false }]) {
      const spreads = delay ? [78.233, 39.346, 11.135] : [78.233];
      let drawn = 0, asked = 0;
      for (const spread of spreads) {
        const page = boot({ ua: delay ? IPHONE : ANDROID_CHROME, memory: 8 }), loop = page.perf.loop(30, kind);
        let stamps = 0;
        const tick = () => { stamps++; loop.next(tick); };
        const noise = refresh => (Math.sin(refresh * spread) * 43758.5453 % 1 + 1) / 2;   // 0 to 1, fixed for each refresh
        page.ready();
        page.refreshes(from, 4000);
        loop.next(tick);
        page.refreshes(from, 2000);
        stamps = 0;
        asked += page.refreshes(to, 5000, { late, stamp: (time, refresh) => Math.round(time + noise(refresh) * delay) });
        drawn += stamps;
      }
      const label = `30 a second${kind ? ', decoration,' : ''} from ${from} Hz to ${to}, timers ${late} ms late${delay ? `, stamps up to ${delay} ms late` : ''}`;
      assert.ok(drawn >= spreads.length * (delay ? 142 : 147), `${label}: drew ${drawn} in ${spreads.length * 5} s`);
      if (kind) assert.ok(asked <= drawn * 1.1 + 2 * spreads.length, `${label}: asked for ${asked} frames to draw ${drawn}`);
    }
  }
  // A pace that isn't a whole number of the screen's refreshes, which no page falling behind could show (a phone going
  // from 120 Hz to 90, or 144 to 120), is followed within a few frames.
  for (const [from, to, rate, every] of [[120, 90, 'action', 1], [144, 120, 30, 4]]) {
    for (const stamp of [time => time, Math.round]) {
      const page = boot({ memory: 8 }), loop = page.perf.loop(rate), stamps = [];
      const tick = now => { stamps.push(now); loop.next(tick); };
      page.ready();
      page.refreshes(from, 4000);
      loop.next(tick);
      page.refreshes(from, 2000, { stamp });
      stamps.length = 0;
      page.refreshes(to, 2000, { stamp });
      const gaps = stamps.slice(1).map((t, i) => Math.round((t - stamps[i]) * to / 1000));
      const label = `${rate} from ${from} Hz to ${to}${stamp === Math.round ? ', stamps to the millisecond' : ''}`;
      assert.ok(gaps.slice(5).every(gap => gap === every), `${label}: every ${every}, not ${gaps.join('')}`);
    }
  }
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
  // Hidden while the governor waits for a frame, and back: it watches afresh, not across the time away.
  const away = boot({ memory: 8 });
  away.ready();
  away.play(1000 / 60, 40);
  away.hide();
  away.show();
  away.frame(30000);
  away.play(1000 / 60, 400);
  away.enter();
  away.play(i => i < 10 ? 1000 / 60 : i === 10 ? 2500 : 1000 / 60, 400);   // and one long job as a chapter opens
  assert.equal(away.perf.tier, 'high');
});

test('frames that keep coming a second or more apart step the level down, and every watch ends', () => {
  const page = boot({ memory: 8 });
  page.ready();
  page.play(1000 / 60, 400);
  page.enter();
  page.play(1000 / 60, 20);
  page.play(1100, 4);   // a chapter that can't draw more than a frame a second
  assert.equal(page.perf.tier, 'mid');
  page.play(1100, 12);
  assert.equal(page.perf.tier, 'low');
  page.play(1100, 10);
  assert.equal(page.waiting, 0, 'the governor has stopped asking for frames');
  // A watch that can't judge its frames ends anyway.
  const odd = boot({ memory: 8 });
  odd.ready();
  odd.play(1000 / 60, 400);
  odd.enter();
  odd.play(1000 / 60, 20);
  odd.frame(1500);
  odd.play(i => i % 2 ? 990 : 4, 20);
  assert.equal(odd.waiting, 0);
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

test('a page shown inside the recap draws at the recap\'s level, on frames of its own', () => {
  const recap = boot({ memory: 8 });
  recap.refreshes(60, 100);
  const finale = boot({ memory: 2, host: recap.perf });
  assert.equal(finale.perf.tier, 'high');
  assert.equal(finale.root.dataset.perf, 'high');
  recap.perf.lower('frames');
  assert.deepEqual([finale.root.dataset.perf, finale.perf.tier, finale.perf.ratio(), finale.perf.count(10)], ['mid', 'mid', 1.5, 7]);
  // Its loops wait on its own timers and frames, which stop with the page: the recap is asked for none of them.
  const loop = finale.perf.loop('ambient');
  let drawn = 0;
  const tick = () => { drawn++; loop.next(tick); };
  loop.next(tick);
  assert.equal(recap.waiting, 0);
  assert.equal(finale.waiting, 1);
  finale.refreshes(60, 1000);
  assert.equal(drawn, 30, 'and draws at the recap\'s level');
  assert.equal(recap.waiting, 0);
  // Put away, it lets go of the recap.
  finale.pagehide();
  recap.perf.lower('frames');
  assert.equal(finale.root.dataset.perf, 'mid');
});
