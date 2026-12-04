(() => {
  function mountFireworks(canvas, shows, repeat = 0) {
    const slide = canvas.closest('.slide');
    const frame = slide.closest('.frame');
    const crowd = slide.querySelector('.scoreboard-crowd');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const colors = window.footballSeason.colors.fireworks?.length
      ? window.footballSeason.colors.fireworks : ['255,202,142', '255,238,206'];
    const random = (min, max) => min + (max - min) * Math.random();
    const bursts = shows.map(([time, x, y, color], index) => ({
      time, x, y, color: colors[color % colors.length],
      sparks: Array.from({ length: index % 2 ? 63 : 83 }, (_, i) => ({
        angle: i / (index % 2 ? 63 : 83) * Math.PI * 2 + random(-.064,.064),
        speed: random(.163,.46),
        span: random(1.02, 1.91),
        warm: i % 4 === 0,
        phase: random(0, Math.PI * 2),
      })),
    }));

    let width = 0, height = 0, raf = 0, previous = null, clock = 0;
    const active = () => slide.classList.contains('active') && !frame.classList.contains('is-picking');
    const playing = () => active() && !frame.classList.contains('paused') && !document.hidden && !reduce.matches;

    function glow(x, y, radius, color, opacity) {
      const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
      halo.addColorStop(0, `rgba(${color},${opacity})`);
      halo.addColorStop(.22, `rgba(${color},${opacity*.36})`);
      halo.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(x-radius, y-radius, radius*2, radius*2);
    }

    function paint() {
      ctx.clearRect(0, 0, width, height);
      let flash = 0, source = null;
      for (const burst of bursts) {
        const elapsed = clock - burst.time;
        const age = repeat && elapsed > repeat - .53 ? elapsed - Math.floor((elapsed + .53) / repeat) * repeat : elapsed;
        if (age < -.53 || age > 1.95) continue;
        const originX = width * burst.x, originY = height * burst.y;
        if (age < 0) {
          const progress = (age + .53) / .53;
          const y = originY + height*.18*(1-progress)**1.24;
          const x = originX - width*.037*(1-progress);
          const tail = ctx.createLinearGradient(x, y, x-3, y+17);
          tail.addColorStop(0, '#fff0cdd9');
          tail.addColorStop(1, '#ff955800');
          ctx.strokeStyle = tail;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x-3, y+17);
          ctx.stroke();
          continue;
        }

        const light = .77*Math.exp(-age*3.8) + .23*Math.exp(-age*11);
        if (light > flash) { flash = light; source = burst; }
        glow(originX, originY, width*.36, burst.color, .23*light);
        if (age < .20) glow(originX, originY, width*.085, '255,238,206', .64*Math.exp(-age*16));

        for (const spark of burst.sparks) {
          if (age >= spark.span) continue;
          const life = 1 - age/spark.span;
          const trail = Math.max(0, age - (.04 + .075*life));
          const radius = width*spark.speed*(1-Math.exp(-age*1.73));
          const tailRadius = width*spark.speed*(1-Math.exp(-trail*1.73));
          const x = Math.cos(spark.angle), y = Math.sin(spark.angle) * .93;
          const fall = width*.10*age*age;
          const twinkle = .67 + .33*Math.sin(spark.phase + age*21);
          const color = spark.warm ? '255,226,179' : burst.color;
          ctx.strokeStyle = `rgba(${color},${life**1.61*(.36+.64*twinkle)})`;
          ctx.lineWidth = .5 + .65*life;
          ctx.beginPath();
          ctx.moveTo(originX + x*tailRadius, originY + y*tailRadius + width*.10*trail*trail);
          ctx.lineTo(originX + x*radius, originY + y*radius + fall);
          ctx.stroke();
        }
      }
      crowd?.style.setProperty('--crowd-flash', flash.toFixed(3));
      if (source && crowd) {
        crowd.style.setProperty('--crowd-light', `rgb(${source.color})`);
        crowd.style.setProperty('--crowd-light-x', `${source.x*100}%`);
      }
    }

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      if (active() && !reduce.matches) paint();
    }

    function tick(now) {
      raf = 0;
      if (!playing()) return;
      const before = clock;
      if (previous !== null) clock += (now - previous) / 1000;
      previous = now;
      for (const { time, x } of bursts) {
        if (before < time && time <= clock) window.sound?.effect('burst', canvas, { pan:(x * 2 - 1) * .55 });
      }
      paint();
      raf = requestAnimationFrame(tick);
    }

    function sync() {
      if (!playing()) {
        cancelAnimationFrame(raf);
        raf = 0;
        previous = null;
        if (!active() || reduce.matches) {
          clock = 0;
          ctx.clearRect(0, 0, width, height);
          crowd?.style.setProperty('--crowd-flash', '0');
        }
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    }

    const observer = new MutationObserver(sync);
    for (const element of [frame, slide]) observer.observe(element, { attributeFilter: ['class'] });
    new ResizeObserver(resize).observe(canvas);
    reduce.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    resize();
    sync();
  }

  const scoreboard = document.querySelector('.scoreboard-fireworks');
  if (scoreboard) mountFireworks(scoreboard, [[1.93,.24,.112,0], [3.07,.56,.155,2], [4.43,.35,.141,1], [5.74,.59,.112,3], [6.68,.25,.105,2]]);

  const rivalry = document.querySelector('.rivalry-fireworks');
  if (rivalry) mountFireworks(rivalry, [[1.55,.14,.32,1], [2.60,.85,.33,2], [3.76,.69,.41,3],
    [4.74,.22,.40,0], [5.95,.87,.28,1], [7.04,.13,.34,2]], 7.5);
})();
