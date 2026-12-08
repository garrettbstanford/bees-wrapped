(() => {
  const textures = ['scoreboard-vapor', 'firework-billow', 'firework-ribbon'].map(name => {
    const image = new Image();
    image.decoding = 'async';
    image.src = new URL(`art/${name}.webp`, document.currentScript.src);
    return image;
  });
  const vapor = textures[0];
  const ready = Promise.allSettled(textures.map(image => image.decode()));
  const halos = new Map();
  function glow(rgb) {
    if (!halos.has(rgb)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const tint = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [stop, alpha] of [[0,1],[.18,.6],[.4,.24],[.65,.07],[1,0]]) {
        tint.addColorStop(stop, `rgba(${rgb},${alpha})`);
      }
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, 64, 64);
      halos.set(rgb, canvas);
    }
    return halos.get(rgb);
  }

  // Composite the vapor at sky resolution. Its alpha carries the photographic detail, so a
  // flash lights the folds already in the air, including smoke left by earlier shells.
  // light(air), when given, adds soft light that needs no more detail than the vapor (a shell's glow in the
  // sky) to the same picture, and returns the top and bottom it reached in scene pixels; the picture is then
  // laid over the sky once instead of each glow being drawn at full size. haze false leaves the vapor out and
  // keeps that light. The picture is redrawn 30 times a second, or on every call while fresh is true (a flash
  // that would lag at that rate), and laid over only the rows it covers. Returns false when nothing could be
  // drawn yet (the vapor isn't loaded).
  function createFireworkAir(cloudTop = 0) {
    const buffer = document.createElement('canvas');
    const air = buffer.getContext('2d');
    const puffByBurst = new WeakMap();
    let nextPuff = 0;
    let lastFrame = -1, firstRow = 0, usedRows = 0;
    function drawAir(ctx, clock, width, height, skyHeight, bursts, opacity = 1, light = null, haze = true, fresh = false) {
      if (!air || !width || !skyHeight || (haze && (!vapor.complete || !vapor.naturalWidth))) return false;
      // The slowest phones redraw it at about a third of the detail, 10 times a second: it is soft and slow
      const low = window.storyPerf?.low;
      const w = Math.max(1, Math.round(Math.min(384, Math.ceil(width)) * (low ? .38 : 1)));
      const scale = w / width;
      const h = Math.max(1, Math.ceil(skyHeight * scale));
      const frame = Math.floor(clock * (low ? 10 : 30));
      if (buffer.width !== w || buffer.height !== h) {
        buffer.width = w;
        buffer.height = h;
        lastFrame = -1;
        firstRow = usedRows = 0;
      }
      if (frame !== lastFrame || fresh) {
        lastFrame = frame;
        air.setTransform(scale, 0, 0, scale, 0, 0);
        air.clearRect(0, firstRow / scale, width, (usedRows - firstRow) / scale);
        let top = Infinity, bottom = -Infinity;
        if (haze) {
          air.globalCompositeOperation = 'source-over';
          air.globalAlpha = .62;
          air.drawImage(vapor, width * (-.23 + .12 * Math.sin(clock / 30)), height * (cloudTop + .019), width * .91, height * .125);
          air.globalAlpha = .45;
          air.drawImage(vapor, width * (.51 + .09 * Math.sin(clock / 45)), height * (cloudTop + .094), width * .73, height * .104);
          top = height * (cloudTop + .019);
          bottom = height * (cloudTop + .094 + .104);
          for (const burst of bursts) {
            const age = burst.t;
            if (age < 0 || age >= burst.gone) continue;
            const reach = burst.radius;
            const span = reach * (.32 + .92 * (1 - Math.exp(-age * 1.3)));
            const x = burst.x + reach * .05 * age;
            const y = burst.y - reach * age * .025;
            air.globalAlpha = .85 * (1 - Math.exp(-age * 9)) * (1 - age / burst.gone);
            let puff = puffByBurst.get(burst);
            if (!puff) {
              const candidate = textures[nextPuff];
              puff = candidate.complete && candidate.naturalWidth ? candidate : vapor;
              puffByBurst.set(burst, puff);
              nextPuff = (nextPuff + 1) % textures.length;
            }
            const puffHeight = span * puff.naturalHeight / puff.naturalWidth;
            air.drawImage(puff, x - span * .31, y - puffHeight * .5, span, puffHeight);
            top = Math.min(top, y - puffHeight * .5);
            bottom = Math.max(bottom, y + puffHeight * .5);
          }
          // Light is masked to the vapor. Rows above and below its photographs stay transparent.
          air.globalCompositeOperation = 'source-atop';
          air.globalAlpha = .84;
          air.fillStyle = '#0c1524';
          const from = Math.max(0, top - 2 / scale);
          air.fillRect(0, from, width, Math.min(skyHeight, bottom + 2 / scale) - from);
          for (const burst of bursts) {
            const age = burst.t;
            if (age < 0 || age >= burst.life) continue;
            const reach = burst.radius;
            const radius = reach * (.55 + .55 * (1 - Math.exp(-3 * age)));
            const x = burst.x - radius;
            const y = burst.y - radius;
            air.globalAlpha = .92 * (1 - age / burst.life) ** 2;
            air.drawImage(glow(burst.rgb), x, y, radius * 2, radius * 2);
            air.globalAlpha = .9 * Math.exp(-age * 9);
            air.drawImage(glow('255,246,232'), x, y, radius * 2, radius * 2);
          }
        }
        if (light) {
          air.globalCompositeOperation = 'lighter';
          air.globalAlpha = 1;
          const lit = light(air);
          if (lit) {
            top = Math.min(top, lit[0]);
            bottom = Math.max(bottom, lit[1]);
          }
        }
        if (top < bottom) {
          firstRow = Math.min(h - 1, Math.max(0, Math.floor(top * scale) - 2));
          usedRows = Math.min(h, Math.max(firstRow + 1, Math.ceil(bottom * scale) + 2));
        } else firstRow = usedRows = 0;
      }
      const rows = usedRows - firstRow;
      if (rows > 0) {
        ctx.globalAlpha = opacity;
        ctx.drawImage(buffer, 0, firstRow, w, rows, 0, skyHeight * firstRow / h, width, skyHeight * rows / h);
        ctx.globalAlpha = 1;
      }
      return true;
    }
    drawAir.ready = ready;
    return drawAir;
  }

  window.createFireworkAir = createFireworkAir;
})();
