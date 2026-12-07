(() => {
  const slide = document.querySelector('.s-heroes');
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
  const themeFog = season.gamedayHeroes?.fog;
  if (themeFog) slide.style.setProperty('--heroes-fog-image', 'url(' + JSON.stringify(asset(themeFog)) + ')');
  const emblem = season.artwork?.emblem || season.artwork?.openingEmblem;
  if (emblem) {
    const lockerEmblem = find('.heroes-locker-emblem');
    lockerEmblem.addEventListener('error', () => { lockerEmblem.hidden = true; }, { once:true });
    lockerEmblem.src = asset(emblem);
    lockerEmblem.hidden = false;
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
  const openingRoster = [...roster.values()];
  const tracksPerBank = Math.min(3, Math.ceil(openingRoster.length / 24));
  const trackCount = Math.min(openingRoster.length, tracksPerBank * 2);
  const openingDuration = openingRoster.length > 12 ? 5 : 2.24;
  beat.opening.style.setProperty('--heroes-opening-duration', openingDuration + 's');
  beat.opening.style.setProperty('--heroes-scroll-duration', openingDuration * .7 + 's');
  beat.opening.style.setProperty('--heroes-portrait-height', 23 / tracksPerBank + 'cqh');
  beat.opening.querySelectorAll('.heroes-carousel').forEach((carousel, bank) => {
    for (let row = bank; row < trackCount; row += 2) {
      const track = element('div', 'heroes-track');
      const rowAthletes = openingRoster.filter((_, index) => index % trackCount === row);
      // Repeat short tracks to cover the frame, then duplicate the full strip for the loop.
      const strip = Array.from({ length: Math.ceil(6 / rowAthletes.length) }, () => rowAthletes).flat();
      for (const athlete of [...strip, ...strip]) {
        track.append(portrait(athlete.name, athlete.portrait || athlete.cutout || athlete.action));
      }
      carousel.append(track);
    }
  });

  const marks = find('.heroes-game-marks');
  const gameTitle = beat.games.querySelector('h2');
  const firstPull = .76;
  const pullInterval = .19;
  const pullDuration = .21;
  const impactDuration = 170;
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
    if (mark) {
      const logo = new Image();
      logo.alt = '';
      logo.addEventListener('error', () => tile.replaceChildren(initials(game.opponent)), { once:true });
      logo.src = asset(mark);
      tile.append(logo);
    } else {
      tile.textContent = initials(game.opponent);
    }
    tile.addEventListener('animationend', event => {
      if (event.animationName !== 'heroes-magnet') return;
      gameTitle.getAnimations().filter(animation => animation.id === 'heroes-impact').forEach(animation => animation.cancel());
      const hit = gameTitle.animate([
        { transform:'scale(.961)' },
        { transform:'scale(1.045)', offset:.39 },
        { transform:'scale(1)' },
      ], { duration:impactDuration, easing:'ease-out' });
      hit.id = 'heroes-impact';
    });
    marks.append(tile);
  });
  // The chapter fade starts at 82%. Allow the last title reaction to finish first.
  const lastPull = firstPull + (games.length - 1) * pullInterval;
  beat.games.style.setProperty('--hero-pull-time', pullDuration + 's');
  beat.games.style.setProperty('--hero-clock', ((lastPull + pullDuration + impactDuration / 1000) / .82).toFixed(2) + 's');

  const playerPhoto = find('.heroes-player-photo');
  const stats = find('.heroes-stats');
  const highlight = find('.heroes-highlight');
  const next = find('.heroes-advance');
  const share = find('.heroes-share');
  const lineup = find('.heroes-lineup');
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits:1 });
  const progressKey = 'wrapped:heroes:' + JSON.stringify([
    season.slug, season.season, games.map(game => game.id ?? game.date), heroes.map(hero => hero.playerId),
  ]);
  let savedProgress;
  try { savedProgress = JSON.parse(sessionStorage.getItem(progressKey)); } catch {}
  let phase, heroIndex = 0, timer, shareFile;
  let countFrame = 0, counters = [];

  function rememberProgress() {
    const expanded = [...lineup.querySelectorAll('details')].findIndex(details => details.open);
    const state = { phase:phase === 'summary' ? 'summary' : 'player', heroIndex, expanded };
    try { sessionStorage.setItem(progressKey, JSON.stringify(state)); } catch {}
  }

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
    const animated = [];
    list.replaceChildren(...statPairs(hero).map(([value, label]) => {
      const group = element('div');
      const amount = element('dd', '', number.format(value));
      if (animate) {
        const visual = element('span', '', '0');
        visual.setAttribute('aria-hidden', 'true');
        amount.replaceChildren(element('span', 'wheel-sr', number.format(value)), visual);
        animated.push({ visual, value });
      }
      group.append(element('dt', '', label), amount);
      return group;
    }));
    const play = hero.highlight;
    note.hidden = !play;
    note.textContent = !play ? '' : play.type === 'return-touchdown'
      ? `A ${play.yards}-yard return touchdown against ${play.opponent}.`
      : `A ${play.yards}-yard go-ahead field goal against ${play.opponent}.`;
    return animated;
  }

  function finishCount() {
    cancelAnimationFrame(countFrame);
    for (const { visual, value } of counters) visual.textContent = number.format(value);
    counters = [];
  }

  stats.parentElement.addEventListener('animationstart', event => {
    if (event.target !== stats.parentElement || event.animationName !== 'heroes-details-in' || !counters.length) return;
    let elapsed = 0, last;
    function tick(now) {
      if (last !== undefined && !frame.classList.contains('paused')) elapsed += now - last;
      last = now;
      const progress = Math.min(elapsed / 750, 1);
      if (progress === 1 || reduce.matches) {
        finishCount();
        return;
      }
      const fraction = 1 - (1 - progress) ** 3;
      for (const { visual, value } of counters) {
        const precision = Number.isInteger(value) ? 1 : 10;
        visual.textContent = number.format(Math.trunc(value * fraction * precision) / precision);
      }
      countFrame = requestAnimationFrame(tick);
    }
    countFrame = requestAnimationFrame(tick);
  });
  reduce.addEventListener('change', () => { if (reduce.matches) finishCount(); });

  function renderPlayer(resumed) {
    const hero = heroes[heroIndex];
    const cutout = hero.art?.cutout;
    const headshot = hero.art?.portrait || players.get(hero.name.toLowerCase())?.portrait;
    const picture = element('div', 'heroes-image-frame ' + (cutout ? 'is-cutout' : 'is-portrait'));
    if (cutout) picture.style.setProperty('--heroes-cutout-mask', 'url(' + JSON.stringify(asset(cutout)) + ')');
    picture.append(portrait(hero.name, cutout || headshot, cutout ? () => {
      picture.classList.replace('is-cutout', 'is-portrait');
      return portrait(hero.name, headshot);
    } : undefined));
    playerPhoto.replaceChildren(picture);
    find('.heroes-unit').textContent = hero.label;
    find('.heroes-name').textContent = hero.name;
    next.setAttribute('aria-label', heroIndex + 1 < heroes.length ? 'Tap to continue to ' + heroes[heroIndex + 1].label : 'Tap to continue to your heroes summary');
    counters = renderPerformance(stats, highlight, hero, !reduce.matches && !resumed);
  }

  function renderSummary(expanded) {
    lineup.replaceChildren(...heroes.map((hero, index) => {
      const row = element('li');
      const art = hero.art?.portrait || hero.art?.cutout || players.get(hero.name.toLowerCase())?.portrait;
      const label = element('span');
      label.append(element('small', '', hero.label), element('strong', '', hero.name));
      const details = element('details');
      details.setAttribute('name', 'gameday-heroes');
      details.open = index === expanded;
      details.addEventListener('toggle', rememberProgress);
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

  function show(name, resumed = false) {
    clearTimeout(timer);
    finishCount();
    slide.toggleAttribute('data-resumed', resumed);
    for (const node of Object.values(beat)) node.hidden = true;
    phase = name;
    slide.dataset.phase = name;
    if (name === 'player') renderPlayer(resumed);
    if (name === 'summary') renderSummary(resumed ? savedProgress?.expanded : undefined);
    // The same panel is reused between players and its entrance needs a fresh CSS animation.
    void beat[name].offsetWidth;
    beat[name].hidden = false;
    rememberProgress();
    if (reduce.matches && (name === 'opening' || name === 'games')) {
      timer = setTimeout(advance, name === 'opening' ? 1500 : 1050);
    }
  }

  function advance() {
    if (phase === 'opening') show('games');
    else if (phase === 'games') show('player');
    else if (phase === 'player') {
      if (++heroIndex < heroes.length) show('player');
      else show('summary');
    }
  }

  for (const name of ['opening', 'games']) {
    beat[name].addEventListener('animationend', event => {
      if (event.target === beat[name] && event.animationName === 'heroes-intro-clock' && phase === name) advance();
    });
  }
  next.addEventListener('click', advance);

  slide.addEventListener('storymove', event => {
    if (!phase || phase === 'summary' || (event.detail < 0 && (phase !== 'player' || !heroIndex))) return;
    event.preventDefault();
    if (event.detail > 0) advance();
    else { heroIndex--; show('player'); }
  });

  function start() {
    if (root.classList.contains('is-loading') || !slide.classList.contains('active')) return;
    if (phase) {
      if (slide.hasAttribute('data-resumed') && (phase === 'opening' || phase === 'games')) show('player');
      return;
    }
    if (savedProgress?.phase === 'summary') show('summary', true);
    else if (savedProgress?.phase === 'player' && Number.isInteger(savedProgress.heroIndex) && heroes[savedProgress.heroIndex]) {
      heroIndex = savedProgress.heroIndex;
      show('player', true);
    } else show('opening');
  }
  const loading = new MutationObserver(() => {
    if (root.classList.contains('is-loading')) return;
    loading.disconnect();
    start();
  });
  if (root.classList.contains('is-loading')) loading.observe(root, { attributes:true, attributeFilter:['class'] });
  frame.addEventListener('slideenter', ({ detail }) => { if (detail === slide) start(); });
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail !== slide) return;
    clearTimeout(timer);
    finishCount();
    if (phase) slide.setAttribute('data-resumed', '');
  });
  start();

  async function prepareShare() {
    const pictures = [...lineup.querySelectorAll('li')].map(row => row.querySelector('img'));
    await Promise.all(pictures.map(image => image?.decode().catch(() => {})));
    if (document.fonts) await document.fonts.ready;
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
      if (blob) shareFile = new File([blob], 'gameday-heroes.png', { type:'image/png' });
    }, 'image/png');
  }

  share.addEventListener('click', async () => {
    const status = find('.heroes-share-status');
    if (!shareFile) {
      status.textContent = 'The share image is still preparing.';
      return;
    }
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
