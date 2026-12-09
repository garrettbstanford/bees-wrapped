import { createRoomLighting } from './fan-cave-lighting.js';
import { canvasAt, fitMark, firstImage, slicer } from './loadout-art.js';

async function screenContent(season, stadium, loadArt) {
  const still = await loadArt(season.gamedayLoadout?.fanCaveScreen);
  if (still) return { image:still, supplied:true };
  const athlete = season.athletes?.find(athlete => athlete.action);
  const action = await loadArt(athlete?.action);
  if (action) return { image:action, focus:athlete.focus };
  const image = await firstImage([stadium, season.artwork?.openingStadium, season.artwork?.stadium], loadArt);
  return { image };
}

// Both the still renderer and the video use these four inside corners of the bezel.
const television = {
  width:320, height:180,
  left:{x:245, top:515, bottom:705},
  right:{x:575, top:506, bottom:706},
};

async function drawScreen(room, { image, focus = [.5, .5], supplied }, mark, season, pause) {
  const {width, height, left, right} = television;
  const screen = canvasAt(width * 2, height * 2);
  const ink = screen.getContext('2d');
  ink.scale(2, 2);
  const team = season.shortTeam || season.team;
  if (image) {
    const scale = Math.max(width / image.width, height / image.height);
    const w = width / scale, h = height / scale;
    const x = Math.max(0, Math.min(image.width - w, image.width * focus[0] - w / 2));
    const y = Math.max(0, Math.min(image.height - h, image.height * focus[1] - h / 2));
    ink.globalAlpha = .87;
    ink.drawImage(image, x, y, w, h, 0, 0, width, height);
    ink.globalAlpha = 1;
  } else {
    const backdrop = ink.createLinearGradient(0, 0, width, height);
    backdrop.addColorStop(0, season.colors.deep || season.colors.red);
    backdrop.addColorStop(1, '#17181b');
    ink.fillStyle = backdrop;
    ink.fillRect(0, 0, width, height);
    if (mark) fitMark(ink, mark, width / 2, 77, 100, 54);
    else {
      ink.font = '800 27px Barlow, sans-serif';
      ink.textAlign = 'center';
      ink.fillStyle = '#fff8ed';
      ink.fillText(team, width / 2, 87, width - 42);
    }
  }
  if (!supplied) {
    const caption = [team, season.season, 'FOOTBALL'].filter(Boolean).join('  ·  ');
    ink.font = '700 11px Barlow, sans-serif';
    const w = Math.min(width - 24, Math.ceil(ink.measureText(caption).width) + 18);
    ink.fillStyle = 'rgba(20,22,23,.89)';
    ink.fillRect(11, height - 28, w, 18);
    ink.fillStyle = season.colors.red;
    ink.fillRect(11, height - 28, 3, 18);
    ink.fillStyle = '#f5f1e8';
    ink.textAlign = 'left';
    ink.textBaseline = 'middle';
    ink.fillText(caption, 19, height - 19, w - 15);
  }
  const glass = ink.createLinearGradient(0, height, width, 0);
  glass.addColorStop(0, 'rgba(16,15,20,.13)');
  glass.addColorStop(.65, 'rgba(105,112,118,.03)');
  glass.addColorStop(1, 'rgba(244,247,250,.09)');
  ink.fillStyle = glass;
  ink.fillRect(0, 0, width, height);
  // The photographed bezel has vertical sides. Their apparent heights give
  // the perspective scale for each column of the flat broadcast image.
  const span = right.x - left.x;
  const farHeight = left.bottom - left.top;
  const nearHeight = right.bottom - right.top;
  let sourceX = 0;
  for (let column = 0; column < span; column++) {
    if (column % 110 === 0) await pause();
    const center = (column + .5) / span;
    const top = left.top + (right.top - left.top) * center;
    const heightAtCenter = farHeight + (nearHeight - farHeight) * center;
    const end = (column + 1) / span;
    const sourceEnd = screen.width * end * nearHeight / (farHeight + (nearHeight - farHeight) * end);
    room.drawImage(screen, sourceX, 0, sourceEnd - sourceX, screen.height,
      left.x + column, top, 1, heightAtCenter);
    sourceX = sourceEnd;
  }
  return screen;
}

