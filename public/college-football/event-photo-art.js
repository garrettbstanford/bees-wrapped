// The stadium selfie uses three fabric hues. Regions keep those hues from affecting the crowd and turf.
const garments = [
  {
    name:'jersey', region:'#f00', hue:[168, 216], midtone:.36,
    path:'M0 521 Q108 478 236 485 L436 576 502 771 375 959 354 1672 H0 Z M834 655 L941 664 V1352 L801 1308 731 835 Z',
  },
  {
    name:'shirt', region:'#0f0', hue:[234, 288], midtone:.39,
    path:'M321 929 L743 907 879 1054 941 1458 842 1672 H292 Z',
  },
  {
    name:'hat', region:'#00f', hue:[40, 83], midtone:.49,
    path:'M235 304 Q283 132 412 155 T566 304 L534 365 253 339 Z M556 582 Q589 427 726 402 T843 496 L807 556 605 625 Z M10 888 Q20 720 191 642 T422 775 L391 861 40 913 Z',
  },
];

const alternatePaths = {
  'mom-daughter': {
    jersey:'M0 625 L117 603 358 724 456 776 560 867 L565 1350 397 1483 340 1512 178 1672 H0 Z',
    shirt:'M486 848 L650 874 941 872 V1672 H360 L390 1465 451 1390 474 1115 Z',
    hat:'M425 623 C426 542 475 488 532 439 Q626 329 759 359 Q846 366 888 574 L796 556 729 564 578 525 508 612 Z',
  },
  friends: {
    jersey:'M0 649 L100 650 224 820 358 763 462 793 513 1099 491 1517 454 1638 332 1672 H0 Z',
    shirt:'M446 1021 L546 975 712 971 833 871 941 895 V1672 H549 L463 1513 438 1283 Z',
    hat:'M479 574 C503 503 562 413 676 416 Q803 406 858 525 L859 664 813 704 756 679 682 588 557 562 504 587 Z',
  },
};

// Each placement is a clear fabric panel at the photographed angle, measured on the 941 × 1672 source.
const shirtEmblems = {
  group: [
    { x:501, y:1178, width:177, height:116, angle:-.18, shear:.12 },
    { x:156, y:1450, width:196, height:130, angle:-.1, shear:-.15 },
  ],
  'mom-daughter': [
    { x:240, y:1162, width:218, height:143, angle:.05, shear:-.12 },
  ],
  friends: [
    { x:232, y:1135, width:233, height:149, angle:-.12, shear:-.14 },
  ],
};

const clamp = value => Math.max(0, Math.min(1, value));
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));

export function paintGamedaySelfie(canvas, image, colors, variant = 'group', emblem = null) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently:true });
  ctx.imageSmoothingQuality = 'high';   // the photo is painted smaller than it is stored
  ctx.drawImage(image, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);

  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const maskContext = mask.getContext('2d', { willReadFrequently:true });
  maskContext.scale(width / 941, height / 1672);
  maskContext.globalCompositeOperation = 'lighten';
  for (const garment of garments) {
    maskContext.fillStyle = garment.region;
    const path = alternatePaths[variant]?.[garment.name] ?? garment.path;
    maskContext.fill(new Path2D(path));
  }
  const regions = maskContext.getImageData(0, 0, width, height).data;
  const targets = garments.map(garment => rgb(colors[garment.name]));
  const pixels = imageData.data;
  const fabric = emblem ? new Uint8Array(width * height) : null;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (!regions[offset + 3]) continue;

    const red = pixels[offset] / 255, green = pixels[offset + 1] / 255, blue = pixels[offset + 2] / 255;
    const max = Math.max(red, green, blue), min = Math.min(red, green, blue);
    const chroma = max - min;
    if (chroma < .05) continue;

    const light = (max + min) / 2;
    const saturation = chroma / (1 - Math.abs(2 * light - 1));
    const hueSector = max === red ? (green - blue) / chroma :
      max === green ? 2 + (blue - red) / chroma : 4 + (red - green) / chroma;
    const hue = (hueSector * 60 + 360) % 360;
    for (const [channel, garment] of garments.entries()) {
      const coverage = regions[offset + channel] / 255;
      const [low, high] = garment.hue;
      const weight = coverage * clamp((saturation - .13) / .15) * clamp(Math.min(hue - low, high - hue) / 11);
      if (!weight) continue;
      if (fabric && garment.name !== 'hat') fabric[offset / 4] = Math.round(weight * 255);

      // Match the team hex at the fabric's midtone. Retain the original seams, highlights and mesh shadows.
      const midtone = garment.midtone;
      const shadow = Math.min(1, light / midtone);
      const highlight = Math.max(0, (light - midtone) / (1 - midtone));
      const target = targets[channel];
      for (let component = 0; component < 3; component++) {
        const shaded = target[component] * shadow + (255 - target[component]) * highlight;
        const index = offset + component;
        pixels[index] += (shaded - pixels[index]) * weight;
      }
      break;
    }
  }
  if (fabric && shirtEmblems[variant]) printShirtEmblems(imageData, fabric, emblem, shirtEmblems[variant]);
  ctx.putImageData(imageData, 0, 0);
}

