(() => {
  // Blurs what is on a canvas, as filter:blur() would with this deviation in canvas pixels. Chapters use it to
  // paint a soft backdrop once, small, where the phone would otherwise blur a full screen under everything that
  // moves over it. Three running averages each way come to a Gaussian; the edges repeat.
  window.storyTheme.softenCanvas = (ctx, deviation) => {
    const { width, height } = ctx.canvas;
    const picture = ctx.getImageData(0, 0, width, height);
    const data = picture.data;
    const a = new Float32Array(width * height), b = new Float32Array(width * height);
    const ideal = Math.floor(Math.sqrt(4 * deviation * deviation + 1));
    const narrow = ideal % 2 ? ideal : ideal - 1;
    const narrowPasses = Math.round((12 * deviation * deviation - 3 * narrow * narrow - 12 * narrow - 9) / (-4 * narrow - 4));
    function average(from, to, count, lines, reach, step, stride) {
      for (let line = 0; line < lines; line++) {
        const first = line * stride, last = first + (count - 1) * step;
        let sum = from[first] * (reach + 1);
        for (let i = 1; i <= reach; i++) sum += from[Math.min(first + i * step, last)];
        for (let at = first; at <= last; at += step) {
          to[at] = sum / (2 * reach + 1);
          sum += from[Math.min(at + (reach + 1) * step, last)] - from[Math.max(at - reach * step, first)];
        }
      }
    }
    for (let channel = 0; channel < 3; channel++) {
      for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + channel];
      for (let pass = 0; pass < 3; pass++) {
        const reach = (narrow + (pass < narrowPasses ? 0 : 2) - 1) / 2;
        average(a, b, width, height, reach, 1, width);
        average(b, a, height, width, reach, width, 1);
      }
      for (let i = 0; i < a.length; i++) data[i * 4 + channel] = a[i];
    }
    ctx.putImageData(picture, 0, 0);
  };

  const slide = document.querySelector('.s-heroes');
  if (slide.hidden) { slide.remove(); return; }
  const season = window.footballSeason;
  const fan = window.footballFan;
  const unitNames = { offense:'Offense', defense:'Defense', specialTeams:'Special Teams' };
  const media = season.gamedayHeroes?.media ?? {};
  const heroes = Object.keys(unitNames).flatMap(unit => {
    const award = fan.gamedayHeroes?.units?.[unit];
    return award?.status === 'ready' ? [{ ...award, unit, label:unitNames[unit], art:media[award.playerId] }] : [];
  });
  const attended = new Set((fan.attended ?? []).map(String));
  const games = [...season.homeGames, ...(season.otherGames ?? [])]
    .filter(game => game.completed !== false && attended.has(String(game.id ?? game.date)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (season.chapters?.gamedayHeroes === false || !heroes.length || !games.length) {
    slide.remove();
    return;
  }

  const frame = slide.closest('.frame');
  const base = new URL(document.currentScript.src);
  const asset = path => new URL(path, base).href;
  const find = selector => slide.querySelector(selector);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const beat = Object.fromEntries([...slide.querySelectorAll('[data-heroes]')].map(el => [el.dataset.heroes, el]));
  const players = new Map((season.athletes ?? []).map(athlete => [athlete.name.toLowerCase(), athlete]));
  const perf = window.storyPerf;
  // A picture to paint from, and a promise that settles once it has loaded or failed.
  function art(path) {
    const image = new Image();
    const settled = !path ? Promise.resolve() : new Promise(done => { image.onload = image.onerror = done; });
    if (path) image.src = asset(path);
    return [image, settled];
  }

  // ---------- The locker room ----------
  // The room is one soft picture: the photograph, its side panels dyed the team's color, the two light strips and
  // the emblem, all blurred together. It is painted here once, small, and stretched over the screen, so the phone
  // isn't blurring a screen of photograph under every frame of smoke and cards. A second copy has the emblem
  // dimmed, for the summary, where it sits behind the title.
  const room = find('.heroes-locker-room');
  let roomArt, emblemArt, smokeArt, sceneVisit = 0;
  const roomCanvases = [...room.querySelectorAll('canvas')];
  const roomWidth = () => Math.max(frame.clientWidth, .5628 * frame.clientHeight);
  // how soft the room is, as a share of its width: 1.4% of the screen's, between 3 and 7 px
  const roomSoftness = () => Math.min(7, Math.max(3, .014 * frame.clientWidth)) / roomWidth();
  let paintedSoftness = 0;

  function teamColor(value) {
    room.style.color = value;
    const color = getComputedStyle(room).color;
    room.style.color = '';
    return color;
  }

  function paintRoom(canvas, emblemOpacity) {
    const ctx = canvas.getContext('2d', { willReadFrequently:true });
    const { width, height } = canvas;
    const px = width / roomWidth();   // a CSS pixel of the room, in canvas pixels
    // a shape on the left wall and its mirror image on the right
    const walls = points => {
      ctx.beginPath();
      for (const mirrored of [false, true]) {
        points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((mirrored ? 1 - x : x) * width, y * height));
        ctx.closePath();
      }
      ctx.fill();
    };
    ctx.drawImage(roomArt, 0, 0, width, height);
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = teamColor('color-mix(in srgb,var(--team-red,#18479a) 88%,var(--hero-glow))');
    walls([[0, .148], [.2125, .2625], [.2125, .3085], [0, .232]]);
    ctx.globalCompositeOperation = 'source-over';
    const glow = teamColor('var(--hero-glow)');
    ctx.fillStyle = ctx.shadowColor = glow;
    // a drop-shadow's length is its blur's deviation, twice what a canvas shadow of that blur has
    ctx.shadowBlur = .016 * frame.clientWidth * px;
    walls([[0, .08], [.22, .2285], [.2165, .231], [0, .086]]);
    if (emblemArt.naturalWidth) {
      // The emblem throws a tight dark shadow, and the two together a wide glow.
      const fit = Math.min(.28 * width / emblemArt.naturalWidth, .098 * height / emblemArt.naturalHeight);
      const w = emblemArt.naturalWidth * fit, h = emblemArt.naturalHeight * fit, margin = Math.ceil(8 * px);
      const stamp = document.createElement('canvas');
      stamp.width = Math.ceil(w) + 2 * margin;
      stamp.height = Math.ceil(h) + 2 * margin;
      const ink = stamp.getContext('2d');
      ink.shadowColor = '#000c';
      ink.shadowOffsetY = 2 * px;
      ink.shadowBlur = 4 * px;
      ink.drawImage(emblemArt, margin, margin, w, h);
      ctx.shadowBlur = 38 * px;
      ctx.globalAlpha = emblemOpacity;
      ctx.drawImage(stamp, width / 2 - w / 2 - margin, .3235 * height - h / 2 - margin);
      ctx.globalAlpha = 1;
    }
    ctx.shadowColor = 'transparent';
    window.storyTheme.softenCanvas(ctx, roomSoftness() * width);
  }

  function paintRooms() {
    if (!slide.classList.contains('active') || !roomArt?.naturalWidth || !frame.clientWidth) return;
    paintedSoftness = roomSoftness();
    roomCanvases.forEach((canvas, index) => {
      canvas.width = 320;
      canvas.height = 569;
      paintRoom(canvas, index ? .45 : 1);
    });
  }
  const roomResize = new ResizeObserver(() => {
    if (Math.abs(roomSoftness() / paintedSoftness - 1) > .08) paintRooms();
  });

  // ---------- The smoke ----------
  // Two sheets of one picture drift over the floor. Each is painted once, already faded out toward its top, so the
  // phone slides two finished pictures. (The fade was a mask over both sheets, cut again on every frame.)
  // A sheet is drawn no finer than the picture or than this phone draws.
  const smokeSheets = [...find('.heroes-fog').children];
  // where the floor's fade, 4% to 39% of its height, falls on each sheet midway through its drift
  const smokeFades = [[.1, .42], [0, .3]];
  function paintSmoke() {
    if (!slide.classList.contains('active') || !smokeArt?.naturalWidth) return;
    smokeSheets.forEach((sheet, i) => {
      const width = sheet.clientWidth, height = sheet.clientHeight;
      if (!width || !height) return;
      // the picture covers the sheet from its bottom edge
      const cover = Math.max(width / smokeArt.naturalWidth, height / smokeArt.naturalHeight);
      const scale = Math.min(1 / cover, perf.ratio());
      sheet.width = Math.round(width * scale);
      sheet.height = Math.round(height * scale);
      const ctx = sheet.getContext('2d');
      const w = smokeArt.naturalWidth * cover * scale, h = smokeArt.naturalHeight * cover * scale;
      ctx.drawImage(smokeArt, (sheet.width - w) / 2, sheet.height - h, w, h);
      const fade = ctx.createLinearGradient(0, smokeFades[i][0] * sheet.height, 0, smokeFades[i][1] * sheet.height);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(1, '#000');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, sheet.width, sheet.height);
    });
  }
  const smokeResize = new ResizeObserver(paintSmoke);
  perf.onChange(paintSmoke);
  function prepareSceneArt() {
    const version = ++sceneVisit;
    const [roomImage, roomReady] = art('art/gameday-heroes-locker-room.webp');
    const [emblemImage, emblemReady] = art(season.artwork?.emblem || season.artwork?.openingEmblem);
    const [smokeImage, smokeReady] = art(season.gamedayHeroes?.fog || 'art/gameday-heroes-smoke.webp');
    Promise.all([roomReady, emblemReady]).then(() => {
      if (version !== sceneVisit) return;
      roomArt = roomImage;
      emblemArt = emblemImage;
      roomResize.observe(frame);
      paintRooms();
    });
    smokeReady.then(() => {
      if (version !== sceneVisit) return;
      smokeArt = smokeImage;
      smokeResize.observe(find('.heroes-fog'));
      paintSmoke();
    });
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function initials(name) {
    return name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
  }

  function portrait(name, path, recover) {
    const fallback = () => element('div', 'heroes-monogram', initials(name));
    if (!path) return fallback();
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      const placeholder = recover?.() || fallback();
      placeholder.style.cssText = image.style.cssText;
      image.replaceWith(placeholder);
    }, { once:true });
    image.src = asset(path);
    return image;
  }

  const roster = new Map(heroes.map(hero => [hero.name.toLowerCase(), {
    name:hero.name, portrait:hero.art?.portrait || hero.art?.cutout || players.get(hero.name.toLowerCase())?.portrait,
  }]));
  for (const athlete of [...(season.athletes ?? []), ...Object.values(media)]) {
    const name = athlete.name.toLowerCase();
    if (!roster.has(name)) roster.set(name, athlete);
  }
  const openingRoster = [...roster.values()].slice(0, 12);
  beat.opening.querySelectorAll('.heroes-carousel').forEach((carousel, row) => {
    const track = element('div', 'heroes-track');
    const rowAthletes = openingRoster.length === 1 ? openingRoster :
      openingRoster.filter((_, index) => index % 2 === row);
    // Six cards per strip keep the scroll speed steady even when portraits are scarce.
    const strip = Array.from({ length:6 }, (_, index) => rowAthletes[index % rowAthletes.length]);
    for (const athlete of [...strip, ...strip]) {
      track.append(portrait(athlete.name, athlete.portrait || athlete.cutout || athlete.action));
    }
    carousel.append(track);
  });

  const marks = find('.heroes-game-marks');
  const gameTitle = beat.games.querySelector('h2');
  const firstPull = .76;
  const pullInterval = .19;
  const pullDuration = .21;
  const impactDuration = 170;
  let titleHit = null;
  const driftVariation = [
    { angle:-.10, radius:.91, start:.73, tilt:-8, enter:.10 },
    { angle:.09, radius:1, start:.82, tilt:7, enter:.16 },
    { angle:-.06, radius:.95, start:.77, tilt:-5, enter:.08 },
    { angle:.11, radius:.92, start:.69, tilt:9, enter:.19 },
    { angle:-.03, radius:.98, start:.84, tilt:-6, enter:.12 },
  ];
  games.forEach((game, i) => {
    const tile = element('div', 'heroes-game-mark');
    const mark = game.opponentLogo;
    const drift = driftVariation[i % driftVariation.length];
    const angle = -Math.PI / 2 + 2 * Math.PI * i / games.length + drift.angle;
    const x = Math.cos(angle) * 33 * drift.radius;
    const y = Math.sin(angle) * 17 * drift.radius;
    const pull = firstPull + i * pullInterval;
    tile.style.setProperty('--hero-x', x.toFixed(2) + 'cqw');
    tile.style.setProperty('--hero-y', y.toFixed(2) + 'cqh');
    tile.style.setProperty('--hero-start', drift.start);
    tile.style.setProperty('--hero-tilt', drift.tilt + 'deg');
    tile.style.setProperty('--hero-enter', drift.enter + 's');
    tile.style.setProperty('--hero-drift', (pull - drift.enter).toFixed(2) + 's');
    tile.style.setProperty('--hero-pull', pull.toFixed(2) + 's');
    // The mark drifts and its inner piece is pulled in, one move each, so the phone can run both without redrawing
    // the logo and its shadow.
    const pulled = element('span', 'heroes-game-pull');
    const lettered = () => element('span', '', initials(game.opponent));
    if (mark) {
      const logo = new Image();
      logo.alt = '';
      logo.addEventListener('error', () => logo.replaceWith(lettered()), { once:true });
      logo.src = asset(mark);
      pulled.append(logo);
    } else {
      pulled.append(lettered());
    }
    tile.append(pulled);
    tile.addEventListener('animationend', event => {
      if (event.animationName !== 'heroes-magnet') return;
      // The last knock is kept to hand, as asking the title for its animations had the page work out its style first.
      titleHit?.cancel();
      titleHit = gameTitle.animate([
        { transform:'scale(.961)' },
        { transform:'scale(1.045)', offset:.39 },
        { transform:'scale(1)' },
      ], { duration:impactDuration, easing:'ease-out' });
    });
    marks.append(tile);
  });
  // The chapter fade starts at 82%. Allow the last title reaction to finish first.
  const lastPull = firstPull + (games.length - 1) * pullInterval;
  beat.games.style.setProperty('--hero-pull-time', pullDuration + 's');
  beat.games.style.setProperty('--hero-clock', ((lastPull + pullDuration + impactDuration / 1000) / .82).toFixed(2) + 's');

  const playerPhoto = find('.heroes-player-photo');
  const unitTitle = find('.heroes-unit');
  const playerName = find('.heroes-name');
  const performance = find('.heroes-performance');
  const stats = find('.heroes-stats');
  const highlight = find('.heroes-highlight');
  const reveal = find('.heroes-reveal');
  const next = find('.heroes-continue');
  const share = find('.heroes-share');
  const lineup = find('.heroes-lineup');
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits:1 });
  const clock = window.storyTheme.createChapterClock(slide);
  let phase, heroIndex = 0, timer, shareFile;
  slide.storyShareFile = () => shareFile;

  function statPairs(hero) {
    const t = hero.totals;
    if (hero.unit === 'offense') {
      const yards = [[t.passingYards, 'Passing yards'], [t.rushingYards, 'Rushing yards'], [t.receivingYards, 'Receiving yards']]
        .sort((a, b) => b[0] - a[0]).filter(([value]) => value).slice(0, 2);
      return [...yards, [t.touchdownsAccountedFor, 'Touchdowns accounted for']].filter(([value]) => value);
    }
    if (hero.unit === 'defense') {
      return [[t.tackles, 'Tackles'], [t.interceptions, 'Interceptions'], [t.forcedFumbles, 'Forced fumbles'],
        [t.sacks >= 1 && t.sacks, 'Sacks'], [t.tacklesForLoss, 'Tackles for loss'], [t.quarterbackHurries, 'QB hurries'],
        [t.passBreakups, 'Pass breakups'], [t.sacks < 1 && t.sacks, 'Sacks']]
        .filter(([value]) => value).slice(0, 3);
    }
    return [[t.returnYards, 'Return yards'], [t.returnTouchdowns, 'Return touchdowns'], [t.fieldGoalsMade, 'Field goals'],
      [t.blocks, 'Blocked kicks'], [t.puntsInside20, 'Punts inside the 20'], [t.extraPoints, 'Extra points']]
      .filter(([value]) => value).slice(0, 3);
  }

  function renderPerformance(list, note, hero, animate = false) {
    list.replaceChildren(...statPairs(hero).map(([value, label]) => {
      const group = element('div');
      const amount = element('dd');
      if (animate) {
        const wheel = element('span', 'wheel', number.format(value));
        wheel.dataset.value = value;
        wheel.dataset.pace = .82;
        amount.append(wheel);
      } else amount.textContent = number.format(value);
      group.append(element('dt', '', label), amount);
      return group;
    }));
    const play = hero.highlight;
    note.hidden = !play;
    note.textContent = !play ? '' : play.type === 'return-touchdown'
      ? `A ${play.yards}-yard return touchdown against ${play.opponent}.`
      : `A ${play.yards}-yard go-ahead field goal against ${play.opponent}.`;
  }

  // A hero's picture is built while the viewer is still looking at the unit's name, so the photograph is decoded
  // and waiting when they tap.
  function renderPlayer() {
    const hero = heroes[heroIndex];
    const cutout = hero.art?.cutout;
    const headshot = hero.art?.portrait || players.get(hero.name.toLowerCase())?.portrait;
    const picture = element('div', 'heroes-image-frame ' + (cutout ? 'is-cutout' : 'is-portrait'));
    if (cutout) picture.style.setProperty('--heroes-cutout-mask', 'url(' + JSON.stringify(asset(cutout)) + ')');
    const image = portrait(hero.name, cutout || headshot, cutout ? () => {
      picture.classList.replace('is-cutout', 'is-portrait');
      return portrait(hero.name, headshot);
    } : undefined);
    image.decode?.().catch(() => {});
    picture.append(image);
    playerPhoto.replaceChildren(picture);
    beat.player.dataset.unit = hero.unit;
    unitTitle.firstElementChild.textContent = hero.label;
    const lit = element('span', 'heroes-name-lit', hero.name);
    lit.setAttribute('aria-hidden', 'true');
    playerName.replaceChildren(hero.name, lit);
    playerName.setAttribute('aria-hidden', 'true');
    performance.setAttribute('aria-hidden', 'true');
    reveal.disabled = next.disabled = true;
    reveal.setAttribute('aria-label', 'Tap to reveal your ' + hero.label + ' hero');
    const destination = heroes[heroIndex + 1]?.label ?? 'your heroes summary';
    next.setAttribute('aria-label', 'Swipe left or activate to continue to ' + destination);
    renderPerformance(stats, highlight, hero);
  }

  const sparks = find('.heroes-sparks');
  const sparkInk = sparks.getContext('2d');
  const particles = [];
  let sparkFrame = 0, lastSparkFrame = 0, sparkTime = 0, emission = 0;
  function paintSparks(now) {
    const dt = lastSparkFrame ? Math.min(.034, (now - lastSparkFrame) / 1000) : 1 / 60;
    lastSparkFrame = now;
    sparkTime += dt;
    const width = sparks.clientWidth;
    const height = sparks.clientHeight;
    const density = Math.min(devicePixelRatio, 2);
    const w = Math.round(width * density), h = Math.round(height * density);
    if (w !== sparks.width || h !== sparks.height) {
      sparks.width = w;
      sparks.height = h;
    }
    sparkInk.setTransform(density, 0, 0, density, 0, 0);
    sparkInk.clearRect(0, 0, width, height);

    // Each side has a row of three fountains, spaced back in perspective.
    emission += dt * 54;
    const count = Math.floor(emission);
    emission -= count;
    if (sparkTime < 3.8) {
      const intensity = Math.min(1, sparkTime * 7, (3.8 - sparkTime) * 3);
      for (const side of [-1, 1]) {
        for (let depth = 0; depth < 3; depth++) {
          const x = .5 + side * (.41 - depth * .049);
          const y = .94 - depth * .147;
          if (sparkTime < depth * .075) continue;
          const glowY = (y - .095 + depth * .012) * height;
          const glowRadius = width * (.13 - depth * .023);
          const glow = sparkInk.createRadialGradient(x * width, glowY, 0, x * width, glowY, glowRadius);
          glow.addColorStop(0, '#ffce7d');
          glow.addColorStop(.28, '#ffab4240');
          glow.addColorStop(1, '#ff983600');
          sparkInk.fillStyle = glow;
          sparkInk.globalAlpha = .8 * intensity;
          sparkInk.fillRect(x * width - glowRadius, glowY - glowRadius, glowRadius * 2, glowRadius * 2);
          for (let i = 0; i < count; i++) {
            particles.push({
              x:x + (Math.random() - .5) * .014, y,
              vx:(Math.random() - .5) * .255 + side * .022,
              vy:-.45 - Math.random() * (.63 - depth * .10),
              life:.43 + Math.random() * .40, age:0,
              size:(1.5 + Math.random() * 2.7) * (1 - depth * .17),
            });
          }
        }
      }
    }
    sparkInk.lineCap = 'round';
    sparkInk.globalCompositeOperation = 'lighter';
    for (let i = particles.length - 1; i >= 0; i--) {
      const spark = particles[i];
      spark.age += dt;
      if (spark.age >= spark.life) {
        particles.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 1.12 * dt;
      const fade = 1 - spark.age / spark.life;
      sparkInk.globalAlpha = fade;
      sparkInk.strokeStyle = fade > .53 ? '#fff1be' : '#ffa849';
      sparkInk.lineWidth = spark.size;
      sparkInk.beginPath();
      sparkInk.moveTo(spark.x * width, spark.y * height);
      const trail = .025 + fade * .037;
      sparkInk.lineTo((spark.x - spark.vx * trail) * width, (spark.y - spark.vy * trail) * height);
      sparkInk.stroke();
    }
    sparkInk.globalAlpha = 1;
    sparkInk.globalCompositeOperation = 'source-over';
    sparkFrame = sparkTime < 3.8 || particles.length ? requestAnimationFrame(paintSparks) : 0;
    if (!sparkFrame) sparks.hidden = true;
  }

  function syncSparks() {
    const playing = sparkInk && !sparks.hidden && !reduce.matches && !document.hidden &&
      slide.classList.contains('active') && !frame.matches('.paused,.is-picking');
    if (playing) {
      if (!sparkFrame) sparkFrame = requestAnimationFrame(paintSparks);
    } else {
      cancelAnimationFrame(sparkFrame);
      sparkFrame = lastSparkFrame = 0;
    }
  }

  function setPhase(name) {
    phase = name;
    slide.dataset.phase = name;
    holdArrow(name !== 'summary' && slide.classList.contains('active'));
  }

  function readyToReveal() {
    if (phase !== 'teaser') return;
    setPhase('ready');
    reveal.disabled = false;
  }

  function unlockContinue() {
    if (phase === 'player') next.disabled = false;
  }

  unitTitle.addEventListener('animationend', event => {
    if (event.animationName === 'heroes-unit-dock') readyToReveal();
  });
  find('.heroes-reveal-flash').addEventListener('animationstart', event => {
    if (event.animationName !== 'heroes-reveal-flash') return;
    sparks.hidden = !sparkInk || reduce.matches;
    syncSparks();
  });
  next.addEventListener('animationend', event => {
    if (event.animationName === 'heroes-swipe-cue-in') unlockContinue();
  });
  reveal.addEventListener('click', () => {
    if (phase !== 'ready') return;
    reveal.disabled = true;
    setPhase('player');
    playerName.removeAttribute('aria-hidden');
    performance.removeAttribute('aria-hidden');
    renderPerformance(stats, highlight, heroes[heroIndex], !reduce.matches);
    stats.dispatchEvent(new Event('reelmount', { bubbles:true }));
    if (reduce.matches) unlockContinue();
  });

  new MutationObserver(syncSparks).observe(frame, { attributes:true, attributeFilter:['class'] });
  document.addEventListener('visibilitychange', syncSparks);
  reduce.addEventListener('change', () => {
    if (!reduce.matches) return;
    sparks.hidden = true;
    syncSparks();
    readyToReveal();
    unlockContinue();
    if (phase === 'player') {
      renderPerformance(stats, highlight, heroes[heroIndex]);
      stats.dispatchEvent(new Event('reelmount', { bubbles:true }));
    } else if (phase === 'opening' || phase === 'games') advance();
  });

  function renderSummary() {
    lineup.replaceChildren(...heroes.map(hero => {
      const row = element('li');
      const art = hero.art?.portrait || hero.art?.cutout || players.get(hero.name.toLowerCase())?.portrait;
      const label = element('span');
      label.append(element('small', '', hero.label), element('strong', '', hero.name));
      const details = element('details');
      details.setAttribute('name', 'gameday-heroes');
      const summary = element('summary');
      summary.append(portrait(hero.name, art), label);
      const performance = element('div', 'heroes-summary-performance');
      const list = element('dl', 'heroes-stats');
      const note = element('p', 'heroes-highlight');
      renderPerformance(list, note, hero);
      performance.append(list, note);
      details.append(summary, performance);
      row.append(details);
      return row;
    }));
    if (!shareFile) prepareShare();
  }

  // Until the summary, a swipe or tap advances through the heroes. The toolbar reads this mark to hide its arrow.
  function holdArrow(hold) {
    if (frame.hasAttribute('data-heroes-hold') !== hold) frame.toggleAttribute('data-heroes-hold', hold);
  }

  function show(name) {
    clock.cancel(timer);
    sparks.hidden = true;
    sparkTime = emission = 0;
    particles.length = 0;
    syncSparks();
    slide.removeAttribute('data-resumed');
    const panel = name === 'teaser' ? beat.player : beat[name];
    const again = !panel.hidden;
    for (const node of Object.values(beat)) node.hidden = true;
    setPhase(name);
    if (name === 'teaser') renderPlayer();
    if (name === 'summary') renderSummary();
    // The same panel is reused between players and its entrance needs a fresh CSS animation.
    if (again) void getComputedStyle(panel).display;
    panel.hidden = false;
    if (reduce.matches && name === 'teaser') readyToReveal();
    if (reduce.matches && (name === 'opening' || name === 'games')) {
      timer = clock.after(advance, name === 'opening' ? 1500 : 1050);
    }
  }

  function advance() {
    if (phase === 'opening') show('games');
    else if (phase === 'games') show('teaser');
    else if (phase === 'player' && !next.disabled) {
      if (++heroIndex < heroes.length) show('teaser');
      else show('summary');
    }
  }

  for (const name of ['opening', 'games']) {
    beat[name].addEventListener('animationend', event => {
      if (event.target === beat[name] && event.animationName === 'heroes-intro-clock' && phase === name) advance();
    });
  }
  next.addEventListener('click', advance);
  slide.addEventListener('storyswipeleft', event => {
    if (beat.player.hidden) return;
    event.preventDefault();
    advance();
  });
  slide.addEventListener('storyswiperight', event => {
    if (!beat.player.hidden) event.preventDefault();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented ||
        !slide.classList.contains('active') || phase !== 'player' || next.disabled) return;
    event.preventDefault();
    advance();
  });

  function start() {
    if (!slide.classList.contains('active')) return;
    holdArrow(phase !== 'summary');
    if (root.classList.contains('is-loading')) return;
    if (!phase) show('opening');
    else if (slide.hasAttribute('data-resumed') && (phase === 'opening' || phase === 'games')) show('teaser');
    syncSparks();
  }
  const loading = new MutationObserver(() => {
    if (root.classList.contains('is-loading')) return;
    loading.disconnect();
    start();
  });
  if (root.classList.contains('is-loading')) loading.observe(root, { attributes:true, attributeFilter:['class'] });
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail !== slide) return;
    prepareSceneArt();
    start();
    if (phase === 'summary' && !shareFile) prepareShare();
  });
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail !== slide) return;
    holdArrow(false);
    clock.cancel(timer);
    syncSparks();
    if (phase) slide.setAttribute('data-resumed', '');
  });
  // Left during the opening, its strips of faces would scroll on out of sight for as long as the story stays away.
  // Coming back goes on to the teaser (start), so the opening is put away once the chapter has finished travelling
  // off the screen (app.js), or at once on a quick return, which ends that travel.
  slide.addEventListener('slidehidden', () => {
    if (slide.classList.contains('active')) return;
    if (phase === 'opening') beat.opening.hidden = true;
    sceneVisit++;
    roomResize.disconnect();
    smokeResize.disconnect();
    roomArt = emblemArt = smokeArt = null;
    for (const canvas of [...roomCanvases, ...smokeSheets]) canvas.width = canvas.height = 0;
  });
  start();

  async function prepareShare() {
    const version = sceneVisit;
    const pictures = [...lineup.querySelectorAll('li')].map(row => row.querySelector('img'));
    await Promise.all(pictures.map(image => image?.decode().catch(() => {})));
    if (document.fonts) await document.fonts.ready;
    if (version !== sceneVisit || !slide.classList.contains('active')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const palette = season.colors ?? {};
    const ink = palette.paper || '#f1f6ff';
    const glow = palette.accent || '#94bcff';
    const gradient = ctx.createRadialGradient(540, 555, 60, 540, 555, 690);
    gradient.addColorStop(0, palette.deep || '#162d54');
    gradient.addColorStop(1, '#060912');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, 1440);
    ctx.textAlign = 'center';
    ctx.fillStyle = glow;
    ctx.font = '800 34px Barlow, sans-serif';
    ctx.fillText(season.team.toUpperCase() + ' FOOTBALL', 540, 154, 930);
    ctx.fillStyle = ink;
    ctx.font = 'italic 900 114px Barlow, sans-serif';
    ctx.fillText('YOUR GAME DAY', 540, 286, 930);
    ctx.fillText('HEROES', 540, 398, 930);
    heroes.forEach((hero, i) => {
      const x = 96;
      const y = 522 + i * 213;
      ctx.fillStyle = '#172339';
      ctx.beginPath();
      ctx.roundRect(x, y, 888, 184, 26);
      ctx.fill();
      const image = pictures[i];
      if (image?.naturalWidth) {
        const w = Math.min(image.naturalWidth, image.naturalHeight);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x + 14, y + 14, 156, 156, 17);
        ctx.clip();
        ctx.drawImage(image, (image.naturalWidth - w) / 2, Math.max(0, (image.naturalHeight - w) * .26), w, w,
          x + 14, y + 14, 156, 156);
        ctx.restore();
      } else {
        ctx.fillStyle = glow;
        ctx.textAlign = 'center';
        ctx.font = 'italic 900 56px Barlow, sans-serif';
        ctx.fillText(initials(hero.name), x + 92, y + 108);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = glow;
      ctx.font = '800 31px Barlow, sans-serif';
      ctx.fillText(hero.label.toUpperCase(), x + 195, y + 64, 655);
      ctx.fillStyle = ink;
      ctx.font = 'italic 900 55px Barlow, sans-serif';
      ctx.fillText(hero.name.toUpperCase(), x + 195, y + 125, 655);
    });
    canvas.toBlob(blob => {
      canvas.width = canvas.height = 0;
      if (blob && version === sceneVisit) shareFile = new File([blob], 'gameday-heroes.png', { type:'image/png' });
    }, 'image/png');
  }

  share.addEventListener('click', async () => {
    const status = find('.heroes-share-status');
    if (!shareFile) {
      status.textContent = 'The share image is still preparing.';
      return;
    }
    if (window.storyTheme.shareCurrentChapter?.(slide)) return;
    const files = [shareFile];
    if (navigator.share && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ title:'Your Game Day Heroes', files });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    const link = element('a');
    link.href = URL.createObjectURL(shareFile);
    link.download = shareFile.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status.textContent = 'Game Day Heroes image downloaded.';
  });
})();
