// How much the recap draws on this device. Three levels: "high" is the full picture, "mid" trims what is hard to
// see (canvas sharpness on soft light, slow ambient motion drawn at 30 fps), and "low" drops whatever a weak phone
// can't draw smoothly (blurs, blends and glass, extra particles), keeping every chapter's content and timing.
//
// The level is on <html data-perf>, for CSS, and on window.storyPerf, for scripts. It starts from what the device
// says about itself, a short processor check lowers it during the loading screen, and from then on a governor
// watches frames as chapters play and steps down when they keep arriving late. It never steps back up, so the
// picture doesn't flicker between levels. ?perf=high|mid|low holds one level for testing, and ?perfhud shows
// the level, frame rate and drawing-surface memory in a corner.
(() => {
  const root = document.documentElement;
  const RATES = { action: [30, 60, 60], ambient: [30, 30, 60] };   // frames a second at low, mid, high
  // A page of the recap shown inside it (the finale) draws at the recap's level. Its frames are its own: its loops
  // wait on its own timers and frames, which stop when the page is hidden or taken out, and the recap holds nothing
  // of them.
  try {
    const host = window.parent !== window && window.parent.storyPerf;
    if (host) {
      const { pacer, loop, frameAt } = pacing(() => host.level);
      window.storyPerf = Object.create(host, { pacer: { value: pacer }, loop: { value: loop }, frameAt: { value: frameAt } });
      root.dataset.perf = host.tier;
      // Release the embedded page's subscription when the recap removes it.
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

  // iPhones report no memory. Those with a 2x screen (SE, 8, XR, 11) have 4 GB or less, like the Android phones that
  // start at "mid", and Safari reloads a page that outgrows the share of it a tab gets. Mid's sharper-than-needed
  // canvases go, which about halves what the drawing surfaces hold. Their frames are judged as any iPhone's.
  const smallIphone = /iPhone|iPod/.test(ua) && (window.devicePixelRatio || 1) < 2.5;

  function guess() {
    if (navigator.connection?.saveData === true || memory <= 2 || (android && cores && cores <= 2)) return 'low';
    // Firefox for Android reports no memory, and paints canvases and filters on slower paths than Chrome does.
    if (memory <= 4 || smallIphone || (android && (firefox || memory === undefined || (cores && cores <= 4)))) return 'mid';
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
  const pace = pacing(() => level);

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
    pacer: pace.pacer,
    loop: pace.loop,
    frameAt: pace.frameAt,
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    lower,
  };

  // ---------- Frame pacing ----------
  // A canvas drawn a frame at a time is held to a frame rate. rate is "action" (60 a second, 30 at low), "ambient"
  // (60 at high, 30 below), frames a second, or a function returning one; it is read on every frame, so a level
  // change takes effect on the next. A rate is kept in whole screen refreshes, as few as keep up with it: 60 a second
  // draws every refresh at 60, 75, 90 or 100 Hz and every second one at 120 or 144 Hz, and 30 a second every second
  // refresh at 60 Hz, every third at 90 and every fourth at 120. A screen already slower draws every frame it shows.
  // levelNow reads the level, the recap's own or, inside it, the recap's.
  function pacing(levelNow) {
    const fpsOf = rate => {
      const value = typeof rate === 'function' ? rate() : rate;
      return typeof value === 'number' ? value : (RATES[value] || RATES.action)[levelNow()];
    };
    // How long after a drawn frame the next is due, on a screen that shows one every refresh ms: k refreshes less half
    // of one, so a frame stamped a little early or late still counts as the one it is. k is the most refreshes between
    // draws that keep up with the rate, near enough. It changes only once the measured pace is a little past where
    // another number would do, so a pace measured close to that doesn't have it go back and forth, and a given pace
    // always ends on the same number, however the first measures of it fell.
    function spacer(rate) {
      let k = 1;
      return refresh => {
        const ratio = 1000 / fpsOf(rate) / refresh;
        if (ratio >= k + .95 || ratio < k - .15) k = Math.max(1, Math.floor(ratio + .1));
        return (k - .5) * refresh;
      };
    }

    // The screen's refresh interval: the time the frames seen lately span over the whole refreshes between them,
    // about the last 90 refreshes. One gap is only as exact as its stamps, and Firefox and Safari round those to the
    // millisecond, a tenth of a refresh at 120 Hz: enough to put a frame a refresh late or a rate on the wrong number
    // of refreshes. Over that many refreshes it comes to a fraction of a percent.
    // Gaps of one refresh (a frame asked for in the refresh after the one before) show the screen's pace, and a change
    // of it. The first few set it at once (Safari may show 30 frames a second from the start, to save power). After
    // that, a quicker pace (a phone going from 60 Hz to 120) is taken from the last five, when their mean is off the
    // interval by more than an eighth, more than a millisecond, and well more than they vary among themselves, twice
    // running (a dropped frame here and there, a gap of two, is left out of that mean). Not while two of the gaps left
    // out aren't a whole number of refreshes at that pace, though: frames Safari stamps late (below) split gaps into
    // long and short ones, and the short ones alone make a pace no screen has. A slower pace needs more: on a page
    // that can't keep up, the next frame comes two or three refreshes on, and taken for the screen's pace that would
    // have a loop pass over frames it should draw on, and draw on frames it should pass over. So a slower pace a whole
    // number of refreshes long (Safari starting to save power, a phone dropping from 120 Hz to 60) is taken from half
    // a second of one-refresh gaps alike, with no gap among them that pace couldn't make. One that isn't (a phone
    // dropping from 120 Hz to 90), which a page that falls behind can't show, is taken from three.
    // And on a slower pace, a gap it couldn't make but the quickest pace seen could brings the interval back to that
    // one at once, before any loop goes by it.
    // Safari stamps a frame when the page's turn comes, not with its refresh, so a turn held up makes one gap that
    // much longer and the next one or two that much shorter. A short gap that makes a whole number of refreshes with
    // the one or two before it, one of them long, is such a frame, not the quickest pace, and is passed over. So is a
    // long one, once, until the quickest pace has been seen, not just assumed (Safari may save power from the start):
    // the gaps after it tell. Once it has been seen, a long gap it could make is taken for it at once. Stamped that
    // way, the gaps of a pace well slower than the one before (60 Hz to 30, 120 to 60) spread around it, more than an
    // eighth off it and off any whole number of refreshes at the pace before, which Chrome and Firefox, stamping
    // frames with their refresh, never show. Such gaps count toward it loosely, and it is taken from five once their
    // mean is a whole number of refreshes at the pace before, or else from the last eight, never from three: a mean
    // that isn't may come from the spread, not the screen. A Safari page falling behind may be taken for a slower
    // screen that way for a moment, until a gap that pace couldn't make.
    // Taking the screen for quicker than it is costs little: a frame asked for a little early.
    function meter() {
      const ones = [], spans = [], slower = [], recent = [];   // recent: the last two gaps
      let total = 0, off = 0, since = 0, slowerSum = 0, from = 0, quickest = 1000 / 60;   // phones' screens: 60 or more
      // quickest not yet seen; a long gap passed over; gaps loosely like the slower run's
      let assumed = true, held = false, uneven = false;
      // How far gap is from a whole number of refreshes interval ms long, in refreshes
      const fit = (gap, interval) => Math.abs(gap / interval - Math.max(1, Math.round(gap / interval)));
      return {
        interval: 1000 / 60,
        noted: -Infinity,
        // A frame, gap ms after the last one seen; one: it is the refresh after that one
        see(at, gap, one) {
          if (gap <= 2) return;   // two frames on one refresh
          // a gap this pace couldn't make but the quickest could
          const odd = gap < 70 && quickest < this.interval * .7 && fit(gap, this.interval) > .2
            && fit(gap, quickest) < .15;
          const before = recent.slice(), wasHeld = held;
          recent.push(gap);
          if (recent.length > 2) recent.shift();
          held = false;
          if (odd && gap < this.interval) {   // a frame before it stamped late?
            for (let n = 1, sum = gap; n <= before.length; n++) {
              sum += before[before.length - n];
              if (before.slice(-n).some(value => value > this.interval * 1.15) && fit(sum, this.interval) < .15) return;
            }
          }
          if (odd && assumed && gap > this.interval && !wasHeld) { held = true; return; }   // stamped late itself?
          if (odd) {   // back to the quickest pace
            ones.length = slower.length = off = 0;
            spans.length = 0;
            spans.push(quickest * 24, 24);
            total = 24;
            return this.count();
          }
          // A gap like those of the slower run so far: within an eighth of their pace (stamps rounded to the
          // millisecond put some nearer the interval than the pace), or loosely, as Safari stamps them (above)
          const pace = slowerSum / slower.length, apart = Math.abs(gap - pace), offBeat = fit(gap, from) > .15;
          const alike = slower.length > 0 && apart <= Math.max(pace * .12, 1.2);
          const loose = slower.length > 0 && !alike && apart < pace * .45 && offBeat && pace > from * 1.5;
          // a gap it couldn't make, not even loosely (frames it spans stamped that way)
          if (slower.length && fit(gap, pace) > (offBeat ? .45 : .25)) slower.length = 0;
          if (one && gap < 70) {   // not a stall
            this.noted = at;
            ones.push(gap);
            if (ones.length > 5) ones.shift();
            const middle = ones.slice().sort((a, b) => a - b)[ones.length >> 1];
            let sum = 0, squares = 0, count = 0;
            for (const value of ones) {
              if (value > middle * .6 && value < middle * 1.5) { sum += value; squares += value * value; count++; }
            }
            // their mean, and how far it may be off from the gaps' spread alone
            const mean = sum / count;
            const spread = count > 1 ? Math.sqrt(Math.max(0, squares - sum * mean) / (count - 1) / count) : 0;
            const near = Math.max(this.interval * .12, spread * 4, 1.2), settled = total >= 24;
            let stray = 0;   // gaps left out that aren't a whole number of refreshes at that mean: not frames dropped
            for (const value of ones) {
              if (!(value > middle * .6 && value < middle * 1.5) && fit(value, mean) > .2) stray++;
            }
            if (mean < this.interval && stray > 1) off = 0;   // quicker, but too uneven to go by
            else if (Math.abs(mean - this.interval) < near) {
              off = 0;
              if (settled) {
                if (this.interval < quickest * 1.1) assumed = false;
                quickest = Math.min(quickest, this.interval);
              }
            } else if (mean > this.interval && settled) off = 0;   // slower: below
            else if (!settled || ++off > 1) {   // on little to go on yet, at once
              spans.length = total = off = 0;
              for (const value of ones) {
                if (value > middle * .6 && value < middle * 1.5) { spans.push(value, 1); total++; }
              }
              return this.count();
            }
            // Once settled, a slower gap: like those of the run so far, or the first of a new run
            if (!alike && !loose) slower.length = 0;
            if (settled && (slower.length || gap > this.interval + Math.max(this.interval * .12, 1.2))) {
              if (!slower.length) { since = at - gap; slowerSum = 0; from = this.interval; uneven = false; }
              if (loose) uneven = true;
              slower.push(gap);
              slowerSum += gap;
              if (slower.length > 8) slowerSum -= slower.shift();   // the last eight
              const whole = fit(slowerSum / slower.length, from) < .15;   // of the pace the run began on
              if (uneven ? slower.length >= (whole ? 5 : 8) : whole ? slower.length >= 8 && at - since >= 500
                : slower.length >= 3) {
                spans.length = total = off = 0;
                for (const value of slower) { spans.push(value, 1); total++; }
                ones.splice(0, ones.length, ...slower.slice(-5));
                slower.length = 0;
                return this.count();
              }
            }
          }
          const steps = Math.round(gap / this.interval), miss = Math.abs(gap / this.interval - steps);
          if (!ones.length || steps < 1 || steps > 8) return;   // no measure of the screen to count refreshes by yet
          // Not a whole number of refreshes: the screen may have changed pace. Take the frame after the next one drawn.
          if (miss > .3) this.noted = -Infinity;
          if (miss > .4) return;
          spans.push(gap, steps);
          total += steps;
          while (total > 90) { total -= spans[1]; spans.splice(0, 2); }
          this.count();
        },
        // The interval, and how far off it may be as a share of it: stamps a millisecond or so out at either end
        count() {
          let sum = 0;
          for (let i = 0; i < spans.length; i += 2) sum += spans[i];
          this.interval = sum / total;
          this.doubt = 1.5 / sum;
        },
        doubt: 1,
      };
    }
    const display = meter();

    // A gate for a loop that asks for every frame itself: call it with each frame's time and draw only when it says
    // so. It learns the screen's pace from the frames it is shown.
    function pacer(rate = 'action') {
      const shown = meter(), space = spacer(rate);
      let drawn = -Infinity, last = -Infinity;
      return now => {
        if (now > last) shown.see(now, now - last, true);
        last = now;
        if (now - drawn < space(shown.interval)) return false;
        drawn = now;
        return true;
      };
    }

    // Asks for the screen's first frame at or after time (on the clock frames are stamped with) and runs
    // callback(now, due) on it, without asking for the frames before: a frame asked for and not drawn on still has the
    // page restyle what moves on it and hand the compositor a new picture. It waits on a timer until a little over half
    // a refresh before that frame, then asks. A phone too busy to run timers on time, or holding them back to save
    // power, would have the frame under way before it was asked for and come a refresh late: while timers run late, it
    // asks at once and calls back once, on the next frame, with due false while that frame is still early: the caller
    // then asks again, with the same time and from, until due is true. Once the screen's
    // pace is known, a frame stamped less than half a refresh before the one asked for is that frame (due true), as a
    // loop takes it: stamps are a millisecond out in Firefox and Safari, and come a little early or late with the
    // phone's clock (until then, one stamped at time or after, below). About once a second, asked for on a frame, it
    // also asks for the next one, to keep the screen's pace current. Returns a function that calls the frame off.
    // With even false (decoration, where a viewer can't tell a frame that comes a refresh late now and then), it never
    // asks for frames ahead of its own: on a busy phone, where timers keep running late, asking for every frame would
    // cost the page a frame on every refresh for a picture drawn on one in two. It sets its timer as much sooner as
    // the last two ran late instead, so a phone holding timers back by about the same each time still has it ask in
    // time.
    // In Chromium, while nothing else on the page moves, a frame asked for in the refresh after the last one runs at
    // once, stamped with that refresh, and is passed over: a loop due every second refresh then costs a frame on each,
    // as it would asking for every one. While anything else moves, the frame waits for its refresh, and that is saved.
    let stamp = 0, lateUntil = 0, lateFor = 1000;
    const lags = [];   // how late the last two timers ran, in ms
    const frameAt = (time, callback, from) => request(time, callback, true, from).cancel;
    // The same, as { cancel(), waiting }: waiting while the frame is not yet asked for. from is the frame the wait
    // counts from, the caller's last: asked again for the same frame from a later one, it plans the same refresh,
    // however late the phone stamped the frames between. Without it, the last frame seen.
    function request(time, callback, even = true, from = 0) {
      // due: the refresh planned for, and earliest: the first stamp that is that refresh, half a refresh before it, as a
      // loop takes its frames (spacer). Until a frame has been seen to count from, time itself. due leans early by as
      // much as the pace may be out (below): counted exactly on a pace a little out, the frame wanted was taken for the
      // one before it now and then, and drawn on a refresh late. While the pace may be out by more than a few hundredths
      // of a refresh over the wait (not yet measured on a fresh page, or measured afresh), the lean can put due a
      // refresh before time, and the frame is the first stamped at time or after, as the caller's own clock takes it: a
      // board due every 41 ms drew on every second refresh at 60 Hz on a fresh page, every fourth at 100 Hz.
      let raf = 0, timer = 0, probing = false, probed = false, due = time, earliest = time;
      const ready = now => now >= earliest;
      const ask = then => {
        timer = 0;
        const after = stamp, asked = performance.now(), refresh = display.interval;
        raf = requestAnimationFrame(now => {
          raf = 0;
          // Asked for in the refresh after the last frame, and none seen since: this is the next one
          seen(now, stamp === after && asked - after < refresh * .9);
          then(now, ready(now));
        });
      };
      const plan = () => {
        probing = false;
        const refresh = display.interval, now = performance.now(), since = from || stamp;
        const on = Math.max(0, (time - since) / refresh);
        // Refreshes on from that frame (a loop yet to draw is due at once). While the pace is known only roughly, the
        // count leans a little early: a frame shown early is passed over and the next one asked for, but one asked
        // for late can't be had back.
        const lean = Math.min(.5, display.doubt * on), steps = Math.max(1, Math.ceil(on - .02 - lean));
        if (since) {
          due = since + steps * refresh;
          earliest = lean < .04 ? due - refresh / 2 : time;
        }
        // Trying timers again after they ran late, it wakes a refresh sooner: late again, it still asks in time.
        // Decoration wakes as much sooner as the last two timers both ran late.
        const ahead = due - .6 * refresh;
        const wake = ahead - (even ? (lateFor > 1000 ? refresh : 0) : lags.length ? Math.max(0, Math.min(...lags)) : 0);
        if (!since || due - stamp < 1.5 * refresh || (even && now < lateUntil) || (even ? wake : ahead) - now < 1) {
          ask(callback);
        }
        else if (!probed && now - display.noted > 1000 && now - stamp < refresh * .9) {
          probing = probed = true;
          ask((at, on) => on ? callback(at, on) : plan());   // the frame, if it is due
        } else {
          const set = Math.max(now, wake);
          timer = setTimeout(() => {
            const late = performance.now() - wake > refresh * .45;
            lags.push(performance.now() - set);
            if (lags.length > 2) lags.shift();
            if (late) lateUntil = performance.now() + lateFor;
            lateFor = late ? Math.min(lateFor * 2, 16000) : 1000;
            ask(callback);
          }, set - now);
        }
      };
      plan();
      return {
        cancel() { clearTimeout(timer); cancelAnimationFrame(raf); timer = raf = 0; },
        get waiting() { return timer !== 0 || probing; },
      };
    }

    // A loop that asks only for the frames it draws on: next(callback) runs callback(now) on the frame at which the
    // loop is next due at its rate, and stop() calls that off. due(now) is the same gate, for frames the loop asked
    // for itself. Called again while a frame is pending, it keeps that frame if the screen has been asked for it
    // (asked again, it would come a refresh later) or if it is due no later, and runs the latest callback on it.
    // { even: false } is for decoration, as for request.
    function loop(rate = 'action', { even = true } = {}) {
      const space = spacer(rate);
      let drawn = -Infinity, asked = null, at = 0, then = null;
      const due = now => {
        if (now - drawn < space(display.interval)) return false;
        drawn = now;
        return true;
      };
      const run = now => {
        if (!due(now)) { asked = request(at = drawn + space(display.interval), run, even); return; }
        asked = null;
        then(now);
      };
      function next(callback) {
        then = callback;
        const time = drawn + space(display.interval);
        if (asked && (!asked.waiting || time >= at)) return;
        asked?.cancel();
        asked = request(at = time, run, even);
      }
      return {
        next, due,
        stop() { asked?.cancel(); asked = null; },
        get pending() { return asked !== null; },
      };
    }

    // A frame, and whether it is the refresh after the last one seen
    function seen(now, next) {
      if (now <= stamp) return;
      display.see(now, now - stamp, next);
      stamp = now;
    }
    // A frame seen by other means, asked for on the frame at previous
    const note = (at, previous) => seen(at, previous >= stamp);
    return { pacer, frameAt, loop, note };
  }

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
  // requestAnimationFrame asks for a page frame on every refresh while it watches, so a watch ends after WATCH_MS
  // whatever its frames do. A window of frames is slow when half of them take about one and a half screen refreshes
  // or more, or a fifth take well over two; two slow windows in a row, or one that is stalled outright, step the
  // level down. So do two gaps of a second or more in one watch: one is a chapter building something once, but
  // a second is a chapter that can't draw more than a frame a second.
  const WINDOW_FRAMES = 45, WINDOW_MS = 1500, WINDOWS = 2, WATCH_MS = 8000;
  const REFRESH = 1000 / 60;   // faster screens are held to this too: 60 frames a second is smooth
  let target = REFRESH;
  let watching = 0, windowsLeft = 0, previous = 0, windowStart = 0, strikes = 0, lastWatch = -Infinity;
  let watchEnds = 0, gaps = 0;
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
    let verdict = null;
    // The first gap of a second or more is one long job, not a frame rate: start the window over. (The tab coming
    // back starts a new watch, below.)
    if (previous && now - previous > 1000) {
      if (gaps++) verdict = 'stalled';
      else { deltas = []; windowStart = now; }
    } else if (previous) {
      deltas.push(now - previous);
      pace.note(now, previous);
    }
    previous = now;
    if (!verdict && (deltas.length >= WINDOW_FRAMES || now - windowStart >= WINDOW_MS)) verdict = judge();
    if (verdict) {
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
    if (windowsLeft > 0 && now < watchEnds) watching = requestAnimationFrame(frameTick);
  }
  function watch(force = false) {
    const now = performance.now();
    if (forced || level === 0 || watching || (!force && now - lastWatch < 4000)) return;
    lastWatch = now;
    windowsLeft = WINDOWS;
    previous = gaps = 0;
    deltas = [];
    // Skip the first quarter second: a chapter's first frames decode pictures and build layers once.
    setTimeout(() => {
      if (watching) return;
      windowStart = performance.now();
      watchEnds = windowStart + WATCH_MS;
      watching = requestAnimationFrame(frameTick);
    }, 250);
  }
  const hud = query.has('perfhud');
  // With the HUD, what the page's drawing surfaces hold: each canvas with pixels, shown or kept by a script, at four
  // bytes a pixel (twice for WebGL, which draws to one buffer while showing another), and each bitmap until it is
  // closed. A phone reloads a page that outgrows its memory, so this should drop back as each chapter is left. This
  // script runs before the recap's others, so it sees every surface they make.
  const surfaces = [];
  if (hud && window.HTMLCanvasElement && window.WeakRef) {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const context = getContext.call(this, type, ...rest);
      if (context && !this.hudBuffers) {
        this.hudBuffers = /webgl/.test(type) ? 2 : 1;
        surfaces.push(new WeakRef(this));
      }
      return context;
    };
    const createImageBitmap = window.createImageBitmap;
    if (createImageBitmap) {
      window.createImageBitmap = function (...args) {
        return createImageBitmap.apply(this, args).then(bitmap => {
          bitmap.hudBuffers = 1;
          surfaces.push(new WeakRef(bitmap));
          return bitmap;
        });
      };
    }
  }
  function heldBySurfaces() {
    let bytes = 0;
    for (let i = surfaces.length - 1; i >= 0; i--) {
      const surface = surfaces[i].deref();
      if (!surface) surfaces.splice(i, 1);
      else bytes += surface.width * surface.height * 4 * surface.hudBuffers;
    }
    const players = [...document.querySelectorAll('video[src]')].filter(video => video.readyState >= 2).length;
    return `${Math.round(bytes / 1048576)} MB drawn · ${players} video`;
  }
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
    // Back in view: a frame the governor was waiting for comes after the time away, which says nothing about the
    // phone. Watch afresh.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      cancelAnimationFrame(watching);
      watching = 0;
      watch(true);
    });
    if (hud) showHud();
  });

  // ?perfhud: the level, the frame rate and the drawing surfaces' memory, for checking a phone in hand.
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
          `worst ${Math.round(worst)} ms · ${heldBySurfaces()}`;
        frames = worst = 0;
        since = now;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
})();
