// The story clock drives both bands so a pause freezes the discharge mid-strike. The opening's team tag throws the
// same lightning behind its football (below).
(() => {
  const theme = window.storyTheme;
  if (!theme || !window.footballSeason) return;
  const { red, accent } = window.footballSeason.colors;
  const random = (low, high) => low + Math.random() * (high - low);
  const clamp = value => Math.max(0, Math.min(1, value));
  const span = 400; // horizontal drawing units, independent of screen size

  // Displace successive midpoints perpendicular to the local channel. Keeping
  // these vertices for the life of a discharge lets the return stroke retrace it.
  function fracture(points, passes, roughness) {
    for (let pass = 0; pass < passes; pass++) {
      const split = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const along = random(.35, .65), across = random(-roughness, roughness);
        split.push({ x:a.x + along * dx - across * dy, y:a.y + along * dy + across * dx }, b);
      }
      points = split;
    }
    return points;
  }

  // Deal three different silhouettes across the headlines, in a fresh order each cycle.
  const shapes = {
    dart:   { bend:[5,12], slope:[28,61], forks:[2,5], length:[10,37], leader:[65,110] },
    fork:   { bend:[12,23], slope:[14,40], forks:[4,8], length:[20,58], leader:[95,165] },
    web:    { bend:[16,29], slope:[4,22], forks:[9,15], length:[14,57], leader:[145,215] },
  };
  const deal = [];
  let lastShape;
  function nextShape() {
    if (!deal.length) {
      deal.push(...Object.keys(shapes));
      for (let i = deal.length - 1; i > 0; i--) {
        const j = Math.floor(random(0, i + 1));
        [deal[i], deal[j]] = [deal[j], deal[i]];
      }
      if (deal[2] === lastShape) [deal[0], deal[2]] = [deal[2], deal[0]];
    }
    lastShape = deal.pop();
    return lastShape;
  }

  function discharge(shape) {
    const style = shapes[shape];
    const overhang = 16;
    const reach = span + 2 * overhang;
    const tilt = random(...style.slope) * (Math.random() < .5 ? -1 : 1);
    const bend = random(...style.bend), phase = random(0, Math.PI * 2);
    const anchors = [], bends = Math.floor(random(3, 8));
    for (let i = 0; i <= bends; i++) {
      const t = i / bends;
      anchors.push({ x:reach * t - overhang, y:(t - .5) * tilt + bend * Math.sin(phase + t * 5) + random(-8,8) });
    }
    const trunk = fracture(anchors, 4, random(.2,.36));
    const channels = [{ points:trunk, start:0, travel:1, weight:0 }];
    const branches = Math.round(random(...style.forks));
    for (let i = 0; i < branches; i++) {
      const index = Math.floor(random(3, trunk.length - 4));
      const root = trunk[index], start = index / (trunk.length - 1);
      const major = shape === 'fork' && i === 0;
      const length = major ? reach * random(.31,.55) : random(...style.length);
      const dy = (Math.random() < .5 ? -1 : 1) * random(.35,.92);
      const tip = { x:root.x + length * random(.4,1), y:root.y + dy * Math.min(length,64) };
      const fork = fracture([root, tip], 4, .35);
      const travel = length / reach;
      channels.push({ points:fork, start, travel, weight:major ? 0 : 1 });
      if (shape === 'dart' || Math.random() < .35) continue;
      const joint = Math.floor(random(4,14)), twig = fork[joint];
      const end = { x:twig.x + random(-9,25), y:twig.y + dy * random(8,27) };
      channels.push({ points:fracture([twig, end], 3, .4), start:start + travel * joint / (fork.length - 1), travel:.09, weight:2 });
    }
    const trunkHeight = Math.max(...trunk.map(point => Math.abs(point.y))) + 4;
    return { channels, trunkHeight, leaderMs:random(...style.leader), echoMs:Math.random() < .45 ? Infinity : random(105,235),
      decayMs:random(55,115), steps:Math.floor(random(7,18)), reverse:Math.random() < .5 };
  }

  // Clip in order along the actual path, including bends that double back in X.
  function trace(path, points, from, to) {
    const last = points.length - 1, a = clamp(from) * last, b = clamp(to) * last;
    if (b <= a) return;
    const pointAt = t => {
      const i = Math.min(Math.floor(t), last - 1), p = points[i], q = points[i + 1];
      return { x:p.x + (q.x - p.x) * (t - i), y:p.y + (q.y - p.y) * (t - i) };
    };
    const first = pointAt(a), end = pointAt(b);
    path.moveTo(first.x, first.y);
    for (let i = Math.floor(a) + 1; i < b; i++) path.lineTo(points[i].x, points[i].y);
    path.lineTo(end.x, end.y);
  }

  function stroke(ctx, path, color, width, alpha) {
    ctx.globalAlpha = clamp(alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }

  function createBand(position) {
    const canvas = document.createElement('canvas');
    canvas.className = 'opening-lightning opening-lightning-' + position;
    const ctx = canvas.getContext('2d');
    // A small luminous copy gives even the smallest forks a soft, local bloom.
    const bloom = document.createElement('canvas');
    const glow = bloom.getContext('2d');
    return { canvas, ctx, bloom, glow, strikes:[], lit:false };
  }

  // A band is dark for most of a card. It's cleared once as its strike goes out and then left alone, so the phone
  // isn't handed two blank canvases to draw again on every frame between strikes.
  function clearBand(band) {
    if (!band.lit) return;
    band.ctx.resetTransform();
    band.ctx.clearRect(0, 0, band.canvas.width, band.canvas.height);
    band.lit = false;
  }

  function drawBand(band, elapsed, duration) {
    const { canvas, ctx, bloom, glow } = band;
    if (!ctx || !glow) return;
    const strike = band.strikes.findLast(strike => elapsed >= strike.start);
    if (!strike) return clearBand(band);
    const { channels, leaderMs, echoMs, decayMs, steps, reverse } = strike;
    const age = elapsed - strike.start, sinceContact = age - leaderMs;
    const head = age / leaderMs;
    // The leader advances in steps. A fast return wave follows contact, with a
    // weaker restrike in the cooling channel before it goes dark.
    const stepped = (Math.floor(head * steps) + Math.min(1, (head * steps % 1) * 2.8)) / steps;
    const decay = Math.exp(-Math.max(0, sinceContact) / decayMs);
    const echoAge = sinceContact - echoMs;
    const echo = echoAge < 0 ? 0 : .61 * Math.exp(-echoAge / 59);
    const heat = sinceContact < 0 ? .5 : decay + echo;
    const fade = clamp((duration - elapsed) / 125);
    if (heat * fade < .012) return clearBand(band);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    band.lit = true;
    const paths = [new Path2D(), new Path2D(), new Path2D()], returnPath = new Path2D();
    for (const channel of channels) {
      const progress = (stepped - channel.start) / channel.travel;
      const points = channel.points, path = paths[channel.weight];
      if (channel.weight === 1) {
        trace(path, points, 0, Math.min(.64, progress));
        trace(paths[2], points, .64, progress);
      } else trace(path, points, 0, progress);
    }
    const waveAge = echoAge >= 0 ? echoAge : sinceContact;
    if (waveAge >= 0) trace(returnPath, channels[0].points, 1 - waveAge / 48, 1 - (waveAge - 40) / 48);

    function project(target, surface) {
      const scale = surface.width / span;
      const verticalScale = Math.min(scale, surface.height / (2 * strike.trunkHeight));
      target.setTransform(reverse ? -scale : scale, 0, 0, verticalScale, reverse ? surface.width : 0, surface.height / 2);
      target.lineJoin = target.lineCap = 'round';
    }
    glow.resetTransform();
    glow.clearRect(0, 0, bloom.width, bloom.height);
    project(glow, bloom);
    glow.shadowColor = red;
    glow.shadowBlur = 3;
    stroke(glow, paths[0], red, 12, .49 * heat * fade);
    stroke(glow, paths[1], accent, 4, .26 * heat * fade);
    stroke(glow, returnPath, accent, 11, .72 * fade);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height);
    project(ctx, canvas);
    stroke(ctx, paths[0], red, 4.8, .51 * heat * fade);
    stroke(ctx, paths[0], accent, 2.2, .84 * heat * fade);
    stroke(ctx, paths[0], '#fff8f5', 1.05, 1.45 * heat * fade);
    stroke(ctx, paths[1], accent, 1.25, .80 * heat * fade);
    stroke(ctx, paths[1], '#fff0e9', .5, .95 * heat * fade);
    stroke(ctx, paths[2], accent, .48, .88 * heat * fade);
    stroke(ctx, returnPath, '#fff', 1.9, fade * (echoAge >= 0 ? .65 : 1));
  }

  // The bolts are thin bright lines under a soft glow: they hold up on a canvas at the level's pixel ratio, drawn at
  // its frame rate, which is no more than 60 times a second however fast the screen refreshes.
  const perf = window.storyPerf;
  const bandDue = perf.pacer('action');
  let bands, activeCard, previousTime = -1, width, height, density;
  // Answers whether this card has lightning, which is whether the story's clock has to call every frame (app.js, tick)
  theme.drawOpeningLightning = (card, elapsed, duration) => {
    const level = card.dataset.meterLevel;
    if (level !== 'moments' && level !== 'story') return false;
    // The weakest phones go without the lightning. Drawing two glowing bands a frame at a time, and keeping the
    // story's clock on every frame to do it, was most of what those two headlines cost them; the headline, its meters
    // and its wash of team color play on time without it. A phone that drops to this level mid-strike has it put out.
    if (perf.low) {
      bands?.forEach(clearBand);
      return false;
    }
    if (!bands) bands = [createBand('upper'), createBand('lower')];
    const restart = card !== activeCard || elapsed < previousTime;
    const dpr = perf.ratio();
    const resize = width !== card.clientWidth || height !== card.clientHeight || density !== dpr;
    if (!restart && !resize && (elapsed === previousTime || !bandDue(document.timeline?.currentTime ?? performance.now()))) return true;
    if (restart || resize) {
      width = card.clientWidth;
      height = card.clientHeight;
      density = dpr;
      if (restart) {
        const first = Math.random() < .5 ? 0 : 1;
        for (const [index, band] of bands.entries()) {
          card.prepend(band.canvas);
          band.canvas.style.top = (index ? random(78,88) : random(10,20)) + '%';
          band.strikes = [];
        }
        bands[first].strikes.push({ ...discharge(nextShape()), start:duration * random(.06,.15) });
        bands[1 - first].strikes.push({ ...discharge('dart'), start:duration * random(.34,.45) });
        if (level === 'story') {
          bands[first].strikes.push({ ...discharge('web'), start:duration * random(.62,.70) });
        }
      }
      bands.forEach(band => {
        band.canvas.width = Math.max(1, Math.round(width * dpr));
        band.canvas.height = Math.max(1, Math.round(Math.min(width * .54, height * .26) * dpr));
        band.bloom.width = 90;
        band.bloom.height = Math.max(1, Math.round(90 * band.canvas.height / band.canvas.width));
        band.lit = false;   // sizing a canvas clears it
      });
      activeCard = card;
    }
    previousTime = elapsed;
    for (const band of bands) drawBand(band, elapsed, duration);
    return true;
  };


  // The opening's team tag (football.css, the tag's swap). Lightning strikes right across the tag twice, white hot
  // and edged in the accent color: once as the football streaks in, and again as it lands, each time flickering and
  // striking again in a new shape. It's gone before the words come back, and leaves the ball a little clear space so
  // it stands out. The ball, the kickoff's own drawn turning about its long axis (kickoff.js, ballStrip), spirals. All
  // of it reads the swap's animation clock, so it keeps in step with the tag and holds with it while the loading screen
  // does. It runs while the opening shows and through its fade after Start (.opening-leaving); not for reduced
  // motion, which has no swap.
  const frame = document.getElementById('frame');
  const swapper = frame?.querySelector('.opening-team-strike');
  const fieldCanvas = frame?.querySelector('.opening-team-bolt');
  const ballCanvas = swapper?.querySelector('.opening-team-ball');
  const field = fieldCanvas?.getContext('2d');
  if (!field || !ballCanvas) return;
  const ballCtx = ballCanvas.getContext('2d');
  const haze = document.createElement('canvas'), hazeCtx = haze.getContext('2d');   // a small copy, blurred up: the glow

  // On the swap's 9 s clock the ball leaves the tag's left edge at 180 ms and lands at 585 ms. The words are out of
  // the tag from 270 ms and back from 765 ms, so the lightning strikes at 260 and 545 ms and is out by 760 ms. The
  // ball is out of sight by 990 ms.
  const FLIGHT = 180, OUT = 760, GONE = 990, SPIN = 2.6;   // SPIN: turns a second
  const STRIKES = [{ at:260, heat:.85 }, { at:545, heat:1 }];

  let size = null, strikes = [], round = null, drawnAt = -1, lit = false, shownTurn = -1;

  // A bolt right across the tag, rising and falling through the middle of its height, with a fork or two. It strikes in
  // one shape and, when it strikes again, in another.
  function bolt(at, heat) {
    const { w, h } = size;
    const shape = () => {
      const anchors = [], bends = Math.floor(random(4, 7));
      for (let i = 0; i <= bends; i++) {
        anchors.push({ x:-12 + (w + 24) * i / bends + (i % bends ? random(-.3, .3) * w / bends : 0), y:h * (.5 + random(-.2, .2)) });
      }
      return fracture(anchors, 4, random(.16, .24));
    };
    const points = shape(), forks = [];
    for (let i = Math.round(random(1, 3)); i > 0; i--) {
      const root = points[Math.floor(random(8, points.length - 8))], length = random(12, 30);
      forks.push(fracture([root, { x:root.x + length * random(-.4, .9), y:root.y + (root.y < h / 2 ? -1 : 1) * length * random(.35, .7) }], 3, .38));
    }
    return { at, heat, points, again:shape(), forks, leader:random(55, 85), decay:random(70, 110), echo:random(80, 140),
      wobble:random(.5, 1.2), pace:random(.03, .05), seed:random(0, 9) };
  }

  // One strike's strokes: a stepped leader across the tag, the flash as it connects, a return stroke back along it,
  // then a fade, struck again in its second shape. Its path wavers a little; the glow goes on the small copy.
  function paintBolt(b, t, fade) {
    const age = t - b.at;
    if (age < 0) return;
    const sinceContact = age - b.leader, echoAge = sinceContact - b.echo;
    const heat = (sinceContact < 0 ? .55 : Math.exp(-sinceContact / b.decay) + (echoAge < 0 ? 0 : .7 * Math.exp(-echoAge / 60))) * b.heat * fade;
    if (heat < .01) return;
    const move = points => points.map((p, i) => ({ x:p.x, y:p.y + b.wobble * Math.sin(t * b.pace + i * .9 + b.seed) }));
    const points = move(echoAge >= 0 ? b.again : b.points);
    const reached = clamp(age / b.leader) * 9, head = (Math.floor(reached) + Math.min(1, reached % 1 * 2.8)) / 9;   // in steps
    const trunk = new Path2D(), forks = new Path2D(), wave = new Path2D();
    trace(trunk, points, 0, head);
    if (sinceContact > 0) {
      for (const fork of b.forks) trace(forks, move(fork), 0, sinceContact / 30);
      const waveAge = echoAge >= 0 ? echoAge : sinceContact;
      if (waveAge < 70) trace(wave, points, 1 - waveAge / 55, 1.25 - waveAge / 55);
    }
    if (hazeCtx) {
      stroke(hazeCtx, trunk, '#ffe9e6', 9, .45 * heat);
      stroke(hazeCtx, forks, '#ffe9e6', 5, .3 * heat);
    }
    stroke(field, trunk, accent, 3, .5 * heat);
    stroke(field, trunk, '#fff', 1.5, heat);
    stroke(field, forks, accent, 1.6, .45 * heat);
    stroke(field, forks, '#fff', .8, .85 * heat);
    stroke(field, wave, '#fff', 2.6, .9 * b.heat * fade);
  }

  // Clears a little oval round the ball, most at its middle
  function pocket(x, y, width, height, depth) {
    field.save();
    field.globalCompositeOperation = 'destination-out';
    field.translate(x, y);
    field.scale(width, height);
    const fill = field.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, `rgba(0,0,0,${depth})`);
    fill.addColorStop(.6, `rgba(0,0,0,${depth * .7})`);
    fill.addColorStop(1, 'rgba(0,0,0,0)');
    field.fillStyle = fill;
    field.globalAlpha = 1;
    field.beginPath();
    field.arc(0, 0, 1, 0, 2 * Math.PI);
    field.fill();
    field.restore();
  }

  function paint(t) {
    const { dpr, w, h } = size;
    field.resetTransform();
    field.clearRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    const fade = clamp((OUT - t) / 90);
    if (hazeCtx) {
      hazeCtx.resetTransform();
      hazeCtx.clearRect(0, 0, haze.width, haze.height);
      hazeCtx.setTransform(haze.width / w, 0, 0, haze.height / h, 0, 0);
      hazeCtx.lineJoin = hazeCtx.lineCap = 'round';
    }
    // The strokes, then the glow from the small copy, all adding light; then the ball's clear space, wherever it is
    field.setTransform(dpr, 0, 0, dpr, 0, 0);
    field.globalCompositeOperation = 'lighter';
    field.lineJoin = field.lineCap = 'round';
    for (const b of strikes) paintBolt(b, t, fade);
    if (hazeCtx) {
      field.resetTransform();
      field.globalAlpha = 1;
      field.drawImage(haze, 0, 0, fieldCanvas.width, fieldCanvas.height);
      field.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const area = fieldCanvas.getBoundingClientRect(), ball = ballCanvas.getBoundingClientRect();
    const scale = area.width ? w / area.width : 1;
    pocket((ball.left + ball.width / 2 - area.left) * scale, (ball.top + ball.height / 2 - area.top) * scale,
      ballCanvas.offsetWidth * .48, ballCanvas.offsetHeight * .5, .7);
    field.globalCompositeOperation = 'source-over';
    field.globalAlpha = 1;
  }

  function dark() {
    if (lit) {
      field.resetTransform();
      field.clearRect(0, 0, fieldCanvas.width, fieldCanvas.height);
    }
    lit = false;
    drawnAt = -1;
  }
  // The swap takes about a second of every nine. Between swaps there is nothing here to draw, so the frame loop stops
  // and a timer set off the swap's own clock starts it again as the next one begins: an opening left on screen
  // doesn't wake the page sixty times a second to find nothing to do. While it runs, the page is asked only for the
  // frames it draws on, at the level's frame rate (perf.js, loop).
  const frames = perf.loop('action');
  let timer = 0, swap = null;
  function rest(wait) {
    dark();
    if (wait != null) timer = setTimeout(watch, Math.max(0, wait));
  }
  function tick() {
    // Off the opening, or with the page hidden: nothing until the opening or the page is back (watch, below)
    if (!frame.matches('.is-picking, .opening-leaving')) {
      fieldCanvas.width = fieldCanvas.height = haze.width = haze.height = 0;
      return rest();
    }
    if (document.hidden) return rest();
    if (!swap || swap.playState === 'idle') {
      swap = swapper.getAnimations().find(animation => animation.animationName === 'opening-team-strike');
    }
    const timing = swap?.effect?.getComputedTiming();
    if (!timing) return rest();   // no swap, as for reduced motion
    if (swap.playState === 'paused') {
      // Held: before its first on the loading screen, or by opening-title.js on the way out. One held part-way
      // keeps what is drawn.
      if (timing.progress == null) dark();
      return;
    }
    if (timing.progress == null) return rest(timing.delay - (swap.currentTime || 0));   // waiting for its first
    const t = timing.progress * timing.duration;
    const strip = theme.ballStrip;
    if (strip && ballCtx) {   // the spiral, while the ball can be seen
      const turn = t < GONE ? Math.floor(t / 1000 * SPIN * strip.frames) % strip.frames : 0;
      if (turn !== shownTurn) {
        ballCtx.clearRect(0, 0, ballCanvas.width, ballCanvas.height);
        ballCtx.drawImage(strip.image, turn * strip.width, 0, strip.width, strip.height, 0, 0, ballCanvas.width, ballCanvas.height);
        ballCanvas.classList.add('is-painted');
        shownTurn = turn;
      }
    }
    if (t >= GONE) return rest(timing.duration - t);   // until the next swap
    frames.next(tick);
    if (t < FLIGHT || t > OUT) return dark();
    const dpr = perf.ratio();
    const width = Math.max(1, Math.round(fieldCanvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(fieldCanvas.clientHeight * dpr));
    const resized = fieldCanvas.width !== width || fieldCanvas.height !== height || size?.dpr !== dpr;
    if (resized) {
      fieldCanvas.width = width;
      fieldCanvas.height = height;
      haze.width = Math.max(1, Math.round(width / (4 * dpr)));
      haze.height = Math.max(1, Math.round(height / (4 * dpr)));
      size = { dpr, w:fieldCanvas.clientWidth, h:fieldCanvas.clientHeight };
    }
    if (round !== timing.currentIteration || resized) {   // fresh lightning each time round
      round = timing.currentIteration;
      strikes = STRIKES.map(strike => bolt(strike.at, strike.heat));
      drawnAt = -1;
    }
    if (t === drawnAt) return;
    paint(t);
    drawnAt = t;
    lit = true;
  }
  function watch() {
    clearTimeout(timer);
    timer = 0;
    if (!frames.pending) frames.next(tick);
  }
  new MutationObserver(watch).observe(frame, { attributes:true, attributeFilter:['class'] });
  // The loading screen holds the swap before its first; it starts as that screen clears
  new MutationObserver(watch).observe(document.documentElement, { attributes:true, attributeFilter:['class'] });
  document.addEventListener('visibilitychange', watch);
  watch();
})();
