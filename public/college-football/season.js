(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const frame = document.getElementById('frame');
  const base = document.currentScript.src;
  const asset = path => path ? new URL(path, base).href : '';
  // The attendance feed contains game IDs already matched to the attendee
  // from successful entry scans. An order or a duplicate scan adds no games.
  const attended = new Set((fan.attended ?? []).map(String));
  const homeGames = [...season.homeGames].sort((a, b) => a.date.localeCompare(b.date));
  const attendedGame = game => attended.has(String(game.id ?? game.date));
  const fanName = fan.name?.trim();
  const firstName = fan.recipientType === 'company' ? '' : (fan.firstName?.trim() || fanName?.split(/\s+/)[0]);
  let fullName = fanName;
  if (fan.recipientType !== 'company' && (!fanName || fanName === fan.firstName?.trim())) {
    fullName = [fan.firstName?.trim(), fan.lastName?.trim()].filter(Boolean).join(' ');
  }
  const games = homeGames.filter(attendedGame);
  const wins = games.filter(game => game.points > game.allowed).length;
  const points = games.reduce((sum, game) => sum + game.points, 0);
  const percent = homeGames.length ? Math.round(100 * games.length / homeGames.length) : 0;
  const hasFinalScore = game => Number.isFinite(game.points) && Number.isFinite(game.allowed);
  const showcaseWins = [...homeGames, ...(season.otherGames ?? [])]
    .filter(game => game.completed !== false && hasFinalScore(game) && game.points > game.allowed)
    .sort((a, b) => b.date.localeCompare(a.date));
  const featuredWin = showcaseWins.find(game => season.highlight?.id != null
    ? String(game.id) === String(season.highlight.id)
    : game.date === season.highlight?.date);
  const highlight = season.chapters?.featuredWin === false ? null :
    featuredWin ?? showcaseWins.find(game => game.rivalry) ?? showcaseWins.find(game => game.bowl || game.majorWin);
  const featured = Boolean(highlight && highlight === featuredWin);
  const completed = homeGames.filter(game => game.completed ?? hasFinalScore(game));
  const confirmed = completed.filter(attendedGame);
  const rivalryAttended = confirmed.find(game => game.rivalry);
  const count = confirmed.length;
  const closeMargin = 8;
  const bigWinMargin = 21;
  const closeGames = confirmed.filter(game => hasFinalScore(game) && Math.abs(game.points - game.allowed) <= closeMargin).length;
  const bigWins = confirmed.filter(game => hasFinalScore(game) && game.points - game.allowed >= bigWinMargin).length;
  const mostly = total => total >= 2 && total * 2 > count;
  // Use the most specific achievement first, with a positive label for one game.
  const fanTypes = [
    { name: 'The Full House', mark: 'crowd',
      qualifies: count >= 2 && count === completed.length,
      detail: `You were there for all ${completed.length} home games this season.` },
    { name: 'Good Luck Charm', mark: 'clover',
      qualifies: featured && attendedGame(featuredWin),
      detail: `You were there when ${season.team} beat ${featuredWin?.opponent} ${featuredWin?.points}–${featuredWin?.allowed} in the season’s featured win.` },
    { name: 'The Big Win Crew', mark: 'bolt',
      qualifies: mostly(bigWins),
      detail: `You saw ${bigWins} of your ${count} home games end in wins by ${bigWinMargin} points or more.` },
    { name: 'The Close Game Crew', mark: 'clock',
      qualifies: mostly(closeGames),
      detail: `${closeGames} of the ${count} home games you attended finished within ${closeMargin} points.` },
    { name: 'The Home Stand', mark: 'home',
      qualifies: count >= 3 && count * 2 >= completed.length,
      detail: `You made it to ${count} of ${completed.length} home games this season.` },
    { name: 'Rivalry Ready', mark: 'flags',
      qualifies: !!rivalryAttended,
      detail: `You were in the stands for the rivalry matchup against ${rivalryAttended?.opponent}.` },
    { name: 'The Repeat Regular', mark: 'repeat',
      qualifies: count >= 2,
      detail: `You came back for more, making it to ${count} home games this season.` },
    { name: 'The Game Day Guest', mark: 'ticket',
      qualifies: count === 1,
      detail: `You joined the home crowd for the game against ${confirmed[0]?.opponent}.` },
  ];
  const fanType = season.chapters?.fanType === false ? null : fanTypes.find(type => type.qualifies);
  const fanSlide = frame.querySelector('.s-fan');
  if (!fanType) fanSlide.remove();
  else fanSlide.querySelector('.fan-medallion-icon').src = asset(`art/fan-icons/${fanType.mark}.webp`);
  const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dateLabel = date => formatDate.format(new Date(date));
  const values = {
    ...season,
    recipientPossessive: fullName ? `${fullName}’s` : '',
    nextSeason: season.finale?.nextYear ?? season.season + 1,
    seasonLabel: `${season.season} Season Wrapped`,
    fanType: fanType?.name,
    fanDetail: fanType?.detail,
    gameCount: games.length,
    homeGameCount: homeGames.length,
    homeGameLabel: homeGames.length === 1 ? 'Home game' : 'Home games',
    attendanceIntroFirst: games.length ? 'You were' : 'The home',
    attendanceIntroLast: games.length ? 'There' : 'Schedule',
    attendanceLabel: `${games.length ? 'You were there for' : 'Attended'} ${games.length} of ${homeGames.length} home ${homeGames.length === 1 ? 'game' : 'games'}`,
    wins,
    points,
    percent,
    scorePoints: points.toLocaleString('en-US'),
    scoreWins: `${wins} home ${wins === 1 ? 'win' : 'wins'}`,
    scoreQuarters: `${games.length * 4} quarters of football`,
    highlightTitle: (featured && season.highlight.title) || highlight?.title || (highlight?.bowl ? 'Bowl win' : highlight?.rivalry ? 'Rivalry win' : 'Big win'),
    highlightOpponent: highlight?.opponent,
    highlightPoints: highlight?.points,
    highlightAllowed: highlight?.allowed,
  };

  document.title = `${season.team} Football Wrapped`;
  frame.setAttribute('aria-label', document.title);
  frame.querySelectorAll('[data-copy]').forEach(el => { el.textContent = values[el.dataset.copy] ?? ''; });
  // Fit the wider headline line to the space inside the kickoff's horizontal gutters.
  const kickoffHit = frame.querySelector('.kickoff-title-hit');
  const kickoffBody = kickoffHit?.closest('.body');
  if (kickoffBody) {
    const fitKickoff = () => {
      const style = getComputedStyle(kickoffBody);
      const room = (kickoffBody.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) * .96;   // the italic lean
      const fit = Number(kickoffHit.style.getPropertyValue('--kickoff-fit')) || 1;
      const widest = Math.max(...Array.from(kickoffHit.querySelectorAll('.kickoff-line'), line => line.offsetWidth)) / fit;
      if (room > 0 && widest > 0) kickoffHit.style.setProperty('--kickoff-fit', Math.min(1, room / widest).toFixed(3));
    };
    new ResizeObserver(fitKickoff).observe(kickoffBody);
    document.fonts?.load('italic 900 16px Barlow').then(fitKickoff, fitKickoff);
  }
  frame.querySelectorAll('[data-led]').forEach(line => {
    const text = line.textContent.trim();
    const readable = document.createElement('span');
    readable.className = 'wheel-sr';
    readable.textContent = text;
    const display = document.createElement('span');
    display.className = 'scoreboard-display';
    display.setAttribute('aria-hidden', 'true');
    let index = 0;
    for (const word of text.toUpperCase().split(' ')) {
      const group = document.createElement('span');
      group.className = 'scoreboard-word';
      for (const character of word) {
        const glyph = document.createElement('span');
        glyph.className = 'scoreboard-glyph';
        glyph.style.setProperty('--glyph-index', index++);
        glyph.textContent = character;
        group.append(glyph);
      }
      display.append(group);
    }
    line.replaceChildren(readable, display);
    line.style.setProperty('--glyphs', index);
  });
  frame.querySelectorAll('[data-stat]').forEach(el => { el.dataset.value = values[el.dataset.stat]; });
  frame.querySelectorAll('[data-aria]').forEach(el => { el.setAttribute('aria-label', values[el.dataset.aria]); });
  const ticketLink = frame.querySelector('[data-tickets]');
  ticketLink.href = season.ticketsUrl;
  if (season.finale?.ticketLabel) {
    ticketLink.replaceChildren(ticketLink.firstElementChild, season.finale.ticketLabel);
  }
  if (season.finale) {
    const availability = frame.querySelector('.next-ticket-availability');
    availability.textContent = season.finale.availability || '';
    availability.hidden = !season.finale.availability;
  }
  const moment = frame.querySelector('.s-moment');
  if (!highlight) moment.remove();
  else {
    moment.dataset.gameId = highlight.id ?? highlight.date;
    const scene = moment.querySelector('.rivalry-scene');
    const home = season.helmet ?? {};
    const away = highlight.opponentHelmet ?? {};
    moment.style.setProperty('--home-shell', home.color ?? season.colors.red);
    moment.style.setProperty('--away-shell', away.color ?? '#3e484f');
    const homeLogo = asset(home.logo || season.artwork.emblem || season.artwork.openingEmblem);
    const awayLogo = asset(away.logo || highlight.opponentLogo);
    if (homeLogo) moment.style.setProperty('--score-home-mark', `url("${homeLogo}")`);
    if (awayLogo) moment.style.setProperty('--score-away-mark', `url("${awayLogo}")`);
    // Settles once the decal is printed, or can't be
    function printDecal(canvas, source, direction) {
      if (!source) return Promise.resolve();
      canvas.style.setProperty('--decal-image', `url("${source}")`);
      const logo = new Image();
      function print() {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const size = Math.min(canvas.width * .94 / logo.naturalWidth, canvas.height * .82 / logo.naturalHeight);
        const width = logo.naturalWidth * size;
        const height = logo.naturalHeight * size;
        const left = (canvas.width - width) / 2;
        const curve = column => Math.sin((column - .5) * 1.42 - direction * .24);
        const project = column => Math.round(left + width * (curve(column) - curve(0)) / (curve(1) - curve(0)));

        // Each column follows the shell's rounded profile. The far edge is
        // compressed and the center follows the curve of the crown.
        for (let i = 0; i < 96; i++) {
          const column = i / 96;
          const x = project(column);
          const stripWidth = project((i + 1) / 96) - x;
          if (!stripWidth) continue;
          const offset = column - .5;
          const stripHeight = height * (1 + direction * .29 * offset - .31 * offset ** 2);
          const y = (canvas.height - stripHeight) / 2 + height * (.32 * offset ** 2 - direction * .19 * offset);
          const sourceWidth = logo.naturalWidth / 96;
          ctx.drawImage(logo, i * sourceWidth, 0, sourceWidth, logo.naturalHeight, x, y, stripWidth, stripHeight);
        }
        canvas.style.removeProperty('--decal-image');
      }
      return new Promise(resolve => {
        logo.onload = () => { print(); resolve(); };
        logo.onerror = resolve;
        logo.src = source;
      });
    }
    const decalsPrinted = Promise.all([
      printDecal(scene.querySelector('.rivalry-decal.rivalry-home'), homeLogo, 1),
      printDecal(scene.querySelector('.rivalry-decal.rivalry-away'), awayLogo, -1),
    ]);

    // The scene's depth of field (football.css: the stadium softened behind the helmets, the near turf falling out
    // of focus) is backdrop blurs, which the browser works out again on every frame the fireworks light the field,
    // and the helmets are the photo recoloured through full-screen masks, composited on every frame too. None of it
    // moves, so it is drawn once into one picture with the same blurs, recolouring and fade, and those layers rest
    // (.is-baked). The fireworks' light and the helmets' shadows stay live on top. A browser without canvas filters
    // (Safari before 18) has no backdrop blur either, and keeps the layers as they are.
    let picture = null, bakes = 0;
    // Ahead of the chapter, whenever the phone is idle. Once it is up and showing the costly layers, as soon as can be.
    const idle = (work, later = 1500) => {
      const timeout = moment.classList.contains('active') ? 50 : later;
      return window.requestIdleCallback ? requestIdleCallback(work, { timeout }) : setTimeout(work, Math.min(timeout, 200));
    };
    const urlOf = value => value?.match(/url\(["']?(.*?)["']?\)/)?.[1];
    const blurOf = style => Number(style.backdropFilter?.match(/^blur\(([\d.]+)px\)$/)?.[1]);
    // Given photo, the picture is the one scoreboard-fireworks.js reads for the fireworks' light (rivalryPhoto): read
    // and decoded once for both, off the page's thread where the browser can, as an <img> drawn to a canvas is not.
    // The helmet masks stay pictures, as scoreboard-fireworks.js has them, so the two share one decode of each.
    const decoded = (url, photo) => {
      if (!url) return Promise.reject(new Error('No picture'));
      if (photo && window.rivalryPhoto) return window.rivalryPhoto(url);
      const image = new Image();
      image.src = url;
      return image.decode().then(() => image);
    };
    const sheet = (width, height) => {
      const context = document.createElement('canvas').getContext('2d');
      context.canvas.width = width;
      context.canvas.height = height;
      return context;
    };
    const release = context => { context.canvas.width = context.canvas.height = 0; };
    // A blurred copy of part of a picture, at a given size. The edges are carried outward first, so the blur has
    // picture to draw on past them and the rim stays solid, as a backdrop blur's does.
    function blurred(source, sx, sy, sw, sh, width, height, radius) {
      const edge = Math.ceil(radius * 3);
      const padded = sheet(width + edge * 2, height + edge * 2), across = padded.canvas.width;
      padded.drawImage(source, sx, sy, sw, sh, edge, edge, width, height);
      padded.drawImage(padded.canvas, edge, edge, 1, height, 0, edge, edge, height);
      padded.drawImage(padded.canvas, edge + width - 1, edge, 1, height, edge + width, edge, edge, height);
      padded.drawImage(padded.canvas, 0, edge, across, 1, 0, 0, across, edge);
      padded.drawImage(padded.canvas, 0, edge + height - 1, across, 1, 0, edge + height, across, edge);
      const soft = sheet(width, height);
      soft.filter = `blur(${radius}px)`;
      soft.drawImage(padded.canvas, -edge, -edge);
      soft.filter = 'none';
      release(padded);
      return soft;
    }
    // A vertical fade for masking, from top down the given height: [at, alpha] stops
    function fade(context, top, height, stops) {
      const gradient = context.createLinearGradient(0, top, 0, top + height);
      for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(0,0,0,${alpha})`);
      return gradient;
    }
    // The part of a mask that shows anything, as fractions of it, a little generous. The helmets fill a small part of
    // the picture, so only that part is recoloured. A browser that scrambles what a page reads back gets all of it.
    function extent(mask) {
      const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      probe.canvas.width = 48;
      probe.canvas.height = 72;
      probe.drawImage(mask, 0, 0, 48, 72);
      const alpha = probe.getImageData(0, 0, 48, 72).data;
      let left = 48, top = 72, right = -1, bottom = -1;
      for (let i = 0; i < 48 * 72; i++) {
        if (!alpha[i * 4 + 3]) continue;
        const x = i % 48, y = Math.floor(i / 48);
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      if (right < 0) return [0, 0, 1, 1];
      return [Math.max(0, left - 1) / 48, Math.max(0, top - 1) / 72, Math.min(48, right + 2) / 48, Math.min(72, bottom + 2) / 72];
    }
    function paintScene(photo, masks) {
      const width = scene.clientWidth, height = scene.clientHeight;
      const context = document.createElement('canvas').getContext('2d');
      const stadiumBlur = blurOf(getComputedStyle(scene, '::before'));
      const focus = scene.querySelector('.rivalry-focus');
      const focusBlurs = [...focus.children].map(layer => blurOf(getComputedStyle(layer)));
      if (!width || !height || !context || !('filter' in context) || !stadiumBlur || !focusBlurs.every(Boolean)) return;
      const shells = [...scene.querySelectorAll('.rivalry-shell')].map((element, i) => masks[i] && {
        mask: masks[i], color: getComputedStyle(element).getPropertyValue('--shell-color').trim() || '#77787b',
      });
      const decals = [...scene.querySelectorAll('.rivalry-decal')].map(decal => {
        const style = getComputedStyle(decal);
        const [left, top, decalWidth, decalHeight] = [style.left, style.top, style.width, style.height].map(parseFloat);
        // Centred where football.css places it: translated back by half its size
        return { decal, x: left - decalWidth / 2, y: top - decalHeight / 2, width: decalWidth, height: decalHeight,
          filter: style.filter, opacity: Number(style.opacity) };
      });
      const focusTop = parseFloat(getComputedStyle(focus).top), focusHigh = height - focusTop;
      // As sharp as the screen shows the photo at the top level. A still picture costs the same to show at any
      // sharpness, so the lower levels give up only a little of it, for memory and drawing time (perf.js).
      const scale = Math.min(window.devicePixelRatio || 1, (photo.naturalWidth ?? photo.width) / width, window.storyPerf?.pick(9, 2, 1.5) ?? 9);
      const pixelsWide = context.canvas.width = Math.round(width * scale);
      const pixelsHigh = context.canvas.height = Math.round(height * scale);
      // The blurs hold no fine detail, so they are worked out at half a pixel per CSS pixel and stretched
      const soft = Math.min(.5, scale), softWide = Math.round(width * soft);
      const run = ++bakes;
      // In short steps, so none holds up a frame for long
      const steps = [() => context.drawImage(photo, 0, 0, pixelsWide, pixelsHigh), () => {
        // The stadium and far turf, softened under two overlapping masks: a band, and an ellipse between the
        // facemasks. Only the rows they reach are blurred, with room to spare above and below.
        const from = .2, rows = .65, softHigh = Math.round(height * rows * soft);
        const stadium = blurred(context.canvas, 0, from * pixelsHigh, pixelsWide, rows * pixelsHigh,
          softWide, softHigh, stadiumBlur * soft);
        const band = sheet(softWide, softHigh), full = softHigh / rows, top = -from * full;
        band.fillStyle = fade(band, top, full, [[.29, 0], [.39, 1], [.55, 1], [.62, 0]]);
        band.fillRect(0, 0, softWide, softHigh);
        const across = .15 * softWide, down = .24 * full;
        band.translate(.5 * softWide, top + .52 * full);
        band.scale(1, down / across);
        const ellipse = band.createRadialGradient(0, 0, 0, 0, 0, across);
        ellipse.addColorStop(.5, '#000');
        ellipse.addColorStop(1, 'rgba(0,0,0,0)');
        band.fillStyle = ellipse;
        band.fillRect(-across, -across, across * 2, across * 2);
        stadium.globalCompositeOperation = 'destination-in';
        stadium.drawImage(band.canvas, 0, 0);
        release(band);
        context.drawImage(stadium.canvas, 0, from * pixelsHigh, pixelsWide, rows * pixelsHigh);
        release(stadium);
      }, ...shells.map(shell => () => {
        // A helmet: the photo laid over its team's colour (a 64% mix with grey), through the shell's mask
        if (!shell) return;
        const [left, top, right, bottom] = extent(shell.mask);
        const x = Math.floor(left * pixelsWide), y = Math.floor(top * pixelsHigh);
        const w = Math.ceil(right * pixelsWide) - x, h = Math.ceil(bottom * pixelsHigh) - y;
        // The photo may be a bitmap, which has no natural size
        const part = (image, dx = 0, dy = 0) => {
          const across = image.naturalWidth ?? image.width, down = image.naturalHeight ?? image.height;
          return [image, x / pixelsWide * across, y / pixelsHigh * down, w / pixelsWide * across, h / pixelsHigh * down,
            dx, dy, w, h];
        };
        const helmet = sheet(w, h);
        helmet.fillStyle = '#77787b';
        helmet.fillRect(0, 0, w, h);
        helmet.globalAlpha = .64;
        helmet.fillStyle = shell.color;
        helmet.fillRect(0, 0, w, h);
        helmet.globalAlpha = 1;
        helmet.globalCompositeOperation = 'overlay';
        helmet.drawImage(...part(photo));
        helmet.globalCompositeOperation = 'destination-in';
        helmet.drawImage(...part(shell.mask));
        context.drawImage(helmet.canvas, x, y);
        release(helmet);
      }), () => {
        // The printed decals, each through its own filter, kept to its own box so the filter works on no more
        for (const { decal, x, y, width: w, height: h, filter, opacity } of decals) {
          context.save();
          context.beginPath();
          context.rect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(w * scale) + 2, Math.ceil(h * scale) + 2);
          context.clip();
          context.filter = filter;
          context.globalAlpha = opacity;
          context.drawImage(decal, x * scale, y * scale, w * scale, h * scale);
          context.restore();
        }
      }, () => {
        // The near turf: three blurs, each of what the one before left, each fading in further down
        const near = sheet(softWide, Math.round(focusHigh * soft)), nearHigh = near.canvas.height;
        near.drawImage(context.canvas, 0, focusTop * scale, pixelsWide, focusHigh * scale, 0, 0, softWide, nearHigh);
        [[[0, 0], [.35, 1]], [[.25, 0], [.65, 1]], [[.55, 0], [.95, 1]]].forEach((stops, i) => {
          const layer = blurred(near.canvas, 0, 0, softWide, nearHigh, softWide, nearHigh, focusBlurs[i] * soft);
          layer.globalCompositeOperation = 'destination-in';
          layer.fillStyle = fade(layer, 0, nearHigh, stops);
          layer.fillRect(0, 0, softWide, nearHigh);
          near.drawImage(layer.canvas, 0, 0);
          context.drawImage(layer.canvas, 0, focusTop * scale, pixelsWide, focusHigh * scale);
          release(layer);
        });
        release(near);
      }, () => {
        // The scene's own fade into the night above and at the foot of the screen, worked on those rows alone
        context.save();
        context.beginPath();
        context.rect(0, 0, pixelsWide, Math.ceil(.23 * pixelsHigh));
        context.rect(0, Math.floor(.94 * pixelsHigh), pixelsWide, pixelsHigh);
        context.clip();
        context.globalCompositeOperation = 'destination-in';
        context.fillStyle = fade(context, 0, pixelsHigh, [[0, 0], [.23, 1], [.94, 1], [1, .8]]);
        context.fillRect(0, 0, pixelsWide, pixelsHigh);
        context.restore();
        context.canvas.className = 'rivalry-picture';
        context.canvas.setAttribute('aria-hidden', 'true');
        if (picture) {
          picture.replaceWith(context.canvas);
          release(picture.getContext('2d'));
        } else scene.prepend(context.canvas);
        picture = context.canvas;
        scene.classList.add('is-baked');
      }];
      const next = () => {
        if (run !== bakes) return release(context);
        steps.shift()();
        if (steps.length) idle(next, 250);
      };
      next();
    }
    let sceneSize = '';
    function bakeScene() {
      const size = `${scene.clientWidth}x${scene.clientHeight}`;
      if (size === sceneSize) return;
      sceneSize = size;
      const version = bakes;
      decalsPrinted.then(() => Promise.all([
        decoded(urlOf(getComputedStyle(scene).backgroundImage), true),
        ...[...scene.querySelectorAll('.rivalry-shell')].map(shell => {
          const style = getComputedStyle(shell);
          return decoded(urlOf(style.maskImage || style.webkitMaskImage)).catch(() => null);
        }),
      ])).then(([photo, ...masks]) => idle(() => {
        if (version === bakes && moment.classList.contains('active')) paintScene(photo, masks);
      }), () => {});
    }
    let bakeSoon = 0;
    const resize = new ResizeObserver(() => {
      if (!moment.classList.contains('active') || bakeSoon) return;
      bakeSoon = idle(() => {
        bakeSoon = 0;
        if (moment.classList.contains('active')) bakeScene();
      });
    });
    frame.addEventListener('slideenter', ({detail}) => {
      if (detail === moment) resize.observe(scene);
    });
    moment.addEventListener('slidehidden', () => {
      if (moment.classList.contains('active')) return;
      resize.disconnect();
      if (window.cancelIdleCallback) cancelIdleCallback(bakeSoon);
      else clearTimeout(bakeSoon);
      bakeSoon = 0;
      bakes++;
      sceneSize = '';
      if (picture) {
        release(picture.getContext('2d'));
        picture.remove();
        picture = null;
      }
      scene.classList.remove('is-baked');
    });

    let videoId = '';
    try {
      const link = new URL(highlight.highlightsUrl);
      if (link.protocol === 'https:') {
        if (link.hostname === 'youtu.be') videoId = link.pathname.slice(1);
        if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(link.hostname)) {
          videoId = link.searchParams.get('v') ?? link.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1] ?? '';
        }
      }
    } catch { /* A missing or malformed URL leaves the score in place. */ }

    if (/^[\w-]{11}$/.test(videoId)) {
      const score = moment.querySelector('.match-score');
      const play = moment.querySelector('.rivalry-play');
      const mount = moment.querySelector('.rivalry-player');
      const toggle = moment.querySelector('.rivalry-score-toggle');
      const scorePreview = moment.querySelector('.rivalry-score-preview');
      const poster = asset(highlight.highlightsPoster) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      if (poster) play.style.setProperty('--highlights-poster', `url("${poster}")`);
      play.hidden = false;
      play.inert = true;
      const clock = createChapterClock(moment);
      let releasePlayer, session = 0, timeout, previewTimer, unavailable = false;

      function showPreview() {
        clock.cancel(previewTimer);
        if (unavailable || !moment.classList.contains('active') || frame.classList.contains('is-picking')) return;
        moment.classList.add('shows-highlights');
        play.inert = false;
        score.inert = true;
        scorePreview.hidden = false;
        scorePreview.classList.remove('is-showing-score');
        toggle.textContent = 'See Scores';
      }

      function showScore() {
        clock.cancel(previewTimer);
        const wasWatching = moment.hasAttribute('data-watching-highlights');
        session++;
        clock.cancel(timeout);
        releasePlayer?.();
        releasePlayer = null;
        mount.replaceChildren();
        mount.hidden = true;
        play.inert = true;
        moment.removeAttribute('data-watching-highlights');
        moment.classList.remove('shows-highlights');
        score.inert = false;
        scorePreview.hidden = unavailable;
        scorePreview.classList.add('is-showing-score');
        toggle.textContent = 'Highlights';
        if (wasWatching) window.sound?.highlight(moment, false);
      }

      play.addEventListener('click', () => {
        const current = ++session;
        const iframe = document.createElement('iframe');
        iframe.title = `${season.team} vs. ${highlight.opponent} highlights`;
        iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        iframe.allowFullscreen = true;
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        const src = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
        src.search = new URLSearchParams({ autoplay: '1', playsinline: '1', enablejsapi: '1', origin: location.origin });
        iframe.src = src.href;
        mount.replaceChildren(iframe);
        mount.hidden = false;
        play.inert = true;
        moment.setAttribute('data-watching-highlights', '');
        window.sound?.highlight(moment, true);
        const fallback = () => {
          if (session !== current) return;
          unavailable = true;
          showScore();
        };
        timeout = clock.after(fallback, 9000);
        releasePlayer = bindChapterYouTube(iframe, moment, {
          ready: () => clock.cancel(timeout),
          ended: showScore,
          error: fallback,
        });
      });
      toggle.addEventListener('click', () => {
        if (moment.classList.contains('shows-highlights')) showScore();
        else showPreview();
      });
      const reset = () => {
        showScore();
        scorePreview.hidden = true;
      };
      frame.addEventListener('slideenter', event => {
        if (event.detail !== moment) return;
        reset();
        if (unavailable) return;
        scorePreview.hidden = false;
        // Let the score settle, with the thumbnail available through the Highlights control meanwhile.
        const lead = frame.classList.contains('moment-handoff') && !moment.classList.contains('has-chapter-cut') ? 1050 : 0;
        previewTimer = clock.after(showPreview, 2800 + lead);
      });
      frame.addEventListener('slideleave', event => {
        if (event.detail !== moment) return;
        clock.cancel(previewTimer);
        if (mount.hidden) return;
        session++;
        clock.cancel(timeout);
        pauseYouTube(mount.querySelector('iframe'));
        moment.removeAttribute('data-watching-highlights');
        window.sound?.highlight(moment, false);
      });
      moment.addEventListener('slidehidden', reset);
      frame.querySelector('#close').addEventListener('click', reset);
    }
  }
  let youTubeAPI;
  function bindChapterYouTube(iframe, slide, {ready, ended, error} = {}) {
    let player, resume = false, disposed = false;
    function sync() {
      if (disposed || !slide.matches('.active') || !player?.getPlayerState) return;
      const held = slide.hasAttribute('data-paused') || document.hidden;
      if (held && [1,3].includes(player.getPlayerState())) {
        resume = true;
        player.pauseVideo();
      } else if (!held && resume) {
        resume = false;
        player.playVideo();
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(slide, {attributeFilter:['data-paused']});
    document.addEventListener('visibilitychange', sync);
    youTubeAPI ??= new Promise((resolve, reject) => {
      if (window.YT?.Player) { resolve(); return; }
      const script = document.createElement('script');
      window.onYouTubeIframeAPIReady = resolve;
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = reject;
      document.head.append(script);
    });
    youTubeAPI.then(() => {
      if (disposed) return;
      player = new window.YT.Player(iframe, { events: {
        onReady() { if (!disposed) { ready?.(); sync(); } },
        onStateChange({data}) {
          if (disposed) return;
          if (data === 0) ended?.();
          else if (data === 1) sync();
        },
        onError() { if (!disposed) error?.(); },
      } });
    }).catch(() => { if (!disposed) error?.(); });
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      player?.destroy();
    };
  }
  function pauseYouTube(iframe) {
    iframe?.contentWindow?.postMessage(JSON.stringify({event:'command', func:'pauseVideo', args:[]}), 'https://www.youtube-nocookie.com');
  }
  function appendCutMedia(cut, previous, clip) {
    const video = document.createElement('video');
    cut.setAttribute('aria-hidden', 'true');
    video.dataset.entryClip = previous;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none';
    if (clip.poster && previous === 'opening') {
      const still = document.createElement('img');
      still.className = 'opening-cut-still';
      still.alt = '';
      still.dataset.src = asset(clip.poster);
      cut.append(still);
    } else if (clip.poster) video.poster = asset(clip.poster);
    video.dataset.src = asset(clip.video);
    cut.append(video);
    if (clip.frames) {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 568;
      canvas.dataset.tileWidth = canvas.width;
      canvas.dataset.tileHeight = canvas.height;
      canvas.dataset.source = asset(clip.frames);
      cut.append(canvas);
    }
  }
  function addMomentCut(target, previous, clip, chapterCut = false) {
    if (!target || !clip?.video) return;
    let cut = target.querySelector(':scope > .moment-cut');
    if (cut) cut.replaceChildren();
    else {
      const content = document.createElement('div');
      content.className = 'moment-content';
      content.append(...target.children);
      cut = document.createElement('div');
      cut.className = 'moment-cut';
      target.append(content, cut);
    }
    appendCutMedia(cut, previous, clip);
    if (chapterCut) target.classList.add('has-chapter-cut');
  }
  function prepareChapterCuts(slides) {
    // app.js supplies the final chapter order after optional chapters have been removed.
    for (const [join, clip] of Object.entries(season.chapterTransitions ?? {})) {
      const [previous, next] = join.split('-to-');
      const index = slides.findIndex(slide => slide.classList.contains(`s-${next}`));
      if (slides[index - 1]?.classList.contains(`s-${previous}`)) addMomentCut(slides[index], previous, clip, true);
    }
  }
  if (featured) {
    addMomentCut(moment, 'pack', season.highlightTransition);
    addMomentCut(frame.querySelector('.fan-card'), 'moment', season.highlightExitTransition);
  }

  const textOpening = !season.introVideo && season.introTextOnly;
  if (season.introVideo || (textOpening && !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    const film = document.createElement('section');
    const video = document.createElement('video');
    film.className = 'slide story opening-chapter intro-film';
    film.setAttribute('aria-label', textOpening ? 'Opening titles' : 'Opening film');
    if (textOpening) film.dataset.duration = '1';
    film.toggleAttribute('data-no-seg', true);   // no dot on the chapter nav (app.js)
    video.preload = 'auto';
    video.playsInline = true;
    if (season.introMotionImage) video.dataset.motionImage = asset(season.introMotionImage);
    if (season.introFrames?.image && Number.isInteger(season.introFrames.count) && season.introFrames.count > 0) {
      video.dataset.frameSheet = asset(season.introFrames.image);
      video.dataset.frameCount = season.introFrames.count;
      if (season.introFrames.resumeImage) video.dataset.resumeSheet = asset(season.introFrames.resumeImage);
    }
    if (season.introUsesTeamFilm || Number.isFinite(season.introMusicCue)) {
      video.dataset.musicCue = season.introUsesTeamFilm ? 'end' : season.introMusicCue;
      document.body.dataset.musicAfterOpening = '';   // sound.js: fetch the music once the film is in
    }
    // While the loading screen is up, loading.js downloads the film once and hands this video the
    // local copy. Giving the video the address as well would download the film a second time.
    const filmUrl = asset(season.introVideo);
    if (filmUrl) {
      if (document.documentElement.classList.contains('is-loading')) video.dataset.src = filmUrl;
      else video.src = filmUrl;
      film.append(video);
    }
    // Cues are in seconds of team footage. A zero cue plays before the first frame.
    const cards = document.createElement('div');
    cards.className = 'opening-cards';
    cards.setAttribute('role', 'img');
    const titleCue = Number.isFinite(season.introTitleCue) && season.introTitleCue > 0 ? season.introTitleCue : 'end';
    const messages = season.introUsesTeamFilm ? [] : [
      { name: 'greeting', cue: 0, duration:3200, lines: firstName
        ? [{ word: 'Hey' }, { word: `${firstName},` }]
        : [{ word: 'Hey' }, { word: season.mascot }, { word: 'fan!' }] },
      { name: 'games', cue: textOpening ? 'next' : titleCue, cutAfter: season.highlightTransition, lines: [{ lead: 'The', word: 'games', meter: true }] },
      { name: 'moments', cue: 'next', duration: (season.introCalls?.moments?.titleSeconds ?? 1.25) * 1000,
        cutAfter: season.highlightExitTransition, lines: [{ lead: 'The', word: 'moments', meter: true }] },
      { name: 'story', cue: 'next', resumeSound: 'stadiumBoom', lines: [{ lead: 'The', word: 'memories', meter: true }] },
      { name: 'this', cue: titleCue === 'end' ? 'next' : 'end', duration:560, lines: [{ word: 'This' }] },
      { name: 'is', cue: 'next', duration:500, lines: [{ word: 'is' }] },
      { name: 'your', cue: 'next', duration:480, lines: [{ word: 'your' }] },
      // The pass begins as the last of 13 letters finishes its bounce (12 × 30 ms + 260 ms).
      { name: 'numbers', cue: 'next', duration:620, lines: [{ word: 'season' }, { word: 'wrapped' }] },
    ];
    if (season.introStartsWithFilm) messages.shift();
    const phrases = messages.flatMap(({ lines }) => lines);
    cards.setAttribute('aria-label', phrases.map(({ lead, word }) => lead ? `${lead} ${word}` : word).join(' '));
    const openingWords = [];
    messages.forEach(({ name, cue, duration, resumeSound, lines, cutAfter }) => {
      const openingCut = season.introCuts?.[name === 'story' ? 'memories' : name];
      const clip = openingCut?.video ? openingCut : cutAfter;
      const card = document.createElement('div');
      card.className = `opening-card opening-card-${name}`;
      if (name === 'greeting' && firstName) card.classList.add('opening-card-personal');
      card.dataset.filmCue = cue;
      if (season.introCalls?.[name]) card.dataset.openingCall = name;
      if (duration) card.dataset.duration = duration;
      if (name !== 'greeting') card.dataset.rollSound = 'stadiumHit';
      if (resumeSound && !clip?.video) card.dataset.resumeSound = resumeSound;
      if (lines.some(line => line.meter)) card.dataset.meterLevel = name;
      card.setAttribute('aria-hidden', 'true');
      const text = document.createElement('div');
      text.className = 'opening-card-text';
      lines.forEach(({ lead, word, meter }) => {
        const line = document.createElement('div');
        line.className = 'opening-line';
        const phrase = document.createElement('div');
        phrase.className = 'opening-phrase';
        if (lead) {
          const label = document.createElement('span');
          label.className = meter ? 'opening-line-lead opening-word' : 'opening-line-lead';
          label.textContent = lead;
          phrase.append(label);
          if (meter) openingWords.push(label);
        }
        const ink = document.createElement('strong');
        ink.className = 'opening-word';
        ink.textContent = word;
        phrase.append(ink);
        line.append(phrase);
        if (meter) {
          line.classList.add('has-meter');
        }
        text.append(line);
        openingWords.push(ink);
      });
      card.append(text);
      if (name === 'numbers') {
        // Keep the fitted words intact as layout boxes so the same letters can fly separately at kickoff.
        let letterIndex = 0;
        for (const word of text.querySelectorAll('.opening-word,.opening-line-lead')) {
          word.replaceChildren(...Array.from(word.textContent, character => {
            if (character === ' ') return character;
            const letter = document.createElement('span');
            letter.className = 'opening-letter';
            letter.style.setProperty('--i', letterIndex++);
            letter.textContent = character;
            return letter;
          }));
        }
      }
      cards.append(card);
      if (!textOpening && clip?.video) {
        const cut = document.createElement('div');
        cut.className = 'opening-card opening-athlete-cut';
        cut.dataset.filmCue = 'next';
        if (season.introCalls?.[`${name}Clip`]) cut.dataset.openingCall = `${name}Clip`;
        if (openingCut?.video) cut.dataset.duration = 31 / 24 * 1000;
        if (resumeSound) cut.dataset.resumeSound = resumeSound;
        appendCutMedia(cut, 'opening', clip);
        cards.append(cut);
      }
    });
    const meters = document.createElement('div');
    meters.className = 'opening-meters';
    meters.setAttribute('aria-hidden', 'true');
    for (const side of ['left', 'right']) {
      const bars = document.createElement('div');
      bars.className = `opening-meter opening-meter-${side}`;
      for (let channel = 0; channel < 2; channel++) {
        const rail = document.createElement('i');
        const peak = document.createElement('span');
        peak.className = 'opening-meter-overload';
        rail.append(peak);
        bars.append(rail);
      }
      meters.append(bars);
    }
    cards.append(meters);
    if (messages.length) film.append(cards);
    frame.querySelector('.kickoff').before(film);

    // Fit the settled lettering in layout coordinates. The entrance and exit move its parent
    // independently. Only the frame dimensions and the loaded font change the fit.
    const typeMeasure = document.createElement('canvas').getContext('2d');
    if (typeMeasure) typeMeasure.textAlign = 'center';
    function fitOpeningWords() {
      const fits = openingWords.map(ink => {
        const phrase = ink.parentElement;
        const lead = ink.previousElementSibling;
        const gap = parseFloat(getComputedStyle(phrase).rowGap);
        const leadHeight = lead ? lead.offsetHeight + gap : 0;
        const height = phrase.parentElement.classList.contains('has-meter')
          ? (phrase.clientHeight - gap) / 2
          : phrase.clientHeight - leadHeight;
        const width = phrase.clientWidth * .98;
        const naturalWidth = ink.offsetWidth;
        if (!naturalWidth || !width || height <= 0) return null;
        const style = getComputedStyle(ink);
        const em = parseFloat(style.fontSize);
        let widthPerEm = naturalWidth / em, shift = 0;
        // Center the painted glyphs. A large italic Y can reach well past its layout box.
        if (typeMeasure) {
          typeMeasure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          typeMeasure.letterSpacing = style.letterSpacing;
          const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = typeMeasure.measureText(ink.textContent.toUpperCase());
          if (left + right > 0) {
            widthPerEm = (left + right) / em;
            shift = (left - right) / (2 * em);
          }
        }
        // The bundled Barlow capitals are .70 em tall. Limit compression on long mascots.
        const size = Math.min(height / .70, width / (widthPerEm * .70));
        return { ink, size, stretch: Math.min(1.20, width / (size * widthPerEm)), shift, widthPerEm };
      });
      // Give the two personal greeting lines the same visual width, halfway between
      // their independently fitted widths. Keep the stretch limit and row height.
      const greeting = fits.filter(fit => fit?.ink.closest('.opening-card-personal'));
      if (greeting.length === 2) {
        const midpoint = (greeting[0].size * greeting[0].widthPerEm * greeting[0].stretch
          + greeting[1].size * greeting[1].widthPerEm * greeting[1].stretch) / 2;
        const target = Math.min(midpoint, ...greeting.map(fit => fit.size * fit.widthPerEm * 1.20));
        for (const fit of greeting) {
          fit.size = Math.min(fit.size, target / fit.widthPerEm);
          fit.stretch = Math.min(1.20, target / (fit.size * fit.widthPerEm));
        }
      }
      for (let i = 0; i < fits.length - 1; i++) {
        if (!fits[i] || !fits[i + 1] || !fits[i].ink.classList.contains('opening-line-lead')) continue;
        fits[i].stretch = Math.min(1.20, fits[i].stretch * fits[i].size / fits[i + 1].size);
        fits[i].size = fits[i + 1].size;
      }
      for (const fit of fits) {
        if (!fit) continue;
        fit.ink.style.fontSize = `${fit.size}px`;
        fit.ink.style.transform = `scaleX(${fit.stretch}) translateX(${fit.shift}em)`;
      }
    }
    new ResizeObserver(fitOpeningWords).observe(cards);
    document.fonts.ready.then(fitOpeningWords);
  }

  const coachSlide = frame.querySelector('.s-coach');
  const coachMessage = season.coachMessage;
  if (!coachMessage?.video) coachSlide?.remove();
  else if (coachSlide) {
    const video = coachSlide.querySelector('video');
    const portrait = coachSlide.querySelector('.coach-portrait');
    if (coachMessage.headshot) {
      const headshot = asset(coachMessage.headshot);
      const picture = portrait.querySelector('img');
      if (coachMessage.headshotFocus) {
        const [x, y] = coachMessage.headshotFocus.split(' ').map(value => parseInt(value, 10) / 100);
        picture.addEventListener('load', () => {
          const { naturalWidth: width, naturalHeight: height } = picture;
          const radius = Math.min(x * width, (1 - x) * width, y * height, (1 - y) * height);
          if (!(radius > 0)) return;
          const crop = 2 * radius * .84;
          picture.style.width = `${100 * width / crop}%`;
          picture.style.height = `${100 * height / crop}%`;
          picture.style.translate = `${-100 * x}% ${-100 * y}%`;
          portrait.classList.add('has-headshot-focus');
        }, {once:true});
      }
      picture.src = headshot;
      portrait.hidden = false;
      if (coachMessage.preview === 'animated') {
        const sample = coachSlide.querySelector('.coach-sample-portrait');
        sample.querySelector('img').src = headshot;
        sample.classList.add('has-headshot');
      }
    }
    coachSlide.querySelector('.coach-name').textContent = coachMessage.name || 'Head coach';
    video.dataset.src = asset(coachMessage.video);
    if (coachMessage.poster) video.poster = asset(coachMessage.poster);
    video.toggleAttribute('data-silent', Boolean(coachMessage.preview));
    coachSlide.querySelector('.coach-sample').hidden = coachMessage.preview !== 'animated';
    if (coachMessage.captions) {
      const captions = document.createElement('track');
      captions.kind = 'captions';
      captions.label = 'English';
      captions.srclang = 'en';
      captions.default = true;
      captions.src = asset(coachMessage.captions);
      video.append(captions);
    }
  }

  // A departing slide remains visible until its CSS visibility transition finishes, and the transition's end says so.
  // Read that same state on reversals, instant cuts and changes to playback controls. The slide's style is only asked
  // for once it has been drawn without .active (and when its travel ends): asked on every change of class, it had the
  // browser work out the whole story early, inside every chapter change, the Start tap and the jersey's own moves.
  // Until then a slide that has just left counts as still showing, as it is on its way out; one that left a cut ago
  // (no travel: reduced motion, the jump back to the start) is known hidden a frame later. A slide that is not up is
  // read the same way, once drawn, each time another chapter comes up: a chapter can hold another still on screen
  // under it, as the gear chapter does the finale (merch.css), with no travel to say so.
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function watchSceneVisibility(scene, update) {
    let active = scene.classList.contains('active'), visible = active, settle = 0;
    let chapter = frame.getAttribute('data-active-slide');
    const report = () => update(!frame.classList.contains('is-picking') && visible);
    function sync() {
      active = scene.classList.contains('active');
      visible = active || getComputedStyle(scene).visibility === 'visible';
      report();
    }
    function changed() {
      const was = active, moved = chapter !== (chapter = frame.getAttribute('data-active-slide'));
      active = scene.classList.contains('active');
      if (active) visible = true;
      else if (was || moved) {
        // Slides cut with no travel (transitions.css) on the jump back to the start and with reduced motion
        if (was && (frame.classList.contains('snap') || reducedMotion.matches)) visible = false;
        settle ||= requestAnimationFrame(() => setTimeout(() => {
          settle = 0;
          if (!scene.classList.contains('active')) sync();
        }));
      }
      report();
    }
    const observer = new MutationObserver(changed);
    observer.observe(scene, { attributeFilter: ['class'] });
    observer.observe(frame, { attributeFilter: ['class', 'data-active-slide'] });
    for (const type of ['transitionend', 'transitioncancel']) scene.addEventListener(type, event => {
      if (event.target === scene && event.propertyName === 'visibility') sync();
    });
    scene.addEventListener('animationend', event => {
      if (event.target === scene) sync();   // the kickoff handoff animates visibility on the slide itself
    });
    sync();
  }

  for (const optics of frame.querySelectorAll('.stadium-optics')) {
    watchSceneVisibility(optics.closest('.slide'), visible => optics.classList.toggle('is-lit', visible));
  }

  // All delays and JS-driven motion use time spent playing this chapter. A
  // parked clock schedules no frames or timeouts while another chapter is up.
  function createChapterClock(slide) {
    const jobs = new Set();
    let running = false, elapsed = 0, started = 0;
    const now = () => elapsed + (running ? performance.now() - started : 0);
    function arm(job) {
      const run = () => {
        if (!running || !jobs.delete(job)) return;
        if (job.at === null) job.callback(now());
        else job.callback();
      };
      job.id = job.at === null ? requestAnimationFrame(run) : setTimeout(run, Math.max(0, job.at - now()));
    }
    function disarm(job) {
      if (job.at === null) cancelAnimationFrame(job.id);
      else clearTimeout(job.id);
    }
    function schedule(callback, at) {
      const job = {callback, at};
      jobs.add(job);
      if (running) arm(job);
      return job;
    }
    const clock = {
      now,
      frame: callback => schedule(callback, null),
      after: (callback, delay) => schedule(callback, now() + delay),
      whenPlaying(callback) {
        if (running) callback();
        else schedule(callback, now());
      },
      cancel(job) { if (jobs.delete(job)) disarm(job); },
      play(enabled) {
        if (enabled === running) return;
        elapsed = now();
        started = performance.now();
        running = enabled;
        for (const job of jobs) {
          if (running) arm(job);
          else disarm(job);
        }
      },
    };
    if (slide) {
      const sync = () => clock.play(slide.matches('.active:not([data-paused])') && !document.hidden);
      new MutationObserver(sync).observe(slide, {attributeFilter:['class','data-paused']});
      document.addEventListener('visibilitychange', sync);
      sync();
    }
    return clock;
  }

  // draw(clock, previous) paints the scene at clock seconds; previous is the clock at the frame before. rate holds
  // the drawing to a frame rate (perf.js, loop): "action" by default, "ambient" for slow light and dust. The page is
  // asked only for the frames the scene is drawn on.
  function animateScene(slide, draw, end = Infinity, rate = 'action') {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const frames = window.storyPerf.loop(rate);
    let shown = false, clock = 0, last = 0;
    function tick(now) {
      const previous = clock;
      clock += Math.max(0, now - last) / 1000;
      last = now;
      draw(clock, previous);
      if (clock < end) frames.next(tick);
    }
    function repaint() {
      if (shown && !reduce.matches) draw(clock, clock);
    }
    function sync() {
      if (!shown || !slide.classList.contains('active') || document.hidden || reduce.matches || frame.classList.contains('paused')) {
        frames.stop();
      } else if (!frames.pending && clock < end) {
        last = performance.now();
        frames.next(tick);
      }
    }
    watchSceneVisibility(slide, visible => {
      const arriving = visible && !shown;
      shown = visible;
      if (arriving) {
        clock = 0;
        repaint();
      }
      sync();
    });
    document.addEventListener('visibilitychange', sync);
    reduce.addEventListener('change', sync);
    return repaint;
  }

  const merchSlide = frame.querySelector('.s-merch');
  function merchUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  const storeUrl = merchUrl(season.merch?.storeUrl);
  if (merchSlide && storeUrl) {
    merchSlide.querySelector('.merch-shop').href = storeUrl;
    for (const word of merchSlide.querySelectorAll('.merch-heading > span')) {
      const letters = Array.from(word.textContent, (character, index) => {
        const letter = document.createElement('span');
        letter.textContent = character;
        letter.style.setProperty('--letter-index', index);
        return letter;
      });
      word.setAttribute('aria-hidden', 'true');
      word.replaceChildren(...letters);
    }
    const list = merchSlide.querySelector('.merch-products');
    function showProducts(items) {
      if (!Array.isArray(items)) return;
      const cards = [];
      const seen = new Set();
      for (const item of items) {
        const href = merchUrl(item?.url), photo = merchUrl(item?.image);
        const name = typeof item?.name === 'string' ? item.name.trim() : '';
        if (!href || !photo || !name || seen.has(href)) continue;
        seen.add(href);
        const card = document.createElement('li');
        card.style.setProperty('--merch-index', cards.length);
        const link = document.createElement('a');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const bubble = document.createElement('span');
        bubble.className = 'merch-bubble';
        const image = document.createElement('img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.decoding = 'async';
        image.loading = 'lazy';
        image.addEventListener('error', () => { bubble.hidden = true; }, { once:true });
        image.src = photo;
        const label = document.createElement('span');
        label.className = 'merch-product-name';
        label.textContent = name;
        bubble.append(image);
        link.append(bubble, label);
        card.append(link);
        cards.push(card);
        if (cards.length === 3) break;
      }
      list.replaceChildren(...cards);
      list.hidden = !cards.length;
    }
    showProducts(season.merch.items);
    const catalog = asset(season.merch.catalog);
    if (catalog && list.hidden) fetch(catalog).then(response => response.ok ? response.json() : null)
      .then(data => showProducts(data?.items)).catch(() => {});
  } else merchSlide?.remove();

  if (season.finalePage) {
    const slide = frame.querySelector('.s-next');
    const finale = document.createElement('iframe');
    finale.title = `Back in ${values.nextSeason}`;
    finale.allow = 'autoplay';
    finale.src = asset(season.finalePage);
    slide.classList.add('has-custom-finale');
    // The shared theme's backdrop belongs to its own closing slide, which this page takes the place of (slides.js leaves
    // it undrawn). Hidden but laid out, its full-screen layers were kept all through the recap: about 70 MB on a phone.
    const sharedBackdrop = frame.querySelector('.finale-bg');
    if (sharedBackdrop) sharedBackdrop.hidden = true;
    if (storeUrl && merchSlide) frame.classList.add('has-merch-finale');
    slide.replaceChildren();
    let visible = false;
    const showingMerch = () => !!storeUrl && merchSlide?.classList.contains('active');
    function syncPlayback() {
      const doc = finale.contentDocument;
      const root = doc?.documentElement;
      if (!root?.classList.contains('in-season-story')) return;
      // Built ahead of its slide, the page stays paused at its first frame until the slide is up.
      const merch = showingMerch();
      root.classList.toggle('merch-view', merch);
      const paused = frame.classList.contains('paused') || !visible || !slide.classList.contains('active');
      if (root.classList.contains('story-paused') !== paused) {
        root.classList.toggle('story-paused', paused);
        doc.dispatchEvent(new finale.contentWindow.Event('storyplayback'));
      }
      // Setting up the fireworks sound is the heavy part, so it gets a turn of its own just after
      // this one instead of adding to the frame the slide changes on.
      cancelAnimationFrame(soundSync);
      soundSync = requestAnimationFrame(() => setTimeout(syncSound));
    }
    let soundSync = 0;
    function syncSound() {
      const doc = finale.contentDocument;
      if (!doc?.documentElement.classList.contains('in-season-story')) return;
      const sound = doc.getElementById('fireworks-sound');
      const audible = slide.classList.contains('active') && visible && !frame.matches('.paused,.muted,.shared') &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (sound && !sound.hidden && !sound.disabled && (sound.getAttribute('aria-pressed') === 'true') !== audible) {
        sound.click();
      }
    }
    finale.addEventListener('load', () => {
      const doc = finale.contentDocument;
      if (!doc) return;
      doc.documentElement.classList.add('in-season-story');
      /* Sponsor footer controls
      function syncPartnerControls() {
        slide.classList.toggle('has-finale-partners', !!doc.querySelector('.finale-partners:not([hidden])'));
      }
      doc.addEventListener('finalepartnersready', syncPartnerControls);
      syncPartnerControls();
      */
      // Restart the recap in the whole window, not inside this frame.
      const relive = doc.getElementById('relive-season');
      if (relive) {
        relive.href = location.href.split('#')[0];
        relive.target = '_top';
        relive.addEventListener('click', () => window.storyTheme.clearRecapProgress?.());
      }
      const tickets = doc.getElementById('explore-tickets');
      if (tickets) {
        for (const color of ['red', 'accent', 'paper']) {
          tickets.style.setProperty('--team-' + color, season.colors[color]);
        }
        tickets.href = season.ticketsUrl;
        tickets.target = '_blank';
        tickets.rel = 'noopener';
      }

      const gear = doc.querySelector('.finale-merch');
      if (gear && storeUrl && merchSlide && !new URLSearchParams(location.search).has('s')) {
        gear.hidden = false;
        const label = gear.querySelector('span') ?? gear;
        label.textContent = `See ${season.shortTeam || season.team} gear`;
        const thumbnail = gear.querySelector('.gear-jersey');
        if (thumbnail) window.storyTheme.drawGearJersey?.(thumbnail);
        gear.addEventListener('click', () => frame.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
      }

      // Forward chapter navigation across the boundary of the standalone page.
      doc.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
            (event.key === ' ' && event.target.closest('button, a')) ||
            !['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(event.key)) return;
        event.preventDefault();
        frame.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, repeat:event.repeat, bubbles: true }));
      });
      doc.addEventListener('wheel', event => {
        event.preventDefault();
        frame.dispatchEvent(new WheelEvent('wheel', { deltaX:event.deltaX, deltaY:event.deltaY, deltaMode:event.deltaMode, cancelable:true }));
      }, { passive: false });
      // A swipe moves the story wherever it starts, the page's own buttons included; a tap on one stays its own.
      let press = null, swept = false;
      const forwardPointer = (type, event) => frame.dispatchEvent(new PointerEvent(type, {
        pointerId:event.pointerId, pointerType:event.pointerType, buttons:event.buttons, clientX:event.clientX, clientY:event.clientY,
      }));
      doc.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        press = { id:event.pointerId, x:event.clientX, y:event.clientY, control:!!event.target.closest('button, a') };
        swept = false;
        forwardPointer('pointerdown', event);
      });
      doc.addEventListener('pointermove', event => {
        if (press?.id === event.pointerId) forwardPointer('pointermove', event);
      });
      doc.addEventListener('pointercancel', event => {
        if (press?.id !== event.pointerId) return;
        press = null;
        forwardPointer('pointercancel', event);
      });
      doc.addEventListener('pointerup', event => {
        if (press?.id !== event.pointerId) return;
        const dy = event.clientY - press.y, dx = event.clientX - press.x;
        swept = Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx);
        const onControl = press.control;
        press = null;
        forwardPointer(onControl && !swept ? 'pointercancel' : 'pointerup', event);
      });
      doc.addEventListener('click', event => {
        if (!swept || !event.detail) return;
        swept = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
      finale.inert = false;
      syncPlayback();
    });
    // Optional chapters can be removed after this script runs.
    function onPreviousChapter() {
      let previous = slide.previousElementSibling;
      while (previous && !previous.matches('.slide')) previous = previous.previousElementSibling;
      return previous?.classList.contains('active');
    }
    let buildTimer = 0;
    const mount = held => {
      if (held) finale.dataset.held = ''; else delete finale.dataset.held;   // the page reads this as it starts
      finale.toggleAttribute('data-merch', showingMerch());
      finale.inert = true;
      slide.append(finale);
    };
    watchSceneVisibility(slide, showing => {
      const wasVisible = visible;
      const open = !frame.classList.contains('is-picking');
      // The gear chapter shows the page under it (merch.css), from the moment it comes up: a slide that has just left
      // with no travel (reduced motion) reads as hidden at first, and the page would be taken out and loaded again.
      visible = showing || (open && showingMerch());
      const ahead = open && onPreviousChapter();
      if (!ahead) { clearTimeout(buildTimer); buildTimer = 0; }
      if (visible) {
        if (!finale.isConnected) mount(showingMerch());
        else {
          finale.contentDocument?.documentElement?.classList.remove('finale-parked');
          syncPlayback();
        }
      } else if (ahead) {
        if (wasVisible && finale.isConnected) {
          // Reuse this document on a reverse swipe. Release the decoder and
          // reset the entrance only after the outgoing scene is fully hidden.
          syncPlayback();
          const doc = finale.contentDocument;
          doc?.documentElement?.classList.add('finale-parked');
          doc?.dispatchEvent(new finale.contentWindow.Event('finalepark'));
        } else if (!finale.isConnected && !buildTimer) {
          buildTimer = setTimeout(() => { buildTimer = 0; mount(true); }, 350);
        }
      } else {
        finale.remove();
      }
    });
  }

  const schedule = frame.querySelector('.match-grid');
  const gamesSlide = schedule.closest('.slide');
  // Keep the row and checkmark clocks through a quick reversal. A fresh visit
  // starts their stagger again once the previous schedule actually left the frame.
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail !== gamesSlide || gamesSlide.classList.contains('is-showing-schedule')) return;
    schedule.style.setProperty('--match-from', frame.classList.contains('story-back') ? -1 : 1);
    gamesSlide.classList.add('is-showing-schedule');
  });
  gamesSlide.addEventListener('slidehidden', () => {
    if (getComputedStyle(gamesSlide).visibility === 'hidden') gamesSlide.classList.remove('is-showing-schedule');
  });
  const columns = homeGames.length > 10 ? 2 : 1;
  gamesSlide.style.setProperty('--game-rows', Math.ceil(homeGames.length / columns));
  gamesSlide.classList.toggle('wide-schedule', columns === 2);
  gamesSlide.classList.toggle('double-digit-schedule', homeGames.length >= 10);
  gamesSlide.querySelector('.attendance-empty').hidden = homeGames.length > 0;
  let nextCheck = 0;
  homeGames.forEach((game, i) => {
    const tile = document.createElement('li');
    const number = document.createElement('span');
    const logo = document.createElement('span');
    const date = document.createElement('time');
    const opponent = document.createElement('strong');
    const status = document.createElement('span');
    tile.className = 'match-row';
    const entrance = 1.60 + Math.min(i, 15) * .12;   // once the intro has settled (football.css)
    tile.style.setProperty('--d', `${entrance.toFixed(2)}s`);
    tile.style.setProperty('--o', `${(Math.min(i, 11) * .014).toFixed(3)}s`);   // every row clears before the chapter hides
    const wasThere = attendedGame(game);
    tile.classList.toggle('attended', wasThere);
    if (wasThere) {
      const sweep = Math.max(entrance + .40, nextCheck);
      tile.style.setProperty('--attendance-sweep', `${sweep.toFixed(2)}s`);
      nextCheck = sweep + .39;
    }
    number.className = 'match-index';
    number.textContent = String(i + 1).padStart(2, '0');
    number.setAttribute('aria-hidden', 'true');
    // The opponent's supplied mark, or its initials ("UC Davis" is UCD) until one is supplied
    logo.className = 'match-logo';
    logo.setAttribute('aria-hidden', 'true');
    if (game.opponentLogo) {
      const mark = document.createElement('img');
      mark.src = asset(game.opponentLogo);
      mark.alt = '';
      mark.decoding = 'async';
      logo.append(mark);
    } else {
      logo.textContent = game.opponent.split(/\s+/).map(word => /^[A-Z]{2,}$/.test(word) ? word : word[0]).join('').slice(0, 3);
    }
    date.dateTime = game.date;
    date.textContent = dateLabel(game.date);
    opponent.textContent = game.opponent;
    status.className = 'match-status';
    status.setAttribute('role', 'img');
    status.setAttribute('aria-label', wasThere ? 'Attended' : 'Did not attend');
    // Only a game the fan went to keeps its date; a missed one's name runs on into the space (football.css).
    // It also gets the two pieces its check lands with: the band of light across the row, and the panel's flash.
    if (wasThere) {
      const band = document.createElement('span'), glow = document.createElement('span');
      band.className = 'match-sweep';
      band.setAttribute('aria-hidden', 'true');
      glow.className = 'match-glow';
      status.append(glow);
      tile.append(band, number, logo, opponent, date, status);
    } else tile.append(number, logo, opponent, status);
    schedule.append(tile);
  });

  // Measure the unanimated heading slots. Their children build at the center and settle into them.
  const introSegmenter = window.Intl?.Segmenter ? new Intl.Segmenter() : null;
  function prepareTitleIntro(slide, slots, centerRows) {
    let count = 0;
    for (const slot of slots) {
      const line = slot.firstElementChild;
      const words = line.textContent.trim().split(/\s+/).filter(Boolean);
      line.replaceChildren(...words.flatMap((word, n) => {
        const characters = introSegmenter ? Array.from(introSegmenter.segment(word), part => part.segment) : word;
        const letters = Array.from(characters, character => {
          const letter = document.createElement('span');
          letter.className = 'attendance-intro-letter';
          letter.textContent = character;
          letter.dataset.letter = character;   // its accent tint (football.css)
          letter.style.setProperty('--i', count++);
          return letter;
        });
        return n ? [' ', ...letters] : letters;
      }));
    }
    slide.style.setProperty('--intro-letters', count);
    slide.style.setProperty('--intro-step', `${Math.min(30, 200 / Math.max(1, count - 1)).toFixed(1)}ms`);
    // The observer measures as the page is laid out for the next frame, before it is drawn, and again whenever the
    // slide or a slot changes size. Measured here, straight after the letters went in, the page was laid out once
    // early for it and again for the frame. Every box is read before any is moved, so one reading can't lay the
    // page out again for the next.
    function position() {
      const bounds = slide.getBoundingClientRect();
      const boxes = slots.map(slot => slot.getBoundingClientRect());
      slots.forEach((slot, index) => {
        const box = boxes[index];
        if (!box.width || !box.height) return;
        const word = slot.firstElementChild;
        if (!word) return;
        const scale = Math.min(bounds.width * (index ? .82 : .87) / box.width, bounds.height * .17 / box.height);
        word.style.setProperty('--intro-scale', scale);
        word.style.setProperty('--intro-x', `${bounds.left + bounds.width/2 - box.left - box.width/2}px`);
        word.style.setProperty('--intro-y', `${bounds.top + bounds.height*centerRows[index] - box.top - box.height/2}px`);
      });
    }
    const resize = new ResizeObserver(position);
    resize.observe(slide);
    slots.forEach(slot => resize.observe(slot));
    return resize;
  }
  prepareTitleIntro(gamesSlide, [...gamesSlide.querySelectorAll('.attendance-intro-part')], [.412, .54]);

  function buildChapterTitle(slide, heading) {
    const label = heading.textContent;
    const line = document.createElement('span');
    line.className = 'chapter-intro-word is-building-title';
    line.textContent = label;
    line.setAttribute('aria-hidden', 'true');
    heading.setAttribute('aria-label', label);
    heading.replaceChildren(line);
    const resize = prepareTitleIntro(slide, [heading], [.5]);
    function finishBuild() {
      resize.disconnect();
      heading.removeEventListener('animationend', settled);
      heading.removeEventListener('chaptertitlehurry', hurry);
      frame.removeEventListener('slideenter', returned);
      line.classList.remove('is-building-title');
    }
    // The chapter moved on before its title had built (the jersey's story preview, jersey.js): from wherever its
    // letters, their tint, the word and its halo are, straight to the settled heading.
    function hurry() {
      const pose = (element, pseudo, keys) => {
        const style = getComputedStyle(element, pseudo);
        return [element, pseudo, Object.fromEntries(keys.map(key => [key, style[key]]))];
      };
      const poses = [pose(line, null, ['transform']), pose(line, '::before', ['opacity']),
        ...[...line.querySelectorAll('.attendance-intro-letter')].flatMap(letter =>
          [pose(letter, null, ['opacity', 'transform']), pose(letter, '::after', ['opacity'])])];
      finishBuild();
      for (const [element, pseudoElement, from] of poses) {
        element.animate([from, {}], { pseudoElement, duration:440, easing:'cubic-bezier(.2,.75,.25,1)' });
      }
    }
    heading.addEventListener('chaptertitlehurry', hurry);
    function settled(event) {
      if (event.target === line && event.animationName === 'attendance-intro-settle') finishBuild();
    }
    let entered = slide.classList.contains('active');
    function returned(event) {
      if (event.detail !== slide) return;
      if (entered) finishBuild();
      entered = true;
    }
    heading.addEventListener('animationend', settled);
    frame.addEventListener('slideenter', returned);
    return finishBuild;
  }

  // Animate on first visit; keep the same letter boxes for the settled title and subsequent swipes.
  const seenTitles = new WeakSet();
  function prepareFirstTitle(slide) {
    const heading = slide.querySelector('.chapter-intro-heading');
    if (!heading || seenTitles.has(heading) || reducedMotion.matches) return;
    seenTitles.add(heading);
    buildChapterTitle(slide, heading);
  }
  frame.addEventListener('slideenter', ({detail}) => prepareFirstTitle(detail));
  // Lay out the sealed pack's letters during loading. Only the active slide plays their entrance.
  const firstPack = frame.querySelector('.s-pack');
  if (firstPack && season.athletes?.length) prepareFirstTitle(firstPack);

  const { accent, red, deep, background, paper, fireworks } = season.colors;
  for (const [name, color] of Object.entries({ accent, red, deep, background, paper })) {
    frame.style.setProperty(`--team-${name}`, color);
  }
  // Optional: without it, football.css lifts the red itself
  if (season.colors.redOnDark) frame.style.setProperty('--team-red-on-dark', season.colors.redOnDark);
  for (const [name, path] of Object.entries(season.artwork)) {
    if (path && typeof path === 'string') frame.style.setProperty(`--art-${name}`, `url("${asset(path)}")`);
  }
  // The stadium behind the kickoff, the games and the scoreboard is only ever seen out of focus. A blur filter on a
  // layer that size is worked out again on every frame the layer moves or fades, and on some phones on every frame
  // anything drifts across it. So the field is drawn once, already soft, into a canvas that football.css shows in
  // its place (.is-soft): the photo as the stylesheet fits it, blurred as much as its filters would, under the same
  // shading. A soft picture holds no fine detail, so it is drawn small and stretched. It stays a canvas in the
  // page, because reading one back out as an image is something a browser guarding against fingerprinting scrambles.
  const sharedField = frame.querySelector('.shared-field');
  const fieldPhoto = new Image(), softField = document.createElement('canvas'), fieldEdges = document.createElement('canvas');
  function softenField() {
    const boxWidth = sharedField.clientWidth, boxHeight = sharedField.clientHeight;
    // Kept in memory, not on the graphics card, which can drop a canvas while the page is in the background. Opaque,
    // as the photo is, so the browser knows to draw nothing under it.
    const context = softField.getContext('2d', { willReadFrequently:true, alpha:false }), draw = fieldEdges.getContext('2d');
    if (!boxWidth || !boxHeight || !fieldPhoto.naturalWidth || !context || !draw || !('filter' in context)) return;
    const height = 400, scale = height / boxHeight, width = Math.round(boxWidth * scale);
    // Between the kickoff's blur and the games' (football.css), which differ by less than a pixel
    const blur = Math.max(5.5, Math.min(9.5, boxWidth * .019)) * scale, edge = Math.ceil(blur * 3);
    // The picture's edges are carried outward first, so the blur has picture to draw on past them and the rim stays solid
    fieldEdges.width = width + edge * 2;
    fieldEdges.height = height + edge * 2;
    const fit = Math.max(width / fieldPhoto.naturalWidth, height / fieldPhoto.naturalHeight);
    const photoWidth = fieldPhoto.naturalWidth * fit, photoHeight = fieldPhoto.naturalHeight * fit;
    draw.save();
    draw.beginPath();
    draw.rect(edge, edge, width, height);
    draw.clip();
    draw.fillStyle = '#081510';   // under the photo, as the stylesheet has it, should a team's picture have clear parts
    draw.fillRect(edge, edge, width, height);
    draw.drawImage(fieldPhoto, edge + (width - photoWidth) / 2, edge + (height - photoHeight) / 2, photoWidth, photoHeight);
    draw.restore();
    draw.drawImage(fieldEdges, edge, edge, 1, height, 0, edge, edge, height);
    draw.drawImage(fieldEdges, edge + width - 1, edge, 1, height, edge + width, edge, edge, height);
    draw.drawImage(fieldEdges, 0, edge, fieldEdges.width, 1, 0, 0, fieldEdges.width, edge);
    draw.drawImage(fieldEdges, 0, edge + height - 1, fieldEdges.width, 1, 0, edge + height, fieldEdges.width, edge);
    softField.width = width;
    softField.height = height;
    context.filter = `blur(${blur}px)`;
    context.drawImage(fieldEdges, -edge, -edge);
    context.filter = 'none';
    // .shared-field's shading, which the stylesheet lays over the photo
    const shade = context.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(.29, '#0a0d1600');
    shade.addColorStop(.48, '#0a0d1638');
    shade.addColorStop(.66, '#0a0d1638');
    shade.addColorStop(.78, '#0a0d1600');
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
    fieldEdges.width = fieldEdges.height = 0;
    if (!softField.isConnected) sharedField.append(softField);
    sharedField.classList.add('is-soft');
  }
  if (sharedField) {
    fieldPhoto.onload = softenField;
    fieldPhoto.src = asset(season.artwork.recapField || 'art/kickoff-night-stadium.webp');
    // Drawn for the field's own shape, so again when that changes (a turned phone, a resized window)
    new ResizeObserver(softenField).observe(sharedField);
    // The air over the field (football.css, .field-at-rest) stops until a chapter on the field comes up, and again once
    // a chapter of its own has covered the field: held paused, its pieces stayed layers of their own the whole time
    frame.classList.add('field-at-rest');
    const onField = () => (frame.getAttribute('data-active-slide') ?? '').split(' ').includes('shared-field');
    new MutationObserver(() => {
      if (onField()) frame.classList.remove('field-at-rest');
    }).observe(frame, { attributeFilter:['data-active-slide'] });
    frame.addEventListener('slidehidden', ({ detail }) => {
      if (detail?.hasAttribute('data-shared-field') && !onField()) {
        frame.classList.add('field-at-rest');
      }
    });
  }
  // football.css fades the opening photo's own sky out right above this line
  const skyline = season.artwork.openingSkyline;
  if (Number.isFinite(skyline?.at)) {
    frame.style.setProperty('--opening-skyline', skyline.at / 100);
    frame.style.setProperty('--opening-skyline-tilt', `${skyline.tilt || 0}deg`);
    frame.classList.add('has-opening-skyline');
  }
  const creditsDialog = document.getElementById('media-credits');
  const creditsButton = frame.querySelector('.credits-link');
  creditsButton.addEventListener('click', () => creditsDialog.showModal());
  creditsDialog.addEventListener('click', event => {
    if (event.target === creditsDialog) creditsDialog.close();
  });
  const credit = season.artwork.openingStadiumCredit;
  const creditLine = creditsDialog.querySelector('.photo-credit');
  if (credit?.author) {
    const author = creditLine.querySelector('[data-credit="author"]');
    const license = creditLine.querySelector('[data-credit="license"]');
    author.textContent = credit.author;
    if (credit.source) author.href = credit.source;
    license.textContent = credit.license || '';
    creditLine.querySelector('[data-credit-license]').hidden = !credit.license;
    if (credit.licenseUrl) license.href = credit.licenseUrl;
    creditLine.hidden = false;
  }
  if (season.mediaCredits?.length) {
    const section = document.createElement('details');
    const heading = document.createElement('summary');
    const list = document.createElement('ul');
    heading.textContent = 'School media';
    function creditText(label, url) {
      if (!url) return document.createTextNode(label);
      const link = document.createElement('a');
      link.textContent = label;
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      return link;
    }
    for (const item of season.mediaCredits) {
      const line = document.createElement('li');
      line.append(`${item.label} · `, creditText(item.author, item.source));
      if (item.license) line.append(' · ', creditText(item.license, item.licenseUrl));
      list.append(line);
    }
    section.append(heading, list);
    creditLine.after(section);
  }
  if (season.artwork.openingEmblem || season.artwork.emblem) frame.classList.add('has-opening-emblem');
  if (season.artwork.football) frame.classList.add('has-football');
  if (season.artwork.stadium) frame.classList.add('has-stadium');

  window.storyTheme = {
    animateScene, watchSceneVisibility, createChapterClock, buildChapterTitle, pauseYouTube, bindChapterYouTube, prepareChapterCuts,
    fontFamily: 'Barlow',
    accent, paper, background, fireworks,
    team: season.team,
    fanTypes: fanTypes.map(type => type.name),
    shareEmblem: asset(season.artwork.openingEmblem || season.artwork.emblem),
    chapterStoryImages: {
      games: { rows:[[games.length, 'Home games attended'], [`${percent}%`, 'Of home games']] },
      numbers: { rows:[[points, 'Points you saw'], [wins, 'Wins you saw'], [games.length * 4, 'Quarters you saw']] },
      ...(highlight && { moment: { rows:[[`${highlight.points} – ${highlight.allowed}`, `vs. ${highlight.opponent}`]] } }),
    },
    fanShare: fanType && {
      name: fanType.name,
      detail: fanType.detail,
      emblem: asset(season.artwork.emblem || season.artwork.openingEmblem),
      icon: fanSlide.querySelector('.fan-medallion-icon').src,
      filename: `${season.slug}-fan-type-${season.season}.png`,
    },
    subtitle: values.seasonLabel,
    monogram: season.shortTeam,
    wordmark: asset(season.artwork.wordmark),
    emblem: asset(season.artwork.emblem),
    title: `My ${season.team} Football Wrapped`,
    filename: `${season.slug}-football-wrapped-${season.season}.png`,
    stats: [[games.length, 'Home games'], [wins, 'Wins seen'], [points, 'Points seen'], [`${percent}%`, 'Of home games']],
  };
})();
