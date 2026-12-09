const ambient = [71, 78, 93];

// Sample the same centered 16:9 crop the television displays. Bright patches
// contribute more light, and each quarter of the picture lights its side of the room.
export function readScreen(ink, source) {
  const width = source.videoWidth || source.width, height = source.videoHeight || source.height;
  const w = Math.min(width, height * 16 / 9), h = w * 9 / 16;
  ink.clearRect(0, 0, 16, 10);
  ink.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, 16, 10);
  const pixels = ink.getImageData(0, 0, 16, 10).data;
  const light = new Float32Array(12);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 16; x++) {
      const zone = (y < 5 ? 0 : 6) + (x < 8 ? 0 : 3);
      const p = 4 * (16 * y + x);
      for (let c = 0; c < 3; c++) light[zone + c] += pixels[p + c] ** 2 / 40;
    }
  }
  for (let z = 0; z < 12; z += 3) {
    const [r, g, b] = light.subarray(z, z + 3).map(Math.sqrt);
    const gray = .2126 * r + .7152 * g + .0722 * b;
    for (const [c, value] of [r, g, b].entries()) {
      light[z + c] = Math.max(0, 1.26 * gray + 1.9 * (value - gray));
    }
  }
  return light;
}

// The room's light, worked out from the television's picture (still) and how much of it reaches each surface
// (response). Given the venue's pause (loadout-art.js), it is worked out a slice at a time between the frames of the
// chapter on screen, and drawn once before it is handed over, the room, its light and the balloons' light each in a
// slice of its own: a first drawing is when the browser paints them, the costliest part.
export function createRoomLighting(room, response, still, television, decor, pause) {
  const sampler = document.createElement('canvas');
  sampler.width = 16;
  sampler.height = 10;
  const sampleInk = sampler.getContext('2d', {willReadFrequently:true});
  let poster, light, target, lastUpdate = -Infinity, lastVideoTime = -1, unreadableVideo;

  // Illumination varies slowly across a surface. Only this small field needs
  // new pixels per sample. Multiplying it into the full photograph retains detail.
  const field = document.createElement('canvas');
  field.width = 160;
  field.height = Math.round(field.width * room.height / room.width);
  const fieldInk = field.getContext('2d', {willReadFrequently:true});
  function drawResponse() {
    if (response) fieldInk.drawImage(response, 0, 0, field.width, field.height);
    else {
      fieldInk.save();
      fieldInk.scale(field.width, field.height);
      const spill = fieldInk.createRadialGradient(.48, .33, 0, .48, .33, .38);
      spill.addColorStop(0, '#ddd');
      spill.addColorStop(1, '#101010');
      fieldInk.fillStyle = spill;
      fieldInk.fillRect(0, 0, 1, 1);
      fieldInk.restore();
    }
  }
  let weights;
  const pixels = fieldInk.createImageData(field.width, field.height);
  const mix = n => Math.max(.12, Math.min(.88, n));
  const horizontal = Float32Array.from({length:field.width}, (_, x) => mix((x / field.width - .12) / .72));
  function paintRows(from, to) {
    const row = new Float32Array(6);
    for (let y = from; y < to; y++) {
      const vertical = mix((y / field.height - .18) / .42);
      for (let c = 0; c < 6; c++) row[c] = light[c] + vertical * (light[6 + c] - light[c]);
      for (let x = 0; x < field.width; x++) {
        const p = 4 * (y * field.width + x), amount = weights[p] / 255, u = horizontal[x];
        pixels.data[p] = ambient[0] + amount * (row[0] + u * (row[3] - row[0]));
        pixels.data[p + 1] = ambient[1] + amount * (row[1] + u * (row[4] - row[1]));
        pixels.data[p + 2] = ambient[2] + amount * (row[2] + u * (row[5] - row[2]));
        pixels.data[p + 3] = 255;
      }
    }
  }
  function paintField() {
    paintRows(0, field.height);
    fieldInk.putImageData(pixels, 0, 0);
  }

  const canvas = document.createElement('canvas');
  canvas.width = room.width;
  canvas.height = room.height;
  const ink = canvas.getContext('2d');
  const receivers = new Path2D();
  receivers.rect(0, 0, room.width, room.height);
  const {left, right} = television;
  receivers.moveTo(left.x, left.top);
  receivers.lineTo(right.x, right.top);
  receivers.lineTo(right.x, right.bottom);
  receivers.lineTo(left.x, left.bottom);
  receivers.closePath();
  let foreground;

  function update(video, seconds) {
    if (seconds - lastUpdate < .08) return false;
    const elapsed = seconds - lastUpdate;
    lastUpdate = seconds;
    if (video && video !== unreadableVideo && video.readyState >= 2 && video.videoWidth) {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        try {
          target = readScreen(sampleInk, video);
        } catch {
          // A remote clip may play even when the host disallows reading pixels.
          unreadableVideo = video;
          target = poster;
        }
      }
    } else {
      lastVideoTime = -1;
      target = poster;
    }
    const ease = 1 - Math.exp(-elapsed / .15);
    let changed = false;
    for (let i = 0; i < light.length; i++) {
      const delta = target[i] - light[i];
      if (Math.abs(delta) < .5) continue;
      light[i] += delta * ease;
      changed = true;
    }
    if (changed) paintField();
    return changed;
  }

  // Everything but the screen takes the light.
  function relight() {
    ink.save();
    ink.clip(receivers, 'evenodd');
    ink.globalCompositeOperation = 'multiply';
    ink.drawImage(field, 0, 0, canvas.width, canvas.height);
    ink.restore();
  }
  function draw(relit = true) {
    if (relit) {
      ink.drawImage(room, 0, 0);
      relight();
    }
    foreground?.(relit);
  }
  const lighting = {canvas, draw, update};

  function readPoster() {
    poster = target = readScreen(sampleInk, still);
    light = poster.slice();
  }
  return (async () => {
    await pause();
    readPoster();
    await pause();
    drawResponse();
    await pause();
    weights = fieldInk.getImageData(0, 0, field.width, field.height).data;
    const rows = Math.max(1, Math.floor(16384 / field.width));
    for (let y = 0; y < field.height; y += rows) {
      await pause();
      paintRows(y, Math.min(field.height, y + rows));
    }
    await pause();
    fieldInk.putImageData(pixels, 0, 0);
    foreground = decor && lightForeground(ink, decor, light);
    await pause();
    ink.drawImage(room, 0, 0);
    await pause();
    relight();
    await pause();
    foreground?.(true);
    await pause();
    return lighting;
  })();
}

