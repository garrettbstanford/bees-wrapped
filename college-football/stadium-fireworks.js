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
  // fade: for a canvas whose page drops its mask and screen blend on the slowest phones (the finale), where the
  // canvas fades in from its top and out at its bottom ([end of the fade in, start of the fade out], fractions of
  // its height). There the canvas fades its own edges and leaves out the vapor, whose dark smoke would darken the
  // sky without the screen blend instead of catching the light.
  window.createStadiumFireworks = function (canvas, show, { colors, repeat = 0, reflect, distant = false, cloudTop = 0, fade }) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const perf = window.storyPerf;
    const plain = () => fade && perf?.low;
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
    // Slower phones get sparser shells, each with its shape and timing; a shell is filled again if the level drops.
    // Far-off shells are small on screen, so the slowest phones thin them out further.
    let level = perf?.level;
    const starCount = n => perf ? perf.count(n, .8, distant ? .45 : .6) : n;
    function fill(burst) {
      const { kind } = burst;
      burst.layers = [{ stars: sphere(starCount(kind.stars), 1, kind.life), life: kind.life, color: burst.color }];
      if (burst.pistil !== undefined) {
        burst.layers.push({ stars: sphere(starCount(Math.round(kind.stars * .34)), .44, kind.life * .72), life: kind.life * .72,
          color: colors[burst.pistil % colors.length] });
      }
      for (const layer of burst.layers) {
        layer.sprite = sprite(layer.color);
        if (kind.glitter) for (const star of layer.stars) {
          star.glitterDelays = [kind.trail * hash(star.seed, 1), kind.trail * hash(star.seed, 2)];
        }
      }
    }
    const bursts = show.map(shot => {
      const kind = KINDS[shot.kind];
      const color = shot.kind === 'willow' ? GOLD : colors[shot.color % colors.length];
      const done = kind.life * 1.08 + kind.trail + (shot.finish === 'crackle' ? .5 : 0);
      const burst = { ...shot, kind, color, light: sprite(color).glow, rise: .55 + .6 * shot.size, done, gone: done + 1.2, age: -Infinity };
      fill(burst);
      return burst;
    });
    const smoke = bursts.map(b => ({ rgb:b.layers[0].color, life:b.kind.life, gone:b.gone, t:-1 }));
    const end = repeat ? Infinity : Math.max(...bursts.map(burst => burst.time + burst.gone));

    // The canvas covers the scene's sky from skyTop down to skyHeight (scene pixels): all of it from the top, or a
    // band of it where only that band shows
    let width = 0, height = 0, unit = 0, skyTop = 0, skyHeight = 0, edges = null;
    function glow(image, x, y, radius, alpha, target = ctx) {
      if (alpha < .004) return false;
      target.globalAlpha = Math.min(1, alpha);
      target.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
      return true;
    }
    // How far the drag has let a burst's stars spread, how far they have sunk and drifted, at a star's age a
    function placeOf(burst, a) {
      const { kind } = burst, reach = burst.size * unit;
      const spread = 1 - Math.exp(-kind.drag * a);
      return [reach * spread, reach * kind.sink * (a - spread / kind.drag), reach * WIND * a];
    }

    // The sky flashes white the instant a shell breaks, then lights up in its colour while its stars burn, and the
    // smoke they leave hangs and drifts, dimly lit, until it thins out. All of it is soft, so it is drawn small, a
    // quarter of the scene's size each way, and that picture is laid once into the air's (or onto the sky until the
    // air is ready) rather than each glow at full size. Returns the rows it reached.
    const lightCanvas = document.createElement('canvas'), light = lightCanvas.getContext('2d');
    let litFrom = 0, litTo = 0;
    function skyLight(target) {
      const w = Math.max(1, Math.ceil(width / 4)), h = Math.max(1, Math.ceil((skyHeight - skyTop) / 4));
      if (lightCanvas.width !== w || lightCanvas.height !== h) {
        lightCanvas.width = w;
        lightCanvas.height = h;
      } else if (litTo > litFrom) {
        light.setTransform(1, 0, 0, 1, 0, 0);
        light.clearRect(0, litFrom, w, litTo - litFrom);
      }
      litFrom = litTo = 0;
      const across = w / width, down = h / (skyHeight - skyTop);
      light.setTransform(across, 0, 0, down, 0, -skyTop * down);
      light.globalCompositeOperation = 'lighter';
      let top = Infinity, bottom = -Infinity;
      const reached = (y, radius) => { top = Math.min(top, y - radius); bottom = Math.max(bottom, y + radius); };
      for (const burst of bursts) {
        const { age, kind } = burst;
        if (age < 0 || age > burst.gone) continue;
        const ox = burst.x * width, oy = burst.y * height, reach = burst.size * unit;
        if (glow(white.glow, ox, oy, reach * 1.5, .34 * Math.exp(-age * 10), light)) reached(oy, reach * 1.5);
        const lit = Math.max(0, 1 - age / (kind.life * 1.1));
        const y = oy + placeOf(burst, age)[1] * .5, radius = reach * (.7 + .6 * (1 - Math.exp(-kind.drag * age)));
        if (glow(burst.light, ox, y, radius, .2 * lit * lit, light)) reached(y, radius);
        const smoke = Math.min(1, age / .8) * Math.max(0, 1 - age / burst.gone);
        if (glow(burst.light, ox + reach * WIND * age * 1.5, oy + reach * .18, reach * 1.15, .05 * smoke, light)) {
          reached(oy + reach * .18, reach * 1.15);
        }
      }
      if (top > bottom) return null;
      litFrom = Math.max(0, Math.floor((top - skyTop) * down) - 1);
      litTo = Math.min(h, Math.ceil((bottom - skyTop) * down) + 1);
      if (litTo <= litFrom) return null;
      target.globalAlpha = 1;
      target.drawImage(lightCanvas, 0, litFrom, w, litTo - litFrom, 0, skyTop + litFrom / down, width, (litTo - litFrom) / down);
      return [skyTop + litFrom / down, skyTop + litTo / down];
    }
    // How long after a shell breaks its flash is bright enough that the air is redrawn on every frame for it
    const FLASH = .19;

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
      const ox = burst.x * width, oy = burst.y * height;
      const place = a => placeOf(burst, a);
      if (age > burst.done) return;

      // The slowest phones draw each trail in about half as many strokes
      const segments = perf?.low ? Math.round(kind.segments / 2) : kind.segments;
      const step = kind.trail / segments;
      const points = Array.from({ length: segments + 1 }, (_, j) => place(Math.max(0, age - j * step)));
      const head = unit * .04 * kind.head;
      for (const layer of burst.layers) {
        const fade = a => Math.max(0, 1 - (a / (layer.life * 1.08)) ** 3);

        // Trails: one stroke per segment for the whole layer, fainter and thinner towards the tail
        ctx.strokeStyle = `rgb(${layer.color})`;
        for (let j = 0; j < segments; j++) {
          const older = age - (j + 1) * step;
          const alpha = (1 - j / segments) ** 1.4 * fade(Math.max(0, older));
          if (older <= -step || alpha < .01) continue;
          const [f1, g1, d1] = points[j], [f2, g2, d2] = points[j + 1];
          ctx.beginPath();
          const lineWidth = unit * .0056 * kind.line * (1 - .5 * j / segments);
          const margin = lineWidth / 2 + 1;
          for (const star of layer.stars) {
            if (older >= star.life) continue;   // burnt out before this stretch of its trail
            const x1 = ox + star.x * f1 + d1, y1 = oy + star.y * f1 + g1;
            const x2 = ox + star.x * f2 + d2, y2 = oy + star.y * f2 + g2;
            if ((y1 < skyTop - margin && y2 < skyTop - margin) || (y1 > skyHeight + margin && y2 > skyHeight + margin) ||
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
          if (y < skyTop - margin || y > skyHeight + margin || x < -margin || x > width + margin) continue;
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
      if (perf && perf.level !== level) {
        // The level dropped while the show was up: a lighter canvas and sparser shells from here on
        level = perf.level;
        bursts.forEach(fill);
        resize();
      }
      ctx.clearRect(0, 0, width, height);
      bursts.forEach((burst, i) => {
        let age = clock - burst.time;
        smoke[i].t = repeat && age >= 0 ? age % repeat : age;
        // Looping, each shell climbs again `repeat` seconds after its last launch
        if (repeat && age > repeat - burst.rise) age -= Math.floor((age + burst.rise) / repeat) * repeat;
        burst.age = age;
      });
      const flashing = bursts.some(({ age }) => age >= 0 && age < FLASH);
      if (!drawAir(ctx, clock, width, height, skyHeight, smoke, 1, skyLight, !plain(), flashing)) skyLight(ctx);
      if (reflections) reflect?.(clock, bursts, white.glow);
      for (const burst of bursts) {
        const { age } = burst;
        if (age < -burst.rise || age > burst.gone) continue;
        if (age < 0) climb(burst, age);
        else open(burst, age);
      }
      ctx.globalAlpha = 1;
      if (plain()) {
        const band = skyHeight - skyTop;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = edges;
        ctx.fillRect(0, skyTop, width, band * fade[0]);
        ctx.fillRect(0, skyTop + band * fade[1], width, band * (1 - fade[1]));
        ctx.globalCompositeOperation = 'lighter';
      }
    }

    // Positions are fractions of the whole scene: the canvas's parent. The canvas covers only its sky: from the
    // top, or a band of it where only that band shows.
    let pixelRatioCap = 1.5;
    function resize(cap = pixelRatioCap) {
      pixelRatioCap = cap;
      const scene = canvas.parentElement;
      width = scene.clientWidth;
      height = scene.clientHeight;
      unit = Math.min(width, height * .6);
      bursts.forEach((burst, i) => {
        Object.assign(smoke[i], { x:burst.x * width, y:burst.y * height, radius:burst.size * unit });
      });
      const dpr = perf ? perf.ratio(cap) : Math.min(devicePixelRatio || 1, cap);
      skyTop = canvas.offsetParent === scene ? canvas.offsetTop : 0;
      skyHeight = skyTop + canvas.clientHeight;
      const pixelsWide = Math.round(canvas.clientWidth * dpr), pixelsHigh = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, -skyTop * dpr);
      if (fade) {
        // Clears what is drawn, all of it at the band's edges and none of it between the fades
        edges = ctx.createLinearGradient(0, skyTop, 0, skyHeight);
        edges.addColorStop(0, '#000');
        edges.addColorStop(fade[0], 'rgba(0,0,0,0)');
        edges.addColorStop(fade[1], 'rgba(0,0,0,0)');
        edges.addColorStop(1, '#000');
      }
      ctx.globalCompositeOperation = 'lighter';
      // Square ends are much quicker to draw; the round ones fill the joins along a trail more smoothly, which only
      // the top level keeps
      ctx.lineCap = perf && !perf.high ? 'butt' : 'round';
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
    // bursts and whiteGlow are for light a page builds ahead from the show (the rivalry's reflections)
    return { paint, resize, warm, ready:drawAir.ready, end, bursts, whiteGlow:white.glow };
  };
})();
