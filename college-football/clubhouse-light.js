// Coordinates match the neutral clubhouse photograph, including its furniture silhouettes.
const W = 1536, H = 1024;
const clamp = n => Math.max(0, Math.min(1, n));
const wrap = (v, span) => v - Math.floor(v / span) * span;
const chair = new Path2D('M1176 849 L1179 708 Q1174 696 1186 687 L1200 685 L1200 617 Q1203 595 1224 595 L1414 595 Q1424 594 1428 610 L1440 668 L1536 692 V883 L1457 890 L1294 887 L1292 907 L1275 910 L1273 891 L1195 858 L1190 864 L1176 861 Z');
const table = new Path2D('M350 1024 L350 987 Q347 952 403 930 L452 917 L463 913 L464 910 L523 883 Q529 880 537 881 L612 884 Q680 874 803 879 Q827 875 894 882 Q1074 882 1173 917 Q1238 939 1230 968 L1222 1000 L1201 1024 Z');
const benchFace = new Path2D('M316 684 Q317 678 344 662 L1129 660 L1161 675 L1163 806 L316 806 Z');
const lockerTrim = new Path2D('M48 110 L70 110 L70 830 L47 831 Z M292 112 L316 113 L315 831 L293 831 Z M70 519 H293 V530 H70 Z M70 650 H293 V662 H70 Z');
const shelfGear = new Path2D('M119 466 Q114 426 145 409 Q176 386 207 406 Q221 415 230 433 L213 438 Q191 440 187 457 L176 469 L175 486 L159 482 Q155 496 169 511 L153 520 L134 515 Z M115 614 Q114 600 123 597 Q151 592 260 595 Q275 594 272 605 L268 621 Q276 626 266 645 Q263 650 253 650 H121 Q111 650 116 638 L117 626 Z');

// Parallel bands of daylight enter from high camera-left. The penumbra widens with distance.
const shafts = [
  { x:-180, width:54, spread:.085, strength:.88 },
  { x:156, width:33, spread:.055, strength:.54 },
  { x:248, width:52, spread:.093, strength:1 },
  { x:381, width:23, spread:.040, strength:.60 },
  { x:940, width:58, spread:.085, strength:.76 },
];

function makeSunlight() {
  const rays = document.createElement('canvas');
  rays.className = 'clubhouse-rays';
  rays.width = W / 4;
  rays.height = H / 4;
  const ink = rays.getContext('2d');
  const mask = rays.cloneNode(), shaftMap = rays.cloneNode();
  const matte = mask.getContext('2d', { willReadFrequently:true });
  const shaftsInk = shaftMap.getContext('2d');
  if (!ink || !matte || !shaftsInk) return null;
  matte.scale(.25, .25);
  // The same depth matte cuts the beams and hides passing dust behind each piece.
  matte.fillStyle = '#555';
  matte.fill(benchFace);
  matte.fill(lockerTrim);
  matte.fill(shelfGear);
  matte.fillRect(1209, 240, 327, 252);
  matte.fillStyle = '#aaa';
  matte.fill(chair);
  matte.fillStyle = '#ddd';
  matte.fill(table);
  const pixels = matte.getImageData(0, 0, rays.width, rays.height);
  const light = new Uint8Array(rays.width * rays.height);
  const depth = new Uint8Array(light.length);
  for (let row = 0; row < rays.height; row++) {
    const y = 4 * row + 2;
    const distance = Math.max(0, y - 85);
    const fade = clamp(distance / 85) * (1 - .60 * y / H);
    for (let col = 0; col < rays.width; col++) {
      const x = 4 * col + 2;
      let beam = 0;
      for (const shaft of shafts) {
        const across = (x - shaft.x - y * .77) / (shaft.width + distance * shaft.spread);
        if (Math.abs(across) >= 1) continue;
        const edge = 1 - across * across;
        beam += shaft.strength * edge * edge * (.84 + .16 * Math.cos(across * 12));
      }
      const i = row * rays.width + col, p = i * 4;
      depth[i] = pixels.data[p] * pixels.data[p + 3] / 255;
      light[i] = Math.round(255 * clamp(beam * fade));
      pixels.data[p] = 255;
      pixels.data[p + 1] = 232;
      pixels.data[p + 2] = 197;
      pixels.data[p + 3] = light[i] * .32;
    }
  }
  shaftsInk.putImageData(pixels, 0, 0);
  // The surface light stays put. The shaft in the air shifts below its source as the camera passes it.
  // Recompose these small textures only for a changed viewpoint, keeping the silhouettes registered.
  let previousBend, previousTilt;
  function aim(bend, tilt) {
    if (bend === previousBend && tilt === previousTilt) return;
    previousBend = bend;
    previousTilt = tilt;
    ink.clearRect(0, 0, rays.width, rays.height);
    ink.save();
    ink.globalAlpha = .42;
    ink.drawImage(shaftMap, 0, 0);
    ink.globalAlpha = .64;
    ink.transform(1, 0, bend, 1 + tilt, 0, 0);
    ink.drawImage(shaftMap, 0, 0);
    ink.restore();
    ink.save();
    ink.globalCompositeOperation = 'destination-out';
    ink.globalAlpha = .96;
    ink.drawImage(mask, 0, 0);
    ink.restore();
  }
  return { rays, light, depth, aim };
}

