import { canvasAt, firstImage, fitMark, slicer } from './loadout-art.js';
import { prepareLotLights } from './tailgate-lights.js';

const canopyTop = 368;

function sampleChannel(data, p, stride, fx, fy) {
  const upper = data[p] + fx * (data[p + 4] - data[p]);
  const lower = data[p + stride] + fx * (data[p + stride + 4] - data[p + stride]);
  return upper + fy * (lower - upper);
}

async function printCanopy(ink, mask, primary, name, emblem, lettering, pause) {
  const {width, height} = mask, top = canopyTop;
  await pause();
  const sample = canvasAt(width, height).getContext('2d', {willReadFrequently:true});
  sample.drawImage(mask, 0, 0);
  const coverage = sample.getImageData(0, 0, width, height).data;

  // The roof recedes and slopes away from the valance. The lettering runs
  // along the valance seam, which falls slightly to the right in the photo.
  // Drawn and read on the CPU, as every canvas here that is read back.
  await pause();
  const plate = canvasAt(2 * width, 2 * height).getContext('2d', {willReadFrequently:true});
  plate.scale(2, 2);
  plate.fillStyle = 'rgb(' + primary.join(' ') + ')';
  plate.fillRect(0, 0, width, height);
  plate.imageSmoothingQuality = 'high';
  if (emblem) {
    plate.save();
    plate.translate(341, 455 - top);
    plate.transform(1, .095, .38, .76, 0, 0);
    fitMark(plate, emblem, 0, 0, 153, 100);
    plate.restore();
  }
  plate.save();
  plate.translate(448, 556 - top);
  plate.transform(1, .054, .025, 1, 0, 0);
  plate.fillStyle = lettering;
  plate.font = '900 46px Barlow, sans-serif';
  plate.textAlign = 'center';
  plate.textBaseline = 'middle';
  const text = name.toUpperCase();
  const size = Math.min(46, 46 * 410 / Math.max(1, plate.measureText(text).width));
  plate.font = '900 ' + size + 'px Barlow, sans-serif';
  plate.fillText(text, 0, 0);
  plate.restore();

  await pause();
  sample.imageSmoothingQuality = 'high';
  sample.drawImage(plate.canvas, 0, 0, width, height);
  const print = sample.getImageData(0, 0, width, height).data;
  await pause();
  const cloth = ink.getImageData(0, top, width, height);
  // Compare each thread to the light on the surrounding panel. This small
  // displacement and the original luminance carry the print across the folds.
  const coarse = canvasAt(Math.ceil(width / 12), Math.ceil(height / 12));
  coarse.getContext('2d', {willReadFrequently:true}).drawImage(ink.canvas, 0, top, width, height, 0, 0, coarse.width, coarse.height);
  await pause();
  sample.drawImage(coarse, 0, 0, width, height);
  const smooth = sample.getImageData(0, 0, width, height).data;
  const pixels = cloth.data;
  for (let y = 0; y < height; y++) {
    if (y % 8 === 0) await pause();
    const above = 4 * width * Math.max(0, y - 1), below = 4 * width * Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const p = 4 * (y * width + x);
      // Feather only the dye boundary by a fraction of a texel along the sloping seams.
      const cover = (4 * coverage[p] + coverage[x > 0 ? p - 4 : p] + coverage[x + 1 < width ? p + 4 : p]
        + coverage[above + 4 * x] + coverage[below + 4 * x]) / (8 * 255);
      if (!cover) continue;
      const light = (.213 * pixels[p] + .715 * pixels[p + 1] + .072 * pixels[p + 2]) / 255;
      const crease = Math.tanh((pixels[p + 1] - smooth[p + 1]) / 34);
      const u = Math.max(0, Math.min(width - 2, x + .8 * crease));
      const v = Math.max(0, Math.min(height - 2, y + 1.8 * crease));
      const col = Math.floor(u), row = Math.floor(v), q = 4 * (row * width + col);
      const white = Math.min(1, (light / .91) ** 1.22), black = .16 * light ** 2.8;
      for (let c = 0; c < 3; c++) {
        const dye = sampleChannel(print, q + c, 4 * width, u - col, v - row);
        const exposed = 255 * black + dye * (white - black);
        pixels[p + c] += cover * (exposed - pixels[p + c]);
      }
    }
  }
  await pause();
  ink.putImageData(cloth, 0, top);
  return coverage;
}

