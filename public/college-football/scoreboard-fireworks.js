// Fireworks on two slides, each on one canvas: a show over the scoreboard and a loop over the rivalry's
// stadium. Each draws only while its slide is up and the story is playing.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + (max - min) * Math.random();
  const palette = () => window.footballSeason.colors.fireworks?.length
    ? window.footballSeason.colors.fireworks : ['255,202,142', '255,238,206'];

  // Calls draw(clock) every frame while the canvas's slide is up and playing. The clock counts seconds
  // from the slide's arrival and starts over each time it arrives. Each cue plays the burst sound once
  // as the clock passes it. A show with an end stops drawing there.
  function run(canvas, { draw, resize, clear, cues, end = Infinity }) {
    const slide = canvas.closest('.slide');
    const frame = slide.closest('.frame');
    let raf = 0, previous = null, clock = 0;
    const active = () => slide.classList.contains('active') && !frame.classList.contains('is-picking');
    const playing = () => active() && !frame.classList.contains('paused') && !document.hidden && !reduce.matches;

    function tick(now) {
      raf = 0;
      if (!playing()) return;
      const before = clock;
      if (previous !== null) clock += (now - previous) / 1000;
      previous = now;
      for (const { time, x } of cues) {
        if (before < time && time <= clock) window.sound?.effect('burst', canvas, { pan:(x * 2 - 1) * .55 });
      }
      draw(clock);
      if (clock < end) raf = requestAnimationFrame(tick);
    }

    function sync() {
      if (!playing()) {
        cancelAnimationFrame(raf);
        raf = 0;
        previous = null;
        if (!active() || reduce.matches) {
          clock = 0;
          clear();
        }
      } else if (!raf && clock < end) {
        raf = requestAnimationFrame(tick);
      }
    }

    const observer = new MutationObserver(sync);
    for (const element of [frame, slide]) observer.observe(element, { attributeFilter: ['class'] });
    new ResizeObserver(() => {
      resize();
      if (active() && !reduce.matches) draw(clock);
    }).observe(canvas);
    reduce.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    resize();
    sync();
  }

  // ---------- The shells ----------
  // Each shell climbs from behind the board or the stands on a gold tail and breaks into a sphere of stars. The stars
  // slow in the air and sink as they burn, so a burst reads round, droops at the end and leaves trails
  // that curve. Every position comes straight from the clock, so a dropped frame or a pause never
  // changes a shape. For phones: every glow is a sprite drawn once per colour and scaled into place,
  // each layer's trails go out as a few batched strokes, and the canvas covers only the sky.
  const GOLD = '255,184,96', WHITE = '255,246,232';
  const WIND = .05;   // burst radii per second, to the right
  const KINDS = {
    // stars, drag (per second), sink (burst radii per second, once the drag has spent the burst),
    // life of a star and length of its trail (seconds), trail segments, trail weight, head size
    peony: { stars:92, drag:2.7, sink:.3, life:1.5, trail:.18, segments:3, line:1, head:1 },
    chrysanthemum: { stars:104, drag:2.4, sink:.32, life:1.75, trail:.4, segments:4, line:.85, head:.8 },
    willow: { stars:80, drag:1.6, sink:.44, life:2.9, trail:.8, segments:5, line:.8, head:.5, glitter:true },
  };
  // When each shell breaks, where (fractions of the scene) and how big (fractions of its width, capped
  // on wide frames). Colours index the team's fireworks colours; a pistil is a smaller inner sphere.
  // The scoreboard's shells break above the board, the rivalry's high in the night sky around the title,
  // climbing from behind the highlight. The rivalry's show repeats every 7.5s.
  const SCOREBOARD_SHOW = [
    { time:1.93, x:.34, y:.14, size:.56, kind:'peony', color:0, pistil:2 },
    { time:3.07, x:.64, y:.12, size:.48, kind:'chrysanthemum', color:1, finish:'crackle' },
    { time:3.6, x:.13, y:.1, size:.3, kind:'peony', color:3 },
    { time:4.43, x:.44, y:.15, size:.62, kind:'willow' },
    { time:5.74, x:.68, y:.13, size:.5, kind:'peony', color:0, pistil:1, finish:'crackle' },
    { time:6.68, x:.28, y:.12, size:.56, kind:'chrysanthemum', color:2, pistil:0, finish:'strobe' },
  ];
  const RIVALRY_SHOW = [
    { time:1.55, x:.2, y:.12, size:.44, kind:'peony', color:1, pistil:0 },
    { time:2.6, x:.8, y:.1, size:.4, kind:'chrysanthemum', color:2, finish:'crackle' },
    { time:3.76, x:.56, y:.15, size:.34, kind:'peony', color:3 },
    { time:4.74, x:.34, y:.13, size:.5, kind:'willow' },
    { time:5.95, x:.82, y:.14, size:.42, kind:'peony', color:1, pistil:2, finish:'crackle' },
    { time:7.04, x:.16, y:.1, size:.44, kind:'chrysanthemum', color:2, pistil:0, finish:'strobe' },
  ];

  function shells(canvas, show, repeat = 0) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const colors = palette();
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
      for (const layer of layers) layer.sprite = sprite(layer.color);
      const done = kind.life * 1.08 + kind.trail + (shot.finish === 'crackle' ? .5 : 0);
      return { ...shot, kind, layers, light: sprite(color).glow, rise: .55 + .6 * shot.size, done, gone: done + 1.2 };
    });
    const end = repeat ? Infinity : Math.max(...bursts.map(burst => burst.time + burst.gone));

    let width = 0, height = 0, unit = 0;
    const hash = (seed, step) => { const h = Math.sin(seed * 9301 + step * 49.297) * 43758.5453; return h - Math.floor(h); };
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
          for (const star of layer.stars) {
            if (older >= star.life) continue;   // burnt out before this stretch of its trail
            ctx.moveTo(ox + star.x * f1 + d1, oy + star.y * f1 + g1);
            ctx.lineTo(ox + star.x * f2 + d2, oy + star.y * f2 + g2);
          }
          ctx.globalAlpha = alpha;
          ctx.lineWidth = unit * .0056 * kind.line * (1 - .5 * j / kind.segments);
          ctx.stroke();
        }

        // Heads: each star shrinks as it burns, and a strobe finish blinks them out at the end
        const [f, g, d] = points[0];
        for (const star of layer.stars) {
          const burnt = age / star.life;
          const x = ox + star.x * f + d, y = oy + star.y * f + g;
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
            const a = age - kind.trail * hash(star.seed, k);
            if (a <= 0 || a >= star.life || hash(star.seed + k, Math.floor(age * 24)) < .6) continue;
            const [f, g, d] = place(a);
            ctx.globalAlpha = .9 * fade(a);
            ctx.drawImage(white.star, ox + star.x * f + d - size / 2, oy + star.y * f + g - size / 2, size, size);
          }
        }
      }
    }

    function draw(clock) {
      ctx.clearRect(0, 0, width, height);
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
    function resize() {
      const scene = canvas.parentElement;
      width = scene.clientWidth;
      height = scene.clientHeight;
      unit = Math.min(width, height * .6);
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
    }

    run(canvas, { draw, resize, clear: () => ctx.clearRect(0, 0, width, height), cues: bursts, end });
  }

  const scoreboard = document.querySelector('.scoreboard-fireworks');
  if (scoreboard) shells(scoreboard, SCOREBOARD_SHOW);

  const rivalry = document.querySelector('.rivalry-fireworks');
  if (rivalry) shells(rivalry, RIVALRY_SHOW, 7.5);
})();
