// Surface coordinates belong to the 1536 × 1024 neutral clubhouse photograph.
import { canvasAt, drawCover, fitMark, slicer } from './loadout-art.js';
import { curveBitmap } from './clubhouse-projection.js';
export { projectedY } from './clubhouse-projection.js';
export { firstImage } from './loadout-art.js';
export { lightClubhouse } from './clubhouse-light.js';

const bench = new Path2D('M316 683 Q316 678 324 674 L344 662 Q349 660 362 660 L1123 660 Q1132 660 1140 665 L1158 674 Q1163 676 1162 685 L1162 802 Q1161 806 1156 806 L321 806 Q316 806 316 801 Z');
// The crown, side and ear flap form a single painted shell. The bracket, cage, vents and snaps
// belong to the photograph. Their cutouts use the original 1536 × 1024 camera coordinates.
const helmet = new Path2D(
  'M116.5 462 Q118 420 149 406 Q172 394 192 396 Q224 398 238.5 425 ' +
  'L222 425 Q217.5 425 217.5 430 L218 434 Q199 436 186 441 Q176 444 169 445 L161 449 L158 451 ' +
  'L150 445 Q147 443 145 446 Q143.5 450 151 454 Q151 458 155 461 L160 462 L174 472 L182 482 ' +
  'L184 486 L180 487 Q176 488 174 494 L173 506 L169 510 Q162 511 159 507 L141 499 L139 503 L127 504 ' +
  'Q121 497 118.5 480 Z ' +
  'M137 476 Q146 474 153 475 Q159 481 158 487 Q156 494 148 490 Q141 486 137 476 Z ' +
  'M173.5 404 Q178 403 184 406 Q180 408 175 406 Z M163.4 506.8 a1.6 2.2 0 1 0 3.2 0 a1.6 2.2 0 1 0 -3.2 0 Z'
);

function dressHelmet(photo, color, mark, density) {
  const x = 114, y = 393, w = 127, h = 124;
  const paint = canvasAt(w * density, h * density), ink = paint.getContext('2d');
  const lighting = canvasAt(w, h), light = lighting.getContext('2d', {willReadFrequently:true});
  light.drawImage(photo, x, y, w, h, 0, 0, w, h);
  const shade = light.getImageData(0, 0, w, h), gloss = light.createImageData(w, h);
  ink.scale(density, density);
  ink.fillStyle = color;
  ink.fillRect(0, 0, w, h);
  if (mark) {
    // Wrap the flat decal around the dome. Its outside columns turn away from the camera.
    const decal = canvasAt(66 * density, 44 * density);
    fitMark(decal.getContext('2d'), mark, decal.width / 2, decal.height / 2, 64 * density, 42 * density);
    const wrapped = canvasAt(44 * density, 32 * density), wrapInk = wrapped.getContext('2d');
    const arc = .91, radius = 22 / Math.sin(arc);
    for (let col = 0; col < wrapped.width; col++) {
      const left = col / density - 22, right = (col + 1) / density - 22;
      const u = Math.asin(left / radius) / (2 * arc) + .5;
      const end = Math.asin(right / radius) / (2 * arc) + .5;
      const curve = (left / 22) ** 2;
      wrapInk.drawImage(decal, u * decal.width, 0, (end - u) * decal.width, decal.height, col, (2 + 3 * curve) * density, 1, (28 - 2 * curve) * density);
    }
    ink.save();
    ink.translate(158 - x, 431 - y);
    ink.transform(1, -.20, .10, 1, 0, 0);
    // A fine vinyl edge keeps same-color portions of the mark legible under the shelf light.
    const rgb = parseInt(color.slice(1), 16);
    const brightness = .21 * (rgb >> 16) + .72 * ((rgb >> 8) & 255) + .07 * (rgb & 255);
    ink.shadowColor = brightness > 154 ? '#261e16c0' : '#fff2d9ad';
    ink.shadowBlur = 1.35 * density;
    ink.drawImage(wrapped, -22, -16, 44, 32);
    ink.restore();
  }
  // Recover diffuse shading and the warm reflected highlight separately so white paint can
  // catch light on the original graphite shell. Both passes also light the printed decal.
  for (let i = 0; i < shade.data.length; i += 4) {
    const luma = (.23 * shade.data[i] + .68 * shade.data[i + 1] + .09 * shade.data[i + 2]) / 255;
    const diffuse = Math.min(240, 279 * luma ** .42);
    const specular = 170 * luma ** 1.75;
    for (let c = 0; c < 3; c++) {
      gloss.data[i + c] = shade.data[i + c] * .12 + specular;
      shade.data[i + c] = diffuse * (1 - c * .035);
    }
    gloss.data[i + 3] = 255;
  }
  light.putImageData(shade, 0, 0);
  ink.globalCompositeOperation = 'multiply';
  ink.drawImage(lighting, 0, 0);
  light.putImageData(gloss, 0, 0);
  ink.globalCompositeOperation = 'screen';
  ink.drawImage(lighting, 0, 0);
  const shell = canvasAt(paint.width, paint.height), shellInk = shell.getContext('2d');
  shellInk.setTransform(density, 0, 0, density, -x * density, -y * density);
  shellInk.clip(helmet, 'evenodd');
  shellInk.drawImage(paint, x, y, w, h);
  return curveBitmap(shell, x, y, w, h);
}

