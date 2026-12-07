import { canvasAt, firstImage, fitMark } from './loadout-art.js';
import { prepareLotLights } from './tailgate-lights.js';

const canopyTop = 368;

function printCanopy(ink, mask, primary, name, emblem, lettering) {
  const {width, height} = mask, top = canopyTop;
  const plate = canvasAt(width, height).getContext('2d', {willReadFrequently:true});
  plate.drawImage(mask, 0, 0);
  const coverage = plate.getImageData(0, 0, width, height).data;
  plate.clearRect(0, 0, width, height);

  // The roof recedes and slopes away from the valance. The lettering runs
  // along the valance seam, which falls slightly to the right in the photo.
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

  const print = plate.getImageData(0, 0, width, height).data;
  const cloth = ink.getImageData(0, top, width, height);
  // Compare each thread to the light on the surrounding panel. This small
  // displacement and the original luminance carry the print across the folds.
  const coarse = canvasAt(Math.ceil(width / 12), Math.ceil(height / 12));
  coarse.getContext('2d').drawImage(ink.canvas, 0, top, width, height, 0, 0, coarse.width, coarse.height);
  plate.drawImage(coarse, 0, 0, width, height);
  const smooth = plate.getImageData(0, 0, width, height).data;
  const pixels = cloth.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = 4 * (y * width + x), cover = coverage[p] / 255;
      if (!cover) continue;
      const light = (.213 * pixels[p] + .715 * pixels[p + 1] + .072 * pixels[p + 2]) / 255;
      const crease = (pixels[p + 1] - smooth[p + 1]) / 34;
      const u = Math.max(0, Math.min(width - 1, Math.round(x + .8 * crease)));
      const v = Math.max(0, Math.min(height - 1, Math.round(y + 1.8 * crease)));
      const q = 4 * (v * width + u), opacity = print[q + 3] / 255;
      const white = Math.min(1, (light / .91) ** 1.22), black = .16 * light ** 2.8;
      for (let c = 0; c < 3; c++) {
        const dye = primary[c] + (print[q + c] - primary[c]) * opacity;
        const exposed = 255 * black + dye * (white - black);
        pixels[p + c] += cover * (exposed - pixels[p + c]);
      }
    }
  }
  ink.putImageData(cloth, 0, top);
  return coverage;
}

function prepareCanopyBreeze(ink, mask, coverage) {
  // The front valance hangs between the two corner posts. Trace its stitched
  // hem from the same mask as the dye so the lettering moves with the cloth.
  const left = 55, top = 486, width = 690, height = 132;
  const source = ink.getImageData(left, top, width, height).data;
  const patch = ink.createImageData(width, height);
  patch.data.set(source);
  const weight = new Float32Array(width * height), wind = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const span = x / (width - 1);
    const slack = Math.sin(Math.PI * span) ** 2;
    let edge = mask.height - 1;
    const column = left + x;
    while (edge > 0 && !coverage[4 * (edge * mask.width + column)]) edge--;
    const hem = canopyTop + edge - top - .5 + coverage[4 * (edge * mask.width + column)] / 255;
    const depth = 84 - 18 * span;
    for (let y = Math.max(2, Math.floor(hem - depth)); y <= Math.min(height - 3, Math.ceil(hem + 3)); y++) {
      const distance = hem - y;
      // A few pixels below the hem supply the newly exposed underside.
      const response = distance < 0 ? 1 + distance / 3 : (1 - Math.min(1, distance / depth)) ** 1.6;
      weight[y * width + x] = slack * Math.max(0, response);
    }
  }

  return function drawBreeze(frame, seconds) {
    if (!seconds) return;
    const amplitude = 1.3 * (1 - Math.exp(-seconds));
    for (let x = 0; x < width; x++) {
      wind[x] = amplitude * (.74 * Math.sin(.89 * seconds - .013 * x) +
        .26 * Math.sin(1.62 * seconds - .021 * x + .6));
    }
    const stride = 4 * width, pixels = patch.data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!weight[i]) continue;
        const offset = wind[x] * weight[i], row = Math.floor(offset), mix = offset - row;
        const p = 4 * i, q = p + row * stride;
        for (let c = 0; c < 3; c++) {
          pixels[p + c] = source[q + c] + mix * (source[q + stride + c] - source[q + c]);
        }
      }
    }
    frame.putImageData(patch, left, top);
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

  // Exterior die-cut vinyl on the SUV's rear passenger window. The pillars
  // lean to the left and the beltline rises towards the open hatch.
  ink.save();
  ink.translate(648, 726);
  ink.transform(.96, -.07, -.22, .96, 0, 0);
  ink.globalAlpha = .83;
  ink.drawImage(outlinedMark(emblem, '#e0e2de', 6), -23, -16, 46, 32);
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

export async function renderTailgate(season, url, loadArt) {
  const [photo, mask, emblem] = await Promise.all([
    loadArt(url), loadArt('art/loadout/tailgate-canopy-mask.png'),
    firstImage([season.artwork?.emblem, season.artwork?.openingEmblem], loadArt),
    document.fonts.load('900 46px Barlow').catch(() => {}),
    document.fonts.load('700 92px "Barlow Condensed"').catch(() => {}),
    document.fonts.load('700 26px Barlow').catch(() => {}),
  ]);
  if (!photo) return null;
  const base = canvasAt(photo.width, photo.height);
  const ink = base.getContext('2d', {willReadFrequently:true});
  const primary = season.colors.red || '#555a64';
  ink.fillStyle = primary;
  ink.fillRect(0, 0, 1, 1);
  const rgb = Array.from(ink.getImageData(0, 0, 1, 1).data.slice(0, 3));
  const lettering = .213 * rgb[0] + .715 * rgb[1] + .072 * rgb[2] > 151 ? '#172132' : '#fffdf5';
  ink.drawImage(photo, 0, 0);
  const coverage = mask && printCanopy(ink, mask, rgb, season.team || season.shortTeam || '', emblem, lettering);
  printLotMarks(ink, emblem);
  printLicensePlate(ink, season, emblem, rgb);
  const faces = [pennantFace(lettering, primary, emblem), pennantFace(primary, lettering, emblem)];
  const lights = prepareLotLights(ink);
  const breeze = coverage && prepareCanopyBreeze(ink, mask, coverage);
  const canvas = canvasAt(base.width, base.height), frame = canvas.getContext('2d');
  function drawFrame(seconds) {
    frame.drawImage(base, 0, 0);
    breeze?.(frame, seconds);
    lights(frame, seconds);
    drawPennants(frame, faces, seconds);
  }
  drawFrame(0);
  return {canvas, drawFrame};
}