function printShirtEmblems(imageData, fabric, emblem, placements) {
  const { width, height, data } = imageData;
  const overlay = document.createElement('canvas');
  overlay.width = width;
  overlay.height = height;
  const ctx = overlay.getContext('2d', { willReadFrequently:true });
  ctx.scale(width / 941, height / 1672);
  ctx.imageSmoothingQuality = 'high';

  for (const placement of placements) {
    const scale = Math.min(placement.width / emblem.naturalWidth, placement.height / emblem.naturalHeight);
    const w = emblem.naturalWidth * scale, h = emblem.naturalHeight * scale;
    ctx.save();
    ctx.translate(placement.x, placement.y);
    ctx.rotate(placement.angle);
    ctx.transform(1, 0, placement.shear, 1, 0, 0);
    ctx.drawImage(emblem, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  const ink = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < fabric.length; i++) {
    const offset = i * 4;
    const alpha = ink[offset + 3] * fabric[i] / (255 * 255);
    if (!alpha) continue;
    // Let shadow and mesh holes affect the print without flattening the approved emblem colors.
    const light = Math.max(data[offset], data[offset + 1], data[offset + 2]) / 255;
    const shade = .62 + .37 * light;
    for (let channel = 0; channel < 3; channel++) {
      const index = offset + channel;
      data[index] += (ink[index] * shade - data[index]) * alpha;
    }
  }
}

// Blurs RGBA pixels in place, for browsers whose canvas cannot blur by itself (Safari before 18): three box blurs
// each way, which reads as a Gaussian blur of standard deviation sigma, as the browser's own blur does. Colour is
// weighted by opacity, so an edge fades out rather than darkening, and the outermost pixels are held past the edges.
function blurPixels(data, width, height, sigma) {
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3];
    if (alpha === 255) continue;
    for (let channel = 0; channel < 3; channel++) data[offset + channel] = data[offset + channel] * alpha / 255;
  }
  const ideal = Math.sqrt(4 * sigma * sigma + 1);
  let narrow = Math.floor(ideal);
  if (narrow % 2 === 0) narrow--;
  const narrowPasses = Math.round((12 * sigma * sigma - 3 * narrow * narrow - 12 * narrow - 9) / (-4 * narrow - 4));
  const scratch = new Uint8ClampedArray(data.length);
  for (let pass = 0; pass < 3; pass++) {
    const radius = ((pass < narrowPasses ? narrow : narrow + 2) - 1) / 2;
    boxBlur(data, scratch, width, height, radius, 1, width);
    boxBlur(scratch, data, height, width, radius, width, 1);
  }
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3];
    if (alpha === 255 || !alpha) continue;
    for (let channel = 0; channel < 3; channel++) data[offset + channel] = data[offset + channel] * 255 / alpha;
  }
}

// One box blur along `lines` lines of `count` pixels, `step` pixels apart, the lines `lineStep` pixels apart
function boxBlur(source, target, count, lines, radius, step, lineStep) {
  const span = 2 * radius + 1, stride = step * 4;
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep * 4, end = start + (count - 1) * stride;
    let red = source[start] * (radius + 1), green = source[start + 1] * (radius + 1);
    let blue = source[start + 2] * (radius + 1), alpha = source[start + 3] * (radius + 1);
    for (let i = 1; i <= radius; i++) {
      const at = Math.min(start + i * stride, end);
      red += source[at]; green += source[at + 1]; blue += source[at + 2]; alpha += source[at + 3];
    }
    for (let i = 0, at = start; i < count; i++, at += stride) {
      target[at] = red / span; target[at + 1] = green / span; target[at + 2] = blue / span; target[at + 3] = alpha / span;
      const enter = Math.min(at + (radius + 1) * stride, end), leave = Math.max(at - radius * stride, start);
      red += source[enter] - source[leave]; green += source[enter + 1] - source[leave + 1];
      blue += source[enter + 2] - source[leave + 2]; alpha += source[enter + 3] - source[leave + 3];
    }
  }
}

// Whether canvas drawing can blur by itself (Safari before 18 cannot). Asked of the prototype: setting the property on
// a context that has none just adds a plain one, which reads back the same and blurs nothing.
const canvasBlurs = 'filter' in CanvasRenderingContext2D.prototype;