function makePlaque(season, club, crest, density) {
  const x = 545, y = 284, w = 396, h = 234;
  const art = canvasAt(w * density, h * density), ctx = art.getContext('2d');
  ctx.setTransform(density, 0, 0, density, -x * density, -y * density);
  // Dimensional wall lettering, with a short cast shadow and a satin-metal face.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#100e0bd9';
  ctx.shadowOffsetX = 2 * density;
  ctx.shadowOffsetY = 4 * density;
  ctx.shadowBlur = 4 * density;
  const cx = 743;
  if (crest) {
    // The mounted mark catches the same upper-left light as the brass fasteners.
    const enamel = canvasAt(210 * density, 139 * density);
    const face = enamel.getContext('2d');
    face.scale(density, density);
    fitMark(face, crest, 105, 69.5, 210, 139);
    face.globalCompositeOperation = 'source-atop';
    const reflection = face.createLinearGradient(0, 0, 160, 139);
    reflection.addColorStop(0, '#f9dfbf55');
    reflection.addColorStop(.43, '#fff4d80e');
    reflection.addColorStop(.46, '#fff4d81c');
    reflection.addColorStop(.53, '#201b170a');
    reflection.addColorStop(1, '#10141c44');
    face.fillStyle = reflection;
    face.fillRect(0, 0, 210, 139);
    ctx.drawImage(enamel, cx - 105, 296.5, 210, 139);
  } else {
    ctx.font = '900 76px Barlow, sans-serif';
    ctx.fillStyle = '#e1dcd2';
    ctx.fillText(season.shortTeam, cx, 395, 242);
  }
  const metal = ctx.createLinearGradient(0, 437, 0, 475);
  metal.addColorStop(0, '#f4ede0');
  metal.addColorStop(.55, '#d9d5cd');
  metal.addColorStop(1, '#aaa59d');
  ctx.fillStyle = metal;
  ctx.font = '800 34px Barlow, sans-serif';
  ctx.letterSpacing = '3px';
  ctx.fillText(club.name.toUpperCase(), cx, 469, 348);
  ctx.shadowOffsetY = density;
  ctx.shadowBlur = 2 * density;
  ctx.font = '700 13px Barlow, sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText(season.shortTeam.toUpperCase() + ' FOOTBALL', cx, 500, 295);
  ctx.restore();
  return curveBitmap(art, x, y, w, h);
}

function practicalGlow(x, y, w, h, className, pools) {
  const tile = canvasAt(Math.ceil(w / 3), Math.ceil(h / 3)), ink = tile.getContext('2d');
  ink.scale(tile.width / w, tile.height / h);
  for (const [cx, cy, rx, ry, color, strength] of pools) {
    ink.save();
    ink.translate(cx, cy);
    ink.scale(rx, ry);
    const pool = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0, color);
    pool.addColorStop(1, 'transparent');
    ink.fillStyle = pool;
    ink.globalAlpha = strength;
    ink.fillRect(-1, -1, 2, 2);
    ink.restore();
  }
  const glow = curveBitmap(tile, x, y, w, h);
  glow.classList.add(className);
  return glow;
}

export async function paintClubhouse(photo, season, club, { crest, teamMark, helmetMark, stadium }) {
  const pause = slicer();
  await pause();
  const canvas = document.createElement('canvas');
  canvas.width = document.documentElement.dataset.perf === 'low' ? 1152 : 1536;
  canvas.height = canvas.width * 2 / 3;
  const ctx = canvas.getContext('2d', { alpha:false });
  if (!ctx) return null;
  ctx.scale(canvas.width / 1536, canvas.height / 1024);
  ctx.drawImage(photo, 0, 0, 1536, 1024);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = .77;
  ctx.fillStyle = season.colors.red;
  ctx.fill(bench);
  ctx.restore();

  // The TV continues beyond the right edge of the photograph. Its photographed glass supplies the reflections.
  ctx.save();
  ctx.beginPath();
  ctx.rect(1209, 240, 447, 252);
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = .78;
  if (stadium) drawCover(ctx, stadium, 1209, 240, 447, 252);
  else {
    ctx.fillStyle = season.colors.deep;
    ctx.fillRect(1209, 240, 447, 252);
    if (teamMark) fitMark(ctx, teamMark, 1376, 363, 124, 84);
  }
  ctx.restore();
  // Keep fine print and decals at phone pixel density without allocating a Retina panorama.
  const density = Math.max(1, Math.min(3, Math.ceil(window.devicePixelRatio || 1)));
  const panorama = curveBitmap(canvas);
  canvas.width = canvas.height = 1;
  panorama.className = 'locker-photo';
  await pause();
  const helmet = dressHelmet(photo, season.helmet?.color || season.colors.red || '#a4a6a8', helmetMark, density);
  await pause();
  const plaque = makePlaque(season, club, crest, density);
  return [
    panorama, helmet, plaque,
    practicalGlow(301, 804, 876, 108, 'clubhouse-bench-glow', [
      [438, 3, 427, 5, season.colors.accent || season.colors.red, 1],
      [438, 17, 429, 49, season.colors.red, .65], [438, 32, 447, 67, season.colors.red, .44],
    ]),
    practicalGlow(1129, 184, 407, 471, 'clubhouse-screen-glow', [
      [313, 339, 326, 80, '#bed5ed', .22], [57, 188, 81, 217, '#bed5ed', .13],
    ]),
  ];
}
