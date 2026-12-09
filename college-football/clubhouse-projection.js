import { canvasAt } from './loadout-art.js';

export const roomW = 1536, roomH = 1024;
const horizon = .46;

// A shallow cylindrical wall, tangent to the photograph at its center. A column remains
// vertical and grows about 8% at either end. Artwork, silhouettes and anchors use the same lens.
function columnScale(u) {
  const across = 2 * u - 1;
  return 1 / Math.sqrt(1 - .15 * across * across);
}

export function projectedY(u, v) {
  return horizon + (v - horizon) * columnScale(u);
}

export function sourceY(u, v) {
  return horizon + (v - horizon) / columnScale(u);
}

// Project static artwork once. Small decals keep their own backing resolution and bounds.
export function curveBitmap(source, x = 0, y = 0, w = roomW, h = roomH) {
  const u0 = x / roomW, u1 = (x + w) / roomW;
  const full = w === roomW && h === roomH;
  const top = full ? 0 : Math.floor(Math.min(y, roomH * projectedY(u0, y / roomH), roomH * projectedY(u1, y / roomH)));
  const bottom = full ? roomH : Math.ceil(Math.max(y + h, roomH * projectedY(u0, (y + h) / roomH), roomH * projectedY(u1, (y + h) / roomH)));
  const canvas = canvasAt(source.width, Math.round((bottom - top) * source.height / h));
  const ink = canvas.getContext('2d');
  const density = canvas.height / (bottom - top);
  // Join adjacent columns while both ends differ by less than half a backing pixel.
  // Most of the central view and small glow maps then need only a handful of image copies.
  const reach = Math.max(Math.abs(y - horizon * roomH), Math.abs(y + h - horizon * roomH)) * density;
  let col = 0;
  while (col < source.width) {
    const startScale = columnScale(u0 + col / source.width * (u1 - u0));
    let end = col + 1;
    while (end < source.width) {
      const scale = columnScale(u0 + end / source.width * (u1 - u0));
      if (Math.abs(scale - startScale) * reach > .45) break;
      end++;
    }
    const span = end - col;
    const u = u0 + (col + span / 2) / source.width * (u1 - u0);
    const from = roomH * projectedY(u, y / roomH), to = roomH * projectedY(u, (y + h) / roomH);
    ink.drawImage(source, col, 0, span, source.height, col, (from - top) * density, span, (to - from) * density);
    col = end;
  }
  if (!full) {
    canvas.className = 'clubhouse-detail';
    canvas.style.left = 100 * u0 + '%';
    canvas.style.top = 100 * top / roomH + '%';
    canvas.style.width = 100 * w / roomW + '%';
    canvas.style.height = 100 * (bottom - top) / roomH + '%';
  }
  return canvas;
}