// Draws the part of a painted photo the backdrop shows (object-fit:cover, object-position:center 38%, within the
// frame) and blurs it as the backdrop's CSS blur did: clamp(5px, 1.65cqw, 9px) of the frame, before its scale.
// The canvas is half the frame's resolution, since the blur leaves nothing finer, with a margin all round where the
// blur fades out past the frame's edges as the filter's did; event-photos.css places the canvas over that margin.
function blurToFrame({ source, canvas }, [width, height]) {
  const sigma = Math.min(9, Math.max(5, width * .0165)), margin = Math.ceil(sigma * 3), scale = .5;
  canvas.width = Math.round((width + 2 * margin) * scale);
  canvas.height = Math.round((height + 2 * margin) * scale);
  canvas.style.setProperty('--margin', `${margin}px`);
  const cover = Math.max(width / source.width, height / source.height);
  const shownWidth = width / cover, shownHeight = height / cover;
  const shown = [(source.width - shownWidth) / 2, (source.height - shownHeight) * .38, shownWidth, shownHeight];
  const ctx = canvas.getContext('2d', { willReadFrequently:!canvasBlurs });
  if (canvasBlurs) ctx.filter = `blur(${sigma * scale}px)`;
  ctx.drawImage(source, ...shown, margin * scale, margin * scale, width * scale, height * scale);
  if (canvasBlurs) return;
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  blurPixels(pixels.data, canvas.width, canvas.height, sigma * scale);
  ctx.putImageData(pixels, 0, 0);
}

// A moment's work between frames, or a little later where the browser has no idle callbacks
const idle = () => new Promise(resolve => window.requestIdleCallback ? requestIdleCallback(resolve, { timeout:1500 }) :
  setTimeout(resolve, 60));

// The photos behind the chapter are blurred once here, rather than by a CSS blur filter that was drawn again for
// every frame on screen and every frame of a photo sliding in. Each photo is recoloured at a quarter of its size,
// since the blur leaves no detail that fine, and each is a separate moment of work between frames.
export async function mountGamedayBackdrops(backdrop, { red, paper }, emblemUrl, signal) {
  let emblemReady = Promise.resolve(null);
  if (emblemUrl) {
    const emblem = new Image();
    if (emblemUrl.origin !== location.origin) emblem.crossOrigin = 'anonymous';
    emblem.src = emblemUrl.href;
    emblemReady = emblem.decode().then(() => emblem, () => null);
  }
  const painted = [];
  let size = null;
  // A new frame size (a turned phone, a resized window) blurs them again to fit
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height || (size && Math.abs(width - size[0]) < 4 && Math.abs(height - size[1]) < 4)) return;
    size = [width, height];
    painted.forEach(item => blurToFrame(item, size));
  });
  if (signal?.aborted) return;
  resize.observe(backdrop);
  signal?.addEventListener('abort', () => {
    resize.disconnect();
    for (const {source, canvas} of painted) {
      source.width = source.height = canvas.width = canvas.height = 0;
      canvas.remove();
    }
    painted.length = 0;
  }, {once:true});
  for (const variant of ['group', 'mom-daughter', 'friends']) {
    if (signal?.aborted) break;
    const file = variant === 'group' ? '' : `-${variant}`;
    let image;
    try {
      // Decoded as a bitmap, which the browser does away from the page's own thread, and which drawing then uses
      // as it is rather than decoding the photo again. A browser that makes no bitmaps, or fails to make this one,
      // has the photo as an <img>, as before, decoded on the page's thread as it is drawn. The page holds none of these
      // photos beforehand, so the <img> asks the site as the fetch did; a chapter left in the meantime asks for none.
      const url = new URL(`art/gameday-selfie${file}-night-backdrop.webp`, import.meta.url);
      const picture = () => {
        const image = new Image();
        image.src = url;
        return image.decode().then(() => image);
      };
      const photo = !window.createImageBitmap ? picture() : fetch(url, {signal})
        .then(response => response.ok ? response.blob() : Promise.reject(response.status))
        .then(blob => createImageBitmap(blob))
        .catch(error => signal?.aborted ? Promise.reject(error) : picture());
      image = await photo;
      const emblem = await emblemReady;
      await idle();
      if (signal?.aborted) break;
      const source = document.createElement('canvas');
      source.width = Math.round(image.width / 4);
      source.height = Math.round(image.height / 4);
      paintGamedaySelfie(source, image, { jersey:red, shirt:paper, hat:red }, variant, emblem);
      const item = { source, canvas:document.createElement('canvas') };
      if (size) blurToFrame(item, size);
      painted.push(item);
      item.canvas.dataset.photo = variant;
      item.canvas.classList.toggle('is-current', !backdrop.firstElementChild);
      backdrop.append(item.canvas);
    } catch {
      // A missing photo leaves the remaining slides or the base gradient available.
    } finally {
      image?.close?.();   // a bitmap; the <img> it falls back to has nothing to close
    }
  }
}