async function prepareCanopyBreeze(ink, mask, coverage, pause) {
  const {width, height} = mask;
  const left = 55, right = 745, peak = 285;
  // Only the rows between the highest ridge and the lowest hem move, and in each row only the stretch of roof.
  let first = height, last = 0;
  const rowStart = new Int16Array(height).fill(right), rowEnd = new Int16Array(height);
  await pause();
  const source = ink.getImageData(0, canopyTop, width, height).data;
  const patch = ink.createImageData(width, height);
  patch.data.set(source);
  const weight = new Float32Array(width * height);
  const lift = new Float32Array(width), drift = new Float32Array(width), foldLight = new Float32Array(width);
  for (let x = left + 1; x < right; x++) {
    if (x % 32 === 0) await pause();
    const span = (x - left) / (right - left);
    const slack = Math.sin(Math.PI * span);
    // The printed roof panel spans the two hip seams and the bowed front rail.
    // Its center has the most give. The short skirt below the rail barely stirs.
    const ridge = x < peak ? 5 + 122 * (peak - x) / (peak - left) : 5 + 174 * (x - peak) / (right - peak);
    const rail = 127 + 52 * span + 10 * slack;
    let hem = height - 1;
    while (hem > 0 && !coverage[4 * (hem * width + x)]) hem--;
    first = Math.min(first, Math.ceil(ridge));
    last = Math.max(last, hem);
    for (let y = Math.ceil(ridge); y < hem; y++) {
      const roof = y < rail;
      const depth = roof ? (y - ridge) / (rail - ridge) : (y - rail) / (hem - rail);
      const i = y * width + x;
      weight[i] = slack * Math.sin(Math.PI * depth) ** 2 * (roof ? 1 : .075) * coverage[4 * i] / 255;
      if (!weight[i]) continue;
      rowStart[y] = Math.min(rowStart[y], x);
      rowEnd[y] = x + 1;
    }
  }

  return function drawBreeze(frame, seconds) {
    if (!seconds) return;
    const gust = .5 + .5 * Math.sin(.92 * seconds + .5 * Math.sin(.54 * seconds));
    const amplitude = (4.2 + 2 * gust) * (1 - Math.exp(-1.8 * seconds));
    const travel = 1.9 * seconds + .28 * Math.sin(.71 * seconds);
    for (let x = left + 1; x < right; x++) {
      const billow = travel - .014 * (x - peak);
      const ripple = 3.35 * seconds - .026 * (x - peak) + .6;
      lift[x] = amplitude * (.82 * Math.sin(billow) + .18 * Math.sin(ripple));
      drift[x] = .3 * amplitude * Math.sin(billow - .65);
      foldLight[x] = amplitude * (.006 * Math.cos(billow) + .002 * Math.cos(ripple));
    }
    const stride = 4 * width, pixels = patch.data;
    for (let y = first; y < last; y++) {
      for (let x = rowStart[y]; x < rowEnd[y]; x++) {
        const i = y * width + x;
        const amount = weight[i];
        if (!amount) continue;
        const dx = drift[x] * amount, dy = lift[x] * amount;
        const col = Math.floor(dx), row = Math.floor(dy);
        const p = 4 * i, q = p + 4 * col + row * stride;
        const light = 1 + foldLight[x] * amount;
        for (let c = 0; c < 3; c++) {
          pixels[p + c] = light * sampleChannel(source, q + c, stride, dx - col, dy - row);
        }
      }
    }
    frame.putImageData(patch, 0, canopyTop, left, first, right - left, last - first);
  };
}

function outlinedMark(emblem, outline, radius) {
  const mark = canvasAt(200, 140), stamp = mark.getContext('2d');
  const silhouette = canvasAt(200, 140), edge = silhouette.getContext('2d');
  fitMark(edge, emblem, 100, 70, 184, 124);
  edge.globalCompositeOperation = 'source-in';
  edge.fillStyle = outline;
  edge.fillRect(0, 0, 200, 140);
  for (let step = 0; step < 8; step++) {
    const angle = step * Math.PI / 4;
    stamp.drawImage(silhouette, radius * Math.cos(angle), radius * Math.sin(angle));
  }
  fitMark(stamp, emblem, 100, 70, 184, 124);
  return mark;
}

