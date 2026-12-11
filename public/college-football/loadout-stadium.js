import { canvasAt, edgeKeep, inSlices, slicer, softEdge } from './loadout-art.js';

// Keep the same paper in flight as the Stadium card changes position or the
// post is resized. A zero-time exposure doubles as the reduced-motion still.
function sample(index, salt) {
  const n = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

const paper = Array.from({length:64}, (_, i) => ({
  x:sample(i, 1), start:sample(i, 2), period:6.5 + 6 * sample(i, 3),
  size:.007 + .016 * sample(i, 4), angle:Math.PI * 2 * sample(i, 5),
  tumble:1.1 + 2.3 * sample(i, 6), drift:.018 + .035 * sample(i, 7),
}));

function burstExposure(phase) {
  return Math.sin(Math.PI * Math.min(1, phase / .85) / 2) ** 2 *
    Math.exp(-Math.max(0, phase - .85) * 1.65);
}
const exposures = time => [burstExposure((time + .85) % 6.3), burstExposure((time + 4.6) % 7.8)];
// A moment between bursts, with the left one fading: about how bright the night looks on average.
const betweenBursts = 1.15;

function skyGlow(ink, x, y, radiusX, radiusY, color, exposure) {
  ink.save();
  ink.translate(x, y);
  ink.scale(radiusX, radiusY);
  const light = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, '#fff3cf');
  light.addColorStop(.28, color);
  light.addColorStop(1, 'transparent');
  ink.fillStyle = light;
  ink.globalAlpha = .48 * exposure;
  ink.fillRect(-1, -1, 2, 2);
  ink.restore();
}

function plate(width, height) {
  return canvasAt(width, height).getContext('2d', {willReadFrequently:true});
}

const clamp = value => Math.max(0, Math.min(1, value));

// A sheet's pixels, read back a band of rows at a time.
async function readSheet(sheet, width, height, pause) {
  const pixels = new Uint8ClampedArray(4 * width * height), band = Math.ceil(height / 4);
  for (let y = 0; y < height; y += band) {
    await pause();
    pixels.set(sheet.getImageData(0, y, width, Math.min(band, height - y)).data, 4 * width * y);
  }
  return pixels;
}

// The RGB map is registered to the uncropped photograph. Each channel says
// how much light reaches that spot from one source. Sample the photo once so
// short grass, pale seating and dark gaps return different amounts of light.
export async function prepareStadiumLighting(photoUrl, mapUrl, colors, loadArt, current) {
  if (!photoUrl) return null;
  const [photo, map] = await Promise.all([loadArt(photoUrl), loadArt(mapUrl)]);
  if (!photo) { map?.close?.(); return null; }
  try {
    const pause = slicer(current);
    await pause();
    const scale = Math.min(1, 960 / Math.max(photo.width, photo.height));
    const width = Math.max(1, Math.round(photo.width * scale));
    const height = Math.max(1, Math.round(photo.height * scale));
    const sample = plate(width, height);
    sample.drawImage(photo, 0, 0, width, height);
    const pixels = await readSheet(sample, width, height, pause);
    let coverage;
    if (map && Math.abs(map.width / map.height / (photo.width / photo.height) - 1) < .01) {
      await pause();
      sample.clearRect(0, 0, width, height);
      sample.drawImage(map, 0, 0, width, height);
      coverage = await readSheet(sample, width, height, pause);
      // The photo itself is drawn again (makePlates, drawStadiumAir); the map is not.
    }
    await pause();
    sample.fillStyle = colors.accent;
    sample.fillRect(0, 0, 1, 1);
    const accent = sample.getImageData(0, 0, 1, 1).data;
    const tints = [Array.from(accent.slice(0, 3), c => .65 * c + .35 * 255), [255, 212, 152], [202, 230, 255]];
    const passes = tints.map(() => plate(width, height));
    const layers = passes.map(ctx => ctx.createImageData(width, height));
    await pause();
    let upperLuma = 0;
    const upperPixels = Math.max(1, Math.floor(height / 4)) * width;
    for (let i = 0; i < upperPixels * 4; i += 4) {
      upperLuma += .21 * pixels[i] + .72 * pixels[i+1] + .07 * pixels[i+2];
    }
    const night = clamp((105 - upperLuma / upperPixels) / 75);
    // How strongly each channel of the photo returns light, for every value it can hold.
    const reflectance = Float32Array.from({length:256}, (_, value) => .24 + .87 * Math.sqrt(value / 255));
    const weights = [0, 0, 0];
    const [first, second, third] = layers.map(layer => layer.data);
    await pause();
    await inSlices(height, y => {
      const depth = y / height;
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (coverage) {
          const alpha = coverage[i+3] / 65025;
          for (let s = 0; s < 3; s++) weights[s] = coverage[i+s] * alpha;
        } else {
          // For older packets, limit bounce to identifiable turf; daylight and
          // existing shadows reduce its strength. Leave people and stands alone.
          const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
          const turf = clamp((g - .95*r - 2) / 18) * clamp((g - b - 3) / 27) *
            clamp((depth - .43) / .14) * clamp((g - 9) / 36) * (.41 + .59*night);
          const haze = night * .28 * clamp((.48 - depth) / .2) * clamp((70 - Math.max(r,g,b)) / 55);
          const u = x / width;
          weights[0] = (turf + haze) * (1 - u*u);
          weights[1] = (turf + haze) * (1 - (1-u)**2);
          weights[2] = 0;
        }
        for (let c = 0; c < 3; c++) {
          const light = reflectance[pixels[i+c]];
          first[i+c] = weights[0] * light * tints[0][c];
          second[i+c] = weights[1] * light * tints[1][c];
          third[i+c] = weights[2] * light * tints[2][c];
        }
        first[i+3] = second[i+3] = third[i+3] = 255;
      }
    }, pause);
    // Each light is written back a band of rows at a time.
    const band = Math.ceil(height / 4);
    for (const [s, ctx] of passes.entries()) {
      if (s === 2 && !coverage) continue;
      for (let y = 0; y < height; y += band) {
        await pause();
        ctx.putImageData(layers[s], 0, 0, 0, y, width, Math.min(band, height - y));
      }
    }
    sample.canvas.width = sample.canvas.height = 0;
    if (!coverage) passes[2].canvas.width = passes[2].canvas.height = 0;
    return {photo, left:passes[0].canvas, right:passes[1].canvas, lamp:coverage ? passes[2].canvas : null};
  } catch (error) {
    photo.close?.();
    throw error;
  } finally {
    map?.close?.();
  }
}

