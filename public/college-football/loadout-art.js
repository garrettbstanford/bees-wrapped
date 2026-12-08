export function canvasAt(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function fitMark(ink, image, x, y, width, height) {
  const scale = Math.min(width / image.width, height / image.height);
  const w = image.width * scale, h = image.height * scale;
  ink.drawImage(image, x - w / 2, y - h / 2, w, h);
}

export async function firstImage(paths, loadArt) {
  for (const path of new Set(paths.filter(Boolean))) {
    const image = await loadArt(path);
    if (image) return image;
  }
  return null;
}

// The venues are dressed in the team's colors and lit while the recap plays other chapters. That work runs in
// short slices between their frames, so no chapter stutters for it. Each slice lasts while the browser says the
// moment is spare, up to a few milliseconds; where it can't say (Safari), a few milliseconds after a short timer. A
// page that never rests still gets a slice every so often, and much more often once the loadout itself is waiting.
let urgent = false;
export function hurry() { urgent = true; }

// Hold the next slice of image work until the cards have settled. This also
// covers an idle callback scheduled just before the finger touched the screen.
let swipeFinished, finishSwipe;
export function setLocationMoving(moving) {
  if (moving && !swipeFinished) swipeFinished = new Promise(resolve => { finishSwipe = resolve; });
  if (!moving && swipeFinished) {
    finishSwipe();
    swipeFinished = finishSwipe = null;
  }
}

export function spareTime() {
  return new Promise(resolve => {
    const begin = deadline => {
      if (swipeFinished) { resolve(swipeFinished.then(spareTime)); return; }
      const budget = deadline && !deadline.didTimeout ? Math.min(12, deadline.timeRemaining()) : urgent ? 14 : 8;
      const end = performance.now() + Math.max(2, budget);
      resolve(() => performance.now() < end);
    };
    if (window.requestIdleCallback) requestIdleCallback(begin, { timeout:urgent ? 60 : 900 });
    else setTimeout(begin, urgent ? 0 : 40);
  });
}

// For one long piece of work: it awaits pause() as often as it likes, and pause waits for spare time only once the
// slice it is in has been spent.
export function slicer() {
  let free = () => false;
  return async () => {
    if (!free()) free = await spareTime();
  };
}

// Runs step(i) for each i below count, slice by slice.
export async function inSlices(count, step, pause = slicer()) {
  for (let i = 0; i < count; i++) {
    await pause();
    step(i);
  }
}

// ---------- The picker's soft edges ----------
// The venue is in focus in the middle of the screen and goes a little soft toward its sides: within about a tenth
// of the frame of each edge the picture fades into a blurred copy of itself. That copy is drawn once per venue and
// frame size, small (it is blurred), with the fade in its alpha, and laid over the venue: a still picture the phone
// only composites, where a filter over the venue would blur the whole screen again every frame its lights move.
const EDGE = { blurX:.018, blurY:.012, inset:.115, feather:.04 };   // fractions of the frame's width and height

function erf(x) {
  const t = 1 / (1 + .3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x);
  return x < 0 ? -y : y;
}
// How much of the sharp picture shows at a fraction t across the frame: a box from the inset to the far inset,
// its sides feathered over a Gaussian.
export function edgeKeep(t) {
  const { inset, feather } = EDGE, cdf = x => .5 * (1 + erf(x / (feather * Math.SQRT2)));
  return cdf(t - inset) - cdf(t - (1 - inset));
}

// Three box blurs in a row stand in for a Gaussian: radii for a standard deviation of sigma pixels.
function boxRadii(sigma) {
  const ideal = Math.sqrt(4 * sigma * sigma + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower--;
  const lowerPasses = Math.round((12 * sigma * sigma - 3 * lower * lower - 12 * lower - 9) / (-4 * lower - 4));
  return [0, 1, 2].map(pass => ((pass < lowerPasses ? lower : lower + 2) - 1) / 2);
}
function boxLine(source, target, start, stride, length, radius) {
  const scale = 1 / (2 * radius + 1), last = length - 1;
  let sum = (radius + 1) * source[start];
  for (let k = 0; k < radius; k++) sum += source[start + Math.min(k, last) * stride];
  for (let i = 0; i < length; i++) {
    sum += source[start + Math.min(i + radius, last) * stride] - source[start + Math.max(i - radius - 1, 0) * stride];
    target[start + i * stride] = sum * scale;
  }
}
// Blurs RGB in place (edges repeat outward), sigmaX and sigmaY in pixels.
export function blurPixels(data, width, height, sigmaX, sigmaY) {
  const plane = new Float32Array(width * height), spare = new Float32Array(width * height);
  const across = boxRadii(Math.max(.01, sigmaX)), down = boxRadii(Math.max(.01, sigmaY));
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < plane.length; i++) plane[i] = data[4 * i + c];
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < height; y++) boxLine(plane, spare, y * width, 1, width, across[pass]);
      for (let x = 0; x < width; x++) boxLine(spare, plane, x, width, height, down[pass]);
    }
    for (let i = 0; i < plane.length; i++) data[4 * i + c] = plane[i];
  }
}

// The soft edge for a picture drawn as draw(ink, width, height) fills a view of viewWidth × viewHeight CSS pixels,
// placed at (frameX, frameY) in a frame of frameWidth × frameHeight (the venue's card: a view can be zoomed past
// it). Returns a small canvas the size of the view, to be stretched over it.
export function softEdge(draw, viewWidth, viewHeight, { frameX = 0, frameY = 0, frameWidth = viewWidth, frameHeight = viewHeight } = {}) {
  const scale = Math.min(.5, 384 / Math.max(viewWidth, viewHeight));
  const width = Math.max(8, Math.round(viewWidth * scale)), height = Math.max(8, Math.round(viewHeight * scale));
  const canvas = canvasAt(width, height);
  const ink = canvas.getContext('2d', { willReadFrequently:true });
  // It is blurred next, so a quick reduction does; the finest is slow at this scale.
  ink.imageSmoothingQuality = 'medium';
  draw(ink, width, height);
  const pixels = ink.getImageData(0, 0, width, height);
  blurPixels(pixels.data, width, height, EDGE.blurX * frameWidth * scale, EDGE.blurY * frameHeight * scale);
  const keepX = Float32Array.from({ length:width }, (_, x) => edgeKeep((frameX + (x + .5) / scale) / frameWidth));
  const keepY = Float32Array.from({ length:height }, (_, y) => edgeKeep((frameY + (y + .5) / scale) / frameHeight));
  for (let y = 0, p = 3; y < height; y++) {
    for (let x = 0; x < width; x++, p += 4) pixels.data[p] = 255 * (1 - keepX[x] * keepY[y]);
  }
  ink.putImageData(pixels, 0, 0);
  return canvas;
}

// Draws image as object-fit: cover does into a box, with the object-position fractions alignX and alignY.
export function drawCover(ink, image, x, y, width, height, alignX = .5, alignY = .5) {
  const sourceWidth = image.naturalWidth || image.videoWidth || image.width;
  const sourceHeight = image.naturalHeight || image.videoHeight || image.height;
  if (!sourceWidth || !sourceHeight) return false;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawnWidth = sourceWidth * scale, drawnHeight = sourceHeight * scale;
  ink.drawImage(image, x + (width - drawnWidth) * alignX, y + (height - drawnHeight) * alignY, drawnWidth, drawnHeight);
  return true;
}
