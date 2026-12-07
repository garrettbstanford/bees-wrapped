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

const clamp = value => Math.max(0, Math.min(1, value));
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));

export function paintGamedaySelfie(canvas, image, colors, variant = 'group') {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently:true });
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
  ctx.putImageData(imageData, 0, 0);
}

export async function mountGamedayBackdrops(backdrop, { red, paper }) {
  for (const variant of ['group', 'mom-daughter', 'friends']) {
    const file = variant === 'group' ? '' : `-${variant}`;
    const image = new Image();
    image.src = new URL(`art/gameday-selfie${file}-night-backdrop.webp`, import.meta.url);
    try {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      paintGamedaySelfie(canvas, image, { jersey:red, shirt:paper, hat:red }, variant);
      canvas.dataset.photo = variant;
      canvas.classList.toggle('is-current', !backdrop.firstElementChild);
      backdrop.append(canvas);
    } catch {
      // A missing photo leaves the remaining slides or the base gradient available.
    }
  }
}
