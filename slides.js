// Story slides (everything after the intro): stadium light banks, number reels, the season
// calendar and the final-slide fireworks. Timing lives in slides.css; this file reads it from the
// running CSS animations, so pausing the story (tap) pauses all of this too.
(() => {
  const frame = document.getElementById('frame');
  const slides = [...frame.querySelectorAll('.slide.story')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const isActive = el => el.classList.contains('active');
  const make = (className, text) => {
    const el = document.createElement('span');
    el.className = className;
    if (text != null) el.textContent = text;
    return el;
  };

  // ---------- Stadium light banks ----------
  // Each .bank becomes a grid of lamp fixtures on a dark backplate, with no outlines: at night the
  // structure only shows as a silhouette between lamps. A fixture is a dark can holding a metal
  // reflector cup and a glass lens; unlit, that's all you see. All the light sits in one layer
  // (.light) so a flicker takes the bank fully dark: the lit reflectors, white-hot faces, a tight and
  // a wide bloom per lamp, and a glare across the whole bank (additive, see .bank .glow). Aging
  // metal-halide lamps drift warm or cool and run hotter or dimmer, so every lamp gets a tint and a
  // level: dim lamps burn warmer with a smaller glow, hot ones bloom wide. slides.css turns each bank
  // in perspective and flickers .light on.
  const ORDER = [7, 2, 12, 5, 10, 0, 14, 8, 3, 11, 6, 1, 13, 4, 9];   // spreads the tints around
  const TINTS = [['#FFE6AE', '#F2C677'], ['#FFF0CF', '#F6D89A'], ['#F2F4F2', '#D3DDE4'], ['#FFE2A2', '#EFBE68'], ['#F4F6EC', '#D9E2CF']];
  const LEVELS = [1, .74, .94, .66, 1, .86, .7, .98, .9, .78, 1, .68, .88, .96, .8];
  frame.querySelectorAll('.bank').forEach((bank, b) => {
    const cols = 5, rows = 3, pitch = 20, pad = 5;
    const W = cols * pitch + pad * 2, H = rows * pitch + pad * 2, id = 'bank' + b;
    let fixtures = '', lit = '', near = '', wide = '';
    for (let i = 0; i < cols * rows; i++) {
      const x = pad + pitch * (i % cols + .5), y = pad + pitch * (Math.floor(i / cols) + .5);
      const tint = ORDER[(i + b * 4) % ORDER.length] % TINTS.length, level = LEVELS[(i + b * 3) % LEVELS.length];
      fixtures += `<rect x="${x - 8.8}" y="${y - 8.8}" width="17.6" height="17.6" rx="4" fill="url(#${id}-can)"/>` +
                  `<circle cx="${x}" cy="${y}" r="7.8" fill="url(#${id}-cup)"/>` +
                  `<circle cx="${x}" cy="${y}" r="5.9" fill="url(#${id}-lens)"/>`;
      lit += `<circle cx="${x}" cy="${y}" r="7.8" fill="url(#${id}-lit)" opacity="${(.5 + .5 * level).toFixed(2)}"/>` +
             `<circle cx="${x}" cy="${y}" r="5.9" fill="url(#${id}-face${tint})"/>` +
             (level < .85 ? `<circle cx="${x}" cy="${y}" r="5.9" fill="#E9B76C" opacity="${((.85 - level) * 2).toFixed(2)}"/>` : '');
      near += `<circle cx="${x}" cy="${y}" r="5.9" opacity="${level}"/>`;
      wide += `<circle cx="${x}" cy="${y}" r="${(5.9 * (.7 + .5 * level)).toFixed(2)}" opacity="${(level * level).toFixed(2)}"/>`;
    }
    const faceGradients = TINTS.map(([mid, edge], t) =>
      `<radialGradient id="${id}-face${t}"><stop offset="0" stop-color="#FFF"/><stop offset=".5" stop-color="#FFFEFB"/><stop offset=".8" stop-color="${mid}"/><stop offset="1" stop-color="${edge}"/></radialGradient>`).join('');
    bank.setAttribute('aria-hidden', 'true');
    bank.style.aspectRatio = `${W} / ${H}`;
    bank.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
      <defs>
        ${faceGradients}
        <radialGradient id="${id}-cup" cy=".58" r=".55"><stop offset=".55" stop-color="#2D2822"/><stop offset=".85" stop-color="#1D1915"/><stop offset="1" stop-color="#0E0C09"/></radialGradient>
        <radialGradient id="${id}-lens" fx=".36" fy=".32"><stop offset="0" stop-color="#4C463D"/><stop offset=".38" stop-color="#2E2A24"/><stop offset="1" stop-color="#1A1713"/></radialGradient>
        <radialGradient id="${id}-lit" cy=".58" r=".55"><stop offset=".7" stop-color="#FFE3A4"/><stop offset=".78" stop-color="#C79A5C"/><stop offset=".9" stop-color="#4A3B28" stop-opacity=".5"/><stop offset="1" stop-color="#4A3B28" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}-can" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#221E19"/><stop offset=".3" stop-color="#14110D"/><stop offset="1" stop-color="#090806"/></linearGradient>
        <filter id="${id}-near" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>
        <filter id="${id}-mid" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4.5"/></filter>
        <filter id="${id}-wide" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="11"/></filter>
      </defs>
      <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="3" fill="#070605"/>
      ${fixtures}
      <g class="light">
        ${lit}
        <rect class="glow" x="${pad + 6}" y="${pad + 6}" width="${W - pad * 2 - 12}" height="${H - pad * 2 - 12}" rx="10" fill="#FFD9A0" opacity=".5" filter="url(#${id}-wide)"/>
        <g class="glow" filter="url(#${id}-mid)" fill="#FFC56C" opacity=".85">${wide}</g>
        <g class="glow" filter="url(#${id}-near)" fill="#FFFAF0" opacity=".75">${near}</g>
      </g>
    </svg>`;
  });

  // ---------- Number reels ----------
  // Adapted from adobe-block-party's score wheel (game/score-wheel.js). Every place rolls on its
  // own reel, reels stop left to right, and each lands with a .07-cell overshoot and a gentle
  // settle, with an impact pulse that grows with the number. Here the reels start blank so the
  // number rolls into view, and the CSS despawn rolls them on to blank when the slide is left.
  const reelValues = to => {
    const steps = Math.min(to, 80);
    return Array.from({ length: steps + 1 }, (_, i) => steps ? Math.round(to * i / steps) : to);
  };
  function curve(t, x1, y1, x2, y2) {
    const bezier = (p, a, b) => 3 * (1 - p) ** 2 * p * a + 3 * (1 - p) * p ** 2 * b + p ** 3;
    let low = 0, high = 1;
    for (let i = 0; i < 14; i++) {
      const p = (low + high) / 2;
      if (bezier(p, x1, x2) < t) low = p; else high = p;
    }
    return bezier((low + high) / 2, y1, y2);
  }
  function reelTravel(t, cells) {
    if (t <= 0) return 0;
    if (t >= 1) return cells;
    if (t <= .6) return (cells + .07) * curve(t / .6, .215, .61, .355, 1);
    return cells + .07 * (1 - curve((t - .6) / .4, .645, .045, .355, 1));
  }
  const impact = n => n >= 500 ? [1.14, 650] : n >= 100 ? [1.1, 580] : n >= 25 ? [1.065, 500] : [1.035, 420];

  function mountWheel(el) {
    const value = Number(el.dataset.value), pace = Number(el.dataset.pace) || 1;
    const [whole, fraction = ''] = String(Math.abs(value)).split('.');
    const digits = whole + fraction;
    const vis = make('wheel-vis');
    vis.setAttribute('aria-hidden', 'true');
    el.classList.add('fx');
    el.replaceChildren(make('wheel-sr', value.toLocaleString('en-US')), vis);
    // Scoreboard rows pad with empty plates so the numbers line up
    for (let i = digits.length; i < (Number(el.dataset.slots) || 0); i++) vis.append(make('wheel-digit empty'));
    if (value < 0) vis.append(make('wheel-sign', '−'));
    const values = reelValues(Number(digits)), reels = [];
    [...digits].forEach((_, i) => {
      if (i === whole.length) vis.append(make('wheel-comma', '.'));
      else if (i && i < whole.length && (whole.length - i) % 3 === 0) vis.append(make('wheel-comma', ','));
      const cells = [' ', ...values.map(n => String(n).padStart(fraction.length + 1, '0').padStart(digits.length, ' ')[i])];
      // Drop repeated cells so a place only rolls through the digits it actually shows
      const strip = cells.filter((c, k) => !k || c !== cells[k - 1]);
      const win = make('wheel-digit'), track = make('wheel-strip');
      // Each glyph keeps one text node and only its text changes as the reel turns: putting a new node in its place
      // had the browser look again at every rule that asks what an element :has(), across the whole story.
      const glyphs = [0, 1, 2].map(() => track.appendChild(make('wheel-glyph')).appendChild(document.createTextNode('')));
      win.append(track);
      vis.append(win);
      reels.push({ strip, track, glyphs, index: -1, duration: (500 + i * 170) * pace });
    });
    [...vis.children].forEach((child, i) => child.style.setProperty('--i', i));
    const total = reels.at(-1).duration, [scale, pulse] = impact(Math.abs(value));
    el.style.setProperty('--sd', total + 'ms');
    el.style.setProperty('--impact', scale);
    el.style.setProperty('--pulse', pulse + 'ms');

    // sound.js voices the roll: a tick each time the ones place turns over, and a knock as the number
    // lands (the last reel's overshoot)
    const ones = reels.at(-1), landAt = ones.duration * .6;
    let shown = null;
    function render(elapsed) {
      if (elapsed === shown) return;
      const from = shown, was = ones.index;
      shown = elapsed;
      for (const r of reels) {
        const travel = reelTravel(elapsed / r.duration, r.strip.length - 1);
        const index = Math.floor(travel), fraction = travel - index;
        if (r.index !== index) {
          r.glyphs.forEach((glyph, offset) => {
            const text = r.strip[index + offset - 1] ?? ' ';
            if (glyph.data !== text) glyph.data = text;
          });
          r.index = index;
        }
        r.track.style.transform = `translateY(${-100 * (1 + fraction) / 3}%)`;
      }
      if (from == null || elapsed < from) return;   // a fresh start, not the roll moving on
      if (ones.index !== was) sound.tick(el);
      if (from < landAt && elapsed >= landAt) sound.land(el, value);
    }
    // Leaving the slide: the reels stay where they got to, with nothing below, so the despawn rolls
    // them on to blank
    function park() {
      for (const r of reels) {
        if (r.glyphs[2].data !== ' ') r.glyphs[2].data = ' ';
        r.index = -1;
      }
      shown = null;
    }
    render(total);
    return { el, slide: el.closest('.slide'), reels, total, render, park };
  }

  let wheels = [...frame.querySelectorAll('.story .wheel')].map(mountWheel);

  // How far into its roll a wheel is, read from its CSS clock animation (fx-wheel)
  function elapsed(w) {
    const clock = w.clock ||= w.el.getAnimations().find(a => a.animationName === 'fx-wheel');
    const progress = clock ? clock.effect.getComputedTiming().progress : null;
    return progress == null ? w.total : progress * w.total;
  }

  // ---------- Season calendar (games attended) ----------
  // Sample data: six-game home series, Tuesday to Sunday, and the 28 games this fan attended.
  // Other slides hardcode figures worked out from this. Attendance (.s-home): 252 innings (28 games),
  // 39% of home games (28 of 72) and 8 games in July. The Swig report (.s-swig): 3 of the 12 home
  // Wednesdays (Dirty Soda nights: Jun 24, Jul 8 and Jul 22). The recap (.s-final): 28 games, 252+
  // innings and 3 Dirty Soda Wednesdays. The Diamond Club passes (.s-diamond): May 16, Jul 10 and Aug 22.
  // Change one, change the others.
  const cal = frame.querySelector('.cal');
  if (cal) {
    const HOME_SERIES = [[3, 31], [4, 14], [4, 28], [5, 12], [5, 26], [6, 9], [6, 23], [7, 7], [7, 21], [8, 4], [8, 18], [9, 8]];
    const ATTENDED = {
      4: [3, 4, 17, 18], 5: [1, 2, 15, 16, 29, 30], 6: [12, 13, 24, 26, 27],
      7: [8, 9, 10, 11, 12, 22, 24, 25], 8: [7, 8, 18, 22], 9: [12],
    };
    const home = new Set();
    for (const [month, day] of HOME_SERIES) for (let k = 0; k < 6; k++) {
      const date = new Date(2026, month - 1, day + k);
      home.add(`${date.getMonth() + 1}/${date.getDate()}`);
    }
    // Each game lights up the moment the big count's ones reel passes it
    const count = wheels.find(w => w.slide === cal.closest('.slide'));
    const ones = count.reels.at(-1), cells = ones.strip.length - 1;
    const start = parseFloat(count.el.style.getPropertyValue('--d')) * 1000 || 0;
    const reach = cell => {
      let low = 0, high = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (reelTravel(mid, cells) >= cell - .5) high = mid; else low = mid;
      }
      return high * ones.duration;
    };
    let n = 0;
    ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'].forEach((name, i) => {
      const month = i + 4, days = new Date(2026, month, 0).getDate();
      const row = make('cal-days');
      for (let day = 1; day <= 31; day++) {
        const dot = document.createElement('i');
        if (day > days) dot.className = 'x';
        else if (ATTENDED[month].includes(day)) {
          dot.className = 'a';
          n++;
          dot.style.setProperty('--t', `${Math.round(start + reach(n + 1))}ms`);
          dot.style.setProperty('--k', n);
        } else if (home.has(`${month}/${day}`)) dot.className = 'h';
        dot.style.setProperty('--day', day);
        row.append(dot);
      }
      cal.append(make('cal-m', name), row);
    });
  }

  // ---------- Fireworks over the ballpark (final slide) ----------
  // The canvases sit between the night sky and the ballpark photo, whose own sky is transparent, so
  // rockets launch from behind the stadium and burst above it. Bursts come in a few styles: peony,
  // two-tone, a tilted ring, a slow gold willow, and crackle (ends in glittering flashes). Sparks leave
  // short trails because the canvas fades a little each frame instead of clearing. Each burst also
  // glows in the sky around it and, through .ballpark-light, washes the stadium and field in its color
  // for a moment. Sparks are drawn in batches by color and brightness, so a busy sky stays cheap.
  //
  // There are two renderers of the same show. The sharp one draws straight into canvas.sharp. The soft
  // one (the last page) is blurred cheaply: it draws into a low-res offscreen scene (about one pixel per
  // five screen pixels), then a small separable blur copies the scene to canvas.soft, which the browser
  // scales up. Blurring first keeps the upscale smooth instead of blocky. mix(p) crossfades between
  // them, and only the renderers that show are drawn.
  const fireworks = (() => {
    const wrap = frame.querySelector('.fireworks');
    // A school's own closing page (season.js) takes the place of this backdrop, which then never shows: its canvases
    // are left unsized and undrawn
    if (!wrap || frame.querySelector('.s-next.has-custom-finale')) return null;
    const canvas = wrap.querySelector('.sharp'), softCanvas = wrap.querySelector('.soft');
    const photoEl = frame.querySelector('.ballpark-photo'), lightCanvas = frame.querySelector('.ballpark-light');
    const ctx = canvas.getContext('2d'), stx = softCanvas.getContext('2d'), ltx = lightCanvas.getContext('2d');
    const scene = document.createElement('canvas'), sctx = scene.getContext('2d');
    const pass = document.createElement('canvas'), pctx = pass.getContext('2d');
    const TAPS = [[-3, 1 / 64], [-2, 6 / 64], [-1, 15 / 64], [0, 20 / 64], [1, 15 / 64], [2, 6 / 64], [3, 1 / 64]];
    const COLORS = window.storyTheme?.fireworks || ['255,214,120', '255,244,218', '233,185,73', '226,72,52', '255,250,244', '255,170,84'];
    const drawAir = window.createFireworkAir(.055);
    const STYLES = ['peony', 'peony', 'twotone', 'ring', 'willow', 'crackle'];
    const rand = (a, b) => a + Math.random() * (b - a);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    let W = 0, H = 0, horizon = .6, horizonY = 0, raf = 0, last = 0, clock = 0, next = 0, lit = false, running = false;
    let rockets = [], sparks = [], lights = [], sharpOn = true, softOn = false;

    // Find where the stadium starts in the photo (its first mostly opaque row) so rockets launch behind it
    const photo = new Image();
    photo.onload = () => {
      try {
        const w = 24, h = Math.round(w * photo.naturalHeight / photo.naturalWidth);
        const probe = document.createElement('canvas');
        probe.width = w; probe.height = h;
        const p = probe.getContext('2d');
        p.drawImage(photo, 0, 0, w, h);
        const alpha = p.getImageData(0, 0, w, h).data;
        for (let y = 0; y < h; y++) {
          let sum = 0;
          for (let x = 0; x < w; x++) sum += alpha[(y * w + x) * 4 + 3];
          if (sum / w > 90) { horizon = y / h; break; }
        }
      } catch (_) {}
      resize();
    };
    const photoSrc = getComputedStyle(photoEl).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
    if (photoSrc) photo.src = photoSrc;

    function resize() {
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(1.5, devicePixelRatio || 1), low = .18;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.width = pass.width = softCanvas.width = Math.round(W * low);
      scene.height = pass.height = softCanvas.height = Math.round(H * low);
      sctx.setTransform(low, 0, 0, low, 0, 0);
      // the light on the stadium is soft, so a quarter-resolution canvas is plenty
      lightCanvas.width = Math.ceil(W / 4); lightCanvas.height = Math.ceil(H / 4);
      ltx.setTransform(.25, 0, 0, .25, 0, 0);
      // the photo covers the slide, anchored to the bottom
      const iw = photo.naturalWidth, ih = photo.naturalHeight;
      horizonY = iw ? H - ih * Math.max(W / iw, H / ih) * (1 - horizon) : H * .62;
      wrap.style.setProperty('--hz', (horizonY / H * 100).toFixed(2) + '%');   // slides.css masks below it
      lit = true;
      paintSky();
    }
    // Seed both the sharp and soft views before either can be revealed by a transition.
    function paintSky() {
      if (reduce.matches || !W || !H) return;
      const skyHeight = Math.max(1, Math.min(H, horizonY + H * .05));
      for (const target of [ctx, sctx]) drawAir(target, clock, W, H, skyHeight, lights);
      present();
    }
    drawAir.ready.then(paintSky);
    new ResizeObserver(resize).observe(canvas);

    // the soft renderer's blur: weighted, offset copies of the scene add up to one blurred image
    function present() {
      for (const c of [pctx, stx]) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, scene.width, scene.height);
        c.globalCompositeOperation = 'lighter';
      }
      for (const [o, k] of TAPS) { pctx.globalAlpha = k; pctx.drawImage(scene, o, 0); }
      for (const [o, k] of TAPS) { stx.globalAlpha = k; stx.drawImage(pass, 0, o); }
      pctx.globalAlpha = stx.globalAlpha = 1;
    }
    // a renderer that starts drawing again picks up the trails from the other one, so nothing pops
    function seed(dst, src) {
      if (!src.width || !dst.canvas.width) return;
      dst.save();
      dst.setTransform(1, 0, 0, 1, 0, 0);
      dst.globalAlpha = 1;
      dst.globalCompositeOperation = 'copy';
      dst.drawImage(src, 0, 0, dst.canvas.width, dst.canvas.height);
      dst.restore();
    }

    const glow = (c, x, y, r, rgb, a) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };

    function launch() {
      const x = W * rand(.14, .86), y = horizonY + H * .03, top = H * rand(.09, .4), g = H * .5;
      rockets.push({ x, y, vx: W * rand(-.03, .03), vy: -Math.sqrt(2 * g * Math.max(H * .12, y - top)), g,
                     style: pick(STYLES), c: Math.floor(Math.random() * COLORS.length) });
      sound.firework('launch', x / W);
    }
    function burst(r) {
      const willow = r.style === 'willow', ring = r.style === 'ring';
      const n = Math.min(willow ? 54 : ring ? 42 : 72 + Math.floor(Math.random() * 26), 1100 - sparks.length);
      const speed = H * (willow ? .19 : ring ? .24 : .27) * rand(.85, 1.15);
      const c1 = willow ? 0 : r.c, c2 = r.style === 'twotone' ? (c1 + 3) % COLORS.length : c1;
      const tilt = rand(.35, .8), roll = rand(0, Math.PI), cos = Math.cos(roll), sin = Math.sin(roll);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + (ring ? 0 : rand(-.09, .09));
        const v = speed * (ring ? 1 : .55 + .45 * Math.sqrt(Math.random()));
        let vx = Math.cos(a) * v, vy = Math.sin(a) * v;
        if (ring) { vy *= tilt; [vx, vy] = [vx * cos - vy * sin, vx * sin + vy * cos]; }
        sparks.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx, vy, life: 1, span: willow ? rand(2.2, 3) : rand(1.1, 1.7),
                      drag: willow ? 2.3 : 1.5, c: i % 2 ? c2 : c1, thin: willow, crackle: r.style === 'crackle' });
      }
      lights.push({ x: r.x, y: r.y, rgb: COLORS[c1], t: 0, radius: speed, life: willow ? 2.6 : 1.7, gone: 4.2 });
      sound.firework('burst', r.x / W, r.style);
    }
    function step(dt) {
      clock += dt;
      if (clock >= next) {
        launch();
        if (Math.random() < .3) launch();
        next = clock + (clock < 30 ? rand(.5, 1.2) : rand(1.2, 2.4));   // calmer once the show has run a while
      }
      for (const r of rockets) {
        r.px = r.x; r.py = r.y;
        r.vy += r.g * dt; r.x += r.vx * dt; r.y += r.vy * dt;
        // the rocket sheds embers as it climbs, at a steady rate whatever the frame rate
        for (r.ember = (r.ember || 0) + dt * 60; r.ember >= 1; r.ember--)
          sparks.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: W * rand(-.02, .02), vy: H * rand(.01, .05),
                        life: 1, span: rand(.25, .5), drag: 3, c: 1, thin: true });
        if (r.vy > -H * .05) { r.dead = true; burst(r); }
      }
      rockets = rockets.filter(r => !r.dead);
      const fall = H * .16 * dt;
      for (const s of sparks) {
        const k = Math.exp(-s.drag * dt);
        s.px = s.x; s.py = s.y;
        s.vx *= k; s.vy = s.vy * k + fall;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.life -= dt / s.span;
      }
      sparks = sparks.filter(s => s.life > 0);
      for (const l of lights) l.t += dt;
      lights = lights.filter(l => l.t < l.gone);
    }

    const batches = new Map();
    function draw(ctx, dt) {
      // fade what's there instead of clearing, so sparks leave trails (same length at any frame rate)
      const fade = 1 - Math.pow(.8, dt * 60);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      drawAir(ctx, clock, W, H, Math.max(1, Math.min(H, horizonY + H * .05)), lights, fade);
      // each burst lights the sky around it, with a flash the instant it goes off. These are redrawn
      // every frame into the fading canvas, so each draw adds `fade` of the brightness it should
      // settle at; that keeps them equally bright on 60 Hz and 120 Hz screens.
      for (const l of lights) {
        const k = Math.exp(-l.t / .45);
        if (k > .03) glow(ctx, l.x, l.y, W * .42, l.rgb, .035 * k * fade);
        if (l.t < .12) glow(ctx, l.x, l.y, W * .05, '255,248,232', .25 * (1 - l.t / .12) * fade);
      }
      // sparks, batched by weight, color and brightness
      batches.clear();
      const crackle = new Path2D();
      for (const s of sparks) {
        if (s.crackle && s.life < .4) {
          if (Math.random() < dt * 30) crackle.rect(s.x, s.y, 1.6, 1.6);
          continue;
        }
        const key = (s.thin ? 1000 : 0) + s.c * 10 + Math.ceil(Math.min(1, s.life * 1.25) ** 1.3 * 8);
        let path = batches.get(key);
        if (!path) batches.set(key, path = new Path2D());
        path.moveTo(s.px, s.py);
        path.lineTo(s.x, s.y);
      }
      ctx.lineCap = 'round';
      for (const [key, path] of batches) {
        ctx.lineWidth = key >= 1000 ? 1.3 : 1.9;
        ctx.strokeStyle = `rgba(${COLORS[Math.floor(key % 1000 / 10)]},${(key % 10) / 8})`;
        ctx.stroke(path);
      }
      ctx.fillStyle = 'rgba(255,252,240,.9)';
      ctx.fill(crackle);
      ctx.strokeStyle = 'rgba(255,240,205,.95)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (const r of rockets) { ctx.moveTo(r.px ?? r.x, r.py ?? r.y); ctx.lineTo(r.x, r.y); }
      ctx.stroke();
    }
    // the stadium and field catch each burst's light: brightest on the stands under it, fading fast
    function lightPark() {
      if (!lights.length && !lit) return;
      ltx.clearRect(0, 0, W, H);
      ltx.globalCompositeOperation = 'lighter';
      lit = false;
      for (const l of lights) {
        const k = Math.exp(-l.t / .55) + .7 * Math.exp(-l.t / .1);
        if (k < .03) continue;
        glow(ltx, l.x, horizonY - H * .04, W * .8, l.rgb, Math.min(.16, .08 * k));
        lit = true;
      }
    }

    function tick(t) {
      if (document.hidden || frame.classList.contains('paused')) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.05, (t - last) / 1000);
      last = t;
      step(dt);
      if (sharpOn) draw(ctx, dt);
      if (softOn) { draw(sctx, dt); present(); }
      lightPark();
    }
    return {
      start() {
        if (running || reduce.matches) return;
        running = true;
        clock = 0; next = .25; rockets = []; sparks = []; lights = [];
        resize();
        last = performance.now();
        if (!document.hidden && !frame.classList.contains('paused')) raf = requestAnimationFrame(tick);
      },
      stop() { running = false; cancelAnimationFrame(raf); raf = 0; },
      get running() { return running; },
      resume() {
        if (running && !raf && !document.hidden && !frame.classList.contains('paused')) {
          last = performance.now(); raf = requestAnimationFrame(tick);
        }
      },
      // 0 = all sharp, 1 = all soft (and a little dimmer)
      mix(p) {
        const wantSharp = p < 1, wantSoft = p > 0;
        if (wantSoft && !softOn) { seed(sctx, canvas); present(); }
        if (wantSharp && !sharpOn) seed(ctx, scene);
        sharpOn = wantSharp; softOn = wantSoft;
        canvas.style.opacity = 1 - p;
        softCanvas.style.opacity = p;
        wrap.style.opacity = 1 - .3 * p;
      },
    };
  })();

  // ---------- The last page's soft background ----------
  // One value, p, eases from 0 (sharp) to 1 (soft) and drives all of it (see slides.css): the photo
  // crossfades through a ladder of pre-blurred copies on .ballpark-blur, the fireworks crossfade from
  // their sharp canvas to their soft one, and the veil darkens. At either end a plain layer stands in for
  // the canvas, so nothing is redrawn while a page sits still.
  const soften = (() => {
    const blurCanvas = frame.querySelector('.ballpark-blur');
    if (!blurCanvas) return target => { fireworks?.mix(target); sound.soften(target); };
    const bctx = blurCanvas.getContext('2d');
    const [sharpPhoto, softPhoto] = frame.querySelectorAll('.ballpark-photo');
    const veil = frame.querySelector('.ballpark-veil');
    const levels = ['revised-bees-background.png', 1, 2, 3, 4].map(n => {
      const img = new Image();
      img.src = typeof n === 'number' ? `blur/ballpark-blur-${n}.webp` : n;
      return img;
    });
    const T = 1300;   // ms for the whole change
    const ease = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
    let p = 0, from = 0, to = 0, start = 0, dur = 0, raf = 0, drawn = -1;

    // the photo between two neighboring blur levels, placed like the CSS background (cover, bottom)
    function drawPhoto() {
      if (p === drawn) return;
      drawn = p;
      const w = blurCanvas.width, h = blurCanvas.height, at = p * (levels.length - 1);
      const i = Math.min(levels.length - 2, Math.floor(at)), t = at - i;
      bctx.globalAlpha = 1;
      bctx.globalCompositeOperation = 'source-over';
      bctx.clearRect(0, 0, w, h);
      bctx.globalCompositeOperation = 'lighter';   // weighted copies add up to exactly one image
      bctx.imageSmoothingQuality = 'high';
      for (const [img, a] of [[levels[i], 1 - t], [levels[i + 1], t]]) {
        if (a <= 0 || !img.naturalWidth) continue;
        const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
        bctx.globalAlpha = a;
        bctx.drawImage(img, (w - iw) / 2, h - ih, iw, ih);
      }
    }
    new ResizeObserver(() => {
      // This canvas only crossfades already blurred photos; 3x pixels add work,
      // not visible detail. The resting sharp photo remains a full-resolution image.
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      blurCanvas.width = Math.round(blurCanvas.clientWidth * dpr);
      blurCanvas.height = Math.round(blurCanvas.clientHeight * dpr);
      drawn = -1;
      if (p > 0 && p < 1) drawPhoto();
    }).observe(blurCanvas);

    function apply() {
      const between = p > 0 && p < 1;
      if (between) drawPhoto();
      blurCanvas.style.opacity = between ? 1 : 0;
      sharpPhoto.style.opacity = p === 0 ? 1 : 0;
      softPhoto.style.opacity = p === 1 ? 1 : 0;
      veil.style.opacity = (.5 * p).toFixed(3);
      if (fireworks) fireworks.mix(p);
      sound.soften(p);   // the fireworks sound muffled too
    }
    function tick(now) {
      const k = dur ? Math.min(1, (now - start) / dur) : 1;
      p = k >= 1 ? to : from + (to - from) * ease(k);
      apply();
      raf = k < 1 ? requestAnimationFrame(tick) : 0;
    }
    const run = target => {
      if (target === to) return;
      to = target; from = p; start = performance.now();
      dur = reduce.matches ? 0 : T * Math.abs(to - from);   // a reversal midway takes only the time it needs
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    // decode the blur levels ahead of time, so the first frames of the change don't stall on it
    run.prepare = () => { for (const img of levels) if (img.decode) img.decode().catch(() => {}); };
    return run;
  })();

  // ---------- Embedded post (the favorite moment) ----------
  // Instagram's embed says how tall it is once it has laid out (a MEASURE message). It's laid out at a
  // fixed width and scaled as a whole to fit the space under the slide's title.
  frame.querySelectorAll('.embed').forEach(box => {
    const f = box.querySelector('iframe'), w = 340;
    let h = 640;
    const fit = () => {
      f.style.width = w + 'px';
      f.style.height = h + 'px';
      box.style.setProperty('--k', Math.min(1.15, box.clientWidth / w, box.clientHeight / h).toFixed(4));
    };
    addEventListener('message', e => {
      if (e.source !== f.contentWindow || typeof e.data !== 'string') return;
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'MEASURE' && m.details.height > 0) { h = m.details.height; fit(); }
      } catch (_) {}
    });
    new ResizeObserver(fit).observe(box);
  });

  // ---------- Despawn cascade ----------
  // Elements leave in reading order, a beat apart, unless they set their own --o
  for (const slide of slides) {
    [...slide.querySelectorAll('.body .fx')].forEach((el, i) => {
      if (!el.style.getPropertyValue('--o')) el.style.setProperty('--o', Math.min(i * 16, 150) + 'ms');
    });
  }

  // ---------- Leaving mid-spawn ----------
  // Sample the rendered pose while the outgoing chapter still owns its styles. An
  // entrance and an idle can affect the same element, including its pseudo-elements.
  const finaleBg = frame.querySelector('.finale-bg');
  const isOn = root => root === finaleBg ? frame.classList.contains('finale') : isActive(root);
  const football = frame.classList.contains('football');
  // Loadout keeps its live scene mounted and pauses its own effects. Only the
  // chapter's travel needs sampling here, even during a rapid reversal.
  const animations = root => root.getAnimations({ subtree:!root.classList.contains('s-loadout') }).filter(a =>
    a.effect?.target && a.id !== 'scoreboard-confetti' && (football || a instanceof CSSAnimation));
  const NOT_STYLES = new Set(['offset', 'computedOffset', 'easing', 'composite']);
  // What an animation moves. A CSS animation moves what its @keyframes rule names, the same on every element it runs
  // on, so that is read once per name. Scoreboard confetti holds its own pose while its container fades out.
  const moves = new Map();
  function movedBy(a) {
    const name = a instanceof CSSAnimation ? a.animationName : null;
    let keys = name && moves.get(name);
    if (!keys) {
      keys = new Set(a.effect.getKeyframes().flatMap(Object.keys));
      if (name) moves.set(name, keys);
    }
    return keys;
  }
  const holds = new Map();
  let left = null;

  function release(root) {
    const held = holds.get(root);
    if (!held) return;
    for (const a of held.poses) a.cancel();
    for (const a of held.paused) if (a.playState === 'paused') a.play();
    holds.delete(root);
  }
  frame.addEventListener('slidehidden', ({ detail }) => {
    left?.delete(detail);
    release(detail);
  });

  // Test against the actual crop. A schedule row, for example, can have a layout
  // box while still completely behind the edge of its scrolling list.
  function departureBounds(root) {
    // Measured only once a piece needs it: most departures sample no piece that is mid-entrance
    const bounds = new Map();
    function clip(el) {
      if (el === frame && !bounds.has(frame)) bounds.set(frame, frame.getBoundingClientRect());
      if (bounds.has(el)) return bounds.get(el);
      const parent = clip(el.parentElement);
      const style = getComputedStyle(el);
      let box = parent;
      if (!parent || Number(style.opacity) === 0 || style.display === 'none') box = null;
      else if (el === root || style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const rect = el.getBoundingClientRect();
        const x = el === root || style.overflowX !== 'visible';
        const y = el === root || style.overflowY !== 'visible';
        box = {
          left:x ? Math.max(parent.left, rect.left) : parent.left,
          right:x ? Math.min(parent.right, rect.right) : parent.right,
          top:y ? Math.max(parent.top, rect.top) : parent.top,
          bottom:y ? Math.min(parent.bottom, rect.bottom) : parent.bottom,
        };
      }
      bounds.set(el, box);
      return box;
    }
    return el => {
      const crop = clip(el.parentElement);
      if (!crop) return false;
      const rect = el.getBoundingClientRect();
      return Math.min(rect.right, crop.right) > Math.max(rect.left, crop.left) &&
        Math.min(rect.bottom, crop.bottom) > Math.max(rect.top, crop.top);
    };
  }

  frame.addEventListener('slideleave', ({ detail: slide }) => {
    // With .snap (app.js, the jump back to the start) a slide leaves without travel, so none of it is seen leaving
    if (!slides.includes(slide) || !isOn(slide) || (football && reduce.matches) || frame.classList.contains('snap')) return;
    if (left) pickUp();
    const roots = finaleBg && isOn(finaleBg) ? [slide, finaleBg] : [slide];
    left = new Map();
    for (const root of roots) {
      if (root.hasAttribute('data-scoreboard-settled')) continue;
      const before = new Map(), samples = new Map();
      const inView = football && departureBounds(root);
      left.set(root, { before, samples });
      for (const a of animations(root)) {
        before.set(a, { state:a.playState, time:a.currentTime });
        const { target, pseudoElement } = a.effect, pseudo = pseudoElement || '';
        const timing = a.effect.getComputedTiming();
        if (!football && timing.progress == null) continue;
        if (!samples.has(target)) samples.set(target, new Map());
        const parts = samples.get(target);
        if (!parts.has(pseudo)) parts.set(pseudo, { values:{}, entering:false, sources:[] });
        const sample = parts.get(pseudo);
        sample.sources.push(a);
        const style = getComputedStyle(target, pseudoElement);
        for (const key of movedBy(a)) {
          if (NOT_STYLES.has(key) || Object.hasOwn(sample.values, key)) continue;
          sample.values[key] = key.startsWith('--') ? style.getPropertyValue(key) : style[key];
        }
        if (football) {
          sample.values.opacity = style.opacity;
          // Visibility of the slide itself belongs to the player, including its delayed hide.
          if (target !== root || pseudo) sample.values.visibility = style.visibility;
          else sample.values.transform = style.transform;
          if (!sample.entering && timing.iterations !== Infinity && (a.currentTime ?? 0) < timing.endTime) {
            sample.entering = true;
            sample.visible = target === root || (style.visibility === 'visible' && Number(style.opacity) > 0 && inView(target));
          }
        }
      }
    }
  }, true);   // before chapter handlers stop media or change presentation state

  // Run before paint, after the incoming and outgoing CSS rules have taken effect: in the frame's own pass, once the
  // browser has worked the page out for it (a ResizeObserver hears after layout and before paint). Asking for the
  // leaving chapter's animations straight after the change had the browser lay the whole story out there and then.
  // A chapter that comes back first picks up as it was (release); another leaving first settles this one at once.
  let settling = false;
  const afterLayout = window.ResizeObserver && new ResizeObserver(() => {
    afterLayout.unobserve(frame);
    settling = false;
    pickUp();
  });
  function pickUpSoon() {
    for (const root of holds.keys()) if (isOn(root)) release(root);
    if (!left || settling) return;
    if (!afterLayout) return pickUp();
    settling = true;
    afterLayout.observe(frame);
  }
  function pickUp() {
    for (const root of holds.keys()) if (isOn(root)) release(root);
    if (!left) return;
    const departures = left;
    left = null;
    for (const [root, { before, samples }] of departures) {
      if (isOn(root)) continue;
      const held = { poses:[], paused:[] };
      // The poses held are made together once everything else is done (hold, below): made one at a time, each on a
      // pseudo-element (the schedule's sweeps and checks) had the browser work out the page's style and layout again
      // for the next, a dozen times over in the chapter change's first frame.
      const poses = [];
      const hold = (target, keyframes, options) => poses.push([target, keyframes, options]);
      const rows = [];   // schedule rows' reveals stopped where they were, to be read once all are (below)
      const exits = new Map(), after = new Set(animations(root));
      const transitions = [...after].filter(a => a instanceof CSSTransition);
      function continues(a) {
        if (after.has(a)) return true;
        // A browser gives a reversed transition a new Animation object on the
        // same property. It already starts from the currently rendered value.
        return a instanceof CSSTransition && transitions.some(next =>
          next.transitionProperty === a.transitionProperty &&
          next.effect.target === a.effect.target && next.effect.pseudoElement === a.effect.pseudoElement);
      }
      for (const a of after) {
        const { target, pseudoElement } = a.effect, pseudo = pseudoElement || '';
        if (before.has(a)) {
          // A delayed reveal can survive removal of .active. Stop its clock while the
          // chapter is leaving. A gesture-controlled kickoff exit already owns its clock.
          const timing = a.effect.getTiming();
          // The pass is already knocking these letters out of the title. Let each
          // stroke that has begun finish its flight, while later hits stay parked.
          if (football && target.closest('.numbers-break') && a.currentTime >= timing.delay) continue;
          const { state, time } = before.get(a);
          if (football && target !== root && state === 'running' &&
              (timing.iterations !== Infinity || (a.currentTime ?? 0) < timing.delay)) {
            if (a.playState === 'running') {
              a.pause();
              held.paused.push(a);
            } else if (a instanceof CSSAnimation && a.playState === 'paused' && target.closest('.match-row')) {
              // Otherwise a pending pause can advance a delayed row or checkmark one more frame (below).
              rows.push([a, time != null && a.pending ? time : null]);
            }
          }
          continue;
        }
        // A component can supply its own exit from the sampled pose, including
        // properties its CSS keyframes omit (the jersey lamp's cone angle).
        const ownsExit = a.id === 'slide-exit';
        if (!ownsExit && !(a instanceof CSSAnimation)) continue;
        const sample = samples.get(target)?.get(pseudo);
        if (!sample) continue;
        if (!exits.has(target)) exits.set(target, new Set());
        exits.get(target).add(pseudo);
        if (ownsExit) continue;
        const { values, entering, visible } = sample;
        const interrupted = entering && target !== root;
        if (interrupted && !visible) {
          const hidden = { ...values, opacity:'0' };
          a.effect.setKeyframes([hidden, hidden]);
          continue;
        }
        const frames = a.effect.getKeyframes().map(({ computedOffset, ...k }) => k);
        if (!frames.length) continue;
        if (frames[0].offset !== 0) frames.unshift({ offset:0, easing:frames[0].easing });
        if (interrupted) {
          // Go directly from the visible pose to the authored destination. A wind-up
          // or a flash in the middle of an exit assumes the piece has already landed.
          frames.splice(1, Math.max(0, frames.length - 2));
          frames[0] = { offset:0, easing:'ease-out' };
          a.effect.updateTiming({ delay:0 });
        }
        const moves = new Set(frames.flatMap(Object.keys));
        for (const [p, value] of Object.entries(values)) {
          if (moves.has(p)) frames[0][p] = value;
          else frames.forEach(k => { k[p] = value; });
        }
        a.effect.setKeyframes(frames);
      }
      // A composited reveal can paint between document timeline ticks. Hold just its painted properties so the row's
      // horizontal transition stays free. Every row's clock is set back first, and then all are read: set and read row
      // by row, each had the browser work out the page's style again for the clock set before it, a pass for every row
      // and checkmark still coming in when the schedule is left early.
      for (const [a, time] of rows) if (time != null) a.currentTime = time;
      for (const [a] of rows) {
        const { target, pseudoElement } = a.effect, pseudo = pseudoElement || '';
        const values = samples.get(target).get(pseudo).values, pose = {};
        const style = getComputedStyle(target, pseudoElement);
        for (const key of movedBy(a)) {
          if (!Object.hasOwn(values, key)) continue;
          const current = key.startsWith('--') ? style.getPropertyValue(key) : style[key];
          if (current !== values[key]) pose[key] = values[key];
        }
        if (Object.keys(pose).length) hold(target, [pose, pose], { pseudoElement:pseudo || null, fill:'forwards' });
      }
      for (const [target, parts] of samples) for (const [pseudo, { values, entering, sources }] of parts) {
        if (exits.get(target)?.has(pseudo) || !root.contains(target)) continue;
        if (sources.every(continues)) continue;
        if (football && target === root && !pseudo) {
          // Never pin the chapter's travel or opacity. An interrupted in-place handoff
          // blends into the outgoing travel, then gives the slide back to its CSS.
          if (entering && !root.matches('.has-custom-finale')) {
            const { opacity, transform } = values;
            hold(target, [{opacity, transform}, {opacity:0}], {duration:320, easing:'ease-out', fill:'forwards'});
          }
        } else if (Object.keys(values).length) {
          hold(target, [values, values], { pseudoElement:pseudo || null, fill:'forwards' });
        }
      }
      // What element.animate() does, in two passes: making an effect looks at the page's style only when something
      // has changed it since, and playing one changes it
      const effects = poses.map(([target, keyframes, options]) => new KeyframeEffect(target, keyframes, options));
      for (const effect of effects) {
        const animation = new Animation(effect, document.timeline);
        animation.play();
        held.poses.push(animation);
      }
      if (held.poses.length || held.paused.length) holds.set(root, held);
    }
  }

  // ---------- Slide lifecycle ----------
  // Start the shared backdrop on the recap or the closing slide, whichever comes first.
  const finaleFrom = slides.findIndex(s => s.matches('.s-final,.s-next')), lastPage = slides.at(-1);

  // The backdrop shows the moment the frame takes .finale, and stays up through its fade once the frame drops it
  // (slides.css). Only in that fade is its style asked for: asked on every chapter change, it had the browser work out
  // the whole story early, inside the change, wherever the story was.
  function syncFinaleFireworks() {
    if (!fireworks) return;
    const on = !frame.classList.contains('is-picking') && !reduce.matches;
    if (on && frame.classList.contains('finale')) fireworks.start();
    else if (fireworks.running && (!on || getComputedStyle(finaleBg).visibility !== 'visible')) fireworks.stop();
  }
  for (const type of ['transitionend', 'transitioncancel']) finaleBg?.addEventListener(type, event => {
    if (event.target === finaleBg && event.propertyName === 'visibility') syncFinaleFireworks();
  });
  reduce.addEventListener('change', syncFinaleFireworks);

  let wheelRaf = 0;
  frame.addEventListener('reelmount', ({ target }) => {
    wheels = wheels.filter(w => w.el.isConnected && !target.contains(w.el));
    wheels.push(...[...target.querySelectorAll('.wheel')].map(mountWheel));
    cancelAnimationFrame(wheelRaf);
    updateWheels();
  });
  function updateWheels() {
    wheelRaf = 0;
    if (document.hidden || frame.classList.contains('paused')) return;
    let pending = false;
    for (const w of wheels) {
      if (w.done) continue;
      if (!isActive(w.slide)) { w.park(); w.done = true; continue; }
      const t = elapsed(w);
      w.render(t);
      w.done = t >= w.total;   // finished rolls stop polling until their slide changes again
      pending ||= !w.done;
    }
    if (pending) wheelRaf = requestAnimationFrame(updateWheels);
  }
  function sync() {
    cancelAnimationFrame(wheelRaf);
    updateWheels();
    const activeIndex = slides.findIndex(isActive);
    const finale = finaleFrom >= 0 && activeIndex >= finaleFrom && !slides[activeIndex].matches('.has-custom-finale,.s-merch');
    if (finale && !frame.classList.contains('finale') && soften.prepare) soften.prepare();   // ready before the last page
    frame.classList.toggle('finale', finale);
    syncFinaleFireworks();
    soften(lastPage.classList.contains('active') ? 1 : 0);
  }
  // Class changes land before the next paint, so a slide never flashes its finished numbers. Only the wheels on a
  // slide whose class changed start over: the others are rolling, or parked, as they were.
  const watch = new MutationObserver(records => {
    const changed = new Set(records.map(record => record.target));
    for (const w of wheels) if (changed.has(w.slide)) { w.done = false; w.clock = null; }
    sync();
    pickUpSoon();
  });
  slides.forEach(s => watch.observe(s, { attributes: true, attributeFilter: ['class'] }));
  const resume = () => {
    cancelAnimationFrame(wheelRaf);
    updateWheels();
    fireworks?.resume();
  };
  new MutationObserver(resume).observe(frame, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', resume);

  // "Share my wrapped" does what the share button does
  frame.querySelectorAll('[data-share]').forEach(b => b.addEventListener('click', () => document.getElementById('share').click()));
  sync();
})();