function createTelevisionPlayer(source, room) {
  const {width, height, left, right} = television;
  const screen = document.createElement('div');
  screen.className = 'fan-cave-tv';
  screen.setAttribute('aria-hidden', 'true');
  screen.style.width = width + 'px';
  screen.style.height = height + 'px';
  const video = document.createElement('video');
  video.muted = video.defaultMuted = true;
  video.playsInline = true;
  video.loop = true;
  video.disablePictureInPicture = true;
  video.preload = 'none';
  screen.append(video);
  video.addEventListener('playing', () => screen.classList.add('is-playing'));
  video.addEventListener('error', () => screen.classList.remove('is-playing'));

  // Perspective scales the right edge to its photographed height. Translation
  // and scale then follow the room image's responsive cover crop.
  const leftHeight = left.bottom - left.top;
  const depth = leftHeight / (right.bottom - right.top);
  const stretch = (right.x - left.x) * depth / width;
  const slope = (right.top - left.top) * depth / width;
  const projection = `matrix3d(${stretch},${slope},0,${(depth - 1) / width},0,${leftHeight / height},0,0,0,0,1,0,0,0,0,1)`;
  let image, running = false;
  function fit() {
    if (!image) return;
    const {clientWidth:w, clientHeight:h} = image.parentElement;
    const scale = Math.max(w / room.width, h / room.height);
    const [px, py] = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100);
    const x = (w - room.width * scale) * px + left.x * scale;
    const y = (h - room.height * scale) * py + left.top * scale;
    screen.style.transform = `translate(${x}px,${y}px) scale(${scale}) ${projection}`;
  }
  const resize = new ResizeObserver(fit);
  function sync(target, play) {
    const moved = target !== image;
    if (moved) {
      resize.disconnect();
      image = target;
      if (image) {
        image.parentElement.append(screen);
        fit();
        resize.observe(image.parentElement);
      } else {
        screen.remove();
        screen.classList.remove('is-playing');
      }
    }
    if (running === play && !moved) return;
    running = play;
    if (play) {
      if (!video.hasAttribute('src')) video.src = new URL(source, import.meta.url).href;
      video.play().catch(error => {
        if (error.name !== 'AbortError') screen.classList.remove('is-playing');
      });
    } else video.pause();
  }
  return {sync, frame:() => screen.classList.contains('is-playing') ? video : null};
}

// The cropped mask follows the knit throw draped over the sectional's back.
async function dyeBlanket(ink, room, mask, primary, pause) {
  const x = 106, y = 1058;
  const {width, height} = mask;
  const layer = canvasAt(width, height);
  const fabric = layer.getContext('2d', {willReadFrequently:true});
  fabric.fillStyle = primary;
  fabric.fillRect(0, 0, 1, 1);
  const dye = fabric.getImageData(0, 0, 1, 1).data;
  fabric.clearRect(0, 0, 1, 1);
  fabric.drawImage(mask, 0, 0);
  fabric.globalCompositeOperation = 'source-in';
  fabric.drawImage(room, x, y, width, height, 0, 0, width, height);
  await pause();
  const pixels = fabric.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (i % 65536 === 0) await pause();
    if (!data[i + 3]) continue;
    const light = (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]) / 255;
    // Both black and white yarn retain the photographed shading through the
    // brightest stitches. Interpolate each dye channel between those finishes.
    const black = .34 * light ** 2.4;
    const white = light + .75 * light * (1 - light);
    for (let c = 0; c < 3; c++) data[i + c] = 255 * black + dye[c] * (white - black);
  }
  await pause();
  fabric.putImageData(pixels, 0, 0);
  ink.drawImage(layer, x, y);
}