function cover(ink, image, width, height, aspect) {
  const w = Math.max(width, height * aspect), h = w / aspect;
  ink.drawImage(image, (width-w)/2, (height-h)/2, w, h);
}

// The flying paper, over whatever the stadium shows. keep fades it into the soft edges of the picker's frame,
// where the blurred venue would have smeared it away.
function drawPaper(ink, width, height, time, colors, keep) {
  const palette = [colors.red, '#f0cf92', colors.paper, colors.accent, '#c7cfdb'];
  const count = Math.min(paper.length, Math.ceil(31 * height / width));
  for (let i = 0; i < count; i++) {
    const p = paper[i];
    const fall = (p.start + time / p.period) % 1;
    const spin = p.angle + time * p.tumble;
    const x = (p.x + p.drift * Math.sin(spin * .57) + fall * .09 + 1) % 1;
    const y = fall * 1.08 - .04;
    const alpha = (.48 + 16 * p.size) * (keep ? keep(x, y) : 1);
    if (alpha < .01) continue;
    const size = p.size * width;
    const face = Math.cos(spin);
    ink.save();
    ink.translate(x * width, y * height);
    ink.rotate(p.angle + .65 * Math.sin(spin * .8) + fall * 1.4);
    ink.scale(size, size * (.12 + .43 * Math.abs(face)));
    ink.globalAlpha = alpha;
    ink.fillStyle = palette[i % palette.length];
    ink.fillRect(-.5, -.5, 1, 1);
    ink.fillStyle = face > 0 ? '#ffffff65' : '#18152550';
    ink.fillRect(-.5, -.5, 1, .34);
    ink.restore();
  }
}

// The whole picture at one moment, for the saved post (gameday-result.js), which softens its edges afterward.
export function drawStadiumAir(ink, width, height, time, colors, lighting) {
  ink.save();
  const [left, right] = exposures(time);
  if (lighting) {
    const aspect = lighting.photo.width / lighting.photo.height;
    cover(ink, lighting.photo, width, height, aspect);
    ink.save();
    ink.globalCompositeOperation = 'screen';
    for (const [pass, strength] of [[lighting.lamp, .70], [lighting.left, left], [lighting.right, right]]) {
      if (!pass || strength < .008) continue;
      ink.globalAlpha = strength;
      cover(ink, pass, width, height, aspect);
    }
    ink.restore();
  } else {
    skyGlow(ink, -.13 * width, .28 * height, .95 * width, .40 * height, colors.accent, left);
    skyGlow(ink, 1.12 * width, .24 * height, .88 * width, .35 * height, '#ffd39a', right);
  }
  drawPaper(ink, width, height, time, colors);
  ink.restore();
}

