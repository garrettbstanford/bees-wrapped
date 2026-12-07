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
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

const clamp = value => Math.max(0, Math.min(1, value));

// The RGB map is registered to the uncropped photograph. Each channel says
// how much light reaches that spot from one source. Sample the photo once so
// short grass, pale seating and dark gaps return different amounts of light.
export async function prepareStadiumLighting(photoUrl, mapUrl, colors, loadArt) {
  if (!photoUrl) return null;
  const [photo, map] = await Promise.all([loadArt(photoUrl), loadArt(mapUrl)]);
  if (!photo) return null;
  const scale = Math.min(1, 960 / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const sample = plate(width, height);
  sample.drawImage(photo, 0, 0, width, height);
  const pixels = sample.getImageData(0, 0, width, height).data;
  let coverage;
  if (map && Math.abs(map.width / map.height / (photo.width / photo.height) - 1) < .01) {
    sample.clearRect(0, 0, width, height);
    sample.drawImage(map, 0, 0, width, height);
    coverage = sample.getImageData(0, 0, width, height).data;
  }
  sample.fillStyle = colors.accent;
  sample.fillRect(0, 0, 1, 1);
  const accent = sample.getImageData(0, 0, 1, 1).data;
  const tints = [Array.from(accent.slice(0, 3), c => .65 * c + .35 * 255), [255, 212, 152], [202, 230, 255]];
  const passes = tints.map(() => plate(width, height));
  const layers = passes.map(ctx => ctx.createImageData(width, height));
  let upperLuma = 0;
  const upperPixels = Math.max(1, Math.floor(height / 4)) * width;
  for (let i = 0; i < upperPixels * 4; i += 4) {
    upperLuma += .21 * pixels[i] + .72 * pixels[i+1] + .07 * pixels[i+2];
  }
  const night = clamp((105 - upperLuma / upperPixels) / 75);
  const weights = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const depth = y / height;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (coverage) {
        for (let s = 0; s < 3; s++) weights[s] = coverage[i+s] / 255 * (coverage[i+3] / 255);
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
        const reflectance = .24 + .87 * Math.sqrt(pixels[i+c] / 255);
        for (let s = 0; s < 3; s++) layers[s].data[i+c] = weights[s] * reflectance * tints[s][c];
      }
      for (const layer of layers) layer.data[i+3] = 255;
    }
  }
  passes.forEach((ctx, s) => ctx.putImageData(layers[s], 0, 0));
  return {photo, left:passes[0].canvas, right:passes[1].canvas, lamp:coverage ? passes[2].canvas : null};
}

function cover(ink, image, width, height, aspect) {
  const w = Math.max(width, height * aspect), h = w / aspect;
  ink.drawImage(image, (width-w)/2, (height-h)/2, w, h);
}

export function drawStadiumAir(ink, width, height, time, colors, lighting) {
  ink.save();
  const left = burstExposure((time + .85) % 6.3);
  const right = burstExposure((time + 4.6) % 7.8);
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

  const palette = [colors.red, '#f0cf92', colors.paper, colors.accent, '#c7cfdb'];
  const count = Math.min(paper.length, Math.ceil(31 * height / width));
  for (let i = 0; i < count; i++) {
    const p = paper[i];
    const fall = (p.start + time / p.period) % 1;
    const spin = p.angle + time * p.tumble;
    const x = (p.x + p.drift * Math.sin(spin * .57) + fall * .09 + 1) % 1;
    const size = p.size * width;
    const face = Math.cos(spin);
    ink.save();
    ink.translate(x * width, (fall * 1.08 - .04) * height);
    ink.rotate(p.angle + .65 * Math.sin(spin * .8) + fall * 1.4);
    ink.scale(size, size * (.12 + .43 * Math.abs(face)));
    ink.globalAlpha = .48 + 16 * p.size;
    ink.fillStyle = palette[i % palette.length];
    ink.fillRect(-.5, -.5, 1, 1);
    ink.fillStyle = face > 0 ? '#ffffff65' : '#18152550';
    ink.fillRect(-.5, -.5, 1, .34);
    ink.restore();
  }
  ink.restore();
}

export function setupStadiumAir(slide, colors, lighting) {
  const sheets = new Set();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let lastFrame = -1;
  function paint(canvas, time) {
    const ink = canvas.getContext('2d');
    ink.clearRect(0, 0, canvas.width, canvas.height);
    drawStadiumAir(ink, canvas.width, canvas.height, time, colors, lighting);
  }
  const resize = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) {
      const {width, height} = contentRect;
      if (!width || !height) {
        sheets.delete(target);
        continue;
      }
      const dpr = Math.min(devicePixelRatio, 2);
      target.width = Math.round(width * dpr);
      target.height = Math.round(height * dpr);
      sheets.add(target);
      paint(target, reduce.matches ? 0 : Math.max(0, lastFrame));
    }
  });
  for (const view of slide.querySelectorAll('.loadout-location-view,.loadout-post-view')) {
    const canvas = document.createElement('canvas');
    canvas.className = 'loadout-stadium-air';
    canvas.setAttribute('aria-hidden', 'true');
    view.append(canvas);
    resize.observe(canvas);
  }
  window.storyTheme.animateScene(slide, time => {
    if (time >= lastFrame && time - lastFrame < 1 / 30) return;
    lastFrame = time;
    for (const canvas of sheets) paint(canvas, time);
  });
  reduce.addEventListener('change', () => {
    if (reduce.matches) for (const canvas of sheets) paint(canvas, 0);
  });
}
