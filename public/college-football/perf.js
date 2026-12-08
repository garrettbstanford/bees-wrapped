// How much the recap draws on this device. Three levels: "high" is the full picture, "mid" trims what is hard to
// see (canvas sharpness on soft light, slow ambient motion drawn at 30 fps), and "low" drops whatever a weak phone
// can't draw smoothly (blurs, blends and glass, extra particles), keeping every chapter's content and timing.
//
// The level is on <html data-perf>, for CSS, and on window.storyPerf, for scripts. It starts from what the device
// says about itself, a short processor check lowers it during the loading screen, and from then on a governor
// watches frames as chapters play and steps down when they keep arriving late. It never steps back up, so the
// picture doesn't flicker between levels. ?perf=high|mid|low holds one level for testing, and ?perfhud shows
// the level and frame rate in a corner.
(() => {
  const root = document.documentElement;
  // A page of the recap shown inside it (the finale) draws at the recap's level.
  try {
    const host = window.parent !== window && window.parent.storyPerf;
    if (host) {
      window.storyPerf = host;
      root.dataset.perf = host.tier;
      // The recap reloads this page each time its chapter comes back: let go of the recap when it is put away.
      const off = host.onChange(({ tier }) => { root.dataset.perf = tier; });
      addEventListener('pagehide', () => off?.(), { once:true });
      return;
    }
  } catch {}
  const TIERS = ['low', 'mid', 'high'];
  const KEY = 'wrapped:perf';
  const query = new URLSearchParams(location.search);
  const forced = TIERS.includes(query.get('perf')) ? query.get('perf') : null;
  const ua = navigator.userAgent || '';
  const android = /Android/i.test(ua);
  const firefox = /Firefox\/\d/.test(ua) && !/Seamonkey/i.test(ua);
  // Safari shows 30 frames a second in Low Power Mode, and desktop Chrome does in Energy Saver. Android doesn't.
  const mayCapFrames = !android;
  const memory = navigator.deviceMemory;   // Chromium only, in GB, capped at 8
  const cores = navigator.hardwareConcurrency || 0;
  const listeners = new Set();

  function guess() {
    if (navigator.connection?.saveData === true || memory <= 2 || (android && cores && cores <= 2)) return 'low';
    // Firefox for Android reports no memory, and paints canvases and filters on slower paths than Chrome does.
    if (memory <= 4 || (android && (firefox || memory === undefined || (cores && cores <= 4)))) return 'mid';
    return 'high';
  }
  let stored = null;
  try { stored = sessionStorage.getItem(KEY); } catch {}
  let level = TIERS.indexOf(forced || (TIERS.includes(stored) ? stored : guess()));
  root.dataset.perf = TIERS[level];

  function lower(reason, to = level - 1) {
    if (forced || to >= level || level === 0) return false;
    const previous = TIERS[level];
    level = Math.max(0, to);
    root.dataset.perf = TIERS[level];
    try { sessionStorage.setItem(KEY, TIERS[level]); } catch {}
    const detail = { tier: TIERS[level], previous, reason };
    for (const listener of [...listeners]) {
      try { listener(detail); } catch (error) { setTimeout(() => { throw error; }); }
    }
    window.dispatchEvent(new CustomEvent('storyperf', { detail }));
    return true;
  }

  const pick = (high, mid = high, low = mid) => [low, mid, high][level];
  const RATES = { action: [30, 60, 60], ambient: [30, 30, 60] };   // frames a second at low, mid, high
  // A gate for a requestAnimationFrame loop: call it with the frame's time and draw only when it says so.
  // It holds a canvas to a frame rate on faster screens (a 120 Hz phone draws "action" 60 times a second, and a
  // weak one 30) and passes every frame on a screen that is already slower. rate is "action", "ambient", or frames
  // a second, or a function returning one; a level change takes effect on the next frame.
  function pacer(rate = 'action') {
    let drawn = -Infinity;
    return now => {
      const value = typeof rate === 'function' ? rate() : rate;
      const fps = typeof value === 'number' ? value : (RATES[value] || RATES.action)[level];
      // Screens tick a little early or late; a quarter of a 120 Hz frame of slack keeps a 60 fps gate from skipping
      // every third frame on a 60 Hz screen.
      if (now - drawn < 1000 / fps - 2.5) return false;
      drawn = now;
      return true;
    };
  }

  window.storyPerf = {
    get tier() { return TIERS[level]; },
    get level() { return level; },   // 0 low, 1 mid, 2 high
    get low() { return level === 0; },
    get high() { return level === 2; },
    forced: Boolean(forced),
    pick,
    // The pixel ratio for a canvas backing store: the screen's, up to cap, and up to 1.5 at mid and 1 at low.
    ratio: (cap = 2) => Math.min(cap, [1, 1.5, 2][level], window.devicePixelRatio || 1),
    // Scales a count of particles, sparks and the like: all of them at high, fewer below.
    count: (n, mid = .7, low = .45) => Math.max(1, Math.round(n * [low, mid, 1][level])),
    pacer,
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    lower,
  };

  // ---------- Processor check ----------
  // A fixed piece of arithmetic that takes about 4 ms on a current phone. The best of up to three runs places the
  // processor: budget cores, and phones holding their clock down to save power, take four or more times as long.
  let checksum = 0;
  function probe() {
    const n = 60000, values = new Float32Array(n);
    let best = Infinity;
    for (let run = 0; run < 3 && best >= 8; run++) {
      const from = performance.now();
      let sum = 0;
      for (let i = 0; i < n; i++) values[i] = Math.sin(i * .013) * Math.sqrt(i + 1);
      for (let pass = 0; pass < 8; pass++) {
        for (let i = 1; i < n; i++) { sum += values[i] * values[i - 1]; values[i] = (values[i] + values[i - 1]) * .5; }
      }
      best = Math.min(best, performance.now() - from);
      checksum += sum;   // keeps the arithmetic from being optimized away
    }
    return best;
  }
  if (!forced && level > 0) {
    // After the loading screen's first frame, so it never delays that.
    requestAnimationFrame(() => setTimeout(() => {
      if (document.hidden) return;
      const took = probe();
      if (took >= 16) lower('processor', 0);
      else if (took >= 8) lower('processor', 1);
    }, 60));
  }

  // ---------- Frame governor ----------
  // Watches about three seconds of frames after each chapter opens and after a touch, and no more: its own
  // requestAnimationFrame asks for a page frame on every refresh while it watches. A window of frames is slow when
  // half of them take about one and a half screen refreshes or more, or a fifth take well over two; two slow
  // windows in a row, or one that is stalled outright, step the level down.
  const WINDOW_FRAMES = 45, WINDOW_MS = 1500, WINDOWS = 2;
  const REFRESH = 1000 / 60;   // faster screens are held to this too: 60 frames a second is smooth
  let target = REFRESH;
  let watching = 0, windowsLeft = 0, previous = 0, windowStart = 0, strikes = 0, lastWatch = -Infinity;
  let deltas = [];
  const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  function judge() {
    const sorted = deltas.slice().sort((a, b) => a - b);
    deltas = [];
    if (sorted.length < 4) return 'slow';
    const quick = quantile(sorted, .1), median = quantile(sorted, .5), late = quantile(sorted, .9);
    // A screen that keeps perfect time at 30 frames a second is saving power, not failing to keep up: judge it
    // against that pace, and draw a little less. Any quicker frames later show the screen wasn't the limit.
    if (mayCapFrames && quick > 28 && quick < 40 && late < quick * 1.25) {
      target = quick;
      if (level === 2) lower('slow-display', 1);
    } else if (quick < 25) target = REFRESH;
    const lateShare = sorted.filter(delta => delta > target * 2.4).length / sorted.length;
    if (median > target * 2.2) return 'stalled';
    return median > target * 1.45 || lateShare > .2 ? 'slow' : 'smooth';
  }
  function frameTick(now) {
    watching = 0;
    if (document.hidden || root.classList.contains('is-loading')) { windowsLeft = 0; return; }
    // A gap of a second or more is the tab coming back or one long job, not a frame rate: start the window over.
    if (previous && now - previous > 1000) { deltas = []; windowStart = now; }
    else if (previous) deltas.push(now - previous);
    previous = now;
    if (deltas.length >= WINDOW_FRAMES || now - windowStart >= WINDOW_MS) {
      const verdict = judge();
      windowStart = now;
      windowsLeft--;
      if (verdict === 'smooth') strikes = Math.max(0, strikes - 1);
      else if (verdict === 'stalled' || ++strikes >= 2) {
        strikes = 0;
        if (lower('frames')) {
          // Give the lighter picture a moment to settle, then check that it was enough.
          windowsLeft = 0;
          setTimeout(() => watch(true), 1200);
          return;
        }
      }
    }
    if (windowsLeft > 0) watching = requestAnimationFrame(frameTick);
  }
  function watch(force = false) {
    const now = performance.now();
    if (forced || level === 0 || watching || (!force && now - lastWatch < 4000)) return;
    lastWatch = now;
    windowsLeft = WINDOWS;
    previous = 0;
    deltas = [];
    // Skip the first quarter second: a chapter's first frames decode pictures and build layers once.
    setTimeout(() => {
      if (watching) return;
      windowStart = performance.now();
      watching = requestAnimationFrame(frameTick);
    }, 250);
  }
  const hud = query.has('perfhud');
  addEventListener('DOMContentLoaded', () => {
    const frame = document.getElementById('frame');
    frame?.addEventListener('slideenter', () => watch(true));
    addEventListener('pointerup', () => watch(), { passive: true });
    // The cover: once the loading screen clears
    if (root.classList.contains('is-loading')) {
      const loaded = new MutationObserver(() => {
        if (root.classList.contains('is-loading')) return;
        loaded.disconnect();
        watch(true);
      });
      loaded.observe(root, { attributeFilter: ['class'] });
    } else watch(true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) watch(true); });
    if (hud) showHud();
  });

  // ?perfhud: the level and the frame rate, for checking a phone in hand.
  function showHud() {
    const badge = document.createElement('output');
    badge.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:2147483647;padding:3px 7px;border-radius:6px;' +
      'background:rgba(0,0,0,.72);color:#fff;font:600 11px/1.3 ui-monospace,Menlo,monospace;pointer-events:none';
    document.body.append(badge);
    let frames = 0, since = performance.now(), worst = 0, last = since;
    const tick = now => {
      frames++;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - since >= 500) {
        badge.textContent = `${TIERS[level]}${forced ? '*' : ''} · ${Math.round(frames * 1000 / (now - since))} fps · ` +
          `worst ${Math.round(worst)} ms`;
        frames = worst = 0;
        since = now;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
})();
