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
  function createFireworkAir(cloudTop = 0) {
    const buffer = document.createElement('canvas');
    const air = buffer.getContext('2d');
    const puffByBurst = new WeakMap();
    let nextPuff = 0;
    let lastFrame = -1, usedRows = 0;
    function drawAir(ctx, clock, width, height, skyHeight, bursts, opacity = 1) {
      if (!air || !vapor.complete || !vapor.naturalWidth || !width || !skyHeight) return;
      const w = Math.min(384, Math.ceil(width));
      const scale = w / width;
      const h = Math.max(1, Math.ceil(skyHeight * scale));
      const frame = Math.floor(clock * 30);
      if (buffer.width !== w || buffer.height !== h) {
        buffer.width = w;
        buffer.height = h;
        lastFrame = -1;
        usedRows = 0;
      }
      if (frame !== lastFrame) {
        lastFrame = frame;
        air.setTransform(scale, 0, 0, scale, 0, 0);
        air.clearRect(0, 0, width, usedRows / scale);
        air.globalCompositeOperation = 'source-over';
        air.globalAlpha = .62;
        air.drawImage(vapor, width * (-.23 + .12 * Math.sin(clock / 30)), height * (cloudTop + .019), width * .91, height * .125);
        air.globalAlpha = .45;
        air.drawImage(vapor, width * (.51 + .09 * Math.sin(clock / 45)), height * (cloudTop + .094), width * .73, height * .104);
        let bottom = height * (cloudTop + .094 + .104);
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
          bottom = Math.max(bottom, y + puffHeight * .5);
        }
        // Light is masked to the vapor. Rows below its lowest photograph stay transparent.
        usedRows = Math.min(h, Math.max(1, Math.ceil(bottom * scale) + 2));
        air.globalCompositeOperation = 'source-atop';
        air.globalAlpha = .84;
        air.fillStyle = '#0c1524';
        air.fillRect(0, 0, width, Math.min(skyHeight, usedRows / scale));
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
      ctx.globalAlpha = opacity;
      ctx.drawImage(buffer, 0, 0, w, usedRows, 0, 0, width, skyHeight * usedRows / h);
      ctx.globalAlpha = 1;
    }
    drawAir.ready = ready;
    return drawAir;
  }

  window.createFireworkAir = createFireworkAir;
})();