function dustSprite(near) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 32;
  const ctx = tile.getContext('2d');
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, near ? '#ffefd8a0' : '#fffaed');
  glow.addColorStop(near ? .47 : .26, near ? '#ffebcc88' : '#fff3dded');
  glow.addColorStop(1, '#ffe6c400');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return tile;
}

export function lightClubhouse(pan, clock) {
  const field = makeSunlight();
  if (!field) return;
  const dust = document.createElement('canvas');
  dust.className = 'clubhouse-dust';
  const ctx = dust.getContext('2d');
  if (!ctx) return;
  const { rays, light, depth } = field;
  rays.setAttribute('aria-hidden', 'true');
  dust.setAttribute('aria-hidden', 'true');
  pan.querySelector('.locker-photo').after(rays, dust);
  const slide = pan.closest('.slide'), frame = slide.closest('.frame');
  const perf = window.storyPerf;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const fine = dustSprite(false), soft = dustSprite(true);
  const motes = Array.from({length:360}, () => {
    const z = Math.random();
    return { x:Math.random() * W, y:Math.random() * H, z, phase:Math.random() * 2 * Math.PI,
      radius:(.9 + .75 * Math.random() + z ** 4 * 6.7), speed:1.1 + z * 4.1 + Math.random() * 1.4 };
  });

  let width = 0, height = 0, scale = 1, left = 0, top = 0, ratio = 0;
  let bend = 0, tilt = 0;
  let time = 0, last = null, job;
  function draw() {
    if (!width || !height) return;
    const now = clock.now();
    if (last !== null && motion.matches) time += Math.min(.1, (now - last) / 1000);
    last = now;
    const cameraX = (width / 2 - left) / scale, cameraY = (height / 2 - top) / scale;
    ctx.clearRect(0, 0, width, height);
    const count = perf.count(motes.length, .70, .46);
    for (let i = 0; i < count; i++) {
      const m = motes[i];
      const travel = motion.matches ? .65 * m.z * m.z : 0;
      const sway = Math.sin(time * .21 + m.phase) * m.speed;
      const x = wrap(m.x + (W / 2 - cameraX) * travel + time * m.speed * .58 + sway * 2 + 12, W + 24) - 12;
      const y = wrap(m.y + (H / 2 - cameraY) * travel - time * m.speed + Math.cos(time * .17 + m.phase) * m.speed + 12, H + 24) - 12;
      const sx = left + scale * x, sy = top + scale * y, r = m.radius * scale;
      if (sx < -r || sx > width + r || sy < -r || sy > height + r || x < 0 || x >= W || y < 0 || y >= H) continue;
      const at = Math.floor(y / 4) * rays.width + Math.floor(x / 4);
      if (m.z * 255 < depth[at]) continue;
      const near = m.z > .77;
      const sourceY = y / (1 + tilt), sourceX = x - sourceY * bend;
      const haze = sourceX >= 0 && sourceX < W && sourceY < H
        ? light[Math.floor(sourceY / 4) * rays.width + Math.floor(sourceX / 4)] : 0;
      const twinkle = .76 + .24 * Math.sin(time * (.45 + m.z) + m.phase);
      ctx.globalAlpha = (.065 + (light[at] * (1 - m.z) + haze * m.z) / 255 * .87) * twinkle * (near ? .81 : 1);
      ctx.drawImage(near ? soft : fine, sx - r, sy - r, r * 2, r * 2);
    }
  }

  // Panning draws at gesture speed. At rest only the small viewport canvas needs to move.
  function tick() {
    draw();
    job = clock.after(tick, perf.pick(36, 46, 67));
  }
  function sync() {
    clock.cancel(job);
    last = null;
    if (!slide.classList.contains('active') || document.hidden || frame.matches('.paused,.is-locker-sheet,[data-member-card="open"]')) return;
    if (width) aim();
    if (motion.matches) tick();
    else draw();
  }
  const observer = new MutationObserver(sync);
  observer.observe(slide, {attributeFilter:['class']});
  observer.observe(frame, {attributeFilter:['class','data-member-card']});
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);

  function aim() {
    const shift = motion.matches && !perf.low;
    bend = shift ? (W / 2 - (width / 2 - left) / scale) * .085 / H : 0;
    tilt = shift ? (H / 2 - (height / 2 - top) / scale) * .13 / H : 0;
    field.aim(bend, tilt);
  }
  function setView(x, y, w, h, roomWidth) {
    const dpr = perf.ratio(perf.low ? .8 : 1.25);
    const resize = w !== width || h !== height || dpr !== ratio;
    if (!resize && x === left && y === top && scale === roomWidth / W) return;
    if (resize) {
      width = w; height = h; ratio = dpr;
      dust.width = Math.max(1, Math.round(w * dpr));
      dust.height = Math.max(1, Math.round(h * dpr));
      dust.style.width = w + 'px';
      dust.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    left = x; top = y; scale = roomWidth / W;
    aim();
    dust.style.transform = `translate3d(${-x}px,${-y}px,0)`;
    draw();
  }
  perf.onChange(() => { if (width) setView(left, top, width, height, scale * W); });
  sync();
  return setView;
}
