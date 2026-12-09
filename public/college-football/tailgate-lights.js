import { canvasAt, slicer } from './loadout-art.js';

const clamp = value => Math.max(0, Math.min(1, value));
const lampWhite = [240, 248, 255];
const iceBlue = [132, 189, 255];

// Registered to the three real floodlight arrays in the 1024 × 1536 photo.
const towers = [
  {x:83, y:290, radius:74, span:51},
  {x:462, y:223, radius:99, span:66},
  {x:942, y:319, radius:67, span:34},
];

// The lights are worked out pixel by pixel between the frames of whatever is on screen (pause), a band of rows of
// about this many pixels at a time: small enough that a slow phone's slice can end on time.
const band = 1024;
const rowsPerBand = width => Math.max(1, Math.floor(band / width));

// Each light is its own mask.
async function makeMask(pause, width, height, opacity, color = lampWhite) {
  const canvas = canvasAt(width, height), ink = canvas.getContext('2d');
  const image = ink.createImageData(width, height);
  const rows = rowsPerBand(width);
  for (let y = 0; y < height; y++) {
    if (y % rows === 0) await pause();
    for (let x = 0; x < width; x++) {
      const p = 4 * (y * width + x);
      image.data[p] = color[0];
      image.data[p + 1] = color[1];
      image.data[p + 2] = color[2];
      image.data[p + 3] = opacity(x, y) * 255;
    }
  }
  await pause();
  ink.putImageData(image, 0, 0);
  return canvas;
}