async function paintMappedSurface(pause, ink, map, x, y, color, decal, resolution = 4) {
  await pause();
  // Red and green locate the print on the curved surface. Blue carries the
  // photographed lighting, and alpha leaves hardware, trim and seams exposed.
  const sheet = canvasAt(256, 256);
  const paint = sheet.getContext('2d', {willReadFrequently:true});
  paint.fillStyle = color;
  paint.fillRect(0, 0, sheet.width, sheet.height);
  if (decal) fitMark(paint, decal, 128, 128, 224, 148);
  const pigment = paint.getImageData(0, 0, sheet.width, sheet.height).data;

  await pause();
  const surface = canvasAt(map.width, map.height);
  const ctx = surface.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(map, 0, 0);
  const pixels = ctx.getImageData(0, 0, surface.width, surface.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (i % 65536 === 0) await pause();
    const texel = 4 * (data[i + 1] * sheet.width + data[i]);
    const light = data[i + 2] / 255;
    for (let c = 0; c < 3; c++) data[i + c] = pigment[texel + c] * light;
  }
  ctx.putImageData(pixels, 0, 0);
  await pause();
  // The base photograph supplies the reflections and shadows underneath the pigment.
  ink.save();
  ink.globalCompositeOperation = 'lighter';
  ink.imageSmoothingQuality = 'high';
  ink.drawImage(surface, x, y, map.width / resolution, map.height / resolution);
  ink.restore();
}

// Six photo tiles in back-to-front order. Each origin and ribbon is registered
// in room pixels. The last point of every ribbon is the same fixed foil tie.
const balloonHeads = [
  { left:39, top:302, knot:[96,423], curve:[70,565,122,746], team:true },
  { left:117, top:333, knot:[168,438], curve:[180,566,106,766] },
  { left:30, top:450, knot:[88,579], curve:[65,672,103,823], team:true },
  { left:137, top:410, knot:[191,539], curve:[193,684,110,797], team:true },
  { left:66, top:379, knot:[106,497], curve:[130,621,79,791], team:true },
  { left:93, top:452, knot:[142,587], curve:[153,692,89,814] },
];
const tileWidth = 220, tileHeight = 284;
const balloonArea = {x:15, y:285, width:246, height:735};

async function tintBalloonHeads(photo, primary, pause) {
  const atlas = canvasAt(photo.width, photo.height);
  const ink = atlas.getContext('2d', {willReadFrequently:true});
  ink.fillStyle = primary || '#4a4c50';
  ink.fillRect(0, 0, 1, 1);
  const dye = ink.getImageData(0, 0, 1, 1).data;
  ink.clearRect(0, 0, 1, 1);
  ink.drawImage(photo, 0, 0);
  for (const [i, {team}] of balloonHeads.entries()) {
    if (!team) continue;
    await pause();
    const x = (i % 3) * tileWidth, y = Math.floor(i / 3) * tileHeight;
    const pixels = ink.getImageData(x, y, tileWidth, tileHeight);
    const data = pixels.data;
    // Team-color tiles store neutral reflections in red and diffuse light in green.
    for (let p = 0; p < data.length; p += 4) {
      if (p % 65536 === 0) await pause();
      const reflection = data[p], light = data[p + 1] / 255;
      for (let c = 0; c < 3; c++) data[p + c] = reflection + dye[c] * light;
    }
    ink.putImageData(pixels, x, y);
  }
  return atlas;
}

