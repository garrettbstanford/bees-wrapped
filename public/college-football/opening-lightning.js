// The story clock drives both bands so a pause freezes the discharge mid-strike.
(() => {
  const theme = window.storyTheme;
  if (!theme || !document.querySelector('.opening-cards')) return;
  const { red, accent } = window.footballSeason.colors;
  const random = (low, high) => low + Math.random() * (high - low);
  const clamp = value => Math.max(0, Math.min(1, value));
  const span = 400; // horizontal drawing units, independent of screen size

  // Displace successive midpoints perpendicular to the local channel. Keeping
  // these vertices for the life of a discharge lets the return stroke retrace it.
  function fracture(points, passes, roughness) {
    for (let pass = 0; pass < passes; pass++) {
      const split = [points[0]];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const along = random(.35, .65), across = random(-roughness, roughness);
        split.push({ x:a.x + along * dx - across * dy, y:a.y + along * dy + across * dx }, b);
      }
      points = split;
    }
    return points;
  }

  function discharge() {
    const anchors = [];
    for (let i = 0; i <= 7; i++) {
      anchors.push({ x:-14 + i * (span + 28) / 7, y:random(-25, 25) });
    }
    const trunk = fracture(anchors, 5, .31);
    const channels = [{ points:trunk, start:0, travel:1, weight:0 }];
    for (let i = 0; i < 15; i++) {
      const index = Math.floor(random(5, trunk.length - 10));
      const root = trunk[index], length = random(15, 75);
      const slope = Math.random() < .5 ? -1 : 1;
      const tip = { x:root.x + length * random(-.3, 1), y:root.y + slope * length * random(.27, .85) };
      const fork = fracture([root, tip], 5, .38);
      const start = index / (trunk.length - 1), travel = length / span * 1.45;
      channels.push({ points:fork, start, travel, weight:1 });
      const joint = Math.floor(random(6, 23)), twig = fork[joint];
      const end = { x:twig.x + random(-13, 22), y:twig.y + slope * random(4, 20) };
      channels.push({ points:fracture([twig, end], 3, .4), start:start + travel * joint / 32, travel:.09, weight:2 });
    }
    return { channels, leaderMs:random(115, 185), echoMs:random(140, 240), reverse:Math.random() < .5 };
  }

  // Clip in order along the actual path, including bends that double back in X.
  function trace(path, points, from, to) {
    const last = points.length - 1, a = clamp(from) * last, b = clamp(to) * last;
    if (b <= a) return;
    const pointAt = t => {
      const i = Math.min(Math.floor(t), last - 1), p = points[i], q = points[i + 1];
      return { x:p.x + (q.x - p.x) * (t - i), y:p.y + (q.y - p.y) * (t - i) };
    };
    const first = pointAt(a), end = pointAt(b);
    path.moveTo(first.x, first.y);
    for (let i = Math.floor(a) + 1; i < b; i++) path.lineTo(points[i].x, points[i].y);
    path.lineTo(end.x, end.y);
  }

  function stroke(ctx, path, color, width, alpha) {
    ctx.globalAlpha = clamp(alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }

  function createBand(position) {
    const canvas = document.createElement('canvas');
    canvas.className = 'opening-lightning opening-lightning-' + position;
    const ctx = canvas.getContext('2d');
    // A small luminous copy gives even the smallest forks a soft, local bloom.
    const bloom = document.createElement('canvas');
    const glow = bloom.getContext('2d');
    return { canvas, ctx, bloom, glow, start:0, strike:null };
  }

  function drawBand(band, elapsed, duration) {
    const { canvas, ctx, bloom, glow } = band;
    if (!ctx || !glow) return;
    if (!band.strike && elapsed >= band.start && duration - elapsed > 250) {
      band.strike = discharge();
      band.began = elapsed;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!band.strike) return;
    const { channels, leaderMs, echoMs, reverse } = band.strike;
    const age = elapsed - band.began, sinceContact = age - leaderMs;
    const head = age / leaderMs;
    // The leader advances in steps. A fast return wave follows contact, with a
    // weaker restrike in the cooling channel before it goes dark.
    const stepped = (Math.floor(head * 13) + Math.min(1, (head * 13 % 1) * 2.8)) / 13;
    const decay = Math.exp(-Math.max(0, sinceContact) / 92);
    const echoAge = sinceContact - echoMs;
    const echo = echoAge < 0 ? 0 : .61 * Math.exp(-echoAge / 59);
    const heat = sinceContact < 0 ? .5 : decay + echo;
    const fade = clamp((duration - elapsed) / 125);
    if (heat * fade < .012) return;
    const paths = [new Path2D(), new Path2D(), new Path2D()], returnPath = new Path2D();
    for (const channel of channels) {
      const progress = (stepped - channel.start) / channel.travel;
      const points = channel.points, path = paths[channel.weight];
      if (channel.weight === 1) {
        trace(path, points, 0, Math.min(.64, progress));
        trace(paths[2], points, .64, progress);
      } else trace(path, points, 0, progress);
    }
    const waveAge = echoAge >= 0 ? echoAge : sinceContact;
    if (waveAge >= 0) trace(returnPath, channels[0].points, 1 - waveAge / 48, 1 - (waveAge - 40) / 48);

    function project(target, surface) {
      const scale = surface.width / span;
      target.setTransform(reverse ? -scale : scale, 0, 0, scale, reverse ? surface.width : 0, surface.height / 2);
      target.lineJoin = target.lineCap = 'round';
    }
    glow.resetTransform();
    glow.clearRect(0, 0, bloom.width, bloom.height);
    project(glow, bloom);
    glow.shadowColor = red;
    glow.shadowBlur = 3;
    stroke(glow, paths[0], red, 12, .49 * heat * fade);
    stroke(glow, paths[1], accent, 4, .26 * heat * fade);
    stroke(glow, returnPath, accent, 11, .72 * fade);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.drawImage(bloom, 0, 0, canvas.width, canvas.height);
    project(ctx, canvas);
    stroke(ctx, paths[0], red, 4.8, .51 * heat * fade);
    stroke(ctx, paths[0], accent, 2.2, .84 * heat * fade);
    stroke(ctx, paths[0], '#fff8f5', 1.05, 1.45 * heat * fade);
    stroke(ctx, paths[1], accent, 1.25, .80 * heat * fade);
    stroke(ctx, paths[1], '#fff0e9', .5, .95 * heat * fade);
    stroke(ctx, paths[2], accent, .48, .88 * heat * fade);
    stroke(ctx, returnPath, '#fff', 1.9, fade * (echoAge >= 0 ? .65 : 1));
  }

  let bands, activeCard, previousTime = -1, width, height, density;
  theme.drawOpeningLightning = (card, elapsed, duration) => {
    if (!bands) bands = [createBand('upper'), createBand('lower')];
    const restart = card !== activeCard || elapsed < previousTime;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (restart || width !== card.clientWidth || height !== card.clientHeight || density !== dpr) {
      width = card.clientWidth;
      height = card.clientHeight;
      density = dpr;
      bands.forEach((band, index) => {
        if (restart) {
          card.prepend(band.canvas);
          band.strike = null;
          band.start = duration * (index ? random(.56, .66) : random(.08, .16));
        }
        band.canvas.width = Math.max(1, Math.round(width * dpr));
        band.canvas.height = Math.max(1, Math.round(Math.min(width * .54, height * .26) * dpr));
        band.bloom.width = 90;
        band.bloom.height = Math.max(1, Math.round(90 * band.canvas.height / band.canvas.width));
      });
      activeCard = card;
    }
    previousTime = elapsed;
    for (const band of bands) drawBand(band, elapsed, duration);
  };
})();
