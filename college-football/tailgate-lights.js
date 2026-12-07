import { canvasAt } from './loadout-art.js';

const clamp = value => Math.max(0, Math.min(1, value));
const lampWhite = [240, 248, 255];
const iceBlue = [132, 189, 255];

// Registered to the three real floodlight arrays in the 1024 × 1536 photo.
const towers = [
  {x:83, y:290, radius:74, span:51},
  {x:462, y:223, radius:99, span:66},
  {x:942, y:319, radius:67, span:34},
];

function makeMask(width, height, opacity, color = lampWhite) {
  const canvas = canvasAt(width, height), ink = canvas.getContext('2d');
  const image = ink.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = 4 * (y * width + x);
      image.data[p] = color[0];
      image.data[p + 1] = color[1];
      image.data[p + 2] = color[2];
      image.data[p + 3] = opacity(x, y) * 255;
    }
  }
  ink.putImageData(image, 0, 0);
  return canvas;
}

function splitFloodlights(ink, add) {
  for (const {x, y, radius, span} of towers) {
    const left = x - radius, top = y - radius, size = 2 * radius;
    const patch = ink.getImageData(left, top, size, size);
    const emission = new Float32Array(size * size);
    // The clipped white cores have no headroom for additive animation. Lift
    // the photographed bulbs and their halos off the sky, then relight them.
    const sky = patch.data.subarray(4 * radius, 4 * radius + 3);
    const background = .213 * sky[0] + .715 * sky[1] + .072 * sky[2];
    for (let v = 0; v < size; v++) {
      for (let u = 0; u < size; u++) {
        const dx = u - radius, dy = v - radius, index = v * size + u, p = 4 * index;
        const coverage = clamp((1 - Math.hypot(dx / radius, dy / (.79 * radius))) * 3);
        const lum = .213 * patch.data[p] + .715 * patch.data[p + 1] + .072 * patch.data[p + 2];
        // Keep the metal mast and the hardware below the array.
        const mast = dy > 19 && Math.abs(dx) < 4 ? .12 : 1;
        const hotCore = clamp((lum - 213) / 39);
        const light = Math.max(0, lum - background) * coverage * (.95 - .19 * hotCore) * mast;
        emission[index] = light / 255;
        for (let c = 0; c < 3; c++) patch.data[p + c] -= light;
      }
    }
    ink.putImageData(patch, left, top);
    // Three banks per tower can change at different times. Their pools of
    // light overlap through the air while the individual bulbs stay distinct.
    for (let bank = 0; bank < 3; bank++) {
      const mask = makeMask(size, size, (u, v) => {
        const dx = u - radius, dy = v - radius;
        const zone = Math.max(0, Math.min(2, 1 + dx / (span / 3)));
        const share = Math.max(0, 1 - Math.abs(bank - zone));
        const bloom = .15 * Math.exp(-2.8 * ((dx / radius) ** 2 + (dy / (.7 * radius)) ** 2));
        const edge = clamp(4 * (1 - Math.hypot(dx / radius, dy / radius)));
        return share * (emission[v * size + u] + bloom * edge);
      });
      add(mask, left, top, x / 1024 + (bank - 1) * .055, .16, .84);
    }

    // Broad scattering in the night air and a short horizontal lens streak
    // give bright exposures somewhere to go after the lamp cores clip.
    const w = 5 * radius, h = 3 * radius;
    const haze = makeMask(Math.ceil(w / 2), Math.ceil(h / 2), (u, v) => {
      const dx = (2 * u - w / 2) / radius, dy = (2 * v - h / 2) / radius;
      const scatter = .89 * Math.exp(-1.65 * dx ** 2 - 2.1 * dy ** 2);
      const streak = .22 * Math.exp(-.88 * dx ** 2 - 125 * dy ** 2);
      const skirt = .15 * Math.exp(-.75 * dx ** 2 - 1.3 * dy ** 2);
      const edge = clamp(4 * (1 - (Math.abs(dx) / 2.5) ** 2)) * clamp(4 * (1 - (Math.abs(dy) / 1.5) ** 2));
      return (scatter + streak + skirt) * edge;
    }, iceBlue);
    add(haze, x - w / 2, y - h / 2, x / 1024, .035, .965, w, h);
  }
}