function printLotMarks(ink, emblem) {
  if (!emblem) return;
  // Multiply the print into the white roof panel so its weave, seam and
  // exposure come through the ink. The thin keyline carries white marks.
  ink.save();
  ink.translate(600, 648);
  ink.transform(1, -.04, .43, .62, 0, 0);
  ink.globalCompositeOperation = 'multiply';
  ink.globalAlpha = .91;
  ink.drawImage(outlinedMark(emblem, '#616465', 2.4), -36, -25, 72, 50);
  ink.restore();

  // Die-cut vinyl on the pickup's painted tailgate, between the handle and
  // the right taillight. Follow the stamped crease just below the decal.
  ink.save();
  ink.translate(304, 852);
  ink.transform(1, -.048, .02, .96, 0, 0);
  ink.imageSmoothingQuality = 'high';
  ink.globalAlpha = .86;
  ink.drawImage(outlinedMark(emblem, '#deded8', 4.5), -29, -20, 58, 40);
  ink.restore();
}

function printLicensePlate(ink, season, emblem, rgb) {
  // Only the printing is procedural. The formed rim, fasteners, registration
  // tab, road grit and contact shadow belong to the photograph.
  const face = canvasAt(336, 160), plate = face.getContext('2d');
  const region = season.city?.split(',')[1]?.trim() || season.shortTeam || '';
  plate.textAlign = 'center';
  plate.fillStyle = 'rgb(' + rgb.map(channel => Math.round(18 + .53 * channel)).join(' ') + ')';
  plate.font = '700 26px Barlow, sans-serif';
  plate.fillText(region.toUpperCase(), 167, 35, 143);
  plate.fillStyle = '#30373a';
  plate.font = '700 16px Barlow, sans-serif';
  plate.fillText(String(season.season ?? '').slice(-2), 305, 27, 25);
  if (emblem) {
    plate.save();
    plate.shadowColor = '#555753';
    plate.shadowBlur = 2.5;
    fitMark(plate, emblem, 47, 84, 59, 68);
    plate.restore();
  }

  const custom = String(season.gamedayLoadout?.tailgatePlateText ?? '').trim();
  const text = (custom || (season.shortTeam ? 'GO ' + season.shortTeam : 'GAMEDAY')).replace(/\s+/g, ' ').toUpperCase();
  const left = emblem ? 83 : 18, right = 319;
  const family = '"Barlow Condensed", Barlow, sans-serif';
  // Fit the entire inscription at its natural proportions, including the
  // narrower advances of a hyphen, a space or an I.
  plate.font = '700 92px ' + family;
  const width = plate.measureText(text).width;
  const size = 92 * Math.min(1, (right - left) / Math.max(1, width));
  plate.font = '700 ' + size + 'px ' + family;
  const {actualBoundingBoxAscent, actualBoundingBoxDescent} = plate.measureText(text);
  const baseline = 84 + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  plate.shadowColor = '#d5d3c7';
  plate.shadowOffsetY = 1;
  plate.fillStyle = '#202f40';
  plate.fillText(text, (left + right) / 2, baseline);
  plate.shadowColor = 'transparent';
  plate.font = '700 13px Barlow, sans-serif';
  plate.fillStyle = '#4a4a49';
  plate.fillText((season.team || '').toUpperCase(), 166, 147, 151);
  ink.save();
  ink.transform(.25, -.0135, 0, .25, 163, 953.3);
  ink.imageSmoothingQuality = 'high';
  ink.globalAlpha = .94;
  ink.drawImage(face, 0, 0);
  ink.restore();
}

function pennantFace(felt, binding, emblem) {
  const canvas = canvasAt(144, 70), ink = canvas.getContext('2d');
  ink.beginPath();
  ink.moveTo(1, 2); ink.lineTo(143, 29); ink.lineTo(1, 69); ink.closePath();
  ink.clip();
  ink.fillStyle = felt;
  ink.fillRect(0, 0, 144, 70);
  const nap = ink.createLinearGradient(0, 0, 12, 70);
  nap.addColorStop(0, '#ffffff36'); nap.addColorStop(.45, '#ffffff08'); nap.addColorStop(1, '#0c131f50');
  ink.fillStyle = nap;
  ink.fillRect(0, 0, 144, 70);
  ink.fillStyle = binding;
  ink.fillRect(2, 0, 9, 70);
  ink.lineWidth = 2;
  ink.strokeStyle = binding;
  ink.stroke();
  if (emblem) fitMark(ink, emblem, 32, 31, 42, 28);
  return canvas;
}

// Short fixed staffs in the two stake pockets beside the rear lamps.
const pennants = [
  {x:12, foot:781, top:743, width:82, height:24},
  {x:370, foot:778, top:741, width:72, height:23},
];

