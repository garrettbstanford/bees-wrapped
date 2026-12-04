(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const frame = document.getElementById('frame');
  const asset = path => path ? new URL(path, document.currentScript.src).href : '';
  // The attendance feed contains game IDs already matched to the attendee
  // from successful entry scans. An order or a duplicate scan adds no games.
  const attended = new Set((fan.attended ?? []).map(String));
  const homeGames = [...season.homeGames].sort((a, b) => a.date.localeCompare(b.date));
  const attendedGame = game => attended.has(String(game.id ?? game.date));
  const fanName = fan.name?.trim();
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
  const highlight = featuredWin ?? showcaseWins.find(game => game.rivalry)
    ?? showcaseWins.find(game => game.bowl || game.majorWin);
  const featured = !!featuredWin;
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
      qualifies: !!featuredWin && attendedGame(featuredWin),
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
  const fanType = fanTypes.find(type => type.qualifies);
  const fanSlide = frame.querySelector('.s-fan');
  if (!fanType) fanSlide.remove();
  else fanSlide.querySelector('.fan-medallion-icon').src = asset(`art/fan-icons/${fanType.mark}.webp`);
  const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dateLabel = date => formatDate.format(new Date(date));
  const values = {
    ...season,
    recipientPossessive: fanName ? `${fanName}’s` : '',
    nextSeason: season.season + 1,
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
  frame.querySelector('[data-tickets]').href = season.ticketsUrl;
  const moment = frame.querySelector('.s-moment');
  if (!highlight) moment.remove();
  else {
    const scene = moment.querySelector('.rivalry-scene');
    const home = season.helmet ?? {};
    const away = highlight.opponentHelmet ?? {};
    moment.style.setProperty('--home-shell', home.color ?? season.colors.red);
    moment.style.setProperty('--away-shell', away.color ?? '#3e484f');
    const homeLogo = asset(home.logo || season.artwork.emblem || season.artwork.openingEmblem);
    const awayLogo = asset(away.logo);
    if (homeLogo) moment.style.setProperty('--score-home-mark', `url("${homeLogo}")`);
    if (awayLogo) moment.style.setProperty('--score-away-mark', `url("${awayLogo}")`);
    function printDecal(canvas, source, direction) {
      if (!source) return;
      const logo = new Image();
      logo.onload = () => {
        const ctx = canvas.getContext('2d');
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
      };
      logo.src = source;
    }
    printDecal(scene.querySelector('.rivalry-decal.rivalry-home'), homeLogo, 1);
    printDecal(scene.querySelector('.rivalry-decal.rivalry-away'), awayLogo, -1);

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
      const poster = asset(highlight.highlightsPoster);
      if (poster) play.style.setProperty('--highlights-poster', `url("${poster}")`);
      play.hidden = false;
      play.inert = true;
      let player, api, session = 0, timeout, previewTimer, unavailable = false;

      function showPreview() {
        clearTimeout(previewTimer);
        if (unavailable || !moment.classList.contains('active') || frame.classList.contains('is-picking')) return;
        moment.classList.add('shows-highlights');
        play.inert = false;
        score.inert = true;
        scorePreview.hidden = false;
        scorePreview.classList.remove('is-showing-score');
        toggle.textContent = 'See Scores';
      }

      function showScore() {
        clearTimeout(previewTimer);
        const wasWatching = !mount.hidden;
        session++;
        clearTimeout(timeout);
        player?.destroy();
        player = null;
        mount.replaceChildren();
        mount.hidden = true;
        play.inert = true;
        moment.removeAttribute('data-watching-highlights');
        moment.classList.remove('shows-highlights');
        score.inert = false;
        scorePreview.hidden = unavailable;
        scorePreview.classList.add('is-showing-score');
        toggle.textContent = 'Highlights';
        if (wasWatching) window.sound?.pause(frame.classList.contains('paused'));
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
        window.sound?.pause(true);
        const fallback = () => {
          if (session !== current) return;
          unavailable = true;
          showScore();
        };
        timeout = setTimeout(fallback, 9000);
        if (!api) api = new Promise((resolve, reject) => {
          if (window.YT?.Player) { resolve(); return; }
          const script = document.createElement('script');
          window.onYouTubeIframeAPIReady = resolve;
          script.src = 'https://www.youtube.com/iframe_api';
          script.onerror = reject;
          document.head.append(script);
        });
        api.then(() => {
          if (session !== current) return;
          player = new window.YT.Player(iframe, {
            events: {
              onReady: () => { if (session === current) clearTimeout(timeout); },
              onStateChange: event => { if (session === current && event.data === 0) showScore(); },
              onError: fallback,
            },
          });
        }).catch(fallback);
      });
      toggle.addEventListener('click', () => {
        if (moment.classList.contains('shows-highlights')) showScore();
        else showPreview();
      });
      let resetTimer;
      const reset = () => {
        clearTimeout(resetTimer);
        showScore();
        scorePreview.hidden = true;
      };
      frame.addEventListener('slideenter', event => {
        if (event.detail !== moment) return;
        reset();
        if (unavailable) return;
        const lead = frame.classList.contains('moment-handoff') ? 1050 : 0;
        previewTimer = setTimeout(showPreview, 1700 + lead);
      });
      // A playing video stops at once. Otherwise the card is put back after the screen has left
      // (transitions.css), so it doesn't flip over on its way out.
      frame.addEventListener('slideleave', event => {
        if (event.detail !== moment) return;
        clearTimeout(previewTimer);
        if (!mount.hidden) reset();
        else resetTimer = setTimeout(reset, 700);
      });
      frame.querySelector('#close').addEventListener('click', reset);
    }
  }
  function addMomentCut(target, previous, clip) {
    if (!target || !clip?.video) return;
    const content = document.createElement('div');
    content.className = 'moment-content';
    content.append(...target.children);
    const cut = document.createElement('div');
    const video = document.createElement('video');
    cut.className = 'moment-cut';
    cut.setAttribute('aria-hidden', 'true');
    video.dataset.entryClip = previous;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none';   // the loading script downloads the clip in the background and readies it
    video.poster = asset(clip.poster);
    video.src = asset(clip.video);
    cut.append(video);
    if (clip.frames) {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 568;
      canvas.dataset.source = asset(clip.frames);
      cut.append(canvas);
    }
    target.append(content, cut);
  }
  if (featured) {
    addMomentCut(moment, 'pack', season.highlightTransition);
    addMomentCut(frame.querySelector('.fan-card'), 'moment', season.highlightExitTransition);
  }

  if (season.introVideo) {
    const film = document.createElement('section');
    const video = document.createElement('video');
    film.className = 'slide story intro-film';
    film.setAttribute('aria-label', 'Opening film');
    film.toggleAttribute('data-no-seg', true);   // no dot on the chapter nav (app.js)
    video.preload = 'auto';
    video.playsInline = true;
    if (season.introMotionImage) video.dataset.motionImage = asset(season.introMotionImage);
    if (Number.isFinite(season.introMusicCue)) {
      video.dataset.musicCue = season.introMusicCue;
      document.body.dataset.musicAfterOpening = '';   // sound.js: fetch the music once the film is in
    }
    // While the loading screen is up, loading.js downloads the film once and hands this video the
    // local copy. Giving the video the address as well would download the film a second time.
    const filmUrl = asset(season.introVideo);
    if (document.documentElement.classList.contains('is-loading')) {
      video.dataset.src = filmUrl;
      // If the story starts before that copy arrives (slow connection, failed download), stream it.
      video.addEventListener('play', () => {
        if (video.paused || video.getAttribute('src')) return;
        video.src = filmUrl;
        video.play().catch(() => {});
      });
    } else video.src = filmUrl;
    film.append(video);
    // The shared title cards interrupt the finished film; no text is baked into team footage.
    const cards = document.createElement('div');
    cards.className = 'opening-cards';
    cards.setAttribute('aria-label', `Hey ${season.mascot} fan! This is your season. The games, the moments, and the numbers behind it all. Let's go!`);
    const messages = [
      ['HEY', season.mascot, 'FAN!'],
      ['THIS IS', 'YOUR', 'SEASON.'],
      ['THE GAMES.', 'THE MOMENTS.', 'YOUR STORY.'],
      ['THE NUMBERS', 'BEHIND', 'IT ALL.'],
    ];
    messages.forEach((lines, index) => {
      const card = document.createElement('div');
      card.className = `opening-card opening-card-${index + 1}`;
      card.setAttribute('aria-hidden', 'true');
      for (const position of ['upper', 'lower']) {
        const arc = document.createElement('div');
        arc.className = `opening-arc opening-arc-${position}`;
        card.append(arc);
      }
      const text = document.createElement('div');
      text.className = 'opening-card-text';
      lines.forEach(line => {
        const word = document.createElement('span');
        word.textContent = line;
        text.append(word);
      });
      const bars = document.createElement('div');
      bars.className = 'opening-equalizer';
      for (let i = 0; i < 25; i++) {
        const bar = document.createElement('i');
        bar.style.setProperty('--bar', i);
        bars.append(bar);
      }
      card.append(text, bars);
      cards.append(card);
    });
    film.append(cards);
    frame.querySelector('.kickoff').before(film);
  }

  const coachSlide = frame.querySelector('.s-coach');
  const coachMessage = season.coachMessage;
  if (!coachMessage?.video) coachSlide?.remove();
  else if (coachSlide) {
    const video = coachSlide.querySelector('video');
    const portrait = coachSlide.querySelector('.coach-portrait');
    if (coachMessage.headshot) {
      portrait.querySelector('img').src = asset(coachMessage.headshot);
      portrait.hidden = false;
    }
    coachSlide.querySelector('.coach-name').textContent = coachMessage.name || 'Head coach';
    video.src = asset(coachMessage.video);
    if (coachMessage.poster) video.poster = asset(coachMessage.poster);
    video.toggleAttribute('data-silent', Boolean(coachMessage.preview));
    coachSlide.querySelector('.coach-preview').hidden = !coachMessage.preview;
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

  if (season.finalePage) {
    const slide = frame.querySelector('.s-next');
    const finale = document.createElement('iframe');
    finale.title = `Back in ${values.nextSeason}`;
    finale.allow = 'autoplay';
    finale.src = asset(season.finalePage);
    slide.classList.add('has-custom-finale');
    slide.replaceChildren();
    const showing = () => slide.classList.contains('active') && !frame.classList.contains('is-picking');
    function syncPlayback() {
      const doc = finale.contentDocument;
      const root = doc?.documentElement;
      if (!root?.classList.contains('in-season-story')) return;
      // Built ahead of its slide, the page stays paused at its first frame until the slide is up.
      const paused = frame.classList.contains('paused') || !showing();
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
      const audible = showing() && !frame.matches('.paused,.muted,.shared') &&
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
      }
      const tickets = doc.getElementById('explore-tickets');
      if (tickets) {
        tickets.href = season.ticketsUrl;
        tickets.target = '_blank';
        tickets.rel = 'noopener';
      }

      // Forward chapter navigation across the boundary of the standalone page.
      doc.addEventListener('keydown', event => {
        if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(event.key)) return;
        event.preventDefault();
        frame.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, repeat:event.repeat, bubbles: true }));
      });
      doc.addEventListener('wheel', event => {
        event.preventDefault();
        frame.dispatchEvent(new WheelEvent('wheel', { deltaX:event.deltaX, deltaY:event.deltaY, deltaMode:event.deltaMode, cancelable:true }));
      }, { passive: false });
      // A swipe moves the story wherever it starts, the page's own buttons included; a tap on one stays its own.
      let press = null, swept = false;
      doc.addEventListener('pointerdown', event => {
        press = { x:event.clientX, y:event.clientY, control:!!event.target.closest('button, a') };
        swept = false;
        frame.dispatchEvent(new PointerEvent('pointerdown', { clientX: event.clientX, clientY: event.clientY }));
      });
      doc.addEventListener('pointerup', event => {
        const dy = press ? event.clientY - press.y : 0, dx = press ? event.clientX - press.x : 0;
        swept = Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx);
        const onControl = press?.control;
        press = null;
        if (onControl && !swept) { frame.dispatchEvent(new PointerEvent('pointercancel')); return; }
        frame.dispatchEvent(new PointerEvent('pointerup', { clientX: event.clientX, clientY: event.clientY }));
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
    // The page is built during the slide before, so the swipe into the finale has nothing to load:
    // shortly after that slide comes up, while its opening clip covers the screen. It is taken out
    // again on leaving the finale, so each visit starts from the top.
    const storySlides = [...frame.querySelectorAll('.slide')];
    const before = storySlides[storySlides.indexOf(slide) - 1];
    let shown = false, buildTimer = 0;
    const mount = held => {
      if (held) finale.dataset.held = ''; else delete finale.dataset.held;   // the page reads this as it starts
      finale.inert = true;
      slide.append(finale);
    };
    const syncFinale = () => {
      const open = !frame.classList.contains('is-picking');
      const ahead = open && !!before?.classList.contains('active');
      if (!ahead) { clearTimeout(buildTimer); buildTimer = 0; }
      if (showing()) {
        shown = true;
        if (!finale.isConnected) mount(false);
        else syncPlayback();
      } else if (ahead) {
        if (shown) {
          // Going back: the page stays, paused, while its slide travels away, then is rebuilt
          shown = false;
          syncPlayback();
          clearTimeout(buildTimer);
          buildTimer = setTimeout(() => { buildTimer = 0; finale.remove(); mount(true); }, 700);
        } else if (!finale.isConnected && !buildTimer) {
          buildTimer = setTimeout(() => { buildTimer = 0; mount(true); }, 350);
        }
      } else {
        finale.remove();
        shown = false;
      }
    };
    const observer = new MutationObserver(syncFinale);
    for (const el of [frame, slide, before]) if (el) observer.observe(el, { attributeFilter: ['class'] });
  }

  const schedule = frame.querySelector('.match-grid');
  const gamesSlide = schedule.closest('.slide');
  const columns = homeGames.length > 10 ? 2 : 1;
  gamesSlide.style.setProperty('--game-rows', Math.ceil(homeGames.length / columns));
  gamesSlide.classList.toggle('wide-schedule', columns === 2);
  gamesSlide.classList.toggle('double-digit-schedule', homeGames.length >= 10);
  gamesSlide.querySelector('.attendance-empty').hidden = homeGames.length > 0;
  let nextCheck = 0;
  homeGames.forEach((game, i) => {
    const tile = document.createElement('li');
    const number = document.createElement('span');
    const date = document.createElement('time');
    const opponent = document.createElement('strong');
    const status = document.createElement('span');
    tile.className = 'match-row fx';
    const entrance = 1.28 + Math.min(i, 15) * .12;
    tile.style.setProperty('--d', `${entrance.toFixed(2)}s`);
    tile.style.setProperty('--o', `${(.05 + Math.min(i, 11) * .026).toFixed(3)}s`);   // leaving: top row first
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
    date.dateTime = game.date;
    date.textContent = dateLabel(game.date);
    opponent.textContent = game.opponent;
    status.className = 'match-status';
    status.setAttribute('role', 'img');
    status.setAttribute('aria-label', wasThere ? 'Attended' : 'Did not attend');
    tile.append(number, opponent, date, status);
    schedule.append(tile);
  });

  const introParts = [...gamesSlide.querySelectorAll('.attendance-intro-part')];
  function positionAttendanceIntro() {
    const slide = gamesSlide.getBoundingClientRect();
    introParts.forEach((part, index) => {
      const slot = part.getBoundingClientRect();
      if (!slot.width) return;
      const word = part.firstElementChild;
      const scale = Math.min(slide.width * (index ? .82 : .87) / slot.width, slide.height * .17 / slot.height);
      word.style.setProperty('--intro-scale', scale);
      word.style.setProperty('--intro-x', `${slide.left + slide.width/2 - slot.left - slot.width/2}px`);
      word.style.setProperty('--intro-y', `${slide.top + slide.height*(index ? .54 : .412) - slot.top - slot.height/2}px`);
    });
  }
  const attendanceResize = new ResizeObserver(positionAttendanceIntro);
  attendanceResize.observe(gamesSlide);
  for (const part of introParts) attendanceResize.observe(part);
  positionAttendanceIntro();

  const { accent, red, deep, background, paper, fireworks } = season.colors;
  for (const [name, color] of Object.entries({ accent, red, deep, background, paper })) {
    frame.style.setProperty(`--team-${name}`, color);
  }
  for (const [name, path] of Object.entries(season.artwork)) {
    if (path && typeof path === 'string') frame.style.setProperty(`--art-${name}`, `url("${asset(path)}")`);
  }
  // football.css fades the opening photo's own sky out right above this line
  const skyline = season.artwork.openingSkyline;
  if (Number.isFinite(skyline?.at)) {
    frame.style.setProperty('--opening-skyline', skyline.at / 100);
    frame.style.setProperty('--opening-skyline-tilt', `${skyline.tilt || 0}deg`);
    frame.classList.add('has-opening-skyline');
  }
  if (season.artwork.openingEmblem || season.artwork.emblem) frame.classList.add('has-opening-emblem');
  if (season.artwork.football) frame.classList.add('has-football');
  if (season.artwork.stadium) frame.classList.add('has-stadium');

  window.storyTheme = {
    fontFamily: 'Barlow',
    accent, paper, background, fireworks,
    team: season.team,
    fanTypes: fanTypes.map(type => type.name),
    fanShare: fanType && {
      name: fanType.name,
      detail: fanType.detail,
      emblem: asset(season.artwork.emblem || season.artwork.openingEmblem),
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