// Track the two sloping rows of press-box windows. The photograph supplies
// the bright panes, dark mullions and individual interior fixtures.
function pressBox(ink, add) {
  const left = 603, top = 310, w = 269, h = 71;
  const patch = ink.getImageData(left, top, w, h);
  const emission = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x, p = k * 4, dy = y + top - .096 * x;
      const pane = Math.max(clamp((9 - Math.abs(dy - 324)) / 2), clamp((6 - Math.abs(dy - 347)) / 2));
      const light = pane * clamp((patch.data[p + 1] - 56) / 153);
      emission[k] = 255 * light;
      for (let c = 0; c < 3; c++) patch.data[p + c] *= 1 - .55 * light;
    }
  }
  ink.putImageData(patch, left, top);
  for (let offset = 0; offset < w; offset += 32) {
    const width = Math.min(32, w - offset);
    const pane = makeMask(width, h, (x, y) => emission[y * w + x + offset] / 255);
    add(pane, left + offset, top, (left + offset + width / 2) / 1024, .12, .88);
  }
}

// The row of practical lights below the deck stays visible on narrow phones
// where the outside towers fall beyond the crop.
function concourseLights(ink, add) {
  for (const [x, y, radius] of [[501,427,18],[549,437,14],[602,433,11],[623,448,13],
    [669,437,12],[700,463,17],[727,441,12],[759,466,18],[783,447,12],[831,451,12],
    [873,455,18],[903,461,13]]) {
    const size = radius * 2, left = x - radius, top = y - radius;
    const patch = ink.getImageData(left, top, size, size);
    const mask = makeMask(size, size, (u, v) => {
      const p = 4 * (v * size + u);
      const distance = ((u - radius) / radius) ** 2 + ((v - radius) / radius) ** 2;
      const bulb = clamp((Math.min(patch.data[p], patch.data[p + 1], patch.data[p + 2]) - 151) / 96);
      const emission = .78 * bulb * clamp(1 - distance);
      for (let c = 0; c < 3; c++) patch.data[p + c] -= 255 * emission;
      return emission + .78 * Math.exp(-2.2 * distance) * clamp(2 * (1 - distance));
    });
    ink.putImageData(patch, left, top);
    add(mask, left, top, x / 1024 + .06, .09, .91);
  }
}

// Front fascia and angled concrete bays. The near canopy hides the lower
// portions of the grandstand on the left.
const fascia = [[36,422],[85,401],[160,383],[249,366],[253,346],[350,348],[465,352],
  [577,359],[679,366],[779,376],[875,388],[938,403],[981,422]];
const tentRoof = [[0,502],[54,478],[160,430],[282,373],[300,377],[410,420],
  [545,475],[700,534],[744,547],[751,612]];

function interpolate(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [end, b] = points[i];
    if (x <= end) {
      const [start, a] = points[i - 1];
      return a + (b - a) * clamp((x - start) / (end - start));
    }
  }
  return points[points.length - 1][1];
}