async function balloonAnimation(ink, photo, primary, pause) {
  const atlas = await tintBalloonHeads(photo, primary, pause);
  return function drawFrame(seconds) {
    const breeze = 4.8 * Math.sin(seconds * .74) + 1.8 * Math.sin(seconds * .37);
    ink.save();
    ink.lineCap = 'round';
    const poses = balloonHeads.map(({knot:[x,y], curve:[cx1,cy1,cx2,cy2]}, i) => {
      const phase = i * 1.8;
      const bob = Math.sin(seconds * (.48 + i * .025));
      const dx = breeze * (911 - y) / 440 + 1.8 * bob * Math.cos(seconds * .55 + phase);
      const dy = .8 * Math.sin(seconds * .68) + 1.6 * bob * Math.sin(seconds * .64 + phase);
      const tilt = .014 * bob * Math.cos(seconds * .6 + phase);
      ink.beginPath();
      ink.moveTo(x + dx, y + dy);
      ink.bezierCurveTo(cx1 + dx * .82, cy1 + dy, cx2 + dx * .28, cy2, 90, 911);
      ink.lineWidth = 1.65;
      ink.strokeStyle = 'rgba(97,94,91,.54)';
      ink.stroke();
      ink.lineWidth = 1.05;
      ink.strokeStyle = 'rgba(250,247,239,.9)';
      ink.stroke();
      return {dx, dy, tilt};
    });
    ink.imageSmoothingQuality = 'high';
    balloonHeads.forEach(({left, top, knot:[x,y]}, i) => {
      const {dx, dy, tilt} = poses[i];
      ink.save();
      ink.translate(x + dx, y + dy);
      ink.rotate(tilt);
      ink.drawImage(atlas, (i % 3) * tileWidth, Math.floor(i / 3) * tileHeight, tileWidth, tileHeight,
        left - x, top - y, tileWidth / 2, tileHeight / 2);
      ink.restore();
    });
    ink.drawImage(atlas, 0, tileHeight * 2, 84, 94, 71, 896, 42, 47);
    ink.restore();
  };
}

function drawSchoolPrint(ink, season, emblem) {
  // Lean the frame beside the standing books on the top right shelf.
  ink.save();
  ink.transform(.79, -.011, -.024, .80, 739, 500);
  const wood = ink.createLinearGradient(0, 0, 64, 70);
  wood.addColorStop(0, '#aa8662');
  wood.addColorStop(.6, '#705237');
  wood.addColorStop(1, '#493629');
  ink.save();
  ink.shadowColor = 'rgba(53,34,22,.46)';
  ink.shadowOffsetX = 1.6;
  ink.shadowOffsetY = 1;
  ink.shadowBlur = 2.2;
  ink.fillStyle = wood;
  ink.fillRect(0, 0, 64, 70);
  ink.restore();
  ink.fillStyle = '#493b2e';
  ink.fillRect(2, 2, 60, 66);
  ink.fillStyle = '#e5e1da';
  ink.fillRect(3, 3, 58, 64);
  ink.fillStyle = season.colors.red || '#584738';
  ink.fillRect(8, 8, 48, 2);
  ink.fillRect(8, 60, 48, 1);
  const centerY = season.season ? 30 : 35;
  if (emblem) fitMark(ink, emblem, 32, centerY, 44, 30);
  else {
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.font = '700 14px Barlow, sans-serif';
    ink.fillStyle = '#43392f';
    ink.fillText(season.shortTeam || season.team, 32, centerY, 45);
  }
  if (season.season) {
    ink.font = '700 8px Barlow, sans-serif';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillStyle = '#564536';
    ink.fillText(String(season.season), 32, 53);
  }
  const glass = ink.createLinearGradient(3, 3, 59, 65);
  glass.addColorStop(0, 'rgba(244,247,250,.16)');
  glass.addColorStop(1, 'rgba(51,50,48,.16)');
  ink.fillStyle = glass;
  ink.fillRect(3, 3, 58, 64);
  ink.restore();
}

function seatMascotPlush(plush) {
  const tile = canvasAt(110, 128);
  const ink = tile.getContext('2d');
  const feetX = 55, feetY = 114;
  const scale = Math.min(88 / plush.width, 109 / plush.height);
  const width = plush.width * scale, height = plush.height * scale;
  ink.save();
  ink.translate(feetX, feetY);
  ink.rotate(-.045);
  ink.imageSmoothingQuality = 'high';
  ink.drawImage(plush, -width / 2, -height, width, height);
  // Match the room's soft daylight and the shade under the toy near the seat.
  ink.globalCompositeOperation = 'source-atop';
  const shade = ink.createLinearGradient(-width / 3, -height, width / 3, 0);
  shade.addColorStop(0, 'rgba(105,104,100,.10)');
  shade.addColorStop(1, 'rgba(47,44,41,.23)');
  ink.fillStyle = shade;
  ink.fillRect(-width / 2, -height, width, height);
  ink.restore();

  ink.globalCompositeOperation = 'destination-over';
  ink.translate(feetX + 3, feetY - 2);
  ink.scale(width * .52, Math.min(8, height * .09));
  const shadow = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(47,40,35,.48)');
  shadow.addColorStop(.55, 'rgba(47,40,35,.23)');
  shadow.addColorStop(1, 'rgba(47,40,35,0)');
  ink.fillStyle = shadow;
  ink.fillRect(-1, -1, 2, 2);
  return tile;
}