// Soften a plate's edges in place, as the picker's frame does: the plate is the frame, cssWidth × cssHeight. draw
// paints a small copy of the plate from the pictures it was made from, so nothing need be read back from it.
async function soften(canvas, cssWidth, cssHeight, draw, pause) {
  const edge = await softEdge(draw, cssWidth, cssHeight, {}, pause);
  await pause();
  const ink = canvas.getContext('2d');
  ink.save();
  ink.imageSmoothingQuality = 'high';
  ink.globalAlpha = 1;
  ink.globalCompositeOperation = 'destination-out';
  ink.drawImage(edge, 0, 0, canvas.width, canvas.height);
  ink.globalCompositeOperation = 'lighter';
  ink.drawImage(edge, 0, 0, canvas.width, canvas.height);
  ink.restore();
}

// What a sheet of a given size draws from, made once for that size: the photo already lit by the steady lamps, and
// each burst's light cut to the same crop, all with the frame's soft edges. A frame then is one copy, the bursts
// screened over it, and the paper.
async function makePlates(lighting, width, height, cssWidth, cssHeight) {
  const aspect = lighting.photo.width / lighting.photo.height;
  function paintLamp(ink, width, height) {
    if (!lighting.lamp) return;
    ink.globalCompositeOperation = 'screen';
    ink.globalAlpha = .7;
    cover(ink, lighting.lamp, width, height, aspect);
  }
  function paintBase(ink, width, height) {
    cover(ink, lighting.photo, width, height, aspect);
    paintLamp(ink, width, height);
  }
  const pause = slicer();
  await pause();
  const base = canvasAt(width, height), ink = base.getContext('2d');
  ink.imageSmoothingQuality = 'high';
  cover(ink, lighting.photo, width, height, aspect);
  await pause();
  paintLamp(ink, width, height);
  await soften(base, cssWidth, cssHeight, paintBase, pause);
  // A burst keeps its own resolution, cropped to what the sheet shows.
  const { width:passWidth, height:passHeight } = lighting.left;
  const fit = Math.max(width / passWidth, height / passHeight);
  const cropWidth = Math.max(1, Math.round(width / fit)), cropHeight = Math.max(1, Math.round(height / fit));
  const bursts = [];
  for (const pass of [lighting.left, lighting.right]) {
    await pause();
    const crop = canvasAt(cropWidth, cropHeight);
    const place = (ink, scale) => ink.drawImage(pass, (cropWidth - passWidth) / 2 * scale, (cropHeight - passHeight) / 2 * scale,
      passWidth * scale, passHeight * scale);
    place(crop.getContext('2d'), 1);
    await soften(crop, cssWidth, cssHeight, (ink, w) => place(ink, w / cropWidth), pause);
    bursts.push(crop);
  }
  return { base, left:bursts[0], right:bursts[1], cssWidth, cssHeight };
}

// The same plates at another size: their picture copied once. The bursts are drawn to size on every frame anyway.
function resized(made, width, height) {
  const base = canvasAt(width, height), ink = base.getContext('2d');
  ink.imageSmoothingQuality = 'high';
  ink.drawImage(made.base, 0, 0, width, height);
  return { ...made, base };
}

// The stadium's lights and paper over each view of the Stadium card. drawing(view) says how to draw a view right
// now: false leaves it as it is, 'still' paints it at the start of the night, 0 paints it once if it never was and
// then holds it, and a frame rate keeps it moving.
export function releaseStadiumLighting(lighting) {
  if (!lighting) return;
  lighting.photo.close?.();
  for (const plate of [lighting.left, lighting.right, lighting.lamp]) if (plate) plate.width = plate.height = 0;
}

