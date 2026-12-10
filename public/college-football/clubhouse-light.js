// Coordinates match the neutral clubhouse photograph, including its furniture silhouettes.
import { canvasAt } from './loadout-art.js';
import { curveBitmap, projectedY, sourceY, roomW as W, roomH as H } from './clubhouse-projection.js';
import { clubhouseTV } from './clubhouse-tv.js';

const clamp = n => Math.max(0, Math.min(1, n));
const wrap = (v, span) => v - Math.floor(v / span) * span;
const chair = new Path2D('M1177 686 L1191 687 L1185 639 Q1184 630 1199 629 L1199 614 Q1199 598 1217 596 L1405 594 Q1424 593 1427 607 L1443 678 L1536 690 V849 L1300 858 V911 L1281 912 L1178 862 Z M1193 837 L1210 837 L1281 855 L1281 901 L1194 858 Z M1193 703 L1199 706 L1205 806 L1204 827 L1193 827 Z');
const tableEdge = 'M353 969 C356 929 510 897 665 884 C854 867 1160 891 1222 937 Q1232 945 1231 953';
const table = new Path2D(tableEdge + ' Q1233 992 1187 1024 H366 Q352 1003 353 969 Z');
const tableTop = new Path2D(tableEdge + ' C1229 987 1100 1010 966 1024 H531 Q350 1006 353 969 Z');
const benchFace = new Path2D('M316 684 Q317 678 344 662 L1129 660 L1161 675 L1163 806 L316 806 Z');
const lockerTrim = new Path2D('M48 110 L70 110 L70 830 L47 831 Z M292 112 L316 113 L315 831 L293 831 Z M70 519 H293 V530 H70 Z M70 650 H293 V662 H70 Z');
const shellAndCage = new Path2D('M117 465 Q120 420 150 405 Q174 391 200 399 Q228 404 240 427 L252 431 L250 444 L240 446 Q263 487 248 515 H194 L163 511 L132 518 Q118 501 117 465 Z M207 447 L237 444 Q248 462 246 473 L202 481 Z M204 487 L248 480 Q253 498 244 509 L209 508 Z');
const shelfLips = new Path2D('M72 301 H292 V318 H72 Z M71 515 H293 V527 H71 Z M72 648 H293 V660 H72 Z M71 795 H293 V811 H71 Z');
const credenza = new Path2D('M1138 564 H1536 V823 H1164 V679 L1138 666 Z M1199 535 Q1198 527 1205 530 H1314 Q1328 531 1317 548 Q1309 559 1294 563 H1223 Q1203 561 1199 545 Z M1422 540 H1519 V564 H1422 Z');
const books = new Path2D('M451 945 L451 935 L461 931 L462 917 L522 882 L716 892 L716 910 L725 913 L724 939 L673 985 L452 974 Z');
const bowl = new Path2D('M758 930 C756 906 855 906 854 931 L850 950 C844 969 770 969 762 949 Z');
const seatTop = new Path2D('M316 683 Q325 669 346 661 H1123 Q1144 665 1161 679 Q1166 687 1155 687 H324 Z');

// Bake the TV's falloff in photo coordinates. The wall receives a broad wash;
// the horizontal surfaces and the TV-facing edge of the chair catch narrower reflections.
function tvReceivers() {
  const mask = canvasAt(W / 8, H / 8), ink = mask.getContext('2d');
  ink.scale(1 / 8, 1 / 8);
  function pool(shape, x, y, rx, ry, strength) {
    ink.save();
    ink.clip(shape, 'evenodd');
    ink.translate(x, y);
    ink.scale(rx, ry);
    const gradient = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, 'white');
    gradient.addColorStop(1, 'transparent');
    ink.fillStyle = gradient;
    ink.globalAlpha = strength;
    ink.fillRect(-1, -1, 2, 2);
    ink.restore();
  }
  const wall = new Path2D('M316 108 H1536 V562 H1138 V660 H316 Z M1202 234 H1536 V500 H1202 Z');
  pool(wall, 1360, 380, 720, 335, .56);
  pool(credenza, 1420, 561, 343, 112, .51);
  pool(benchFace, 1170, 667, 560, 112, .21);
  pool(seatTop, 1130, 677, 520, 39, .46);
  pool(chair, 1370, 594, 243, 123, .41);
  pool(tableTop, 1130, 924, 390, 42, .38);
  return curveBitmap(mask);
}

