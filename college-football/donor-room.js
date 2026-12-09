// Surface coordinates belong to the 1536 × 1024 neutral clubhouse photograph.
import { drawCover, fitMark } from './loadout-art.js';
export { lightClubhouse } from './clubhouse-light.js';

const bench = new Path2D('M316 683 Q316 678 324 674 L344 662 Q349 660 362 660 L1123 660 Q1132 660 1140 665 L1158 674 Q1163 676 1162 685 L1162 802 Q1161 806 1156 806 L321 806 Q316 806 316 801 Z');
const helmet = new Path2D('M120 466 Q115 442 131 423 Q147 400 178 399 Q195 398 211 412 L219 425 L205 430 Q195 432 190 445 L179 454 L175 473 L161 470 L146 486 Q137 487 131 479 Z');

export function paintClubhouse(photo, season, club, { crest, teamMark, stadium }) {
  const canvas = document.createElement('canvas');
  canvas.width = document.documentElement.dataset.perf === 'low' ? 1152 : 1536;
  canvas.height = canvas.width * 2 / 3;
  const ctx = canvas.getContext('2d', { alpha:false });
  if (!ctx) return null;
  ctx.scale(canvas.width / 1536, canvas.height / 1024);
  ctx.drawImage(photo, 0, 0, 1536, 1024);

  // Dye only the sewn panels and painted shell. Multiply keeps the weave, piping and specular highlights.
  function dye(path, color, opacity) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }
  dye(bench, season.colors.red, .77);
  dye(helmet, season.helmet?.color || season.colors.red, .68);
  if (teamMark) {
    ctx.save();
    ctx.clip(helmet);
    ctx.transform(.94, -.19, .12, 1, 158, 443);
    ctx.globalAlpha = .88;
    fitMark(ctx, teamMark, 0, 0, 48, 35);
    ctx.restore();
  }

  // Dimensional wall lettering, with a short cast shadow and a satin-metal face.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#100e0bd9';
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 4;
  const cx = 743;
  if (crest) {
    // The mounted mark catches the same upper-left light as the brass fasteners.
    const enamel = document.createElement('canvas');
    enamel.width = 420;
    enamel.height = 278;
    const face = enamel.getContext('2d');
    fitMark(face, crest, 210, 139, 420, 278);
    face.globalCompositeOperation = 'source-atop';
    const reflection = face.createLinearGradient(0, 0, 320, 278);
    reflection.addColorStop(0, '#f9dfbf55');
    reflection.addColorStop(.43, '#fff4d80e');
    reflection.addColorStop(.46, '#fff4d81c');
    reflection.addColorStop(.53, '#201b170a');
    reflection.addColorStop(1, '#10141c44');
    face.fillStyle = reflection;
    face.fillRect(0, 0, 420, 278);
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
  ctx.shadowOffsetY = 1;
  ctx.shadowBlur = 2;
  ctx.font = '700 13px Barlow, sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText(season.shortTeam.toUpperCase() + ' FOOTBALL', cx, 500, 295);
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
  return canvas;
}