function drawPennants(ink, faces, seconds) {
  ink.save();
  // The front canopy's legs cross in front of both rear bed corners.
  ink.clip(new Path2D('M0 730H460V790H0Z M50 730L64 730L63 790L49 790Z M391 730L399 730L401 790L391 790Z'), 'evenodd');
  const wind = .72 * Math.sin(seconds * .89) + .28 * Math.sin(seconds * 1.62 + .6);
  pennants.forEach(({x, foot, top, width, height}, i) => {
    ink.fillStyle = '#47494a';
    ink.fillRect(x - 1, top - 1.5, 2, foot - top + 1.5);
    ink.fillStyle = '#abb0af';
    ink.fillRect(x - .8, top - 1.5, .7, foot - top + 1.5);
    const flex = wind + .12 * Math.sin(seconds + i);
    ink.save();
    ink.transform(1 - .003 * flex, .011 * flex, 0, 1, x, top);
    ink.globalAlpha = .92;
    ink.drawImage(faces[i], 0, 0, width, height);
    ink.restore();
  });
  ink.restore();
}

async function prepareForegroundSmoke(billow, vapor, ribbon, pause) {
  // The loose sheet hangs around the chairs. Its folds turn much faster
  // than the cross-breeze carries the whole sheet.
  const plumes = [
    {image:billow, phase:2.5, x:235, y:1140, span:1210, opacity:.155, tilt:-.14},
    {image:vapor,  phase:.45, x:780, y:1105, span:1440, opacity:.113, tilt:-.09},
    {image:ribbon, phase:4.6, x:475, y:1200, span:1360, opacity:.13, tilt:-.19},
  ].filter(puff => puff.image);
  if (!plumes.length) return null;

  const top = 635, layer = canvasAt(512, 451), air = layer.getContext('2d');
  const w = 256, h = 144, warped = canvasAt(w, h);
  const warp = warped.getContext('2d', {willReadFrequently:true});
  // Keep the folds from the firework photographs as optical density. Only
  // that density needs resampling each frame to curl the smoke in two axes.
  for (const plume of plumes) {
    await pause();
    warp.clearRect(0, 0, w, h);
    warp.drawImage(plume.image, 0, 0, w, h);
    const pixels = warp.getImageData(0, 0, w, h).data;
    plume.density = new Uint8Array(w * h);
    for (let i = 0; i < plume.density.length; i++) {
      const p = 4 * i;
      const luma = (.213 * pixels[p] + .715 * pixels[p + 1] + .072 * pixels[p + 2]) / 255;
      plume.density[i] = pixels[p + 3] * (.30 + .70 * luma);
    }
  }
  await pause();
  const fog = warp.createImageData(w, h);
  for (let p = 0; p < fog.data.length; p += 4) {
    fog.data[p] = 210;
    fog.data[p + 1] = 219;
    fog.data[p + 2] = 227;
  }
  const taperX = Float32Array.from({length:w}, (_, x) => Math.sin(Math.PI * x / (w - 1)));
  const taperY = Float32Array.from({length:h}, (_, y) => Math.sin(Math.PI * y / (h - 1)));
  const lift = new Float32Array(w), opening = new Float32Array(w);
  const glow = canvasAt(128, 128), light = glow.getContext('2d');
  const halo = light.createRadialGradient(64, 64, 0, 64, 64, 64);
  halo.addColorStop(0, 'rgba(245,250,255,.95)');
  halo.addColorStop(.45, 'rgba(216,234,251,.66)');
  halo.addColorStop(1, 'rgba(202,223,246,0)');
  light.fillStyle = halo;
  light.fillRect(0, 0, 128, 128);

  return function drawSmoke(frame, seconds, lamps = []) {
    air.setTransform(.5, 0, 0, .5, 0, -top / 2);
    air.clearRect(0, top, 1024, layer.height * 2);
    for (const {image, density, phase, x, y, span, opacity, tilt} of plumes) {
      const t = seconds + phase;
      for (let col = 1; col < w - 1; col++) {
        const u = col / (w - 1);
        lift[col] = 8 * Math.sin(8 * u + .84 * t) + 3 * Math.sin(15 * u - 1.12 * t);
        opening[col] = Math.sin(9 * u - .92 * t);
      }
      for (let row = 1; row < h - 1; row++) {
        const v = row / (h - 1);
        const roll = 10 * Math.sin(7 * v - .93 * t) + 4 * Math.sin(14 * v + .71 * t);
        const thin = .18 * Math.cos(7 * v + .79 * t);
        for (let col = 1; col < w - 1; col++) {
          const sx = col + taperX[col] * roll, sy = row + taperY[row] * lift[col];
          const ix = Math.floor(sx), iy = Math.floor(sy);
          const k = iy * w + ix, fx = sx - ix, fy = sy - iy;
          const upper = density[k] + fx * (density[k + 1] - density[k]);
          const lower = density[k + w] + fx * (density[k + w + 1] - density[k + w]);
          fog.data[4 * (row * w + col) + 3] = (upper + fy * (lower - upper)) * (.82 + thin * opening[col]);
        }
      }
      warp.putImageData(fog, 0, 0);
      const width = span * (1 + .025 * Math.sin(.31 * seconds + phase));
      const height = width * image.height / image.width * .79;
      air.save();
      air.translate(x + 40 * Math.sin(.18 * seconds + phase), y + 14 * Math.cos(.21 * seconds + phase));
      air.rotate(tilt + .022 * Math.sin(.26 * seconds + phase));
      air.globalAlpha = opacity;
      air.drawImage(warped, -width / 2, -height / 2, width, height);
      air.restore();
    }

    // As in the fireworks, the glow lights only pixels containing smoke.
    air.save();
    air.globalCompositeOperation = 'source-atop';
    air.globalAlpha = .28;
    air.fillStyle = '#748794';
    air.fillRect(0, top, 1024, layer.height * 2);
    for (const {x, exposure} of lamps) {
      air.globalAlpha = .12 + .40 * exposure;
      air.drawImage(glow, x - 445, 738, 890, 722);
    }
    air.restore();
    frame.drawImage(layer, 0, top, 1024, layer.height * 2);
  };
}