export async function renderFanCave(season, roomUrl, stadium, loadArt) {
  const [room, mask, screen, emblem, helmetMap, helmetDecal, coolerMap, chainMap, balloons, plush, lightMap] = await Promise.all([
    loadArt(roomUrl), loadArt('art/loadout/fan-cave-blanket-mask.png'),
    screenContent(season, stadium, loadArt),
    firstImage([season.artwork?.emblem, season.artwork?.openingEmblem], loadArt),
    loadArt('art/loadout/fan-cave-helmet-map.webp'), loadArt(season.helmet?.logo),
    loadArt('art/loadout/fan-cave-cooler-map.webp'),
    loadArt('art/loadout/fan-cave-paper-chain-map.webp'),
    loadArt('art/loadout/fan-cave-balloons.webp'),
    loadArt(season.gamedayLoadout?.fanCaveMascotPlush),
    loadArt('art/loadout/fan-cave-light-response.svg'),
    document.fonts.load('700 11px Barlow').catch(() => {}),
  ]);
  if (!room) return null;
  // Dressed and lit a little at a time, between the frames of the chapter on screen.
  const pause = slicer();
  await pause();
  const canvas = canvasAt(room.width, room.height);
  const ink = canvas.getContext('2d');
  ink.drawImage(room, 0, 0);
  await pause();
  const screenStill = await drawScreen(ink, screen, emblem, season, pause);
  await pause();
  drawSchoolPrint(ink, season, emblem);
  if (chainMap) await paintMappedSurface(pause, ink, chainMap, 0, 297, season.colors.red || '#4a4c50', null, 2);
  if (helmetMap) await paintMappedSurface(pause, ink, helmetMap, 665, 569, season.helmet?.color || season.colors.red || '#a4a6a8', helmetDecal || emblem);
  if (coolerMap) await paintMappedSurface(pause, ink, coolerMap, 701, 1135, season.colors.red || '#4a4c50', emblem);
  if (mask && season.colors.red) await dyeBlanket(ink, room, mask, season.colors.red, pause);
  await pause();
  const seated = plush && seatMascotPlush(plush);
  const {x, y, width, height} = balloonArea;
  const decor = (seated || balloons) && canvasAt(width, height).getContext('2d');
  decor?.translate(-x, -y);
  const animateBalloons = balloons && await balloonAnimation(decor, balloons, season.colors.red, pause);
  function drawDecor(seconds) {
    decor?.clearRect(x, y, width, height);
    animateBalloons?.(seconds);
    if (seated) decor.drawImage(seated, 69, 888);
  }
  drawDecor(0);
  const source = season.gamedayLoadout?.fanCaveVideo;
  const player = source && createTelevisionPlayer(source, canvas);
  await pause();
  // The lighting is built and drawn in the slicer's short steps (fan-cave-lighting.js).
  const lighting = await createRoomLighting(canvas, lightMap, screenStill, television, decor && {canvas:decor.canvas, x, y}, pause);
  // What the room was dressed from is in its canvases now. Decoded pictures (ImageBitmaps) are let go at once.
  for (const picture of [room, mask, screen.image, emblem, helmetMap, helmetDecal, coolerMap, chainMap, balloons, plush, lightMap]) {
    picture?.close?.();
  }
  function drawFrame(seconds) {
    const relight = player && lighting.update(player.frame(), seconds);
    if (animateBalloons) drawDecor(seconds);
    if (relight || animateBalloons) lighting.draw(Boolean(relight));
  }
  return {canvas:lighting.canvas, drawFrame:player || animateBalloons ? drawFrame : null, syncVideo:player?.sync};
}