function grandstand(ink, add) {
  const band = ink.getImageData(0, 294, 1024, 229);
  const roof = Array.from({length:1024}, (_, x) => x < 752 ? interpolate(tentRoof, x) : Infinity);
  const rim = roof.map((_, x) => interpolate(fascia, x));
  for (const cx of [55,94,143,198,250,298,350,406,464,522,581,642,703,765,824,880,930,965]) {
    const left = cx - 52, top = Math.floor(rim[cx]) - 13;
    const mask = makeMask(104, 123, (u, v) => {
      const x = left + u, y = top + v;
      if (x < 36 || x > 980 || y >= roof[x] || y >= 521) return 0;
      const below = y - rim[x];
      const at = 4 * ((y - 294) * band.width + x);
      const r = band.data[at], g = band.data[at + 1], b = band.data[at + 2];
      const concrete = clamp((r + g + b - 75) / 345) * clamp(1 - Math.max(0, g - b - 10) / 24);
      const horizontal = (x - cx) / 24;
      const strip = Math.exp(-.61 * horizontal ** 2) *
        (.87 * Math.exp(-.42 * below ** 2) + .52 * Math.exp(-.014 * below ** 2));
      const axis = (x - cx + .28 * below) / (12 + Math.max(0, below) * .14);
      const wash = below >= 0 ? 1.26 * Math.exp(-.65 * axis ** 2 - ((below - 32) / 55) ** 2) * concrete : 0;
      return (strip + wash) * clamp((roof[x] - y) / 1.8);
    }, [170, 211, 255]);
    add(mask, left, top, cx / 1024, .045, .955);
  }
}

function reflectedLight(ink, add) {
  // Half-resolution illumination is enough for diffuse spill. The underlying
  // branded photograph supplies the high-frequency fabric and paint texture.
  const left = 0, top = 365, w = 1024, h = 865, scale = .375;
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  const matte = canvasAt(sw, sh).getContext('2d', {willReadFrequently:true});
  matte.scale(scale, scale);
  matte.translate(-left, -top);
  matte.fillStyle = '#a5a5a5';
  matte.fill(new Path2D('M0 502L160 430L282 373L410 420L545 475L745 547L751 611L54 577L0 596Z'));
  matte.fillStyle = '#222';
  matte.fill(new Path2D('M0 786L379 783L402 817L398 934L0 946Z M433 793Q462 746 510 756L564 717Q635 661 750 687L787 758L815 789L825 910L468 911Z'));
  matte.fillStyle = '#151515';
  matte.fill(new Path2D('M0 965L395 938L399 981L0 1033Z M810 899L1017 879L1010 931L795 958Z'));
  const material = matte.getImageData(0, 0, sw, sh).data;
  matte.setTransform(1, 0, 0, 1, 0, 0);
  matte.drawImage(ink.canvas, left, top, w, h, 0, 0, sw, sh);
  const photo = matte.getImageData(0, 0, sw, sh).data;
  for (const position of [.26, .72]) {
    const mask = makeMask(sw, sh, (u, v) => {
      const p = 4 * (sw * v + u);
      const value = (.213 * photo[p] + .715 * photo[p + 1] + .072 * photo[p + 2]) / 255;
      const spread = Math.exp(-(((u / sw - position) / .33) ** 2));
      const skin = material[p] / 255 * (.11 + .89 * value ** 1.3);
      return spread * skin * .43;
    }, [186, 213, 243]);
    add(mask, left, top, position, 0, 1, w, h);
  }
}

export function prepareLotLights(ink) {
  const passes = [];
  function add(mask, x, y, position, floor, range, w = mask.width, h = mask.height) {
    passes.push({mask, x, y, w, h, position, floor, range});
  }
  splitFloodlights(ink, add);
  pressBox(ink, add);
  concourseLights(ink, add);
  grandstand(ink, add);
  reflectedLight(ink, add);
  return function drawLights(frame, seconds) {
    frame.save();
    frame.globalCompositeOperation = 'lighter';
    const phase = 2.23 * seconds + 5.25 + .54 * Math.sin(.73 * seconds);
    const swell = (.5 + .5 * Math.cos(1.07 * seconds - .65)) ** 4;
    for (const {mask, x, y, w, h, position, floor, range} of passes) {
      const chase = (.5 + .5 * Math.cos(phase - 11.7 * position)) ** 1.65;
      const returnWave = (.5 + .5 * Math.cos(3.04 * seconds + 15 * position - .45)) ** 3;
      frame.globalAlpha = floor + range * (.69 * chase + .18 * returnWave + .13 * swell);
      frame.drawImage(mask, x, y, w, h);
    }
    frame.restore();
  };
}