export function setupStadiumAir(slide, colors, lighting, drawing = () => 'still') {
  const sheets = new Map();   // canvas → its size and plates
  const pendingPlates = new Set();
  const plates = new Map();   // size → plates, or the promise of them
  let request = 0, clock = 0, last = 0, disposed = false;
  // A copy at another size (resized) shares its bursts with the plates it was copied from, and a sheet may still draw
  // from plates no longer kept (its stand-in, paint): a plate is let go once nothing kept or drawn uses it.
  const releasePlates = group => {
    if (!group || group instanceof Promise) return;
    const used = new Set();
    for (const other of [...plates.values(), ...[...sheets.values()].map(sheet => sheet.plates)]) {
      if (other && !(other instanceof Promise)) used.add(other.base).add(other.left).add(other.right);
    }
    for (const plate of [group.base, group.left, group.right]) if (plate && !used.has(plate)) plate.width = plate.height = 0;
  };
  function platesFor(canvas, sheet) {
    const key = canvas.width + 'x' + canvas.height;
    if (!plates.has(key)) {
      // A lower level draws the same frame with fewer pixels. The plates it had, copied smaller, are the ones it would
      // make again (a third of a level apart on average), for one copy instead of the making, and its lights stay on.
      // A sheet that was hidden through the drop (its card at another venue) has none of its own: it takes those made
      // for a sheet of its size before.
      const had = [sheet.plates, ...plates.values()].find(made => made && !(made instanceof Promise) &&
        made.cssWidth === sheet.cssWidth && made.cssHeight === sheet.cssHeight && made.base.width >= canvas.width &&
        made.base.height >= canvas.height);
      // The views come in two sizes: the full-screen cards and the post.
      const keepAtMost = count => {
        while (plates.size > count) {
          const oldestKey = plates.keys().next().value;
          const oldest = plates.get(oldestKey);
          plates.delete(oldestKey);
          releasePlates(oldest);
        }
      };
      if (had) {
        // Copied and kept before anything is let go: the copy shares the bursts of the plates it was copied from.
        const copy = resized(had, canvas.width, canvas.height);
        // A level never rises, so the larger plates are done with: their picture is let go.
        for (const [size, made] of plates) if (made === had) plates.delete(size);
        plates.set(key, copy);
        keepAtMost(2);
        releasePlates(had);
      } else {
        keepAtMost(1);
        const made = makePlates(lighting, canvas.width, canvas.height, sheet.cssWidth, sheet.cssHeight).then(made => {
          if (disposed || plates.get(key) !== pending) {
            releasePlates(made);
            return null;
          }
          plates.set(key, made);
          sync();
          return made;
        }, () => { if (plates.get(key) === pending) plates.delete(key); });
        const pending = made;
        pendingPlates.add(pending);
        pending.then(() => pendingPlates.delete(pending));
        plates.set(key, pending);
      }
    }
    const ready = plates.get(key);
    return ready instanceof Promise ? null : ready;
  }
  const keepAt = (x, y) => edgeKeep(x) * edgeKeep(y);
  function paint(canvas, sheet, time) {
    const ink = canvas.getContext('2d', {alpha:!lighting});
    let exact = true;
    if (lighting) {
      // A sheet sized for a new window draws from the plates it had, copied to its size (stretched if the window
      // changed shape), until plates of its own are ready: its lights stay on, at the cost of an ordinary frame.
      const own = platesFor(canvas, sheet);
      let ready = own ?? sheet.plates;
      if (!ready) return false;
      exact = Boolean(own);
      if (ready.base.width !== canvas.width || ready.base.height !== canvas.height) {
        ready = resized(ready, canvas.width, canvas.height);
      }
      if (sheet.plates !== ready) {
        const previous = sheet.plates;
        sheet.plates = ready;
        releasePlates(previous);
      }
      const [left, right] = exposures(time);
      ink.globalCompositeOperation = 'copy';
      ink.globalAlpha = 1;
      ink.drawImage(ready.base, 0, 0);
      ink.globalCompositeOperation = 'screen';
      for (const [pass, strength] of [[ready.left, left], [ready.right, right]]) {
        if (strength < .008) continue;
        ink.globalAlpha = strength;
        ink.drawImage(pass, 0, 0, canvas.width, canvas.height);
      }
      ink.globalCompositeOperation = 'source-over';
      ink.globalAlpha = 1;
    } else {
      ink.clearRect(0, 0, canvas.width, canvas.height);
      const [left, right] = exposures(time);
      skyGlow(ink, -.13 * canvas.width, .28 * canvas.height, .95 * canvas.width, .40 * canvas.height, colors.accent, left);
      skyGlow(ink, 1.12 * canvas.width, .24 * canvas.height, .88 * canvas.width, .35 * canvas.height, '#ffd39a', right);
    }
    drawPaper(ink, canvas.width, canvas.height, time, colors, keepAt);
    // A stand-in is painted again once the sheet's own plates are ready (sync).
    if (exact) sheet.painted = time;
    canvas.classList.add('is-painted');
    return true;
  }
  // The page is asked only for the frames a view is drawn on, at the views' rate (perf.js, loop): asking for every
  // refresh to draw on every second or fourth still had the browser restyle everything moving on the page for each.
  let rate = 30;
  const frames = window.storyPerf?.loop(() => rate, { even:false });
  const ask = () => { request = 1; if (frames) frames.next(tick); else request = requestAnimationFrame(tick); };
  const cancel = () => { if (frames) frames.stop(); else cancelAnimationFrame(request); request = 0; };
  function tick(now) {
    request = 0;
    const elapsed = Math.min(now - last, 100) / 1000;
    let moving = false, fastest = 0;
    for (const [canvas, sheet] of sheets) {
      const mode = drawing(canvas.parentElement);
      if (!(mode > 0)) continue;
      moving = true;
      fastest = Math.max(fastest, mode);
      if (now - (sheet.drawnAt ?? -Infinity) < 1000 / mode - 2.5) continue;
      sheet.drawnAt = now;
      paint(canvas, sheet, clock + elapsed);
    }
    if (moving) {
      rate = fastest;
      clock += elapsed;
      last = now;
      ask();
    }
  }
  // Called whenever what the views show may have changed (gameday-loadout.js), and when plates are ready.
  function sync() {
    let moving = false;
    for (const [canvas, sheet] of sheets) {
      const mode = drawing(canvas.parentElement);
      if (mode === 'still' && sheet.painted !== 0) paint(canvas, sheet, 0);
      else if (mode !== false && sheet.painted === undefined) {
        // A view held before the night ever moved would otherwise keep the opening flash for good.
        if (mode === 0 && !clock) clock = betweenBursts;
        paint(canvas, sheet, clock);
      }
      if (mode > 0) moving = true;
    }
    if (moving && !request) {
      last = performance.now();
      ask();
    } else if (!moving && request) {
      cancel();
    }
  }
  const resize = new ResizeObserver(entries => {
    if (disposed) return;
    for (const {target, contentRect} of entries) {
      const {width, height} = contentRect;
      if (!width || !height) {
        sheets.delete(target);
        continue;
      }
      const ratio = window.storyPerf?.ratio(2) ?? Math.min(devicePixelRatio, 2);
      const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
      // A canvas sized again is cleared: it shows again once painted, which sync (below) does at once for a view that
      // is drawn.
      if (target.width !== pixelWidth || target.height !== pixelHeight) {
        target.width = pixelWidth;
        target.height = pixelHeight;
        target.classList.remove('is-painted');
        if (sheets.has(target)) delete sheets.get(target).painted;
      }
      if (sheets.get(target)?.cssWidth === width && sheets.get(target).cssHeight === height) continue;
      sheets.set(target, {cssWidth:width, cssHeight:height, plates:sheets.get(target)?.plates});
    }
    sync();
  });
  const views = slide.querySelectorAll('.is-stadium > .loadout-location-view,.loadout-post-view');
  for (const view of views) {
    const canvas = document.createElement('canvas');
    // A sheet over the lit photo covers its view edge to edge: a card hides what it covers (gameday-loadout.css).
    canvas.className = lighting ? 'loadout-stadium-air is-opaque' : 'loadout-stadium-air';
    canvas.setAttribute('aria-hidden', 'true');
    view.append(canvas);
    resize.observe(canvas);
  }
  // A lower level draws a smaller sheet: size them again.
  const stopPerf = window.storyPerf?.onChange(() => {
    for (const canvas of slide.querySelectorAll('.loadout-stadium-air')) {
      resize.unobserve(canvas);
      resize.observe(canvas);
    }
  });
  function dispose() {
    disposed = true;
    cancel();
    resize.disconnect();
    stopPerf?.();
    for (const view of views) {
      const canvas = view.querySelector('.loadout-stadium-air');
      if (!canvas) continue;
      canvas.width = canvas.height = 0;
      canvas.remove();
    }
    const groups = [...plates.values(), ...[...sheets.values()].map(sheet => sheet.plates)];
    sheets.clear();
    const encodes = [...pendingPlates];
    plates.clear();
    for (const group of new Set(groups)) releasePlates(group);
    // In-progress plate assembly reads the lighting until it returns.
    Promise.allSettled(encodes).then(() => releaseStadiumLighting(lighting));
  }
  return { sync, dispose };
}