// Parallel bands of daylight enter from high camera-left. The penumbra widens with distance.
// Three groups of shafts drift past one another as the light outdoors changes.
const shafts = [
  [{ x:380, width:28, spread:.053, strength:.85 }],
  [{ x:155, width:34, spread:.056, strength:.73 }],
  [{ x:-180, width:54, spread:.085, strength:.88 }, { x:940, width:58, spread:.085, strength:.76 }],
];

function makeSunlight() {
  const rays = canvasAt(W / 4, H / 4);
  rays.className = 'clubhouse-rays';
  const ink = rays.getContext('2d'), { width, height } = rays;
  const mask = canvasAt(width, height), wash = canvasAt(width, height);
  const matte = mask.getContext('2d', {willReadFrequently:true}), surface = wash.getContext('2d');
  if (!ink || !matte || !surface) return null;
  matte.scale(.25, .25);
  // The rear shafts cast a short shadow past each obstruction. Its dark pixels add opacity
  // to the shadow mask without giving the dust an imaginary obstacle outside the silhouette.
  matte.shadowColor = '#0009';
  matte.shadowBlur = 2;
  matte.shadowOffsetX = 1.5;
  matte.shadowOffsetY = 2;
  matte.fillStyle = '#555';
  matte.fill(benchFace);
  matte.fill(lockerTrim);
  matte.fill(shelfLips);
  matte.fill(shellAndCage, 'evenodd');
  matte.fill(credenza);
  matte.fillRect(1201, 234, 335, 267);
  matte.fillStyle = '#aaa';
  matte.fill(chair, 'evenodd');
  matte.fillStyle = '#ddd';
  matte.fill(table);
  matte.fill(books);
  matte.fill(bowl);
  const silhouette = matte.getImageData(0, 0, width, height).data;
  const depth = new Uint8Array(width * height);
  for (let i = 0; i < depth.length; i++) depth[i] = silhouette[i * 4] * silhouette[i * 4 + 3] / 255;
  const backCut = curveBitmap(mask);
  // The closest shaft is in front of the bench and locker bay, behind the chair and table.
  const near = canvasAt(width, height), nearInk = near.getContext('2d');
  nearInk.scale(.25, .25);
  nearInk.fillStyle = '#0006';
  nearInk.fill(benchFace);
  nearInk.fill(lockerTrim);
  nearInk.fill(shellAndCage, 'evenodd');
  nearInk.fillStyle = '#000';
  nearInk.fillRect(1201, 234, 335, 267);
  nearInk.fill(chair, 'evenodd');
  nearInk.fill(table);
  nearInk.fill(books);
  nearInk.fill(bowl);
  const frontCut = curveBitmap(near);

  // Light falling on a horizontal surface follows its outline even while light in the air moves.
  const planes = canvasAt(width, height), planeInk = planes.getContext('2d');
  planeInk.scale(.25, .25);
  planeInk.fillStyle = '#fff7';
  planeInk.fill(seatTop);
  planeInk.fillStyle = '#fff4';
  planeInk.fill(tableTop);
  planeInk.fill(shelfLips);
  planeInk.fillRect(1138, 563, 398, 7);
  planeInk.globalCompositeOperation = 'destination-out';
  planeInk.fillStyle = '#fff';
  planeInk.fill(books);
  planeInk.fill(bowl);
  planeInk.fill(chair, 'evenodd');
  planeInk.fill(shellAndCage, 'evenodd');
  planeInk.globalCompositeOperation = 'source-over';
  planeInk.fillStyle = '#fff8';
  planeInk.fill(new Path2D('M463 917 L525 882 L713 891 L666 933 Z'));
  const receivers = curveBitmap(planes);
  const spill = canvasAt(width, height), spillInk = spill.getContext('2d');

  // Rasterize each band once, visiting only pixels inside it. The room-sized textures
  // are quarter resolution. During playback only their brightness and projection change.
  const layers = shafts.map(group => {
    const map = canvasAt(width, height), paint = map.getContext('2d');
    const pixels = paint.createImageData(width, height), light = new Uint8ClampedArray(depth.length);
    for (let row = 0; row < height; row++) {
      const y = row * 4 + 2, distance = Math.max(0, y - 85);
      const fade = clamp(distance / 85) * (1 - .60 * y / H);
      if (!fade) continue;
      for (const shaft of group) {
        const center = shaft.x + y * .77, radius = shaft.width + distance * shaft.spread;
        const start = Math.max(0, Math.ceil((center - radius - 2) / 4));
        const end = Math.min(width - 1, Math.floor((center + radius - 2) / 4));
        for (let col = start; col <= end; col++) {
          const across = (4 * col + 2 - center) / radius, edge = 1 - across * across;
          const i = row * width + col;
          light[i] += 255 * shaft.strength * fade * edge * edge * (.86 + .14 * Math.cos(across * 12));
          pixels.data[4 * i] = 255;
          pixels.data[4 * i + 1] = 231;
          pixels.data[4 * i + 2] = 188;
          pixels.data[4 * i + 3] = light[i] * .42;
        }
      }
    }
    paint.putImageData(pixels, 0, 0);
    const projected = curveBitmap(map);
    surface.drawImage(projected, 0, 0);
    return {map:projected, light, lean:0, shift:0, stretch:1, gain:1};
  });
  spillInk.drawImage(receivers, 0, 0);
  spillInk.globalCompositeOperation = 'source-in';
  spillInk.drawImage(wash, 0, 0);
  const distances = [.19, .64, 1.45];
  let previousBend, previousTilt, previousTime, previousEntry;
  function aim(bend, tilt, time, entry) {
    if (bend === previousBend && tilt === previousTilt && time === previousTime && entry === previousEntry) return;
    previousBend = bend;
    previousTilt = tilt;
    previousTime = time;
    previousEntry = entry;
    ink.clearRect(0, 0, width, height);
    ink.save();
    ink.globalAlpha = .32;
    ink.drawImage(wash, 0, 0);
    layers.forEach((layer, i) => {
      const drift = Math.sin(time * (.34 + i * .062) + i * 2.1);
      const shimmer = Math.sin(time * (.79 - i * .09) + i * 1.4);
      const distance = distances[i];
      layer.lean = distance * bend + .043 * drift;
      layer.shift = distance * bend * height;
      layer.stretch = 1 + tilt * distance;
      const opening = clamp((entry - .16 * i) / .95);
      layer.gain = (.74 + .22 * drift + .14 * shimmer) * opening * opening * (3 - 2 * opening);
      if (i === layers.length - 1) {
        ink.resetTransform();
        ink.globalCompositeOperation = 'destination-out';
        ink.globalAlpha = .97;
        ink.drawImage(backCut, 0, 0);
        ink.globalCompositeOperation = 'source-over';
      }
      ink.setTransform(1, 0, layer.lean, layer.stretch, layer.shift, 0);
      ink.globalAlpha = Math.min(1, layer.gain);
      ink.drawImage(layer.map, 0, 0);
    });
    ink.restore();
    ink.save();
    ink.globalCompositeOperation = 'destination-out';
    ink.globalAlpha = .96;
    ink.drawImage(frontCut, 0, 0);
    ink.restore();
    ink.save();
    ink.globalAlpha = .30 + .60 * layers[2].gain;
    ink.drawImage(spill, 0, 0);
    ink.restore();
  }
  function lightAt(at, x, y, z) {
    let level = 0;
    for (const layer of layers) {
      const py = y / layer.stretch;
      const sx = x - layer.shift * 4 - py * layer.lean, col = Math.floor(sx / 4);
      const row = Math.floor(sourceY(sx / W, py / H) * height);
      const air = col >= 0 && col < width && row >= 0 && row < height ? layer.light[row * width + col] : 0;
      level += layer.light[at] * (1 - z) + air * z * layer.gain;
    }
    return Math.min(1, level / 255);
  }
  return {rays, depth, aim, lightAt};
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

export function lightClubhouse(pan, clock, still, clip) {
  const field = makeSunlight();
  if (!field) return;
  const dust = document.createElement('canvas');
  dust.className = 'clubhouse-dust';
  const ctx = dust.getContext('2d');
  if (!ctx) return;
  const { rays, depth } = field;
  rays.setAttribute('aria-hidden', 'true');
  dust.setAttribute('aria-hidden', 'true');
  const gift = pan.querySelector('.locker-gift');
  const tv = clubhouseTV(gift, still, clip, tvReceivers());
  gift.before(rays, dust);
  const slide = pan.closest('.slide'), frame = slide.closest('.frame');
  const perf = window.storyPerf;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = dustSprite(false), soft = dustSprite(true);
  const motes = Array.from({length:540}, () => {
    const z = Math.random();
    return { x:Math.random() * W, y:Math.random() * H, z, phase:Math.random() * 2 * Math.PI,
      radius:(.9 + .75 * Math.random() + z ** 4 * 6.7), speed:1.1 + z * 4.1 + Math.random() * 1.4 };
  });

  let width = 0, height = 0, scale = 1, left = 0, top = 0, ratio = 0;
  let bend = 0, tilt = 0;
  let time = 0, enteredAt = 0, active = false, visible = false, reduce = reduced.matches;
  let running = false, last = null;
  function draw(now = clock.now()) {
    if (!width || !height) return;
    if (last !== null && running) time += Math.max(0, Math.min(.1, (now - last) / 1000));
    last = now;
    field.aim(bend, tilt, reduce ? 0 : time, reduce ? 1.5 : Math.min(1.5, time - enteredAt));
    tv.draw(time, !reduce);
    const cameraX = (width / 2 - left) / scale, cameraY = (height / 2 - top) / scale;
    ctx.clearRect(0, 0, width, height);
    const count = perf.count(motes.length, .70, .46);
    for (let i = 0; i < count; i++) {
      const m = motes[i];
      const travel = reduce ? 0 : .65 * m.z * m.z;
      const sway = Math.sin(time * .21 + m.phase) * m.speed;
      const x = wrap(m.x + (W / 2 - cameraX) * travel + time * m.speed * .58 + sway * 2 + 12, W + 24) - 12;
      const sx = left + scale * x, r = m.radius * scale;
      if (x < 0 || x >= W || sx < -r || sx > width + r) continue;
      const y = wrap(m.y + (H / 2 - cameraY) * travel - time * m.speed + Math.cos(time * .17 + m.phase) * m.speed + 12, H + 24) - 12;
      const py = H * projectedY(x / W, y / H);
      const sy = top + scale * py;
      if (y < 0 || y >= H || sy < -r || sy > height + r) continue;
      const at = Math.floor(y / 4) * rays.width + Math.floor(x / 4);
      if (m.z * 255 < depth[at]) continue;
      const near = m.z > .77;
      const twinkle = .76 + .24 * Math.sin(time * (.45 + m.z) + m.phase);
      ctx.globalAlpha = (.09 + field.lightAt(at, x, py, m.z) * .87) * twinkle * (near ? .81 : 1);
      ctx.drawImage(near ? soft : fine, sx - r, sy - r, r * 2, r * 2);
    }
  }

  // Dust follows the finger at gesture speed (the pan redraws it, setView below) and drifts at 30 frames a second at
  // rest, as the jersey's dust does: its fastest mote crosses about three pixels a second, a tenth of a pixel a frame.
  // The page is asked only for the frames it is drawn on (perf.js, loop): asking for every refresh and passing most
  // over still had the browser restyle everything moving on the page for each of them.
  const frames = perf.loop(30, { even:false });
  function tick() {
    draw();
    frames.next(tick);
  }
  function sync() {
    const showing = slide.classList.contains('active');
    const uncovered = showing && !document.hidden && !slide.hasAttribute('data-paused') &&
      !frame.matches('.paused,.is-locker-sheet,[data-member-card="open"]');
    if (showing === active && uncovered === visible && reduce === reduced.matches) return;
    frames.stop();
    last = null;
    if (showing && !active) enteredAt = time;
    active = showing;
    visible = uncovered;
    reduce = reduced.matches;
    running = visible && !reduce;
    tv.sync(active && !reduce, running);
    if (visible) {
      aim();
      draw();
      if (running) frames.next(tick);
    }
  }
  const observer = new MutationObserver(sync);
  observer.observe(slide, {attributeFilter:['class','data-paused']});
  observer.observe(frame, {attributeFilter:['class','data-member-card']});
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);

  function aim() {
    const shift = !reduce;
    bend = shift ? (W / 2 - (width / 2 - left) / scale) * .085 / H : 0;
    tilt = shift ? (H / 2 - (height / 2 - top) / scale) * .13 / H : 0;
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
    if (visible) draw();
  }
  const stopPerf = perf.onChange(() => { if (width) setView(left, top, width, height, scale * W); });
  setView.dispose = () => {
    clock.cancel(job);
    observer.disconnect();
    stopPerf();
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', sync);
    tv.dispose();
    for (const canvas of [rays, dust, fine, soft]) {
      canvas.width = canvas.height = 0;
      canvas.remove();
    }
  };
  sync();
  return setView;
}
