import { promptly, slicer, softEdge, spareTime } from './loadout-art.js';
import { drawStadiumAir } from './loadout-stadium.js';

function drawImage(ink, image, x, y, width, height, cover = false, alignX = .5, alignY = .5) {
  const sourceWidth = image?.naturalWidth ?? image?.width;
  const sourceHeight = image?.naturalHeight ?? image?.height;
  if (!sourceWidth || !sourceHeight) return false;
  if (image.currentSrc) {
    const url = new URL(image.currentSrc);
    if (url.origin !== location.origin && url.protocol !== 'data:' && image.crossOrigin !== 'anonymous') return false;
  }
  const scale = (cover ? Math.max : Math.min)(width / sourceWidth, height / sourceHeight);
  const drawnWidth = sourceWidth * scale;
  const drawnHeight = sourceHeight * scale;
  ink.drawImage(image, x + (width - drawnWidth) * alignX, y + (height - drawnHeight) * alignY, drawnWidth, drawnHeight);
  return true;
}

async function softenVenueEdges(ink, pause) {
  // The picker's soft edges (loadout-art.js) on the cropped venue, before the fan, gear and type go on.
  const {width, height} = ink.canvas;
  const edge = await softEdge((edge, w, h) => edge.drawImage(ink.canvas, 0, 0, w, h), width, height, {}, pause);
  ink.drawImage(edge, 0, 0, width, height);
}

async function loadArt(path) {
  if (!path) return null;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = new URL(path, import.meta.url);
  return image.decode().then(() => image, () => null);
}

// The shirt is read as pixels: fetched as a file and decoded from that, away from the page's thread where the
// browser can, so drawing it costs no decode in a slice of its own.
function loadPixels(path) {
  if (!window.createImageBitmap) return loadArt(path);
  return fetch(new URL(path, import.meta.url))
    .then(response => response.ok ? response.blob() : Promise.reject(response.status))
    .then(file => createImageBitmap(file))
    .catch(() => loadArt(path));
}

async function renderFanAvatar(season, headless = false) {
  const [template, mark] = await Promise.all([
    loadPixels(headless ? 'art/loadout/avatar-fan-shirt-headless.webp' : 'art/loadout/avatar-fan-shirt.webp'),
    loadArt(season.artwork?.emblem).then(image => image ?? loadArt(season.artwork?.openingEmblem)),
  ]);
  const source = template ?? (headless ? await loadPixels('art/loadout/avatar-fan-shirt.webp') : null);
  if (!source) return null;
  // Dyed between the frames of the questions, well before the post needs it.
  const pause = slicer();
  await pause();
  const canvas = document.createElement('canvas');
  canvas.width = source.naturalWidth ?? source.width;
  canvas.height = source.naturalHeight ?? source.height;
  const ink = canvas.getContext('2d', {willReadFrequently:true});
  ink.fillStyle = season.colors.red;
  ink.fillRect(0, 0, 1, 1);
  const teamColor = ink.getImageData(0, 0, 1, 1).data;
  ink.clearRect(0, 0, 1, 1);
  ink.drawImage(source, 0, 0);
  if (!template && headless) ink.clearRect(0, 0, canvas.width, Math.round(canvas.height * .6));
  ink.clearRect(0, Math.round(canvas.height * .94), canvas.width, canvas.height);
  await pause();
  const pixels = ink.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (i % 65536 === 0) await pause();
    if (pixels.data[i + 3] < 20) {
      pixels.data[i + 3] = 0;
      continue;
    }
    const red = pixels.data[i], green = pixels.data[i + 1], blue = pixels.data[i + 2];
    // Green isolates the fabric from the neutral face and keeps the shirt folds visible.
    const coverage = Math.max(0, Math.min(1, (green - Math.max(red, blue) - 6) / 32));
    if (!coverage) continue;
    const shade = .28 + .72 * green / 190;
    const shine = Math.max(0, (green - 200) / 255) * .65;
    for (let channel = 0; channel < 3; channel++) {
      const tint = teamColor[channel] * shade + (255 - teamColor[channel]) * shine;
      pixels.data[i + channel] += (tint - pixels.data[i + channel]) * coverage;
    }
  }
  await pause();
  ink.putImageData(pixels, 0, 0);
  source.close?.();
  if (mark) {
    const {width, height} = canvas;
    ink.shadowColor = season.colors.paper;
    ink.shadowBlur = 2;
    drawImage(ink, mark, width * .34, height * .75, width * .32, height * .15);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .92));
  return blob ? URL.createObjectURL(blob) : null;
}