async function splitFloodlights(ink, add, pause) {
  for (const {x, y, radius, span} of towers) {
    await pause();
    const left = x - radius, top = y - radius, size = 2 * radius;
    const patch = ink.getImageData(left, top, size, size);
    const emission = new Float32Array(size * size);
    // The clipped white cores have no headroom for additive animation. Lift
    // the photographed bulbs and their halos off the sky, then relight them.
    const sky = patch.data.subarray(4 * radius, 4 * radius + 3);
    const background = .213 * sky[0] + .715 * sky[1] + .072 * sky[2];
    const rows = rowsPerBand(size);
    for (let v = 0; v < size; v++) {
      if (v % rows === 0) await pause();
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
    await pause();
    ink.putImageData(patch, left, top);
    // Three banks per tower can change at different times. Their pools of
    // light overlap through the air while the individual bulbs stay distinct.
    for (let bank = 0; bank < 3; bank++) {
      const mask = await makeMask(pause, size, size, (u, v) => {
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
    const haze = await makeMask(pause, Math.ceil(w / 2), Math.ceil(h / 2), (u, v) => {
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
async function pressBox(ink, add, pause) {
  await pause();
  const left = 603, top = 310, w = 269, h = 71;
  const patch = ink.getImageData(left, top, w, h);
  const emission = new Uint8Array(w * h);
  const rows = rowsPerBand(w);
  for (let y = 0; y < h; y++) {
    if (y % rows === 0) await pause();
    for (let x = 0; x < w; x++) {
      const k = y * w + x, p = k * 4, dy = y + top - .096 * x;
      const pane = Math.max(clamp((9 - Math.abs(dy - 324)) / 2), clamp((6 - Math.abs(dy - 347)) / 2));
      const light = pane * clamp((patch.data[p + 1] - 56) / 153);
      emission[k] = 255 * light;
      for (let c = 0; c < 3; c++) patch.data[p + c] *= 1 - .55 * light;
    }
  }
  await pause();
  ink.putImageData(patch, left, top);
  for (let offset = 0; offset < w; offset += 32) {
    const width = Math.min(32, w - offset);
    const pane = await makeMask(pause, width, h, (x, y) => emission[y * w + x + offset] / 255);
    add(pane, left + offset, top, (left + offset + width / 2) / 1024, .12, .88);
  }
}

// The row of practical lights below the deck stays visible on narrow phones
// where the outside towers fall beyond the crop.
async function concourseLights(ink, add, pause) {
  for (const [x, y, radius] of [[501,427,18],[549,437,14],[602,433,11],[623,448,13],
    [669,437,12],[700,463,17],[727,441,12],[759,466,18],[783,447,12],[831,451,12],
    [873,455,18],[903,461,13]]) {
    await pause();
    const size = radius * 2, left = x - radius, top = y - radius;
    const patch = ink.getImageData(left, top, size, size);
    const mask = await makeMask(pause, size, size, (u, v) => {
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

async function grandstand(ink, add, pause) {
  // The photographed stand, read in bands of rows.
  const stand = new Uint8ClampedArray(4 * 1024 * 229);
  for (let y = 0; y < 229; y += 16) {
    await pause();
    stand.set(ink.getImageData(0, 294 + y, 1024, Math.min(16, 229 - y)).data, 4 * 1024 * y);
  }
  const roof = Array.from({length:1024}, (_, x) => x < 752 ? interpolate(tentRoof, x) : Infinity);
  const rim = roof.map((_, x) => interpolate(fascia, x));
  for (const cx of [55,94,143,198,250,298,350,406,464,522,581,642,703,765,824,880,930,965]) {
    const left = cx - 52, top = Math.floor(rim[cx]) - 13;
    const mask = await makeMask(pause, 104, 123, (u, v) => {
      const x = left + u, y = top + v;
      if (x < 36 || x > 980 || y >= roof[x] || y >= 521) return 0;
      const below = y - rim[x];
      const at = 4 * ((y - 294) * 1024 + x);
      const r = stand[at], g = stand[at + 1], b = stand[at + 2];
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

async function reflectedLight(ink, add, primary, pause) {
  await pause();
  // The green channel carries diffuse light on the moving fabric. Sample the
  // still photograph only for the cars so no stationary copy of the logo glows.
  const left = 0, top = 365, w = 1024, h = 865, scale = .375;
  const sw = Math.round(w * scale), sh = Math.round(h * scale);
  const matte = canvasAt(sw, sh).getContext('2d', {willReadFrequently:true});
  matte.scale(scale, scale);
  matte.translate(-left, -top);
  matte.fillStyle = '#00a500';
  matte.fill(new Path2D('M0 502L160 430L282 373L410 420L545 475L745 547L751 611L54 577L0 596Z'));
  matte.fillStyle = '#220000';
  matte.fill(new Path2D('M0 786L379 783L402 817L398 934L0 946Z M433 793Q462 746 510 756L564 717Q635 661 750 687L787 758L815 789L825 910L468 911Z'));
  matte.fillStyle = '#150000';
  matte.fill(new Path2D('M0 965L395 938L399 981L0 1033Z M810 899L1017 879L1010 931L795 958Z'));
  const material = matte.getImageData(0, 0, sw, sh).data;
  await pause();
  matte.setTransform(1, 0, 0, 1, 0, 0);
  matte.drawImage(ink.canvas, left, top, w, h, 0, 0, sw, sh);
  const photo = matte.getImageData(0, 0, sw, sh).data;
  const fabric = .11 + .65 * ((.213 * primary[0] + .715 * primary[1] + .072 * primary[2]) / 255) ** 1.3;
  for (const position of [.26, .72]) {
    const mask = await makeMask(pause, sw, sh, (u, v) => {
      const p = 4 * (sw * v + u);
      const value = (.213 * photo[p] + .715 * photo[p + 1] + .072 * photo[p + 2]) / 255;
      const spread = Math.exp(-(((u / sw - position) / .33) ** 2));
      const skin = (material[p + 1] * fabric + material[p] * (.11 + .89 * value ** 1.3)) / 255;
      return spread * skin * .43;
    }, [186, 213, 243]);
    add(mask, left, top, position, 0, 1, w, h);
  }
}

// Half-size photo coordinates. Red marks exposed pavement. Green marks fabric,
// the cooler and the tent poles, which catch a smaller amount of bounced light.
function parkingSurfaces(matte) {
  matte.fillStyle = '#f00';
  matte.fill(new Path2D('M0 545L33 546L42 550L135 550Q169 551 177 536L181 510L198 505L202 402L220 402L217 423Q211 452 225 465L253 465L259 455L314 471Q318 498 340 501L370 502L382 492L455 492Q477 503 489 486L497 470L512 466V768H0Z'));
  matte.fillStyle = '#008000';
  matte.fill(new Path2D('M215 465Q242 468 277 463L274 507L264 539Q241 549 217 536L218 500Z M193 518L213 507L214 515L198 522Z M277 507L301 514L280 518Z'));
  matte.fill(new Path2D('M39 526L55 507Q62 509 65 534L83 585L135 591L144 586L160 591L145 619L120 635Q91 640 59 624L50 583Z M68 555L149 548L147 555L74 563Z'));
  matte.fillStyle = '#006400';
  matte.fill(new Path2D('M147 571L232 561L231 615L167 629L149 623Z'));
  matte.fillStyle = '#00b000';
  matte.fill(new Path2D('M141 558L202 550L231 558L231 568L165 583L142 576Z'));
  matte.strokeStyle = '#006800';
  matte.lineWidth = 5;
  matte.stroke(new Path2D('M27 451L23 680 M377 402L387 548'));
}

async function pavementSpill(ink, add, pause) {
  await pause();
  const width = 512, top = 398, height = 768 - top;
  const matte = canvasAt(width, height).getContext('2d', {willReadFrequently:true});
  matte.translate(0, -top);
  parkingSurfaces(matte);
  const material = matte.getImageData(0, 0, width, height).data;
  await pause();
  matte.setTransform(1, 0, 0, 1, 0, 0);
  matte.drawImage(ink.canvas, 0, 2 * top, 2 * width, 2 * height, 0, 0, width, height);
  const photo = matte.getImageData(0, 0, width, height).data;
  const reflectance = new Float32Array(width * height);
  for (let i = 0; i < reflectance.length; i++) {
    if (i % band === 0) await pause();
    const p = i * 4;
    const luminance = (.213 * photo[p] + .715 * photo[p + 1] + .072 * photo[p + 2]) / 255;
    // Aggregate, painted stripes and the pale cooler lid each retain their texture.
    reflectance[i] = (.025 + 1.54 * luminance ** 1.24) * material[p + 3] / 255;
  }
  // Take some of the baked exposure out of the lot so a passing bank of lights
  // can brighten and fade across the original asphalt grain.
  const ambient = await makeMask(pause, width, height, (x, y) => {
    const p = 4 * (y * width + x);
    return .20 * (material[p] + material[p + 1]) / 255 * material[p + 3] / 255;
  }, [0, 0, 0]);
  ink.drawImage(ambient, 0, 2 * top, 2 * width, 2 * height);

  for (const tower of towers) {
    await pause();
    const lampX = tower.x / 2;
    // Project soft shadows away from each bank. Only the asphalt receives
    // them, so the chair fabric and cooler can still catch the same light.
    matte.clearRect(0, 0, width, height);
    for (const [x, y, rx, ry] of [[92,692,53,22], [247,590,40,16], [188,624,43,12],
      [103,539,93,12], [357,492,112,12], [24,680,2.2,17], [387,549,2,12]]) {
      const drift = (x - lampX) * .10;
      matte.save();
      matte.transform(rx, 0, drift, ry, x + drift, y - top + ry * .42);
      const shade = matte.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, 'rgba(0,0,0,.82)');
      shade.addColorStop(.45, 'rgba(0,0,0,.65)');
      shade.addColorStop(1, 'transparent');
      matte.fillStyle = shade;
      matte.fillRect(-1, -1, 2, 2);
      matte.restore();
    }
    const shadows = matte.getImageData(0, 0, width, height).data;
    const mask = await makeMask(pause, width, height, (x, y) => {
      const i = y * width + x, p = i * 4;
      const depth = y / height;
      // Pools widen toward the camera as the real gaps between parked cars open up.
      const axis = lampX + depth * (width / 2 - lampX) * .33;
      const across = (x - axis) / (40 + 94 * depth);
      const pool = Math.exp(-across * across) * (.76 + .24 * depth);
      const receiver = material[p] / 255 * (1 - shadows[p + 3] / 255) + material[p + 1] / 255;
      return pool * receiver * reflectance[i];
    }, [194, 218, 247]);
    add(mask, 0, 2 * top, tower.x / 1024, .035, .965, 2 * width, 2 * height);
  }
}

export async function prepareLotLights(ink, primary = [85, 90, 100], pause = slicer()) {
  const passes = [];
  const lamps = towers.map(({x}) => ({x, exposure:0}));
  function add(mask, x, y, position, floor, range, w = mask.width, h = mask.height) {
    passes.push({mask, x, y, w, h, position, floor, range});
  }
  await splitFloodlights(ink, add, pause);
  await pressBox(ink, add, pause);
  await concourseLights(ink, add, pause);
  await grandstand(ink, add, pause);
  await reflectedLight(ink, add, primary, pause);
  await pavementSpill(ink, add, pause);
  return function drawLights(frame, seconds) {
    frame.save();
    frame.globalCompositeOperation = 'lighter';
    const phase = 2.23 * seconds + 5.25 + .54 * Math.sin(.73 * seconds);
    const swell = (.5 + .5 * Math.cos(1.07 * seconds - .65)) ** 4;
    function exposure(position) {
      const chase = (.5 + .5 * Math.cos(phase - 11.7 * position)) ** 1.65;
      const returnWave = (.5 + .5 * Math.cos(3.04 * seconds + 15 * position - .45)) ** 3;
      return .69 * chase + .18 * returnWave + .13 * swell;
    }
    for (const {mask, x, y, w, h, position, floor, range} of passes) {
      frame.globalAlpha = floor + range * exposure(position);
      frame.drawImage(mask, x, y, w, h);
    }
    frame.restore();
    for (const lamp of lamps) lamp.exposure = exposure(lamp.x / 1024);
    return lamps;
  };
}
