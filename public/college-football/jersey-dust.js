// The light in the jersey room: the two beams' pictures, and the dust in the air that they catch (jersey.css).
//
// A beam is a cone of light fading with distance from the lamp. Its picture is drawn here into a small canvas inside
// the beam (the light is soft, so half its size or less shows the same), which leaves the phone only a picture to
// turn, stretch and fade as the beam sways and breathes. It is redrawn when the cone itself opens or closes
// (--beam-spread): as the lamp swings through the camera on the way in, and as it narrows going dark.
//
// Dust hangs everywhere, but a mote shows only where a beam crosses it: each drawn frame reads the two beams as
// their CSS animations have them (swing, sway, breath, width and strength) and lights every mote by where it sits in
// them, so the light sweeps through dust that stays put and drifts on its own. Far specks and mid motes float behind
// the case; a few near ones, out of focus, pass in front of it. It is drawn 30 times a second, which is plenty for
// motes this slow, and softer on a phone that needs it: one layer at the screen's own pixels at "mid", none at
// "low" (perf.js). It runs only while the room is on screen, stops under the loading screen and while paused, and
// for reduced motion draws one still frame.
(() => {
  const slide = document.querySelector('.s-jersey');
  const room = slide?.querySelector('.jersey-spotlights');
  const layers = slide ? [...slide.querySelectorAll('canvas.jersey-dust')] : [];
  if (!room || layers.length !== 2) return;
  const frame = slide.closest('.frame');
  const root = document.documentElement;
  const perf = window.storyPerf;
  const beams = [...room.children].filter(child => child.localName === 'i');
  const inks = layers.map(layer => layer.getContext('2d'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const random = (low, high) => low + Math.random() * (high - low);

  // A beam's picture. Without a way to draw a cone here the beam paints itself, as a gradient under a mask
  // (.jersey-spotlights i:empty, jersey.css).
  const cones = 'createConicGradient' in CanvasRenderingContext2D.prototype ? beams.map(beam => {
    const picture = beam.appendChild(document.createElement('canvas'));
    return { beam, picture, ink:picture.getContext('2d'), width:0, height:0, lamp:0, spread:NaN };
  }) : [];

  function sprite(size, stops) {
    const image = document.createElement('canvas');
    image.width = image.height = size;
    const ink = image.getContext('2d');
    const fill = ink.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([at, color]) => fill.addColorStop(at, color));
    ink.fillStyle = fill;
    ink.fillRect(0, 0, size, size);
    // The same sprite at half the size, and half again, smallest first. A mote is drawn from the smallest that
    // covers it: scaled down any further in one step, a speck's hot core would fall between pixels and flicker as
    // it drifts.
    const sizes = [image];
    while (sizes[0].width > 8) {
      const half = document.createElement('canvas');
      half.width = half.height = sizes[0].width / 2;
      half.getContext('2d').drawImage(sizes[0], 0, 0, half.width, half.height);
      sizes.unshift(half);
    }
    return sizes;
  }
  const fit = (sizes, pixels) => sizes.find(image => image.width >= pixels) ?? sizes.at(-1);
  // A speck: a hot core (the middle CORE of the sprite's radius) in a faint halo, whiter or warmer
  const CORE = .15;
  const specks = [
    sprite(32, [[0, '#fffdf7'], [.1, '#fff8e9f2'], [.2, '#fff0d68f'], [.42, '#ffe6be2e'], [1, '#ffe0b000']]),
    sprite(32, [[0, '#fff7e6'], [.1, '#ffedcfeb'], [.2, '#ffe2b680'], [.42, '#ffd9a226'], [1, '#ffd49800']]),
  ];
  // A mote close to the lens, far out of focus: a soft disc, a little brighter at its rim
  const disc = sprite(96, [[0, '#ffefd85c'], [.66, '#fff1dc6b'], [.86, '#fff4e48c'], [.94, '#fff0dc4d'], [1, '#ffeacc00']]);

  let width = 0, height = 0, lampX = 0, lampY = 0, reach = 1, aim = 166;
  // each layer's canvas pixels to a CSS pixel; 0 for a layer this phone goes without
  const ratios = [0, 0];
  let motes = [];
  let time = 0;
  // where each layer drew a mote last frame (x, y and reach, in CSS pixels), so only those spots are cleared
  const drawn = [[], []];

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

  // As much dust as the room's size asks for, thinner on a phone drawing less. The near motes come first, so
  // thinning it later (a level stepping down) takes none of them.
  const moteCount = () => perf.count(Math.min(220, Math.max(95, width * height * .82 / 1900)), .7);
  function spawn() {
    const count = moteCount();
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

  // A beam as it stands this frame: how wide its cone, how strong, and the turn back into its own frame (about the
  // lamp). A dark one has no strength.
  function readBeam(beam) {
    const style = getComputedStyle(beam);
    const spread = parseFloat(style.getPropertyValue('--beam-spread')) || 34;
    const strength = parseFloat(style.opacity);
    if (!(strength > .004)) return { spread, strength:0 };
    const scale = style.scale === 'none' ? [1] : style.scale.split(' ').map(parseFloat);
    const toBeam = new DOMMatrix()
      .rotateSelf(parseFloat(style.rotate.split(' ').at(-1)) || 0)
      .scaleSelf(scale[0], scale[1] ?? scale[0])
      .multiplySelf(new DOMMatrix(style.transform))
      .invertSelf();
    return { strength, toBeam, spread, from:aim - spread / 2 };
  }

  // The cone's brightness across it, from the lamp, faded by its distance from the lamp down the beam's box.
  // lightAt, below, follows the same numbers.
  function paintCone(cone, spread) {
    const { ink, picture } = cone;
    cone.spread = spread;
    ink.setTransform(picture.width / cone.width, 0, 0, picture.height / cone.height, 0, 0);
    ink.globalCompositeOperation = 'source-over';
    ink.clearRect(0, 0, cone.width, cone.height);
    const light = ink.createConicGradient((aim - spread / 2 - 90) * DEG, cone.lamp, 0);
    light.addColorStop(0, '#fff7df00');
    light.addColorStop(spread * .235 / 360, '#fff7dfcc');
    light.addColorStop(spread * .47 / 360, '#fff5d87a');
    light.addColorStop(spread / 360, '#fff5d800');
    ink.fillStyle = light;
    ink.fillRect(0, 0, cone.width, cone.height);
    ink.globalCompositeOperation = 'destination-in';
    const fall = ink.createLinearGradient(0, 0, 0, cone.height);
    fall.addColorStop(0, '#0008');
    fall.addColorStop(.2, '#000');
    fall.addColorStop(.77, '#0000');
    ink.fillStyle = fall;
    ink.fillRect(0, 0, cone.width, cone.height);
  }
  // Redraws a beam whose cone has changed since it was drawn, and says whether any had.
  function paintCones(lights) {
    let changed = false;
    cones.forEach((cone, i) => {
      if (!cone.width || Math.abs(lights[i].spread - cone.spread) < .02) return;
      paintCone(cone, lights[i].spread);
      changed = true;
    });
    return changed;
  }

  // How much light reaches a point, 1 at the heart of the main beam at rest. It follows the beam's picture exactly
  // (paintCone): the cone's brightness across it, fading with distance from the lamp.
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
    const spots = drawn[layer];
    if (!spots.length) return;
    const ink = inks[layer];
    const ratio = ratios[layer];
    ink.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < spots.length; i += 3) {
      const reach = spots[i + 2];
      const left = Math.floor((spots[i] - reach) * ratio) - 1;
      const top = Math.floor((spots[i + 1] - reach) * ratio) - 1;
      ink.clearRect(left, top, Math.ceil((spots[i] + reach) * ratio) + 1 - left, Math.ceil((spots[i + 1] + reach) * ratio) + 1 - top);
    }
    spots.length = 0;
  }
  const mark = (layer, x, y, reach) => drawn[layer].push(x, y, reach);

  const FAINT = .06;   // dimmer than this a mote isn't worth drawing
  function draw(lights) {
    wipe(0);
    wipe(1);
    lights = lights.filter(light => light.strength);
    if (!motes.length || !lights.length || !ratios[0]) return;
    inks.forEach((ink, layer) => {
      ink.setTransform(ratios[layer], 0, 0, ratios[layer], 0, 0);
      ink.globalCompositeOperation = 'lighter';
    });
    const t = time;
    const ratio = ratios[0];
    for (const mote of motes) {
      const near = mote.kind === 'disc';
      if (near && !ratios[1]) continue;
      const sway = mote.wander * mote.speed;
      const x = mote.x + sway * Math.sin(mote.wanderRate * t + mote.wanderAt);
      const y = mote.y + sway * .8 * Math.sin(mote.wanderRate * .77 * t + mote.wanderAt2);
      const light = lightAt(lights, x, y);
      if (light < FAINT / 2) continue;
      const turning = .68 + .32 * Math.sin(mote.twinkle * t + mote.twinkleAt);
      if (near || mote.kind === 'soft') {
        const alpha = Math.min(near ? .13 : .2, light * mote.reflect * turning * (near ? .16 : .25));
        if (alpha < FAINT) continue;
        const ink = inks[+near];
        ink.globalAlpha = alpha;
        ink.drawImage(fit(disc, mote.size * 2 * ratios[+near]), x - mote.size, y - mote.size, mote.size * 2, mote.size * 2);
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
        ink.drawImage(fit(mote.sprite, across * ratio), -across / 2, -across / 2, across, across);
        ink.setTransform(ratio, 0, 0, ratio, 0, 0);
        mark(0, x, y, across * mote.length / 2);
      } else {
        if (mote.glint) glint = Math.pow(Math.max(0, Math.sin(mote.glintRate * t + mote.glintAt)), 80) * mote.glint;
        const strength = (mote.kind === 'far' ? .34 : .55) * mote.reflect * turning * (1 + glint);
        const alpha = Math.min(1, light * strength);
        if (alpha < FAINT) continue;
        const across = 2 * mote.size * (1 + .22 * glint) / CORE;
        ink.globalAlpha = alpha;
        ink.drawImage(fit(mote.sprite, across * ratio), x - across / 2, y - across / 2, across, across);
        mark(0, x, y, across / 2);
      }
    }
  }

  // One loop keeps both. The dust is drawn at its own pace for as long as the room is up. The beams' pictures are
  // checked on every frame only while their cones may be moving (awake): through the entrance, through the way
  // out, and for a moment after any change is seen. A phone that goes without dust stops the loop in between, so
  // the lit room at rest costs it nothing.
  const held = () => root.classList.contains('is-loading') || frame.classList.contains('paused');
  // The loop reads the setting on every frame from a list of its own. In Chrome a list read in a frame's callbacks,
  // after the setting changes and before that frame works out its styles, never sends the change event for it: read
  // from the list the listener below is on, the listener missed most changes.
  const motionEachFrame = matchMedia('(prefers-reduced-motion: reduce)');
  const dusty = () => !perf.low && !motionEachFrame.matches;
  // With only the dust to draw, the page is asked for the dust's own frames and no others (perf.js, loop): just
  // asking for a frame has the browser run a frame of its own work, and the dust wouldn't be drawn in it. Nor for
  // every frame while timers run late, on a busy phone: a mote that drifts a refresh late now and then can't be seen.
  const dustFrames = perf.loop(30, { even: false });
  let raf = 0, last = 0, until = Infinity, awake = 0;
  const everyFrame = () => { raf = requestAnimationFrame(tick); };
  const dustFrame = now => tick(now, true);
  function tick(now, due = false) {
    raf = 0;
    if (held()) return;
    const dust = dusty();
    const drawing = dust && (due || dustFrames.due(now));
    if (drawing || now < awake) {
      const lights = beams.map(readBeam);
      if (paintCones(lights)) awake = Math.max(awake, now + 400);
      if (drawing) {
        // the time since the dust was last drawn, less any long gap (the tab coming back)
        const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
        last = now;
        time += dt;
        move(dt);
        draw(lights);
      }
    }
    if (now >= until) { wipe(0); wipe(1); }
    else if (now < awake) everyFrame();
    else if (dust) dustFrames.next(dustFrame);
  }
  function run(wake) {
    awake = Math.max(awake, performance.now() + wake);
    if (dustFrames.pending && wake) {
      dustFrames.stop();
      everyFrame();
    }
    if (raf || dustFrames.pending || held()) return;
    last = performance.now();
    everyFrame();
  }
  function stop() {
    cancelAnimationFrame(raf);
    dustFrames.stop();
    raf = 0;
  }
  function still() {
    const lights = beams.map(readBeam);
    paintCones(lights);
    if (perf.low) { wipe(0); wipe(1); }
    else draw(lights);
  }

  let observing = false;
  function start() {
    if (!observing) {
      observing = true;
      resize.observe(room);
      fitRoom(room.clientWidth, room.clientHeight);
    }
    until = Infinity;
    if (reducedMotion.matches) still();
    else run(2500);   // the lamp's swing in, and jersey.js settling it early
  }
  // Leaving, the dust goes dark with the beams as they swing off and narrow (transitions.css), then the drawing stops.
  function leave() {
    if (reducedMotion.matches) return;
    until = performance.now() + 700;
    run(700);
  }

  frame.addEventListener('slideenter', event => { if (event.detail === slide) start(); });
  frame.addEventListener('slideleave', event => { if (event.detail === slide) leave(); });
  frame.addEventListener('slidehidden', ({detail}) => {
    if (detail !== slide || slide.classList.contains('active')) return;
    stop();
    observing = false;
    resize.unobserve(room);
    for (const canvas of [...layers, ...cones.map(cone => cone.picture)]) canvas.width = canvas.height = 0;
  });
  // back from a pause, or out from under the loading screen: on from where it stopped
  let holding = held();
  const resume = new MutationObserver(() => {
    const released = holding && !held();
    holding = held();
    if (released && slide.classList.contains('active')) start();
  });
  for (const element of [frame, root]) resume.observe(element, { attributes:true, attributeFilter:['class'] });
  reducedMotion.addEventListener('change', () => {
    stop();
    if (slide.classList.contains('active')) start();
    else { wipe(0); wipe(1); }
  });

  // Sizes the canvases to the room: the dust's to the level the phone is drawing at, the beams' to their boxes.
  function fitRoom(w = width, h = height) {
    if (!w || !h) return;
    const screen = window.devicePixelRatio || 1;
    // Motes are soft: one and a half canvas pixels to a CSS pixel shows all there is to see of them. The out-of-focus
    // ones in front of the case need half that, and are left out below "high" along with their layer.
    ratios[0] = perf.low ? 0 : Math.min(screen, perf.pick(1.5, 1));
    ratios[1] = perf.high ? Math.min(screen, .75) : 0;
    // dust lives in the top of the room, where the beams reach (makeMote, move): the canvases stop there (jersey.css)
    const tall = Math.min(h, h * .82 + 40);
    layers.forEach((layer, i) => {
      layer.width = Math.round(w * ratios[i]);
      layer.height = Math.round(tall * ratios[i]);
    });
    drawn[0].length = drawn[1].length = 0;   // resizing cleared them
    motes.forEach(mote => {
      mote.x *= w / width;
      mote.y *= h / height;
    });
    width = w;
    height = h;
    if (!motes.length) spawn();
    else motes.length = Math.min(motes.length, moteCount());
    // the lamp: the beams' turning point (their transform-origin, jersey.css, above the screen), in the room's own
    // box; where it aims; and how far its light carries (the beam's height, which its picture fades down)
    const beam = beams[0];
    const style = getComputedStyle(beam);
    const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat);
    lampX = beam.offsetLeft + originX;
    lampY = beam.offsetTop + originY;
    reach = beam.offsetHeight;
    aim = parseFloat(style.getPropertyValue('--beam-aim')) || aim;
    // The cone is soft enough to draw at half its size, where only the bright ridge down its near edge, close to
    // the lamp, would show any more. Below "high" a quarter does: the ridge softens a little, and the swing in,
    // which redraws both cones every frame, has a quarter of the pixels to fill.
    const coneScale = perf.pick(.5, .25);
    for (const cone of cones) {
      cone.width = cone.beam.offsetWidth;
      cone.height = cone.beam.offsetHeight;
      cone.lamp = originX;
      cone.picture.width = Math.round(cone.width * coneScale);
      cone.picture.height = Math.round(cone.height * coneScale);
      cone.spread = NaN;
    }
    still();
    if (!reducedMotion.matches && slide.classList.contains('active')) run(0);
  }
  const resize = new ResizeObserver(([{contentRect}]) => {
    if (observing && (contentRect.width !== width || contentRect.height !== height)) fitRoom(contentRect.width, contentRect.height);
  });
  // a level stepping down mid-chapter: smaller canvases and thinner dust, or none
  perf.onChange(() => { if (observing) fitRoom(); });

  if (slide.classList.contains('active')) start();
})();