function setupPhotoCrop(slide, input, onCrop, onError) {
  const dialog = slide.querySelector('.loadout-photo-editor');
  const canvas = dialog.querySelector('.loadout-crop-preview');
  const ink = canvas.getContext('2d');
  const style = getComputedStyle(slide);
  canvas.width = 360;
  canvas.height = Math.round(canvas.width * parseFloat(style.getPropertyValue('--loadout-photo-head-height')) /
    parseFloat(style.getPropertyValue('--loadout-photo-head-width')));
  const pointers = new Map();
  const MOST_ZOOM = 3;
  let source, photoRequest = 0, offsetX, offsetY, zoom;

  // A phone photo is 12 to 48 megapixels: 48 to 190 MB once decoded, more than some phones allow the whole page.
  // The crop never shows more of it than fills the editor at its closest zoom, so it keeps a copy that size, capped at
  // 4 megapixels for a panorama, and lets the photo go at once.
  function cropCopy(image) {
    const width = image.naturalWidth, height = image.naturalHeight;
    const shrink = Math.min(1, MOST_ZOOM * Math.max(canvas.width / width, canvas.height / height),
      Math.sqrt(4e6 / (width * height)));
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(width * shrink));
    copy.height = Math.max(1, Math.round(height * shrink));
    const copyInk = copy.getContext('2d');
    copyInk.imageSmoothingQuality = 'high';
    copyInk.drawImage(image, 0, 0, copy.width, copy.height);
    return copy;
  }
  function releaseSource() {
    if (source) source.width = source.height = 0;
    source = null;
  }

  function drawCrop() {
    const {width, height} = canvas;
    const scale = Math.max(width / source.width, height / source.height) * zoom;
    const imageWidth = source.width * scale, imageHeight = source.height * scale;
    const limitX = Math.max(0, (imageWidth - width) / 2), limitY = Math.max(0, (imageHeight - height) / 2);
    offsetX = Math.max(-limitX, Math.min(limitX, offsetX));
    offsetY = Math.max(-limitY, Math.min(limitY, offsetY));
    ink.clearRect(0, 0, width, height);
    ink.save();
    ink.beginPath();
    ink.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    ink.clip();
    ink.drawImage(source, (width - imageWidth) / 2 + offsetX, (height - imageHeight) / 2 + offsetY, imageWidth, imageHeight);
    ink.restore();
  }

  input.addEventListener('change', async () => {
    const selected = input.files[0];
    input.value = '';
    if (!selected) return;
    const request = ++photoRequest;
    const url = URL.createObjectURL(selected);
    const candidate = new Image();
    candidate.src = url;
    try {
      await candidate.decode();
      if (request !== photoRequest || !slide.matches('.active.has-loadout')) return;
      // Drawn upright: the photo's own orientation applies when it is drawn, as when it is shown.
      const copy = cropCopy(candidate);
      releaseSource();
      source = copy;
      offsetX = offsetY = 0;
      zoom = 1;
      drawCrop();
      dialog.showModal();
    } catch {
      if (request === photoRequest) onError();
    } finally {
      // The full-size decode goes with the image's address.
      candidate.removeAttribute('src');
      URL.revokeObjectURL(url);
    }
  });
  function cropPoint({clientX, clientY}) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (clientX - bounds.left) * canvas.width / bounds.width - canvas.width / 2,
      y: (clientY - bounds.top) * canvas.height / bounds.height - canvas.height / 2,
    };
  }

  // Keep the same part of the photo under the pinch midpoint as it moves and scales.
  function zoomCrop(factor, before = {x:0, y:0}, after = before) {
    const next = Math.min(MOST_ZOOM, Math.max(1, zoom * factor));
    const ratio = next / zoom;
    offsetX = after.x + (offsetX - before.x) * ratio;
    offsetY = after.y + (offsetY - before.y) * ratio;
    zoom = next;
    drawCrop();
  }

  dialog.querySelector('.loadout-crop-close').addEventListener('click', () => closeCrop());
  const [zoomOut, zoomIn] = dialog.querySelectorAll('.loadout-crop-zoom');
  zoomOut.addEventListener('click', () => zoomCrop(1 / 1.2));
  zoomIn.addEventListener('click', () => zoomCrop(1.2));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeCrop();
  });
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    closeCrop(true);
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, cropPoint(event));
  });
  canvas.addEventListener('pointermove', event => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const after = cropPoint(event);
    pointers.set(event.pointerId, after);
    if (pointers.size === 1) {
      offsetX += after.x - before.x;
      offsetY += after.y - before.y;
      drawCrop();
      return;
    }
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
    const beforeDistance = Math.hypot(before.x - other.x, before.y - other.y);
    const afterDistance = Math.hypot(after.x - other.x, after.y - other.y);
    zoomCrop(afterDistance / Math.max(1, beforeDistance),
      {x:(before.x + other.x) / 2, y:(before.y + other.y) / 2},
      {x:(after.x + other.x) / 2, y:(after.y + other.y) / 2});
  });
  canvas.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));
  canvas.addEventListener('wheel', event => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    zoomCrop(Math.exp(-event.deltaY * .01), cropPoint(event));
  }, {passive:false});
  canvas.addEventListener('keydown', event => {
    if (['+', '=', '-'].includes(event.key)) {
      event.preventDefault();
      zoomCrop(event.key === '-' ? 1 / 1.1 : 1.1);
      return;
    }
    const shift = {ArrowLeft:[-12,0], ArrowRight:[12,0], ArrowUp:[0,-12], ArrowDown:[0,12]}[event.key];
    if (!shift) return;
    event.preventDefault();
    offsetX += shift[0];
    offsetY += shift[1];
    drawCrop();
  });
  function closeCrop(apply = false) {
    if (apply && source) onCrop(canvas.toDataURL('image/png'));
    releaseSource();
    pointers.clear();
    ink.clearRect(0, 0, canvas.width, canvas.height);
    dialog.close(apply ? 'apply' : 'cancel');
  }
}

