(() => {
  const random = (min, max) => min + (max - min) * Math.random();
  // ---------- The shells ----------
  // Each shell climbs from behind the board or the stands on a gold tail and breaks into a sphere of stars. The stars
  // slow in the air and sink as they burn, so a burst reads round, droops at the end and leaves trails
  // that curve. Every position comes straight from the clock, so a dropped frame or a pause never
  // changes a shape. For phones: every glow is a sprite drawn once per colour and scaled into place,
  // each layer's trails go out as a few batched strokes, and the canvas covers only the sky.
  const GOLD = '255,184,96', WHITE = '255,246,232';
  const WIND = .05;   // burst radii per second, to the right
  const hash = (seed, step) => { const h = Math.sin(seed * 9301 + step * 49.297) * 43758.5453; return h - Math.floor(h); };
  const KINDS = {
    // stars, drag (per second), sink (burst radii per second, once the drag has spent the burst),
    // life of a star and length of its trail (seconds), trail segments, trail weight, head size
    peony: { stars:92, drag:2.7, sink:.3, life:1.5, trail:.18, segments:3, line:1, head:1 },
    chrysanthemum: { stars:104, drag:2.4, sink:.32, life:1.75, trail:.4, segments:4, line:.85, head:.8 },
    willow: { stars:80, drag:1.6, sink:.44, life:2.9, trail:.8, segments:5, line:.8, head:.5, glitter:true },
  };
  window.createStadiumFireworks = function (canvas, show, { colors, repeat = 0, reflect, distant = false, cloudTop = 0 }) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const drawAir = window.createFireworkAir(cloudTop);
    if (!colors?.length) colors = ['255,202,142', '255,238,206'];
    const sprites = new Map();
    // A star is a white-hot core in a coloured halo. A glow is a soft falloff, for flashes and lit smoke.
    function sprite(color) {
      if (!sprites.has(color)) {
        const make = (size, stops) => {
          const image = document.createElement('canvas');
          image.width = image.height = size;
          const paint = image.getContext('2d');
          const fill = paint.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
          for (const [at, rgb, alpha] of stops) fill.addColorStop(at, `rgba(${rgb},${alpha})`);
          paint.fillStyle = fill;
          paint.fillRect(0, 0, size, size);
          return image;
        };
        sprites.set(color, {
          star: make(48, [[0,'255,255,255',1], [.1,WHITE,.95], [.2,color,.8], [.42,color,.26], [.7,color,.06], [1,color,0]]),
          glow: make(96, [[0,color,1], [.18,color,.6], [.4,color,.24], [.65,color,.07], [1,color,0]]),
        });
      }
      return sprites.get(color);
    }
    const white = sprite(WHITE), gold = sprite(GOLD);

    // Stars spread evenly over a sphere and seen from the side crowd towards the middle, as a real burst does
    function sphere(count, reach, life) {
      return Array.from({ length: count }, (_, i) => {
        const z = 1 - 2 * (i + .5) / count, ring = Math.sqrt(1 - z * z), turn = i * 2.39996 + random(-.06, .06);
        const speed = reach * random(.93, 1.05);
        return { x: Math.cos(turn) * ring * speed, y: Math.sin(turn) * ring * speed, life: life * random(.8, 1.08), seed: Math.random() };
      });
    }
    const bursts = show.map(shot => {
      const kind = KINDS[shot.kind];
      const color = shot.kind === 'willow' ? GOLD : colors[shot.color % colors.length];
      const layers = [{ stars: sphere(kind.stars, 1, kind.life), life: kind.life, color }];
      if (shot.pistil !== undefined) {
        layers.push({ stars: sphere(Math.round(kind.stars * .34), .44, kind.life * .72), life: kind.life * .72,
          color: colors[shot.pistil % colors.length] });
      }
      for (const layer of layers) {
        layer.sprite = sprite(layer.color);
        if (kind.glitter) for (const star of layer.stars) {
          star.glitterDelays = [kind.trail * hash(star.seed, 1), kind.trail * hash(star.seed, 2)];
        }
      }
      const done = kind.life * 1.08 + kind.trail + (shot.finish === 'crackle' ? .5 : 0);
      return { ...shot, kind, layers, light: sprite(color).glow, rise: .55 + .6 * shot.size, done, gone: done + 1.2 };
    });
    const smoke = bursts.map(b => ({ rgb:b.layers[0].color, life:b.kind.life, gone:b.gone, t:-1 }));
    const end = repeat ? Infinity : Math.max(...bursts.map(burst => burst.time + burst.gone));

    let width = 0, height = 0, unit = 0, skyHeight = 0;
    function glow(image, x, y, radius, alpha) {
      if (alpha < .004) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
    }

    // The shell climbs on a fading gold tail, slowing to a stop where it breaks
    function climb(burst, age) {
      const ox = burst.x * width, oy = burst.y * height, reach = burst.size * unit;
      const at = s => { const left = 1 - Math.max(0, s); return [ox - reach * .08 * left, oy + height * .2 * left * left]; };
      const s = 1 + age / burst.rise;
      ctx.strokeStyle = `rgb(${GOLD})`;
      for (let j = 0; j < 3; j++) {
        const [x1, y1] = at(s - j * .07), [x2, y2] = at(s - (j + 1) * .07);
        ctx.globalAlpha = .75 * (1 - j / 3) ** 1.5;
        ctx.lineWidth = unit * .0062 * (1 - j * .25);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      const [x, y] = at(s), size = unit * .028;
      ctx.globalAlpha = .7 + .3 * hash(burst.time, Math.floor(age * 30));
      ctx.drawImage(gold.star, x - size / 2, y - size / 2, size, size);
    }

    function open(burst, age) {
      const { kind } = burst;
      const ox = burst.x * width, oy = burst.y * height, reach = burst.size * unit;
      // How far the drag has let the stars spread, how far they have sunk and drifted, at a star's age a
      const place = a => {
        const spread = 1 - Math.exp(-kind.drag * a);
        return [reach * spread, reach * kind.sink * (a - spread / kind.drag), reach * WIND * a];
      };

      // The sky lights up white, then in the burst's colour while the stars burn. The smoke they leave
      // hangs and drifts, dimly lit, until it thins out.
      glow(white.glow, ox, oy, reach * 1.5, .34 * Math.exp(-age * 10));
      const lit = Math.max(0, 1 - age / (kind.life * 1.1));
      glow(burst.light, ox, oy + place(age)[1] * .5, reach * (.7 + .6 * (1 - Math.exp(-kind.drag * age))), .2 * lit * lit);
      const smoke = Math.min(1, age / .8) * Math.max(0, 1 - age / burst.gone);
      glow(burst.light, ox + reach * WIND * age * 1.5, oy + reach * .18, reach * 1.15, .05 * smoke);
      if (age > burst.done) return;

      const step = kind.trail / kind.segments;
      const points = Array.from({ length: kind.segments + 1 }, (_, j) => place(Math.max(0, age - j * step)));
      const head = unit * .04 * kind.head;
      for (const layer of burst.layers) {
        const fade = a => Math.max(0, 1 - (a / (layer.life * 1.08)) ** 3);

        // Trails: one stroke per segment for the whole layer, fainter and thinner towards the tail
        ctx.strokeStyle = `rgb(${layer.color})`;
        for (let j = 0; j < kind.segments; j++) {
          const older = age - (j + 1) * step;
          const alpha = (1 - j / kind.segments) ** 1.4 * fade(Math.max(0, older));
          if (older <= -step || alpha < .01) continue;
          const [f1, g1, d1] = points[j], [f2, g2, d2] = points[j + 1];
          ctx.beginPath();
          const lineWidth = unit * .0056 * kind.line * (1 - .5 * j / kind.segments);
          const margin = lineWidth / 2 + 1;
          for (const star of layer.stars) {
            if (older >= star.life) continue;   // burnt out before this stretch of its trail
            const x1 = ox + star.x * f1 + d1, y1 = oy + star.y * f1 + g1;
            const x2 = ox + star.x * f2 + d2, y2 = oy + star.y * f2 + g2;
            if ((y1 < -margin && y2 < -margin) || (y1 > skyHeight + margin && y2 > skyHeight + margin) ||
                (x1 < -margin && x2 < -margin) || (x1 > width + margin && x2 > width + margin)) continue;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          }
          ctx.globalAlpha = alpha;
          ctx.lineWidth = lineWidth;
          ctx.stroke();
        }

        // Heads: each star shrinks as it burns, and a strobe finish blinks them out at the end
        const [f, g, d] = points[0];
        const margin = head * .65 + 1;   // includes the wider crackle sprite and its antialiased edge
        for (const star of layer.stars) {
          const burnt = age / star.life;
          const x = ox + star.x * f + d, y = oy + star.y * f + g;
          if (y < -margin || y > skyHeight + margin || x < -margin || x > width + margin) continue;
          if (burnt >= 1) {
            // A crackle finish: each star bursts into a white pop a moment after it burns out
            const pop = age - star.life - star.seed * .4;
            if (burst.finish !== 'crackle' || pop < 0 || pop > .07) continue;
            const size = head * 1.3;
            ctx.globalAlpha = 1 - pop / .07;
            ctx.drawImage(white.star, x - size / 2, y - size / 2, size, size);
            continue;
          }
          let alpha = 1 - burnt ** 4;
          if (burst.finish === 'strobe' && burnt > .55 && hash(star.seed, Math.floor(age * 15)) < .5) alpha *= .1;
          const size = head * (.55 + .45 * (1 - burnt));
          ctx.globalAlpha = alpha;
          ctx.drawImage(layer.sprite.star, x - size / 2, y - size / 2, size, size);
        }

        // A willow's trails glitter: two points along each one twinkle on and off
        if (!kind.glitter) continue;
        const size = unit * .014;
        for (const star of layer.stars) {
          for (let k = 1; k <= 2; k++) {
            const a = age - star.glitterDelays[k - 1];
            if (a <= 0 || a >= star.life || hash(star.seed + k, Math.floor(age * 24)) < .6) continue;
            const [f, g, d] = place(a);
            ctx.globalAlpha = .9 * fade(a);
            ctx.drawImage(white.star, ox + star.x * f + d - size / 2, oy + star.y * f + g - size / 2, size, size);
          }
        }
      }
    }

    function draw(clock, reflections = true) {
      ctx.clearRect(0, 0, width, height);
      bursts.forEach((burst, i) => {
        const age = clock - burst.time;
        smoke[i].t = repeat && age >= 0 ? age % repeat : age;
      });
      drawAir(ctx, clock, width, height, skyHeight, smoke);
      if (reflections) reflect?.(clock, bursts, white.glow);
      for (const burst of bursts) {
        let age = clock - burst.time;
        // Looping, each shell climbs again `repeat` seconds after its last launch
        if (repeat && age > repeat - burst.rise) age -= Math.floor((age + burst.rise) / repeat) * repeat;
        if (age < -burst.rise || age > burst.gone) continue;
        if (age < 0) climb(burst, age);
        else open(burst, age);
      }
      ctx.globalAlpha = 1;
    }

    // Positions are fractions of the whole scene: the canvas's parent. The canvas covers only its sky,
    // from the top.
    function resize(maxPixelRatio = 1.5) {
      const scene = canvas.parentElement;
      width = scene.clientWidth;
      height = scene.clientHeight;
      unit = Math.min(width, height * .6);
      bursts.forEach((burst, i) => {
        Object.assign(smoke[i], { x:burst.x * width, y:burst.y * height, radius:burst.size * unit });
      });
      const dpr = Math.min(devicePixelRatio || 1, maxPixelRatio);
      skyHeight = canvas.clientHeight;
      const pixelsWide = Math.round(canvas.clientWidth * dpr), pixelsHigh = Math.round(skyHeight * dpr);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
    }

    const cues = bursts.flatMap(burst => {
      const pan = (burst.x * 2 - 1) * .65;
      const strength = (.65 + burst.size * .65) * (distant ? .57 : 1);
      const delay = distant ? .16 : .035;
      const sounds = [
        { time:burst.time - burst.rise + delay, effect:'launch', pan, strength },
        { time:burst.time + delay, effect:burst.size >= .48 ? 'shellBoom' : 'burst', pan, strength },
      ];
      if (burst.finish === 'crackle') {
        sounds.push({ time:burst.time + burst.kind.life + delay, effect:'shellCrackle', pan, strength });
      }
      return sounds;
    });
    function paint(clock, before, playCue) {
      for (const cue of cues) {
        const { time } = cue;
        if (clock < time) continue;
        const occurrence = repeat ? time + Math.floor((clock - time) / repeat) * repeat : time;
        // Drop stale sounds after a stall instead of playing several missed shells at once.
        if (occurrence > before && clock - occurrence < .18) playCue(cue);
      }
      draw(clock);
    }
    function warm() {
      if (!width || !skyHeight || !bursts.length) return;
      draw(bursts[0].time - .12, false);
      draw(bursts[0].time + .18, false);
      draw(0, false);
    }
    return { paint, resize, warm, ready:drawAir.ready, end };
  };
})();