export async function renderTailgate(season, url, loadArt) {
  const [photo, mask, emblem, billow, vapor, ribbon] = await Promise.all([
    loadArt(url), loadArt('art/loadout/tailgate-canopy-mask.png'),
    firstImage([season.artwork?.emblem, season.artwork?.openingEmblem], loadArt),
    loadArt('art/firework-billow.webp'), loadArt('art/scoreboard-vapor.webp'), loadArt('art/firework-ribbon.webp'),
    document.fonts.load('900 46px Barlow').catch(() => {}),
    document.fonts.load('700 92px "Barlow Condensed"').catch(() => {}),
    document.fonts.load('700 26px Barlow').catch(() => {}),
  ]);
  if (!photo) return null;
  // Dressed and lit a little at a time, between the frames of the chapter on screen.
  const pause = slicer();
  await pause();
  const base = canvasAt(photo.width, photo.height);
  const ink = base.getContext('2d', {willReadFrequently:true});
  const primary = season.colors.red || '#555a64';
  ink.fillStyle = primary;
  ink.fillRect(0, 0, 1, 1);
  const rgb = Array.from(ink.getImageData(0, 0, 1, 1).data.slice(0, 3));
  const lettering = .213 * rgb[0] + .715 * rgb[1] + .072 * rgb[2] > 151 ? '#172132' : '#fffdf5';
  ink.drawImage(photo, 0, 0);
  const coverage = mask && await printCanopy(ink, mask, rgb, season.team || season.shortTeam || '', emblem, lettering, pause);
  await pause();
  printLotMarks(ink, emblem);
  await pause();
  printLicensePlate(ink, season, emblem, rgb);
  const faces = [pennantFace(lettering, primary, emblem), pennantFace(primary, lettering, emblem)];
  const lights = await prepareLotLights(ink, rgb, pause);
  const breeze = coverage && await prepareCanopyBreeze(ink, mask, coverage, pause);
  const smoke = await prepareForegroundSmoke(billow, vapor, ribbon, pause);
  await pause();
  // Each frame starts from a copy of the finished plate kept where the frames are drawn.
  const still = canvasAt(base.width, base.height);
  still.getContext('2d').drawImage(base, 0, 0);
  await pause();
  const canvas = canvasAt(base.width, base.height), frame = canvas.getContext('2d');
  function drawFrame(seconds) {
    frame.drawImage(still, 0, 0);
    breeze?.(frame, seconds);
    const lamps = lights(frame, seconds);
    drawPennants(frame, faces, seconds);
    smoke?.(frame, seconds, lamps);
  }
  drawFrame(0);
  // What the lot was dressed from is in its canvases now; the smoke is drawn from its pictures each frame.
  for (const picture of [photo, mask, emblem]) picture?.close?.();
  return {canvas, drawFrame};
}
