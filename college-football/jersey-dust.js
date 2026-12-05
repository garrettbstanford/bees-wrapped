// Dust in the jersey room's air (the .jersey-dust canvases, jersey.css). It hangs everywhere, but a mote shows only
// where a beam crosses it: each frame reads the two beams as their CSS animations have them (swing, sway, breath,
// width and strength) and lights every mote by where it sits in them, so the light sweeps through dust that stays
// put and drifts on its own. Far specks and mid motes float behind the case; a few near ones, out of focus, pass in
// front of it. It runs only while the room is on screen, holds under the loading screen and while paused, and for
// reduced motion draws one still frame.
(() => {
  const slide = document.querySelector('.s-jersey');
  const room = slide?.querySelector('.jersey-spotlights');
  const layers = slide ? [...slide.querySelectorAll('canvas.jersey-dust')] : [];
  if (!room || layers.length !== 2) return;
  const frame = slide.closest('.frame');
  const beams = [...room.children].filter(child => child.localName === 'i');
  const inks = layers.map(layer => layer.getContext('2d'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const random = (low, high) => low + Math.random() * (high - low);

  function sprite(size, stops) {
    const image = document.createElement('canvas');
    image.width = image.height = size;
    const ink = image.getContext('2d');
    const fill = ink.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([at, color]) => fill.addColorStop(at, color));
    ink.fillStyle = fill;
    ink.fillRect(0, 0, size, size);
    return image;
  }
  // A speck: a hot core (the middle CORE of the sprite's radius) in a faint halo, whiter or warmer
  const CORE = .15;
  const specks = [
    sprite(32, [[0, '#fffdf7'], [.1, '#fff8e9f2'], [.2, '#fff0d68f'], [.42, '#ffe6be2e'], [1, '#ffe0b000']]),
    sprite(32, [[0, '#fff7e6'], [.1, '#ffedcfeb'], [.2, '#ffe2b680'], [.42, '#ffd9a226'], [1, '#ffd49800']]),
  ];
  // A mote close to the lens, far out of focus: a soft disc, a little brighter at its rim
  const disc = sprite(96, [[0, '#ffefd85c'], [.66, '#fff1dc6b'], [.86, '#fff4e48c'], [.94, '#fff0dc4d'], [1, '#ffeacc00']]);

  let width = 0, height = 0, ratio = 1, lampX = 0, lampY = 0, reach = 1, aim = 166;
  let motes = [];
  let time = 0;
  // what each layer drew last frame (in CSS pixels), so only that much is cleared: mostly just the beams' reach
  const drawn = [null, null];

  // Far specks are tiny, sharp and slow; mid motes larger, some of them fibers that flash as they tumble; nearer
  // ones are past the focus, soft (behind the case) and then big soft discs drifting fast across the lens (in front
  // of it). A few in each catch the light now and then.
  const SIZES = { far:[.38, .72], mid:[.72, 1.45], fiber:[.5, .85], soft:[2, 4.2], disc:[6, 15] };
  function makeMote(near) {
    const roll = Math.random();
    const kind = near ? 'disc' : roll < .57 ? 'far' : roll < .91 ? 'mid' : roll < .94 ? 'fiber' : 'soft';
    const z = near ? random(.88, 1) : kind === 'far' ? random(0, .35) : kind === 'soft' ? random(.75, .88) : random(.35, .75);
    return {
      kind,
      z,
      x: random(0, width),
      y: random(-.03, .82) * height,
      size: random(...SIZES[kind]),
      reflect: random(.45, 1),
      speed: near ? random(1.8, 2.7) : .45 + z * 1.3,
      driftX: random(-1, 1),
      driftY: random(-.7, 2.4),             // most settle, slowly; some ride the warm air up
      wander: random(1.5, 5),
      wanderRate: random(.35, 1),
      wanderAt: random(0, TAU),
      wanderAt2: random(0, TAU),
      twinkle: random(.4, 1.8),
      twinkleAt: random(0, TAU),
      glint: Math.random() < .45 ? random(.8, 1.8) : 0,
      glintRate: random(.22, .75),
      glintAt: random(0, TAU),
      spin: random(-.7, .7),
      length: random(1.8, 3),
      sprite: specks[Math.random() < .55 ? 0 : 1],
    };
  }

  function spawn() {
    const count = Math.round(Math.min(220, Math.max(95, width * height * .82 / 1900)));
    const near = Math.round(count * .045);
    motes = Array.from({ length:count }, (_, i) => makeMote(i < near));
  }

  // The air moves in slow eddies: each mote rides the curl of a drifting field (so neighbours swirl together without
  // bunching up), sampled at its own depth, with nearer motes crossing the screen faster.
  function move(dt) {
    const unit = Math.min(width, height) / 430;
    const top = -.04 * height;
    const bottom = .82 * height;
    for (const mote of motes) {
      const shift = mote.z * 400;
      const x = mote.x / unit + shift;
      const y = mote.y / unit - shift * .7;
      const t = time + mote.z * 9;
      const a = .019 * x + .21 * t;
      const b = .016 * y - .17 * t;
      const c = Math.cos(.0066 * x + .0088 * y + .13 * t + 1.3);
      const flowX = -4.2 * Math.sin(a) * Math.sin(b) + 2.6 * c;
      const flowY = -4.9 * Math.cos(a) * Math.cos(b) - 2 * c;
      mote.x += (flowX + mote.driftX) * mote.speed * unit * dt;
      mote.y += (flowY + mote.driftY) * mote.speed * unit * dt;
      // Off one edge, back in at the other, out of sight (below the beam's reach is never lit, so dust stays above it)
      const margin = mote.kind === 'disc' ? mote.size + 6 : 8;
      if (mote.x < -margin) mote.x += width + 2 * margin;
      else if (mote.x > width + margin) mote.x -= width + 2 * margin;
      if (mote.y < top - margin) mote.y += bottom - top + 2 * margin;
      else if (mote.y > bottom + margin) mote.y -= bottom - top + 2 * margin;
    }
  }

  // A beam as it stands this frame: how strong, how wide, and the turn back into its own frame (about the lamp)
  function readBeam(beam) {
    const style = getComputedStyle(beam);
    const strength = parseFloat(style.opacity);
    if (!(strength > .004)) return null;
    const scale = style.scale === 'none' ? [1] : style.scale.split(' ').map(parseFloat);
    const toBeam = new DOMMatrix()
      .rotateSelf(parseFloat(style.rotate.split(' ').at(-1)) || 0)
      .scaleSelf(scale[0], scale[1] ?? scale[0])
      .multiplySelf(new DOMMatrix(style.transform))
      .invertSelf();
    const spread = parseFloat(style.getPropertyValue('--beam-spread')) || 34;
    return { strength, toBeam, spread, from:aim - spread / 2 };
  }

  // How much light reaches a point, 1 at the heart of the main beam at rest. It follows the beam's paint exactly
  // (jersey.css): the cone's brightness across it, and its mask fading it with distance from the lamp.
  function lightAt(lights, x, y) {
    const dx = x - lampX;
    const dy = y - lampY;
    let total = 0;
    for (const { strength, toBeam:m, spread, from } of lights) {
      const across = m.a * dx + m.c * dy;
      const down = m.b * dx + m.d * dy;
      const fall = down / reach;
      if (fall <= 0 || fall >= .77) continue;
      let angle = Math.atan2(across, -down) / DEG;
      if (angle < 0) angle += 360;
      const at = (angle - from) / spread;
      if (at <= 0 || at >= 1) continue;
      const glow = at < .235 ? .8 * at / .235 : at < .47 ? .8 - .32 * (at - .235) / .235 : .48 * (1 - at) / .53;
      const mask = fall < .2 ? .533 + fall / .2 * .467 : 1 - (fall - .2) / .57;
      total += strength * glow * mask;
    }
    return total / .64;
  }

  function wipe(layer) {
    const box = drawn[layer];
    if (!box) return;
    const ink = inks[layer];
    ink.setTransform(1, 0, 0, 1, 0, 0);
    const left = Math.floor(box[0] * ratio) - 2;
    const top = Math.floor(box[1] * ratio) - 2;
    ink.clearRect(left, top, Math.ceil(box[2] * ratio) + 2 - left, Math.ceil(box[3] * ratio) + 2 - top);
    drawn[layer] = null;
  }
  function mark(layer, x, y, reach) {
    const box = drawn[layer] ??= [x, y, x, y];
    if (x - reach < box[0]) box[0] = x - reach;
    if (y - reach < box[1]) box[1] = y - reach;
    if (x + reach > box[2]) box[2] = x + reach;
    if (y + reach > box[3]) box[3] = y + reach;
  }

  const FAINT = .06;   // dimmer than this a mote isn't worth drawing
  function draw() {
    wipe(0);
    wipe(1);
    if (!motes.length) return;
    const lights = beams.map(readBeam).filter(Boolean);
    if (!lights.length) return;
    inks.forEach(ink => {
      ink.setTransform(ratio, 0, 0, ratio, 0, 0);
      ink.globalCompositeOperation = 'lighter';
    });
    const t = time;
    for (const mote of motes) {
      const sway = mote.wander * mote.speed;
      const x = mote.x + sway * Math.sin(mote.wanderRate * t + mote.wanderAt);
      const y = mote.y + sway * .8 * Math.sin(mote.wanderRate * .77 * t + mote.wanderAt2);
      const light = lightAt(lights, x, y);
      if (light < FAINT / 2) continue;
      const turning = .68 + .32 * Math.sin(mote.twinkle * t + mote.twinkleAt);
      if (mote.kind === 'disc' || mote.kind === 'soft') {
        const near = mote.kind === 'disc';
        const alpha = Math.min(near ? .13 : .2, light * mote.reflect * turning * (near ? .16 : .25));
        if (alpha < FAINT) continue;
        const ink = inks[+near];
        ink.globalAlpha = alpha;
        ink.drawImage(disc, x - mote.size, y - mote.size, mote.size * 2, mote.size * 2);
        mark(+near, x, y, mote.size);
        continue;
      }
      const ink = inks[0];
      let glint = 0;
      if (mote.kind === 'fiber') {
        const angle = mote.spin * t + mote.twinkleAt;
        glint = Math.pow(Math.abs(Math.cos(angle)), 14);   // flashes as it turns flat to the light
        const across = (2 * mote.size / CORE);
        const alpha = Math.min(1, light * mote.reflect * turning * .5 * (1 + glint));
        if (alpha < FAINT) continue;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        ink.globalAlpha = alpha;
        ink.setTransform(ratio * cos * mote.length, ratio * sin * mote.length, -ratio * sin, ratio * cos, ratio * x, ratio * y);
        ink.drawImage(mote.sprite, -across / 2, -across / 2, across, across);
        ink.setTransform(ratio, 0, 0, ratio, 0, 0);
        mark(0, x, y, across * mote.length / 2);
      } else {
        if (mote.glint) glint = Math.pow(Math.max(0, Math.sin(mote.glintRate * t + mote.glintAt)), 80) * mote.glint;
        const strength = (mote.kind === 'far' ? .34 : .55) * mote.reflect * turning * (1 + glint);
        const alpha = Math.min(1, light * strength);
        if (alpha < FAINT) continue;
        const across = 2 * mote.size * (1 + .22 * glint) / CORE;
        ink.globalAlpha = alpha;
        ink.drawImage(mote.sprite, x - across / 2, y - across / 2, across, across);
        mark(0, x, y, across / 2);
      }
    }
  }

  let raf = 0, last = 0, until = Infinity;
  function tick(now) {
    raf = 0;
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    const held = document.documentElement.classList.contains('is-loading') || frame.classList.contains('paused');
    if (!held) {
      time += dt;
      move(dt);
      draw();
    }
    if (now < until) raf = requestAnimationFrame(tick);
    else { wipe(0); wipe(1); }
  }

  function start() {
    until = Infinity;
    if (reducedMotion.matches) { draw(); return; }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }
  // Leaving, the dust goes dark with the beams as they swing off (transitions.css), then the drawing stops.
  function leave() {
    if (raf) until = performance.now() + 700;
  }

  frame.addEventListener('slideenter', event => { if (event.detail === slide) start(); });
  frame.addEventListener('slideleave', event => { if (event.detail === slide) leave(); });
  reducedMotion.addEventListener('change', () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (reducedMotion.matches) draw();
    else if (slide.classList.contains('active')) start();
    else { wipe(0); wipe(1); }
  });

  new ResizeObserver(([entry]) => {
    const { width:w, height:h } = entry.contentRect;
    if (!w || !h) return;
    ratio = Math.min(2, devicePixelRatio || 1);
    layers.forEach(layer => {
      layer.width = Math.round(w * ratio);
      layer.height = Math.round(h * ratio);
    });
    drawn[0] = drawn[1] = null;   // resizing cleared them
    motes.forEach(mote => {
      mote.x *= w / width;
      mote.y *= h / height;
    });
    width = w;
    height = h;
    if (!motes.length) spawn();
    // the lamp: the beams' turning point (their transform-origin, jersey.css, above the screen), in the room's own
    // box; where it aims; and how far its light carries (the beam's height, which its mask fades down)
    const beam = beams[0];
    const style = getComputedStyle(beam);
    const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat);
    lampX = beam.offsetLeft + originX;
    lampY = beam.offsetTop + originY;
    reach = beam.offsetHeight;
    aim = parseFloat(style.getPropertyValue('--beam-aim')) || aim;
    if (reducedMotion.matches || raf) draw();
  }).observe(room);

  if (slide.classList.contains('active')) start();
})();