function setupPostReactions(slide) {
  const like = slide.querySelector('.loadout-post-like');
  like.addEventListener('click', () => {
    const liked = like.getAttribute('aria-pressed') !== 'true';
    like.setAttribute('aria-pressed', String(liked));
    like.setAttribute('aria-label', liked ? 'Unlike' : 'Like');
  });
  const comments = slide.querySelector('.loadout-comments');
  const form = comments.querySelector('form');
  const list = comments.querySelector('.loadout-comment-list');
  const input = comments.querySelector('.loadout-comment-input');
  slide.querySelector('.loadout-post-comment').addEventListener('click', () => comments.showModal());
  comments.querySelector('.loadout-comments-done').addEventListener('click', () => comments.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
    list.hidden = false;
    input.value = '';
    input.focus();
  });
}

export function setupGamedayResult(slide, season, venueReady) {
  const art = slide.querySelector('.loadout-post-art');
  const cheer = art.querySelector('.loadout-post-cheer');
  cheer.textContent = `Go ${season.mascot || season.shortTeam || season.team}!`;
  const portrait = slide.querySelector('.loadout-portrait');
  const avatar = portrait.querySelector('.loadout-avatar');
  const body = portrait.querySelector('.loadout-avatar-body');
  const face = portrait.querySelector('.loadout-face');
  const photo = face.querySelector('.loadout-face-photo');
  const chip = face.querySelector('.loadout-face-chip');
  const input = portrait.querySelector('.loadout-face-file');
  const save = slide.querySelector('.loadout-result-actions .pack-save');
  const share = slide.querySelector('.loadout-result-actions .pack-share');
  const status = slide.querySelector('.loadout-result-status');
  let revision = 0, frame, file;
  slide.storyShareFile = () => file;
  const fanAvatar = renderFanAvatar(season).then(src => {
    if (src) avatar.src = src;
  }).catch(() => {});
  const fanBody = renderFanAvatar(season, true).then(src => {
    if (src) body.src = src;
  }).catch(() => {});

  // The picture to save or share is drawn a stage at a time in spare moments, from the post's reveal on, and given up
  // as soon as the post changes again (stale): each picture that loads into the post asks for a new one.
  async function makeFile(stale = () => false) {
    const hasPhoto = !photo.hidden;
    const figure = hasPhoto ? body : avatar;
    const [, lighting] = await Promise.all([hasPhoto ? fanBody : fanAvatar, venueReady()]);
    const background = art.querySelector('.loadout-post-venue:not([hidden])');
    const props = ['gear', 'snacks'].map(kind => art.querySelector(`[data-kind="${kind}"]`));
    const propArt = props.map(prop => prop?.querySelector('img, canvas:not([hidden])'));
    await Promise.all([
      document.fonts.load('italic 900 100px Barlow').catch(() => []),
      ...[figure, background, ...propArt, hasPhoto ? photo : null]
        .filter(image => image instanceof HTMLImageElement)
        .map(image => image.decode().catch(() => {})),
    ]);
    await spareTime();
    if (stale()) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    try {
      // Drawn where it is read: its edges are softened from its own pixels, and the file is made from them.
      const ink = canvas.getContext('2d', {willReadFrequently:true});
      const {width, height} = canvas;
      ink.fillStyle = season.colors.background;
      ink.fillRect(0, 0, width, height);
      const stadium = art.classList.contains('is-stadium');
      if (background && !(stadium && lighting)) {
        const [x, y] = getComputedStyle(background).objectPosition.split(' ').map(value => parseFloat(value) / 100);
        const view = getComputedStyle(background.parentElement);
        const zoom = Number(view.getPropertyValue('--venue-zoom')) || 1;
        const anchor = Number(view.getPropertyValue('--venue-anchor-x')) || 0;
        drawImage(ink, background, width * (1 - zoom) * anchor, 0, width * zoom, height * zoom, true, x, y);
      }
      if (stadium) drawStadiumAir(ink, width, height, 0, season.colors, lighting);
      // The post is up and its buttons wait for this: its soft edge is made in prompt slices, not in the page's rests.
      const pause = promptly();
      await pause();
      if (stale()) return null;
      if (background || stadium) await softenVenueEdges(ink, pause);
      if (stale()) return null;
      const css = getComputedStyle(slide);
      const shade = ink.createLinearGradient(0, 0, 0, height);
      shade.addColorStop(0, css.getPropertyValue('--loadout-post-shade-top').trim() || '#09070be0');
      shade.addColorStop(.45, '#09070b25');
      shade.addColorStop(1, '#09070bd9');
      ink.fillStyle = shade;
      ink.fillRect(0, 0, width, height);

      ink.fillStyle = season.colors.paper;
      const fraction = name => parseFloat(css.getPropertyValue(name)) / 100;
      const titleSize = width * .113;
      const titleY = height * fraction('--loadout-post-title-y');
      ink.font = `italic 900 ${titleSize}px Barlow, sans-serif`;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.shadowColor = season.colors.red;
      ink.shadowBlur = titleSize * .21;
      ink.fillText('YOUR GAMEDAY', width / 2, titleY - titleSize * .415, width * .97);
      ink.fillText('IS SET!', width / 2, titleY + titleSize * .415, width * .97);
      ink.shadowBlur = 0;

      const size = width * fraction('--loadout-portrait-size');
      const avatarX = (width - size) / 2;
      const avatarY = height * fraction('--loadout-portrait-y') - size / 2;
      drawImage(ink, figure, avatarX, avatarY, size, size);
      ink.font = '700 44px Barlow, sans-serif';
      for (const [index, angle] of [-14, 14].entries()) {
        const kind = index === 0 ? 'gear' : 'snack';
        const itemWidth = width * fraction(`--loadout-${kind}-size`);
        const itemHeight = width * .38;
        ink.save();
        ink.translate(width * fraction(`--loadout-${kind}-x`), height * fraction(`--loadout-${kind}-y`));
        ink.rotate(angle * Math.PI / 180);
        if (!drawImage(ink, propArt[index], -itemWidth / 2, -itemHeight / 2, itemWidth, itemHeight)) {
          ink.fillText(props[index]?.textContent ?? '', 0, 0, itemWidth);
        }
        ink.restore();
      }

      if (hasPhoto) {
        const faceWidth = size * fraction('--loadout-photo-head-width');
        const faceHeight = size * fraction('--loadout-photo-head-height');
        const faceY = avatarY + size * fraction('--loadout-photo-head-y');
        ink.save();
        ink.beginPath();
        ink.ellipse(width / 2, faceY, faceWidth / 2, faceHeight / 2, 0, 0, Math.PI * 2);
        ink.clip();
        drawImage(ink, photo, (width - faceWidth) / 2, faceY - faceHeight / 2, faceWidth, faceHeight, true);
        ink.restore();
      }

      const cheerSize = width * Number(css.getPropertyValue('--loadout-post-cheer-scale'));
      const cheerY = height * (1 - fraction('--loadout-post-cheer-bottom')) - cheerSize / 2;
      ink.font = `italic 900 ${cheerSize}px Barlow, sans-serif`;
      ink.fillStyle = season.colors.paper;
      ink.shadowColor = '#000a';
      ink.shadowBlur = 10;
      ink.fillText(cheer.textContent, width / 2, cheerY, width * .88);

      await spareTime();
      if (stale()) return null;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      return blob ? new File([blob], 'my-gameday-loadout.png', {type:'image/png'}) : null;
    } finally {
      canvas.width = canvas.height = 0;
    }
  }

  function refresh() {
    if (!slide.matches('.active.has-loadout')) return;
    const request = ++revision;
    file = null;
    save.disabled = share.disabled = true;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(async () => {
      const rendered = await makeFile(() => request !== revision || !slide.matches('.active.has-loadout')).catch(() => null);
      if (request !== revision || !slide.classList.contains('has-loadout')) return;
      file = rendered;
      save.disabled = share.disabled = !file;
      if (!file) status.textContent = 'The loadout image is temporarily unavailable.';
    });
  }

  face.addEventListener('click', () => input.click());
  setupPhotoCrop(slide, input, src => {
    photo.src = src;
    photo.hidden = false;
    avatar.hidden = true;
    body.hidden = false;
    face.classList.add('has-photo');
    face.setAttribute('aria-label', 'Change your gameday photo');
    status.textContent = 'Photo added on this device.';
    refresh();
  }, () => {
    chip.textContent = 'Choose another photo';
    status.textContent = 'That image couldn’t be opened.';
  });
  setupPostReactions(slide);
  for (const dialog of slide.querySelectorAll('.loadout-post-dialog')) {
    for (const event of ['pointerdown', 'keydown', 'wheel']) {
      dialog.addEventListener(event, e => e.stopPropagation());
    }
  }

  function download(image) {
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.href = url;
    link.download = image.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    status.textContent = 'Gameday loadout download started.';
  }

  save.addEventListener('click', () => {
    if (file) download(file);
  });
  share.addEventListener('click', async () => {
    if (!file) return;
    if (window.storyTheme.shareCurrentChapter?.(slide)) return;
    const image = file;
    const attachment = { files:[image] };
    if (!navigator.canShare?.(attachment)) {
      download(image);
      return;
    }
    const payload = { title:'My gameday loadout', text:'Check out my gameday loadout!', ...attachment };
    try {
      await navigator.share(navigator.canShare(payload) ? payload : attachment);
    } catch (error) {
      if (error.name !== 'AbortError') download(image);
    }
  });

  art.addEventListener('load', refresh, {capture:true});
  art.addEventListener('error', refresh, {capture:true});
  return {
    refresh,
    park() {
      revision++;
      cancelAnimationFrame(frame);
      file = null;
      save.disabled = share.disabled = true;
    },
  };
}
