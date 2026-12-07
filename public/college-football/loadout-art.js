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
