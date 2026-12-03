(() => {
  const frame = document.getElementById('frame');
  // what story.js built: whose Wrapped this is, and the approved facts the share image may show
  const story = window.story || { donorId: '', displayName: 'BYU Athletics', shareTitle: 'BYU Athletics Wrapped', shareStats: [], sharing: { allowed: true }, sections: [] };
  const slides = [...frame.querySelectorAll('.slide')];
  const nav = document.getElementById('progress');
  const toast = document.getElementById('toast');
  let cur = 0, elapsed = 0, last = null, paused = false, muted = false, closed = false;
  let tickRaf = 0;
  let introAnims = [], idleAnims = [], introRunning = false, awaitingScroll = false;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Shared links ----------
  // Every story page has a key, its s-… class. A shared link is story.html?d=<donor>&s=<key>; opening one
  // shows just that page, marked as someone else's, built without the donor's private pages (story.js).
  const keyOf = s => (s.className.match(/\bs-([a-z0-9-]+)/) || [, 'welcome'])[1];
  const sharedKey = (new URLSearchParams(location.search).get('s') || '').split('.')[0];
  const sharedIndex = /^[a-z0-9-]{1,24}$/.test(sharedKey) ? slides.findIndex(s => s.classList.contains('s-' + sharedKey)) : -1;
  const shared = sharedIndex > 0;
  function shareUrl() {
    if (shared) { const u = new URL(location.href); u.searchParams.delete('c'); return u.href; }
    const u = new URL(location.href);
    u.search = '';
    u.searchParams.set('d', story.donorId);
    u.searchParams.set('s', keyOf(slides[cur]));
    return u.href;
  }

  const segs = slides.map((_, i) => {
    const b = document.createElement('button');
    b.className = 'seg';
    b.setAttribute('aria-label', 'Go to slide ' + (i + 1));
    b.innerHTML = '<span class="fill"></span>';
    b.addEventListener('click', e => { e.stopPropagation(); go(i); });
    nav.appendChild(b);
    return b;
  });
  const fills = segs.map(s => s.querySelector('.fill'));

  const videoOf = i => slides[i].querySelector('video');
  // Decode a slide's images ahead of time, so a big one (like the MVP card) doesn't decode in the middle
  // of its slide's entrance animation, and start loading its embeds (an Instagram post takes a moment)
  const warm = s => {
    if (!s) return;
    s.querySelectorAll('img').forEach(img => img.decode && img.decode().catch(() => {}));
    s.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
  };

  function go(i) {
    if (shared && i !== sharedIndex) return;   // a shared link shows its one slide
    if (introRunning) {
      if (awaitingScroll && i === cur + 1) finishIntro(i);
      return;
    }
    if (i < 0 || i >= slides.length) return;
    frame.dispatchEvent(new CustomEvent('slideleave', { detail: slides[cur] }));   // slides.js notes where it got to
    watch(null);
    const old = videoOf(cur); if (old) old.pause();
    cur = i; elapsed = 0; last = null;
    slides.forEach((s, k) => {
      s.classList.toggle('before', k < cur);
      s.classList.remove('active');
    });
    void frame.offsetWidth;                 // restart the slide's animations
    slides[cur].classList.add('active');
    warm(slides[cur]); warm(slides[cur + 1]);
    segs.forEach((s, k) => {
      s.classList.toggle('done', k < cur);
      s.classList.toggle('current', k === cur);
      fills[k].style.transform = 'scaleY(0)';
    });
    frame.classList.toggle('light', slides[cur].dataset.tone === 'light');
    frame.classList.toggle('hold', slides[cur].hasAttribute('data-hold'));   // stays up, no progress bar
    tip.slideChanged();
    sky.showing(cur === 0);
    setPaused(false);
    const v = videoOf(cur);
    // a phone that won't play it with sound still shows it, silently
    if (v) { v.currentTime = 0; v.muted = muted; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
    sound.showing(v);   // its sound comes up, and the music ducks under it
  }

  const pauseAnims = (anims, p) => anims.forEach(a => {
    if (p && a.playState === 'running') a.pause();
    if (!p && a.playState === 'paused') a.play();
  });

  function setPaused(p) {
    paused = p;
    frame.classList.toggle('paused', p);
    pauseBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
    if (introRunning) pauseAnims(introAnims, p);
    pauseAnims(idleAnims, p);
    tip.pause(p);
    sound.pause(p || !!watching);
    const v = videoOf(cur);
    if (v) p ? v.pause() : v.play().catch(() => {});
    if (p) { cancelAnimationFrame(tickRaf); tickRaf = 0; last = null; }
    else requestTick();
  }

  function requestTick() {
    if (!tickRaf && !paused && !closed && !document.hidden) tickRaf = requestAnimationFrame(tick);
  }

  function tick(t) {
    tickRaf = 0;
    if (paused || closed || document.hidden) { last = null; return; }
    const dt = last == null ? 0 : Math.min(t - last, 100); last = t;   // capped: a frame after the page was hidden counts as one frame
    let prog = 0;
    const v = videoOf(cur);
    if (v && isFinite(v.duration) && v.duration > 0) {
      prog = v.currentTime / v.duration;
      if (v.ended) prog = 1;
    } else if (slides[cur].hasAttribute('data-hold')) {
      prog = 0;                             // a held slide stays until the viewer moves on
    } else {
      if (!paused && !closed && !introRunning && !watching) elapsed += dt;
      prog = elapsed / (+slides[cur].dataset.duration || 6000);
    }
    if (prog >= 1) {
      prog = 1;
      if (cur < slides.length - 1) go(cur + 1);
      else if (!paused) setPaused(true);
    }
    fills[cur].style.transform = `scaleY(${prog})`;
    if (!slides[cur].hasAttribute('data-hold') || v) requestTick();
  }

  // Tap to pause, swipe up/down to move between slides
  let startY = null, startX = null;
  frame.addEventListener('pointerdown', e => {
    if (closed || e.target.closest('button, a')) return;
    startY = e.clientY; startX = e.clientX;
  });
  frame.addEventListener('pointerup', e => {
    if (startY == null) return;
    const dy = e.clientY - startY, dx = e.clientX - startX;
    startY = null;
    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) go(dy < 0 ? cur + 1 : cur - 1);
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      if (watching || performance.now() < backAt) watch(null);   // a tap back from an embed only resumes the story
      else if (!frame.classList.contains('hold')) setPaused(!paused);
    }
  });

  // ---------- Watching an embed ----------
  // The favorite-moment slide embeds an Instagram reel, which is Instagram's own page in a frame: this page
  // can't see its video play or stop, and can't pause it. What it can see is a tap going into the frame
  // (the page loses focus to it). From then until the viewer taps back on the story or moves on, the
  // slide's timer stops and the music pauses. Coming back reloads the post, the one way to stop its video.
  let watching = null, backAt = 0;   // the frame being watched; until when a tap counts as coming back
  function watch(f) {
    if (f === watching) return;
    if (watching) watching.src = watching.src;
    watching = f;
    sound.pause(paused || !!watching);
  }
  addEventListener('blur', () => {
    const f = document.activeElement;
    if (!closed && f && f.tagName === 'IFRAME' && slides[cur].contains(f)) watch(f);
  });
  addEventListener('focus', () => { if (watching) { watch(null); backAt = performance.now() + 600; } });

  // Mouse wheel / trackpad scroll
  let wheelLock = false;
  frame.addEventListener('wheel', e => {
    e.preventDefault();
    if (closed || wheelLock || Math.abs(e.deltaY) < 20) return;
    wheelLock = true;
    go(e.deltaY > 0 ? cur + 1 : cur - 1);
    setTimeout(() => wheelLock = false, 700);
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (closed) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
    if (e.key === ' ' && !e.target.closest('button, a') && !frame.classList.contains('hold')) { e.preventDefault(); setPaused(!paused); }
  });

  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('show'), 1600);
  }

  const pauseBtn = document.getElementById('pause');
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  const muteBtn = document.getElementById('mute');
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    slides.forEach((_, i) => { const v = videoOf(i); if (v) v.muted = muted; });
    muteBtn.querySelector('.on').style.display = muted ? 'none' : '';
    muteBtn.querySelector('.off').style.display = muted ? '' : 'none';
    muteBtn.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    sound.mute(muted);
    showToast(muted ? 'Sound off' : 'Sound on');
  });

  // ---------- Share ----------
  // Where the device can share files, the share button sends a story-sized "Season Wrapped" image. Images are
  // what bring up Instagram (Stories, Feed, Messages), Messages and Photos in the share sheet; a bare link
  // doesn't. Otherwise it shares the link, or copies it. The image is made ahead of time, because phones only
  // allow share() straight from a tap.
  const shareCard = (() => {
    let file = null, making = null;
    const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
    const value = (sel, fallback) => { const el = frame.querySelector(sel); return el ? Number(el.dataset.value).toLocaleString('en-US') : fallback; };
    const NAVY = '#06142B', WHITE = '#FFFFFF', LIGHT = '#A9D1FA', COND = 'extra-condensed';   // a deep navy, so the Y's royal oval reads on it

    async function make() {
      const W = 1080, H = 1920, c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      await Promise.all([`900 ${COND} 100px Archivo`, '800 40px Archivo', '700 40px Archivo']
        .map(f => document.fonts.load(f).catch(() => {})));
      const [wordtext, logo] = await Promise.all([load('byu-wordtext.png'), load('byu-stretch-y.png')]);

      // The facts the story's pages approved for sharing (never gift amounts); up to four, two by two
      const stats = (story.shareStats.length ? story.shareStats : [[2026, 'Season']]).slice(0, 4)
        .map(([n, label]) => [Number(n).toLocaleString('en-US'), label]);

      // text helpers: wide-tracked caps (drawn letter by letter, since canvas letter-spacing isn't everywhere),
      // shrinking to fit a width, and condensed display type that shrinks to fit
      function tracked(text, x, y, size, color, weight = 800, track = .3, maxW = Infinity) {
        const chars = [...text.toUpperCase()];
        let w;
        do {
          g.font = `${weight} ${size}px Archivo`;
          w = chars.reduce((sum, ch) => sum + g.measureText(ch).width, 0) + size * track * (chars.length - 1);
          if (w > maxW) size -= 1;
        } while (w > maxW && size > 12);
        g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        const gap = size * track;
        let cx = x - w / 2;
        for (const ch of chars) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + gap; }
      }
      function display(text, x, y, size, color, maxW) {
        g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        let s = size;
        do { g.font = `900 ${COND} ${s}px Archivo`; s -= 4; } while (g.measureText(text).width > maxW && s > 20);
        g.fillText(text, x, y);
      }

      // background: flat BYU navy (so the PNG stays small)
      g.fillStyle = NAVY; g.fillRect(0, 0, W, H);

      // One column, centered both ways: the wordmark, "2026 Season Wrapped", the logo, the four stats.
      // CAP is the stat numbers' cap height, ROW the step from one stat row to the next, STATS the block's height.
      const mw = 720, mh = Math.round(mw * 360 / 1370);   // the lockup, laid out as in styles.css (.wordmark)
      const LOGO = 460, LOGO_H = Math.round(LOGO * logo.height / logo.width), CAP = 108, ROW = 250;
      const ROWS = Math.ceil(stats.length / 2), STATS = (ROWS - 1) * ROW + CAP + 48;
      let y = Math.round((H - (mh + 74 + 90 + LOGO_H + 110 + STATS)) / 2);

      // the lockup: the lettering tinted white (its PNG is black on clear), then the official Y beside it in its own colors
      const tint = document.createElement('canvas');
      tint.width = mw; tint.height = mh;
      const t = tint.getContext('2d');
      t.drawImage(wordtext, mw * (1 - .5693), 0, mw * .5693, mh); t.globalCompositeOperation = 'source-in'; t.fillStyle = WHITE; t.fillRect(0, 0, mw, mh);
      t.globalCompositeOperation = 'source-over';
      const yh = mh * .944;
      t.drawImage(logo, 0, mh * .028, yh * logo.width / logo.height, yh);
      g.drawImage(tint, (W - mw) / 2, y);
      y += mh + 74;
      tracked('2026 Athletics Wrapped', W / 2, y, 40, LIGHT);
      y += 90;

      // the Y
      g.drawImage(logo, (W - LOGO) / 2, y, LOGO, LOGO_H);
      y += LOGO_H + 110;

      // the stats, two by two, split by hairlines
      g.fillStyle = 'rgba(255,255,255,.22)';
      if (stats.length > 1) g.fillRect(W / 2 - 1, y - 12, 2, STATS + 24);
      for (let r = 1; r < ROWS; r++) g.fillRect(W / 2 - 390, y + r * ROW - ROW / 2 + CAP / 2 - 1, 780, 2);
      stats.forEach(([n, label], i) => {
        const x = stats.length === 1 ? W / 2 : W / 2 + (i % 2 ? 215 : -215), top = y + Math.floor(i / 2) * ROW;
        display(n, x, top + CAP, 150, WHITE, 380);
        tracked(label, x, top + CAP + 48, 30, LIGHT, 700, .22, 400);
      });

      const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
      return new File([blob], 'byu-athletics-wrapped-2026.png', { type: 'image/png' });
    }

    return {
      prepare() { return making ||= make().then(f => (file = f)).catch(() => null); },
      get file() { return file; },
    };
  })();

  document.getElementById('share').addEventListener('click', async () => {
    tip.hide();
    // Hold the story while the share sheet is up (and while they're off in another app posting it), then pick
    // up where it was. If they'd paused it themselves, it stays paused.
    const wasPaused = paused;
    setPaused(true);
    // the link opens the slide being shared; the image (when the device can send one) is for Instagram and co.
    const title = story.shareTitle, url = shareUrl(), file = shareCard.file;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file], url })) await navigator.share({ files: [file], url, title });
      else if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); showToast('Link copied'); }
    } catch (e) {
      if (e && e.name !== 'AbortError') showToast('Sharing isn’t available here');   // AbortError: they closed the sheet
    }
    if (document.hidden) await new Promise(ok => document.addEventListener('visibilitychange', ok, { once: true }));
    if (!wasPaused && !closed) setPaused(false);
    shareCard.prepare();   // in case it wasn't ready yet
  });

  // ---------- Fan-type pennant lettering ----------
  // Real felt pennants taper their lettering with the felt: big at the pole, smaller toward the tip. Each
  // letter is sized to the pennant's height where it sits and set on its gently drooping middle, using the
  // real glyph widths once the font has loaded, so any fan-type name fits.
  (async () => {
    const word = frame.querySelector('.pn-word');
    if (!word) return;
    try { await document.fonts.ready; } catch (_) {}
    const NS = 'http://www.w3.org/2000/svg';
    const [x0, top0, bot0, tipX, tipY] = [72, 5, 255, 624, 140];   // the felt body's edges, in its viewBox units
    const top = x => top0 + (x - x0) * (tipY - top0) / (tipX - x0);
    const bot = x => bot0 + (x - x0) * (tipY - bot0) / (tipX - x0);
    const END = x0 + .7 * (tipX - x0);   // the word ends ~70% along, so the taper stays gentle and the tail letters stay big
    // Lay the word out with every letter's size a fixed share k of the pennant's height where it sits
    function layout(k) {
      word.textContent = '';
      let x = 92;
      for (const ch of word.dataset.word.toUpperCase()) {
        const t = document.createElementNS(NS, 'tspan');
        t.textContent = ch;
        word.append(t);
        let size = k * (bot(x) - top(x)), w = 0;
        for (let i = 0; i < 3; i++) {                                 // settle on the size at the letter's middle
          t.setAttribute('font-size', size.toFixed(2));
          w = t.getComputedTextLength();
          size = k * (bot(x + w / 2) - top(x + w / 2));
        }
        t.setAttribute('font-size', size.toFixed(2));
        w = t.getComputedTextLength();
        t.setAttribute('x', x.toFixed(1));
        t.setAttribute('y', ((top(x + w / 2) + bot(x + w / 2)) / 2 + size * .35).toFixed(1));   // centered on the middle line
        x += w + size * .03;
      }
      return x;
    }
    // ...and pick the share that lands the word's end at END (never more than the felt allows)
    let lo = .2, hi = .74;
    for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if (layout(k) > END) hi = k; else lo = k; }
    layout(lo);
  })();

  // ---------- "Share your story here!" tip ----------
  // A white bubble that springs up over the share button (which hops along with it) the first time
  // the games slide shows. It leaves a few seconds later, or straight away if the viewer moves on
  // or taps share.
  const tip = (() => {
    const el = document.getElementById('share-tip'), btn = document.getElementById('share');
    const slide = null;   // the "share here" bubble is switched off: the share button speaks for itself
    const IN = 2600, STAY = 3200;   // ms after the slide opens; ms it stays up
    let anims = [], shown = false;
    const clear = () => { anims.forEach(a => a.cancel()); anims = []; };

    function show() {
      shown = true;
      anims = [
        el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.6)' }, { opacity: 1, transform: 'translateY(0px) scale(1)' }],
          { duration: 450, delay: IN, easing: 'cubic-bezier(.3,1.5,.55,1)', fill: 'both' }),
        btn.animate([{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.15)', offset: .35 }, { transform: 'none' }],
          { duration: 520, delay: IN, easing: 'ease-out' }),
      ];
      const stay = frame.animate([], { duration: IN + 450 + STAY });
      anims.push(stay);
      stay.finished.then(hide).catch(() => {});
      if (paused) pauseAnims(anims, true);
    }

    function hide() {
      if (!anims.length) return;
      const cs = getComputedStyle(el);
      if (+cs.opacity < .01) return clear();   // it hadn't shown yet
      const out = el.animate([{ opacity: cs.opacity, transform: cs.transform }, { opacity: 0, transform: 'translateY(6px) scale(.85)' }],
        { duration: 220, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      clear();
      anims = [out];
      out.finished.then(clear).catch(() => {});
    }

    return {
      slideChanged() { if (shared) return; if (slides[cur] === slide) { if (!shown) show(); } else hide(); },
      hide,
      pause: p => pauseAnims(anims, p),
      reset: clear,
    };
  })();

  // ---------- Intro ----------
  // HEYYYYYY sweep → Hey → <name> → a flash and starbursts over the greeting → it whisks off →
  // a beat of black → the Y flies in → its title → scroll cue
  const sweepEl = frame.querySelector('.sweep');
  const greetEl = frame.querySelector('.greeting');
  const heyEl = frame.querySelector('.hey > span');
  const nameEl = frame.querySelector('.name > span');
  const cueEl = frame.querySelector('.cue > span');
  const hitEl = frame.querySelector('.intro-hit');      // the impact drawings; moves as one
  const burstEl = frame.querySelector('.hit-burst');
  const flashEl = frame.querySelector('.intro-flash');
  const ballEl = frame.querySelector('.intro-ball');
  const floatEl = frame.querySelector('.ball-float');
  const titleEl = frame.querySelector('.intro-title');
  const logoEl = frame.querySelector('.ball-logo');
  const ACCENT = '#3D93EA', WHITE = '#FFFFFF';
  let introRun = 0;

  // Impact starbursts: three hand-drawn-looking variations, blue spikes with white ones inside
  const bursts = (() => {
    let seed = 11;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const star = (spikes, inner, outer, turn) => {
      let d = '';
      for (let i = 0; i < spikes * 2; i++) {
        const tip = i % 2 === 0;
        const a = (i + (tip ? rand() * .6 - .3 : 0)) / (spikes * 2) * Math.PI * 2 + turn;
        const r = tip ? outer * (.55 + rand() * .45) : inner * (.75 + rand() * .5);
        d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1);
      }
      return d + 'Z';
    };
    return [0, 1, 2].map(k => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = `<path class="accent" d="${star(15, 24, 100, k * .7)}"/><path class="white" d="${star(11, 14, 66, k * .7 + .2)}"/>`;
      burstEl.append(g);
      return g;
    });
  })();

  // Speed lines: streaks of sky streaming past as the camera flies after the ball. Their motion is
  // the camera's, read off the screen every frame. The sky is still, so while the kickoff scene
  // whisks away the lines move exactly with it. The ball flies right at CRUISE, so while it rolls
  // in they move like the ball minus that flight (fast and angled as the camera catches up,
  // easing to level), and once it's in place they stream straight past at CRUISE. In the black
  // beat between, the camera coasts.
  const sky = (() => {
    const canvas = frame.querySelector('.sky-lines');
    const ctx = canvas.getContext('2d');
    const CRUISE = 1.8, MAX = 5;   // the ball's flying speed and the camera's top speed, in screen widths a second
    const rand = (a, b) => a + Math.random() * (b - a);
    const shift = el => { const t = getComputedStyle(el).transform; const m = t === 'none' ? new DOMMatrix() : new DOMMatrix(t); return [m.e, m.f]; };
    let W = 0, H = 0, raf = 0, last = 0, lines = [], vx = 0, vy = 0, goal = [0, 0];
    let prevHit, prevBall, ballStart, ballMoving = false, settled = false, offAt = 0;

    function resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(resize).observe(canvas);

    const streak = speed => Math.min(.55 * W, Math.max(.06 * W, speed * .11));   // longer streaks the faster we go

    // Somewhere on screen, or (upstream) just off the edge the motion will carry it in from
    function place(l, upstream) {
      l.x = rand(0, W); l.y = rand(0, H);
      const s = Math.hypot(vx, vy);
      if (!upstream || s < 1) return;
      const ux = vx / s, uy = vy / s;
      const back = Math.min(ux > 0 ? l.x / ux : ux < 0 ? (l.x - W) / ux : Infinity,
                            uy > 0 ? l.y / uy : uy < 0 ? (l.y - H) / uy : Infinity) + streak(s) * l.lk;   // just off screen
      l.x -= ux * back; l.y -= uy * back;
    }

    function step(dt) {
      let t = null;
      if (settled) t = [-CRUISE * W, 0];   // the ball is in place: steady flight, nothing left to read
      else {
        const hit = shift(hitEl), ball = shift(ballEl);
        ballMoving ||= Math.hypot(ball[0] - ballStart[0], ball[1] - ballStart[1]) > .5;
        if (ballMoving) t = [(ball[0] - prevBall[0]) / dt - CRUISE * W, (ball[1] - prevBall[1]) / dt];
        else if (hit[0] !== prevHit[0] || hit[1] !== prevHit[1]) t = [(hit[0] - prevHit[0]) / dt, (hit[1] - prevHit[1]) / dt];
        settled = ballMoving && !ball[0] && !ball[1];
        prevHit = hit; prevBall = ball;
      }
      if (t) { const s = Math.hypot(t[0], t[1]), k = Math.min(1, MAX * W / (s || 1)); goal = [t[0] * k, t[1] * k]; }
      const ease = 1 - Math.exp(-dt / .08);   // smooths out frame-to-frame jitter
      vx += (goal[0] - vx) * ease; vy += (goal[1] - vy) * ease;
      for (const l of lines) {
        l.x += vx * l.k * dt; l.y += vy * l.k * dt;
        const off = l.x < -.6 * W || l.x > 1.6 * W || l.y < -.6 * W || l.y > H + .6 * W;
        const ahead = (l.x - W / 2) * vx + (l.y - H / 2) * vy > 0;   // past the middle, going away
        if (off && ahead || l.x < -2 * W || l.x > 3 * W || l.y < -2 * W || l.y > H + 2 * W) place(l, true);
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      const s = Math.hypot(vx, vy);
      if (s < 1) return;
      const ux = vx / s, uy = vy / s, len = streak(s);
      ctx.lineCap = 'round';
      for (const l of lines) {
        const tail = len * l.lk, tx = l.x - ux * tail, ty = l.y - uy * tail;
        const g = ctx.createLinearGradient(tx, ty, l.x, l.y);
        g.addColorStop(0, l.gold ? 'rgba(61,147,234,0)' : 'rgba(255,255,255,0)');
        g.addColorStop(1, l.gold ? 'rgba(61,147,234,.8)' : 'rgba(255,255,255,.5)');
        ctx.strokeStyle = g; ctx.lineWidth = l.w;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(l.x, l.y); ctx.stroke();
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      if (offAt && now > offAt) { cancelAnimationFrame(raf); raf = 0; return; }   // slide 1 has slid away: stop
      if (!dt || frame.classList.contains('paused')) return;
      step(dt); draw();
    }

    return {
      start() {   // call once the whisk and the ball's roll-in are set up
        if (reduceMotion) return;
        cancelAnimationFrame(raf);
        resize();
        vx = vy = 0; goal = [0, 0]; ballMoving = settled = false; offAt = 0;
        prevHit = shift(hitEl); prevBall = ballStart = shift(ballEl);
        lines = Array.from({ length: 14 }, (_, i) => {
          const l = { k: rand(.75, 1.3), lk: rand(.7, 1.3), w: rand(1.4, 2.4), gold: i % 3 === 0 };   // k: depth, lk: length
          place(l, false);
          return l;
        });
        last = performance.now();
        raf = requestAnimationFrame(tick);
      },
      stop() { cancelAnimationFrame(raf); raf = 0; lines = []; ctx.clearRect(0, 0, W, H); },
      // go() says whether the first slide is up. Leaving it, the lines keep streaming through the
      // 0.6s slide transition and then stop; coming back, they pick up again.
      showing(on) {
        if (!lines.length) return;   // not started yet (or stopped for a restart)
        if (!on) { offAt ||= performance.now() + 700; return; }
        offAt = 0;
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      },
    };
  })();

  async function runIntro() {
    introAnims.forEach(a => a.cancel());
    idleAnims.forEach(a => a.cancel());
    introAnims = []; idleAnims = [];
    sky.stop();
    const run = ++introRun;
    introRunning = true; awaitingScroll = false;
    frame.classList.add('intro');
    try { await document.fonts.ready; } catch (_) {}
    if (run !== introRun) return;

    const W = frame.clientWidth, H = frame.clientHeight;
    const pos = { // offsets from center
      heyMid:    [-0.035 * W, 0.008 * H],   // quick in-between hop, a little off the straight path
      heyFinal:  [-0.15 * W, -0.048 * H],
      nameStart: [-0.05 * W,  0.10 * H],
      nameMid:   [-0.01 * W,  0.094 * H],
      nameFinal: [ 0.12 * W,  0.044 * H],
      cue:       [ 0,         0.335 * H],   // under the Y
    };
    const t = (x, y, s = 1) => `translate(${x}px, ${y}px) scale(${s})`;
    const add = (el, kf, opts) => { const a = el.animate(kf, { fill: 'both', ...opts }); introAnims.push(a); return a; };
    let at = 1000; // after the start screen fades to black

    if (!reduceMotion) {
      // 1. HEYYYYYY sweeps in from the right and all the way off the left
      const travel = W + sweepEl.offsetWidth + sweepEl.offsetHeight * .2; // extra so the skewed edge clears
      add(sweepEl, [
        { transform: 'translate(0, -50%) skewX(-6deg)' },
        { transform: `translate(${-travel}px, -50%) skewX(-6deg)` }
      ], { duration: 2000, delay: at, easing: 'cubic-bezier(.7,0,1,.4)' });
      at += 2000 + 40;
    }
    const snap = (el, x, y, color = WHITE) => add(el, [
      { opacity: 1, transform: t(x, y), color },
      { opacity: 1, transform: t(x, y), color }
    ], { duration: 1, delay: at, fill: 'forwards' });
    const pop = (el, x, y) => add(el, [
      { opacity: 0, transform: t(x, y, .4), color: ACCENT },
      { opacity: 1, transform: t(x, y, 1.12), color: ACCENT, offset: .6 },
      { opacity: 1, transform: t(x, y, 1), color: ACCENT }
    ], { duration: 220, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });

    // Idle pulse: grows and shrinks in place. Kept out of introAnims (in idleAnims) so it
    // follows the pause state on its own.
    const pulse = (el, x, y) => idleAnims.push(el.animate([
      { transform: t(x, y) },
      { transform: t(x, y, 1.06) }
    ], { duration: 800, delay: at, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));

    // 2. Blue "Hey" pops in at center, hops a step off, then snaps up-left in white
    pop(heyEl, 0, 0);
    at += 220 + 50;
    snap(heyEl, ...pos.heyMid, ACCENT);
    at += 70;
    snap(heyEl, ...pos.heyFinal);
    at += 30;

    // 3. Blue "there" pops in low-left, hops a step off, then snaps to center-right in white
    pop(nameEl, ...pos.nameStart);
    at += 220 + 80;
    snap(nameEl, ...pos.nameMid, ACCENT);
    at += 70;
    snap(nameEl, ...pos.nameFinal);
    at += 80;

    // Both words start their idle pulse together
    if (!reduceMotion) { pulse(heyEl, ...pos.heyFinal); pulse(nameEl, ...pos.nameFinal); }

    // 4. A beat later, the kickoff: a white flash and starbursts over the greeting, which shakes with
    //    them, and then the camera whips away. With reduced motion the flash is skipped: the greeting
    //    holds a moment, then moves on.
    at += 900;
    let whisked = false;
    const whisk = () => { if (!whisked && run === introRun) { whisked = true; outro(); } };
    const F = 1000 / 24;   // stop-motion frame length
    if (reduceMotion) {
      const hold = frame.animate([], { duration: at + 1200 });
      introAnims.push(hold);
      hold.finished.then(whisk).catch(() => {});
    } else {
      add(hitEl, [{ opacity: 1 }, { opacity: 1 }], { duration: 1, delay: at });
      impact(at);
      const kick = frame.animate([], { duration: at + 11 * F + 40 });
      introAnims.push(kick);
      kick.finished.then(whisk).catch(() => {});
    }
    if (paused) { pauseAnims(introAnims, true); pauseAnims(idleAnims, true); }

    // The kickoff, from `base` ms. Stop-motion timing: every drawing is held for two frames. Frames
    // 1-2 flash white, 3-10 are four starbursts with a shake and a zoom punch, and then everything
    // flicks away, so the bursts go flying off with the greeting.
    function impact(base) {
      const hold = (el, steps, from, to) => add(el, [
        ...steps.map(([f, kf]) => ({ ...kf, offset: (f - from) / (to - from), easing: 'steps(1, end)' })),
        { ...steps.at(-1)[1], offset: 1 }
      ], { duration: (to - from) * F, delay: base + from * F, fill: 'none' });
      hold(flashEl, [[1, { opacity: 1 }]], 1, 3);
      for (const word of [heyEl, nameEl]) hold(word, [[1, { color: '#000' }]], 1, 3);   // dark on the white
      [[3, bursts[0], 'none'], [5, bursts[1], 'none'], [7, bursts[2], 'none'], [9, bursts[0], 'rotate(24deg)']]
        .forEach(([f, g, transform]) => hold(g, [[f, { opacity: 1, transform }]], f, f + 2));
      hold(burstEl, [[3, { scale: .7 }], [5, { scale: 1 }], [7, { scale: 1.12 }], [9, { scale: 1.2 }]], 3, 11);
      hold(hitEl, [[3, { scale: 1.06 }], [5, { scale: 1.035 }], [7, { scale: 1.015 }], [9, { scale: 1 }]], 3, 11);
      const a = .022 * W;
      const shake = [[3, a, -.7 * a], [5, -.9 * a, .5 * a], [7, .6 * a, -.4 * a], [9, -.3 * a, .2 * a]]
        .map(([f, x, y]) => [f, { translate: `${x}px ${y}px` }]);
      hold(hitEl, shake, 3, 11);
      hold(greetEl, shake, 3, 11);
    }

    function outro() {
      at = 0;

      // 5. On the kick the camera whips right and up: the bursts and the greeting flick away down
      //    and to the left, speeding up all the way off screen
      const away = (el, from, delay) => add(el, reduceMotion
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: from }, { transform: `${from} translate(${-1.5 * W}px, ${0.35 * H}px) skewX(14deg)` }],
        { duration: reduceMotion ? 300 : 160, delay, easing: 'cubic-bezier(.45,.05,.9,.35)', fill: 'forwards' });
      if (!reduceMotion) away(hitEl, 'translateY(0%)', 0);
      away(greetEl, 'translateY(0px)', 20).finished.then(() => {
        // the words are off screen now, so their pulse can stop
        idleAnims = idleAnims.filter(a => {
          const word = a.effect.target === heyEl || a.effect.target === nameEl;
          if (word) a.cancel();
          return !word;
        });
      }).catch(() => {});
      // Speed lines stream past from the moment the camera whips, through the black, and on
      add(frame.querySelector('.sky-lines'), [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: 0 });
      at += 180 + 300;   // the exit (160ms + the greeting's 20ms lag), then a beat of black

      // 6. The Y flies in from the right, dropping a little, to the center
      const roll = { duration: reduceMotion ? 500 : 420, delay: at, easing: 'cubic-bezier(.15,.75,.3,1)' };
      add(ballEl, reduceMotion ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 1, transform: `translate(${W}px, ${-0.15 * H}px)` }, { opacity: 1, transform: 'translate(0px, 0px)' }], roll);
      sky.start();   // now that the whisk and the roll-in exist, the speed lines can follow them
      // Once it's centered, the Y fades in, then pulses
      const landed = at + roll.duration;
      add(logoEl, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 450, delay: landed, easing: 'cubic-bezier(.2,.8,.2,1)' });
      if (!reduceMotion) idleAnims.push(logoEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }],
        { duration: 800, delay: landed + 450, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
      // ...and it starts flying: a gentle bob and streaks off its back (the streaks loop in CSS,
      // and are off for reduced motion)
      // (the bob starts at rest from where the ball landed, so there's no jump)
      if (!reduceMotion) idleAnims.push(floatEl.animate([{ transform: 'translateY(0px)' }, { transform: `translateY(${-0.022 * H}px)` }],
        { duration: 950, delay: landed, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
      add(frame.querySelector('.ball-trail'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: landed });
      at += roll.duration + 100;

      // 7. "The season flew by" slides in from the left above the ball
      add(titleEl, reduceMotion ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: `translateX(${-0.08 * W}px)` }, { opacity: 1, transform: 'translateX(0px)' }],
        { duration: 550, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });
      at += 550 + 700;   // the title's slide-in, then a short beat before the cue

      // 8. Once that's had time to land, the scroll cue, and the viewer can move on
      const [cx, cy] = pos.cue;
      add(cueEl, [
        { opacity: 0, transform: `translate(${cx}px, ${cy + 14}px)` },
        { opacity: 1, transform: `translate(${cx}px, ${cy}px)` }
      ], { duration: 450, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });

      const done = frame.animate([], { duration: at + 650 });
      introAnims.push(done);
      if (paused) { pauseAnims(introAnims, true); pauseAnims(idleAnims, true); }
      done.finished.then(() => { awaitingScroll = true; }).catch(() => {});
    }
  }

  // The viewer scrolled: bring in the UI and move on to the next slide
  function finishIntro(next) {
    setTimeout(() => shareCard.prepare(), 1500);   // make the share image once the intro's animations are done
    introAnims.forEach(a => a.finish());
    // The scroll cue fades out as the slide goes, then is put away for good
    const fade = cueEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
    introAnims.push(fade);
    fade.finished.then(() => introAnims.filter(a => a.effect && a.effect.target === cueEl).forEach(a => a.cancel())).catch(() => {});
    introRunning = false; awaitingScroll = false;
    revealUI();
    go(next);
  }

  function revealUI() {
    frame.classList.remove('intro');
    elapsed = 0;
    const ease = 'cubic-bezier(.2,.8,.2,1)';
    const anim = (el, kf, delay, duration = 320) => el.animate(kf, { duration, delay, easing: ease, fill: 'backwards' });
    anim(frame.querySelector('.logo'), [{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'none' }], 0);
    anim(document.getElementById('close'), [{ opacity: 0, transform: 'scale(.3) rotate(-90deg)' }, { opacity: 1, transform: 'none' }], 30);
    segs.forEach((sg, i) => anim(sg, [{ opacity: 0, transform: 'translateX(12px)' }, { opacity: 1, transform: 'none' }], 60 + i * 30, 260));
    frame.querySelectorAll('.bottom .btn:not(#mute)').forEach((b, i) =>   // the mute button stayed up through the intro
      anim(b, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 90 + i * 40));
  }

  // ---------- Start screen gridiron ----------
  // A dark field seen from low in the stands: yard lines sliding slowly toward the viewer, mown
  // stripes between them whose brightness drifts with a smooth noise field, and a faint blue glow
  // along the horizon.
  const comb = (() => {
    const canvas = frame.querySelector('.field-bg');
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, running = false, raf = 0, t0 = 0;

    // smooth 2D value noise (stripe, time)
    const perm = new Uint8Array(512);
    (() => { const p = [...Array(256).keys()];
      for (let i = 255; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
      for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; })();
    const h = (x, y) => perm[(perm[x & 255] + y) & 255] / 255;
    const sm = t => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    function noise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
      return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
    }

    function layout() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = Math.round(canvas.clientWidth); H = Math.round(canvas.clientHeight);
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const SPEED = .055;   // yard lines a second, toward the viewer
    const N = 22;         // yard lines in view
    function draw(now) {
      if (!W || !H) return;
      const t = (now - t0) / 1000;
      const vy = H * .2, vx = W / 2;          // the horizon the lines converge toward
      const yAt = z => vy + (H - vy) / z;     // screen y of a point z "yards" (in 5s) out, z = 1 nearest
      const s = t * SPEED, shift = Math.floor(s), phase = s - shift;
      ctx.fillStyle = '#020609'; ctx.fillRect(0, 0, W, H);
      // the glow above the far end of the field
      const sky = ctx.createLinearGradient(0, vy - H * .12, 0, vy + H * .25);
      sky.addColorStop(0, 'rgba(61,147,234,0)'); sky.addColorStop(.5, 'rgba(61,147,234,.14)'); sky.addColorStop(1, 'rgba(61,147,234,0)');
      ctx.fillStyle = sky; ctx.fillRect(0, vy - H * .12, W, H * .37);
      // stripes, far to near, each one's shade drifting on its own
      for (let i = N - 1; i >= 0; i--) {
        const z1 = i + 1 - phase, z0 = z1 + 1, id = i + shift;
        const y0 = yAt(z0), y1 = Math.min(H, yAt(z1));
        const depth = Math.pow(1 / z1, .55);   // nearer stripes are brighter
        const n = noise(id * .61 + 3.7, t * .09 + id * .13);
        const v = (id % 2 ? .035 : .055) + .05 * n;
        ctx.fillStyle = `rgba(90,150,110,${(v * depth).toFixed(3)})`;
        ctx.fillRect(0, y0, W, y1 - y0 + 1);
      }
      // yard lines and hash marks
      ctx.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const z = i + 1 - phase, y = yAt(z);
        if (y > H + 4) continue;
        const a = .32 * Math.pow(1 / z, .5), w = .8 + 2.6 / z;
        ctx.strokeStyle = `rgba(241,246,252,${a.toFixed(3)})`; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
        const tick = 4 + 10 / z;
        for (const side of [-1, 1]) {
          const x = vx + side * W * .62 / z;
          ctx.beginPath(); ctx.moveTo(x, y - tick / 2); ctx.lineTo(x, y + tick / 2); ctx.stroke();
        }
      }
      // sidelines, converging on the horizon
      ctx.strokeStyle = 'rgba(241,246,252,.12)'; ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(vx + side * W * .9, H); ctx.lineTo(vx + side * W * .9 / N, yAt(N)); ctx.stroke();
      }
      // a dark vignette toward the bottom, so the buttons read
      const fade = ctx.createLinearGradient(0, H * .55, 0, H);
      fade.addColorStop(0, 'rgba(2,6,9,0)'); fade.addColorStop(1, 'rgba(2,6,9,.9)');
      ctx.fillStyle = fade; ctx.fillRect(0, H * .55, W, H * .45);
    }

    let lastDraw = 0;
    function loop(now) {
      if (!running || document.hidden) { raf = 0; return; }
      const interval = 1000 / 30, delta = now - lastDraw;   // 30 Hz is plenty for this drift
      if (delta >= interval - .5) { draw(now); lastDraw = now - Math.max(0, delta - interval) % interval; }
      raf = requestAnimationFrame(loop);
    }

    new ResizeObserver(() => {
      if (frame.classList.contains('is-picking')) { layout(); draw(performance.now()); }
    }).observe(canvas);
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(raf); raf = 0;
      if (running && !document.hidden) raf = requestAnimationFrame(loop);
    });

    return {
      start() {
        if (running) return;
        layout();
        t0 = t0 || performance.now();
        draw(performance.now());
        if (reduceMotion) return;
        running = true;
        raf = requestAnimationFrame(loop);
      },
      stop() { running = false; cancelAnimationFrame(raf); }
    };
  })();

  function openPicker() {
    closed = true; setPaused(true);
    sound.end();
    tip.reset();
    frame.classList.add('is-picking');
    comb.start();
    frame.querySelector('.choice').focus({ preventScroll: true });
  }
  document.getElementById('close').addEventListener('click', openPicker);
  function startStory() {
    // Straight back to the start: .snap turns the slide transition off, so the slides in between
    // don't sweep past on the way. It stays on until the next frame, which is when the finale
    // backdrop (slides.js) has gone too.
    sound.begin();   // the music starts with the story (browsers only let audio start from a tap like this one)
    frame.classList.add('intro', 'snap');
    introRunning = false;
    closed = false;
    go(0);
    requestAnimationFrame(() => { void frame.offsetWidth; frame.classList.remove('snap'); });
    frame.classList.remove('is-picking');
    setTimeout(comb.stop, 700);
    runIntro();
  }
  frame.querySelectorAll('.choice, [data-replay]').forEach(btn => btn.addEventListener('click', startStory));
  // previous / next page buttons (keyboard and swipe do the same)
  document.getElementById('prev').addEventListener('click', () => go(cur - 1));
  document.getElementById('next').addEventListener('click', () => { if (introRunning) { if (awaitingScroll) finishIntro(1); return; } go(cur + 1); });
  // the end page's portal actions are placeholders until the portal exists
  frame.querySelectorAll('[data-soon]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); showToast(`${a.dataset.soon}: coming with the portal`); }));

  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('page-hidden', document.hidden);
    last = null;
    if (document.hidden) { cancelAnimationFrame(tickRaf); tickRaf = 0; }
    else requestTick();
  });
  if (shared) {
    // Someone else's slide: straight to it, held there (no auto-advance, no progress bar, no start screen)
    slides[sharedIndex].setAttribute('data-hold', '');
    frame.classList.add('shared');
    history.replaceState(null, '', shareUrl());   // tidy the address (older links carry c=1)
    closed = false;
    go(sharedIndex);
    setTimeout(() => shareCard.prepare(), 1500);
  } else {
    go(0);
    openPicker();
  }
  requestTick();
})();