// Balloons hang in front of the built-ins. Give them their own incident light
// so a shelf shadow cannot cut across a moving balloon, its ribbon or the plush.
function lightForeground(ink, {canvas, x, y}, light) {
  const {width, height} = canvas;
  const tile = () => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c.getContext('2d');
  };
  const backdrop = tile(), objects = tile();
  let tint;
  function incident(amount) {
    const rgb = ambient.map((base, c) =>
      Math.min(255, base + amount * (.55 * light[c] + .45 * light[6 + c])));
    return `rgb(${rgb.join(' ')})`;
  }
  return function draw(relight) {
    if (relight) {
      backdrop.drawImage(ink.canvas, -x, -y);
      tint = objects.createLinearGradient(0, 0, width, height * .15);
      tint.addColorStop(0, incident(.24));
      tint.addColorStop(1, incident(.64));
    } else ink.drawImage(backdrop.canvas, x, y);
    // Over black, the RGB already includes the sprite's alpha. Remove that
    // coverage from the background and add back exactly the shaded RGB.
    objects.fillStyle = '#000';
    objects.fillRect(0, 0, width, height);
    objects.drawImage(canvas, 0, 0);
    objects.save();
    objects.globalCompositeOperation = 'multiply';
    objects.fillStyle = tint;
    objects.fillRect(0, 0, width, height);
    objects.restore();
    ink.save();
    ink.globalCompositeOperation = 'destination-out';
    ink.drawImage(canvas, x, y);
    ink.globalCompositeOperation = 'lighter';
    ink.drawImage(objects.canvas, x, y);
    ink.restore();
  };
}
