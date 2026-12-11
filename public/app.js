(() => {
  const frame = document.getElementById('frame');
  const theme = window.storyTheme;
  const slides = [...frame.querySelectorAll('.slide')];
  theme?.prepareChapterCuts?.(slides);
  const nav = document.getElementById('progress');
  const toast = document.getElementById('toast');
  const announcement = frame.querySelector('.story-announcement');
  const closeButton = document.getElementById('close');
  const nextChapter = frame.querySelector('.chapter-next');
  const schoolInfo = frame.querySelector('.decision-link');
  let cur = 0, elapsed = 0, last = null, paused = false, muted = false, closed = false;
  const wheelQuietMs = 320;
  let ignoreSwipeUntil = -Infinity, wheelBlockedUntil = -Infinity;
  let tickRaf = 0, tickTimer = 0;
  let videoIntro = 0, videoEndElapsed = 0, videoProgress = null, videoAccept = null;
  let introAnims = [], idleAnims = [], introRunning = false, awaitingScroll = false;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shortViewport = matchMedia('(max-height:520px)');

  // ---------- Shared links ----------
  // Every story slide has a key, its s-… class (the intro shares the season cover). A shared link is
  // /?s=<key>; opening one shows just that slide, marked as someone else's. Links from when the site had a
  // password (/?s=<key>.<expiry>.<signature>) still open their slide.
  const keyOf = s => (s.className.match(/\bs-([a-z0-9-]+)/) || [, 'pregame'])[1];
  const requestedKey = (new URLSearchParams(location.search).get('s') || '').split('.')[0];
  const sharedKey = theme && requestedKey === 'pregame' ? 'games' : requestedKey;
  const sharedIndex = /^[a-z0-9-]{1,24}$/.test(sharedKey) && theme?.isShareableChapter?.(sharedKey) !== false
    ? slides.findIndex(s => s.classList.contains('s-' + sharedKey) || s.dataset.shareAlias === sharedKey) : -1;
  const shared = theme ? sharedIndex >= 0 : sharedIndex > 0;
  // The current tab can recover from a discarded document. Use the same chapter keys as shared links.
  // A close from a shared or standalone finale explicitly returns to the menu, even with a saved chapter.
  const returnToMenu = theme && location.hash === '#cover';
  if (returnToMenu) history.replaceState(history.state, '', location.pathname + location.search);
  const recoveryKey = (() => {
    if (!theme || shared) return null;
    const season = window.footballSeason;
    const fan = window.footballFan;
    let scope = 2166136261;
    for (const char of JSON.stringify([location.pathname, location.search, location.hash,
      season.slug, season.season, fan.id ?? fan.name ?? ''])) scope = Math.imul(scope ^ char.charCodeAt(0), 16777619);
    return `wrapped:resume:v1:${scope >>> 0}`;
  })();
  let recovered;
  if (recoveryKey) {
    try {
      if (returnToMenu) sessionStorage.removeItem(recoveryKey);
      else recovered = JSON.parse(sessionStorage.getItem(recoveryKey));
    } catch {}
  }
  const recoveryIndex = slides.findIndex(slide => slide.classList.contains('s-' + recovered?.chapter));
  const recovery = recoveryIndex >= 0 ? recovered : null;
  let interruptionChapter = recovery?.chapter;
  let interruptions = recovery ? Math.min(2, (Number(recovery.interruptions) || 0) + 1) : 0;
  function clearRecapProgress() {
    if (!recoveryKey) return;
    try { sessionStorage.removeItem(recoveryKey); } catch {}
    interruptions = 0;
    interruptionChapter = null;
  }
  function checkpoint() {
    if (!recoveryKey || closed || !slides[cur].matches('.slide:not(.opening-chapter)')) return;
    const chapter = keyOf(slides[cur]);
    if (chapter !== interruptionChapter) {
      interruptions = 0;
      interruptionChapter = chapter;
    }
    try {
      sessionStorage.setItem(recoveryKey, JSON.stringify({ chapter, interruptions,
        jersey: theme.jerseyProgress?.read(), loadout: theme.loadoutProgress?.read() }));
    } catch {}
  }
  if (theme) {
    theme.clearRecapProgress = clearRecapProgress;
    frame.addEventListener('recapchoice', checkpoint);
    frame.addEventListener('slideenter', checkpoint);
  }

  // Optional, tab-only history for comparing a new document with an in-page trip to the cover.
  if (theme && new URLSearchParams(location.search).has('recaptrace')) {
    const traceKey = 'wrapped:recaptrace';
    let trace = [];
    try { trace = JSON.parse(sessionStorage.getItem(traceKey)) || []; } catch {}
    const note = (event, chapter) => {
      trace.push({ event, chapter, at: Date.now(), document: performance.timeOrigin });
      if (trace.length > 80) trace.splice(0, trace.length - 80);
      try { sessionStorage.setItem(traceKey, JSON.stringify(trace)); } catch {}
    };
    window.recapTrace = trace;
    note(performance.getEntriesByType('navigation')[0]?.type || 'load');
    frame.addEventListener('slideenter', ({detail}) => note('enter', keyOf(detail)));
    frame.addEventListener('slideleave', ({detail}) => note('leave', keyOf(detail)));
    frame.addEventListener('recapcover', () => note('cover'));
    addEventListener('pagehide', ({persisted}) => note(persisted ? 'cached' : 'pagehide', keyOf(slides[cur])));
  }

  function shareUrl() {
    if (theme) {
      const key = keyOf(slides[shared ? sharedIndex : cur]);
      if (theme.chapterShareLink) return theme.chapterShareLink(key, location.href);
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('s', key);
      return url.href;
    }
    if (shared) { const u = new URL(location.href); u.searchParams.delete('c'); return u.href; }
    return location.origin + '/?s=' + keyOf(slides[cur]);
  }

  const segs = slides.map((slide, i) => {
    const b = document.createElement('button');
    b.className = 'seg';
    // A lead-in such as an opening film isn't a chapter. Its dot is kept, so segs still lines up with
    // slides, but never shown.
    b.hidden = slide.hasAttribute('data-no-seg');
    b.setAttribute('aria-label', (theme && slide.getAttribute('aria-label')) || 'Go to slide ' + (i + 1));
    b.innerHTML = '<span class="fill"><span class="fill-pill"></span></span>';
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (closed && theme) startStory(i);
      else navigate(i, false, true);
    });
    nav.appendChild(b);
    return b;
  });
  const fills = segs.map(s => s.querySelector('.fill-pill'));
  // --fill is the fraction of the chapter's track that is filled when its animation rests,
  // from 0 (empty) to 1 (full). Every move it makes is an animation of the pill's own, which the browser runs without
  // the page: while a chapter plays on its timer the fill costs no script, style or paint (tick, showFill). The pill
  // is an element, not a ::before, because animating a pseudo-element makes the browser lay the page out first.
  const fillRest = fills.map(() => 0), fillMoves = fills.map(() => null);
  let fillRun = null;   // the current dot's, while it runs on with its chapter (showFill)
  // A football dot empties completely. A Bees dot keeps a dot of fill, as wide as it is (--seg-size).
  const fillPose = f => theme ? { scale: `1 ${f}` } :
    { translate: `0 calc(${+((f - 1) * 100).toFixed(3)}% + ${+((1 - f) * 4).toFixed(3)}px)` };
  function fillNow(k) {
    const move = fillMoves[k];
    if (!move) return fillRest[k];
    const progress = move.anim.effect.getComputedTiming().progress ?? (move.anim.playState === 'finished' ? 1 : 0);
    return move.from + (move.to - move.from) * progress;
  }
  // Rests dot k's fill at `to`: at once, or travelling there over `ms` from wherever it has got to
  function setFill(k, to, ms = 0, easing = 'cubic-bezier(.7,0,.2,1)') {
    const from = fillNow(k);
    fillMoves[k]?.anim.cancel();
    fillMoves[k] = null;
    if (k === fillRun?.k) fillRun = null;
    if (fillRest[k] !== to) fills[k].style.setProperty('--fill', fillRest[k] = to);
    if (!ms || reduceMotion || Math.abs(from - to) < .001) return;
    const anim = fills[k].animate([fillPose(from), fillPose(to)], { duration: ms, easing });
    const move = fillMoves[k] = { anim, from, to };
    anim.finished.then(() => { if (fillMoves[k] === move) fillMoves[k] = null; }).catch(() => {});
  }
  // The current dot's fill follows its chapter. While the chapter runs on by itself (its timer, its film: `pace` is how
  // long a whole one takes), one linear animation carries the fill and this only checks that it hasn't drifted, a
  // stalled film or a slow stretch of the page. Otherwise the fill is placed where the chapter has got to.
  function showFill(prog, pace, now) {
    const move = fillMoves[cur];
    if (move && fillRun?.k !== cur) return;   // on its way somewhere (go, slideholdchange): it lands first
    if (!pace || prog >= 1) {
      if (move || Math.abs(fillRest[cur] - prog) > .0005) setFill(cur, prog);
      return;
    }
    if (fillRun && fillRun.pace === pace && Math.abs(fillRun.prog + (now - fillRun.at) / pace - prog) < 180 / pace) return;
    setFill(cur, prog);
    const anim = fills[cur].animate([fillPose(0), fillPose(1)], { duration: pace, fill: 'both' });
    anim.startTime = now - prog * pace;   // on the story's clock from this moment, not from whenever its first frame is ready
    fillMoves[cur] = { anim, from: 0, to: 1 };
    fillRun = { k: cur, pace, prog, at: now };
  }
  // Paused, hidden or closed, the story's clock stops, and the current fill with it, where it is
  function holdFill() {
    if (fillRun) setFill(fillRun.k, fillNow(fillRun.k));
  }
  // A film's playback bar (the coach's message, [data-video-progress]) fills the way a dot does, a bar slid along its
  // rounded track. While the film plays, one linear animation paced to it carries the bar without the page, and the
  // clock only checks that the two haven't come apart. Stalled, sought, paused or over, the bar rests where the film is.
  // Screen readers have its value a whole percent at a time, a change no style depends on.
  let barRun = null;   // the playing film's: its bar's animation, and where and when that set out
  const barPose = prog => ({ translate: `${+((prog - 1) * 100).toFixed(3)}%` });
  function showBar(bar, prog, pace = 0, now = 0) {
    const pill = bar.firstElementChild, percent = String(Math.round(prog * 100));
    if (bar.getAttribute('aria-valuenow') !== percent) bar.setAttribute('aria-valuenow', percent);
    if (pace && barRun?.bar === bar && barRun.pace === pace && Math.abs(barRun.prog + (now - barRun.at) / pace - prog) < .004) return;
    barRun?.anim.cancel();
    barRun = null;
    if (pace && prog < 1) {
      const anim = pill.animate([barPose(0), barPose(1)], { duration: pace, fill: 'both' });
      anim.startTime = now - prog * pace;   // on the story's clock, like a dot's (showFill)
      barRun = { bar, film: videoOf(cur), anim, pace, prog, at: now };
    } else if (pill.style.translate !== barPose(prog).translate) pill.style.translate = barPose(prog).translate;
  }
  function holdBar() {
    if (!barRun) return;
    const { bar, film, anim } = barRun;
    showBar(bar, film && !film.error && film.duration > 0 ? (film.ended ? 1 : film.currentTime / film.duration) :
      anim.effect.getComputedTiming().progress ?? 1);
  }
  // Between the clock's looks the film can stall, be sought or be paused (by the story, or the phone): the bar stops
  // with it, and the clock looks in as it goes on again
  for (const type of ['waiting', 'seeking', 'pause']) {
    frame.addEventListener(type, event => { if (event.target === barRun?.film) holdBar(); }, true);
  }
  for (const type of ['playing', 'seeked']) {
    frame.addEventListener(type, event => { if (videoProgress && event.target === videoOf(cur)) requestTick(); }, true);
  }
  function keepCurrentSegmentVisible() {
    const dot = segs[cur];
    if (dot.hidden || nav.scrollHeight <= nav.clientHeight) return;
    if (dot.offsetTop < nav.scrollTop) nav.scrollTop = dot.offsetTop;
    else if (dot.offsetTop + dot.offsetHeight > nav.scrollTop + nav.clientHeight) {
      nav.scrollTop = dot.offsetTop + dot.offsetHeight - nav.clientHeight;
    }
  }
  if (theme) new ResizeObserver(() => {
    if (shortViewport.matches) keepCurrentSegmentVisible();
  }).observe(nav);

  // A chapter's film is the video the story plays, pauses, mutes and paces the chapter by. A video the viewer plays
  // themselves under its own controls ([data-own-playback]: the donor locker's messages and game film) is not one:
  // taken for the film, the first message played unseen and heard at the locker's entry, and its end moved the
  // held locker on.
  const videoOf = i => slides[i].querySelector('video:not(.hit-clip,[data-entry-clip],[data-own-playback])');
  const handoffVideoOf = i => frame.classList.contains('moment-handoff') && slides[i].querySelector('.moment-cut video');
  // A filmed cut opens its chapter once a story: going on to that chapter again, it's just the chapter. Starting
  // over from the cover plays them all again (startStory).
  const playedCuts = new Set();
  let handoffTime = 0, handoffWait = 0, openingTime = 0, openingWait = 0;
  let handoffFallback = null, openingFallback = null;
  let openingCutVideo = null, openingCutFrames = null;
  const openingCutDownloads = new Map();
  let openingCutMode = '', openingCutLead = 0, openingCutStillTime = 0, openingCutFrameRequest = null;
  let openingCutTime = 0, openingCutWait = 0;
  let openingCards = [];
  const openingLeadDuration = 3400;
  const bottomToolbar = frame.querySelector('.bottom');
  const shareButton = document.getElementById('share');
  const pauseBtn = document.getElementById('pause');
  const scenePlayback = frame.querySelector('button.pause-glyph');
  const packSlide = frame.querySelector('.s-pack');
  const loadoutContent = frame.querySelector('.s-loadout .loadout-content');
  function syncPlaybackControls() {
    if (!theme) return;
    const reveal = frame.classList.contains('show-pause-controls');
    const cover = frame.classList.contains('is-picking');
    const showClose = reveal || slides[cur].matches('.s-next') || (!shared && slides[cur].matches('.opening-chapter,.kickoff'));
    closeButton.disabled = cover || !showClose;
    const soundOnly = !reveal && (slides[cur].matches('.opening-chapter') || frame.classList.contains('awaiting-swipe'));
    // Keep controls in their slots so a fade can reverse mid-swipe. Wait for the
    // pack's outgoing slide to clear before revealing the toolbar behind it.
    const chapterHidesToolbar = frame.dataset.memberCard === 'open' || frame.classList.contains('is-locker-intro') || slides[cur] === packSlide ||
      departures.has(packSlide) || Boolean(loadoutContent?.matches('.s-loadout.active .is-result-ready'));
    bottomToolbar.toggleAttribute('inert', cover || (!reveal && chapterHidesToolbar));
    const canShareChapter = !slides[cur].classList.contains('opening-chapter') && theme.isShareableChapter?.(keyOf(slides[cur])) !== false;
    shareButton.hidden = !canShareChapter;
    shareButton.toggleAttribute('inert', cover || !canShareChapter ||
      (!reveal && (soundOnly || slides[cur].matches('.s-photos,.s-jersey,.s-fan'))));
    pauseBtn.toggleAttribute('inert', soundOnly);
    if (scenePlayback) {
      scenePlayback.toggleAttribute('inert', closed || cover || (!paused && !bottomToolbar.inert && !soundOnly));
      const label = paused ? 'Resume recap' : 'Pause recap';
      if (scenePlayback.getAttribute('aria-label') !== label) scenePlayback.setAttribute('aria-label', label);
    }
    updateNextChapter();
  }
  if (theme) new MutationObserver(syncPlaybackControls).observe(frame, {
    attributes:true, attributeFilter:['class','data-member-card','data-heroes-hold'],
  });
  packSlide?.addEventListener('slidehidden', syncPlaybackControls);
  if (loadoutContent) {
    new MutationObserver(syncPlaybackControls).observe(loadoutContent, {attributes:true, attributeFilter:['class']});
  }
  const introSkip = frame.querySelector('#intro-skip');
  const introWatchKey = theme && `wrapped:intro-watched:${theme.filename}`;
  let introWatched = false;
  if (introSkip) {
    try { introWatched = sessionStorage.getItem(introWatchKey) === '1'; } catch {}
    introSkip.addEventListener('click', () => {
      if (closed || introSkip.hidden) return;
      go(cur + 1);
      closeButton.focus({ preventScroll:true });
    });
  }
  let openingCardIndex = 0, openingCardRemaining = 0, openingCardDuration = 0, openingLeadRemaining = 0;
  let openingCardOverlap = 0;
  let openingResumeWait = 0;
  let openingSplit = null;
  function openingHoldsFilm() {
    return openingLeadRemaining > 0 || (openingCardRemaining > openingCardOverlap && !openingResumeWait);
  }
  // Keep the stadium visible until the titles cover it. Then use the same
  // surface to hold a decoded player frame for the cut back to the film.
  function guardOpeningCut(video, cue) {
    const cover = document.createElement('canvas');
    cover.className = 'opening-stadium-frame';
    cover.setAttribute('aria-hidden', 'true');
    const context = cover.getContext('2d', {alpha:false});
    video.after(cover);
    let request = 0, painted = -1;
    const shot = {cover, cue, cued:false, playerPainted:false, released:false, unavailable:false,
      frameTime:-1, resumeImage:null, resumeTime:cue, sample, prepareResume, advanceResume, stop};
    const firstFrame = Math.floor(cue * 24);
    function prepareResume() {
      if (!video.dataset.resumeSheet || !context) return;
      const image = new Image();
      image.src = video.dataset.resumeSheet;
      image.decode().then(() => {
        const tiles = Math.floor(image.naturalWidth / 320) * Math.floor(image.naturalHeight / 568);
        if (openingSplit !== shot || openingFallback || tiles < Number(video.dataset.frameCount) - firstFrame) return;
        shot.resumeImage = image;
        if (!shot.playerPainted) advanceResume(0);
      }).catch(() => {});
    }
    function advanceResume(dt) {
      if (!cover.isConnected || !shot.resumeImage || !context) return;
      shot.resumeTime += dt / 1000;
      const index = Math.min(Number(video.dataset.frameCount) - 1, Math.floor(shot.resumeTime * 24));
      const time = index / 24;
      if (time <= painted) return;
      // Give a moving decoder one frame to catch the cover and take over at full resolution.
      if (!video.paused && shot.frameTime > cue && shot.resumeTime - shot.frameTime < 2 / 24) return;
      const tile = index - firstFrame, columns = Math.floor(shot.resumeImage.naturalWidth / 320);
      if (painted < 0) { cover.width = 320; cover.height = 568; }
      context.drawImage(shot.resumeImage, (tile % columns) * 320, Math.floor(tile / columns) * 568,
        320, 568, 0, 0, cover.width, cover.height);
      painted = time;
      shot.playerPainted = true;
      if (shot.released) sound.syncOpeningMusic(video, time);
    }
    function sample(time) {
      if (video.seeking || video.readyState < 2) return;
      shot.frameTime = time;
      if (!shot.released && (time >= cue || video.currentTime >= cue)) {
        if (!video.paused) video.pause();
        if (!shot.cued || time < cue) return;
      }
      if (!context || !cover.isConnected || !video.videoWidth) return;
      if (shot.released && shot.playerPainted) {
        if (!video.paused && time > cue && time + .001 >= painted) cover.remove();
        return;
      }
      if (time === painted) return;
      // Bound the extra picture held alongside the phone's video decoder.
      const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (cover.width !== width || cover.height !== height) {
        cover.width = width;
        cover.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      painted = time;
      shot.playerPainted = time >= cue;
    }
    function seeked() {
      if (shot.cued && !shot.released) sample(video.currentTime);
    }
    function presented(_, metadata) {
      sample(metadata.mediaTime);
      request = video.requestVideoFrameCallback(presented);
    }
    function stop() {
      video.removeEventListener('seeked', seeked);
      if (request) video.cancelVideoFrameCallback(request);
      request = 0;
    }
    video.addEventListener('seeked', seeked);
    if (video.requestVideoFrameCallback) request = video.requestVideoFrameCallback(presented);
    return shot;
  }
  function openingShotReady(video) {
    if (openingSplit.playerPainted) return true;
    if (openingFallback) return openingFallback.frames?.lastFrame >= Math.floor(openingSplit.cue * 24);
    return !video.paused && !video.seeking && openingSplit.frameTime > openingSplit.cue + .01;
  }
  // What the cards' holder is showing is marked on the holder (football.css). Its styles used to ask whether it
  // :has() a showing card, and each card coming or going then had the browser look again at most of the page.
  function markOpeningCards(cards, card) {
    const meter = card?.dataset.meterLevel;
    cards.classList.toggle('has-card', !!card);
    cards.classList.toggle('has-greeting', !!card?.classList.contains('opening-card-greeting'));
    // The meters stay up across metered headlines that follow one another, and fade with the last of them
    cards.classList.toggle('meters-leave', !!meter && !card.nextElementSibling.dataset.meterLevel);
    if (meter) cards.dataset.meterLevel = meter;
    else delete cards.dataset.meterLevel;
  }
  // Warm only the short cuts used between opening titles, and keep them encoded until they are shown.
  function prepareOpeningCuts() {
    if (reduceMotion || shared) return;
    for (const video of frame.querySelectorAll('.opening-athlete-cut video[data-src]')) {
      const still = video.parentElement.querySelector('.opening-cut-still');
      if (still && !still.hasAttribute('src')) still.src = still.dataset.src;
      if (openingCutDownloads.has(video) || video.hasAttribute('src')) continue;
      const controller = new AbortController();
      const download = { controller, pending:true, blob:null };
      openingCutDownloads.set(video, download);
      fetch(video.dataset.src, { signal:controller.signal, priority:'low' }).then(response => {
        if (response.ok) return response.blob();
      }).then(blob => { download.blob = blob; }, () => {}).finally(() => {
        download.pending = false;
        if (openingCutDownloads.get(video) === download && openingCutVideo === video && !closed && !paused && !document.hidden) {
          playOpeningCut();
        }
      });
    }
  }
  function releaseOpeningCutDownload(video) {
    const download = openingCutDownloads.get(video);
    openingCutDownloads.delete(video);
    download?.controller.abort();
  }
  function releaseOpeningCutDownloads() {
    for (const video of openingCutDownloads.keys()) releaseOpeningCutDownload(video);
  }
  function prepareOpeningCover() {
    if (frame.classList.contains('is-picking')) prepareOpeningCuts();
  }
  if (theme) addEventListener('wrappedopeningloaded', prepareOpeningCover);

  function showOpeningCard(video) {
    const card = openingCards[openingCardIndex++];
    card.classList.remove('awaiting-player-frame');
    card.classList.add('is-showing');
    const cards = card.parentElement;
    markOpeningCards(cards, card);
    openingCardDuration = Number(card.dataset.duration) || (card.dataset.meterLevel ? 1250 : 1850);
    openingCutVideo = card.querySelector('video[data-entry-clip]');
    if (openingCutVideo) {
      // Reused chapter cuts keep their fifteen-frame beat. Dedicated opening cuts can show the whole clip.
      const excerptMs = Number(card.dataset.duration) || 625;
      openingCardDuration = Math.min(excerptMs, openingCutVideo.duration * 1000 || excerptMs);
      openingCutMode = 'waiting';
      card.dataset.cutMedia = openingCutMode;
      openingCutLead = openingCutStillTime = openingCutTime = openingCutWait = 0;
    }
    // The film starts under the greeting once its words have landed (about 0.9s into its 3.2s), and the black behind
    // them fades to show it (greeting-reveal-film, football.css), so the words stay up over its first two seconds.
    openingCardOverlap = card.classList.contains('opening-card-greeting') ? Math.min(2000, openingCardDuration - 1200) : 0;
    // A card's time is set on what runs to it: the card, the meters beside a metered one, and the black behind the
    // greeting. Set on the holder for every card, it restyled all the cards each time one came up.
    const timed = [card];
    if (card.dataset.meterLevel) timed.push(cards.querySelector('.opening-meters'));
    if (openingCardOverlap) {
      timed.push(cards);
      cards.style.setProperty('--greeting-overlap', openingCardOverlap + 'ms');
    }
    timed.forEach(element => element.style.setProperty('--card-duration', openingCardDuration + 'ms'));
    openingCardRemaining = openingCardDuration;
    if (!openingFallback) video?.pause();
    if (card.dataset.rollSound) sound.effect(card.dataset.rollSound, card);
    if (openingCutVideo) playOpeningCut();
  }
  function stopOpeningCut(keepPicture = false) {
    const video = openingCutVideo;
    if (!video) return;
    video.pause();
    if (openingCutFrameRequest !== null) video.cancelVideoFrameCallback(openingCutFrameRequest);
    openingCutFrameRequest = null;
    releaseOpeningCutDownload(video);
    if (!keepPicture) {
      const card = video.parentElement;
      card.classList.remove('cut-using-frames');
      delete card.dataset.cutMedia;
      const src = video.getAttribute('src');
      if (src) {
        video.removeAttribute('src');
        video.load();
        if (src.startsWith('blob:')) URL.revokeObjectURL(src);
      }
      const canvas = card.querySelector('canvas');
      if (canvas) canvas.width = canvas.height = 0;
    }
    openingCutVideo = null;
    openingCutFrames = null;
    openingCutMode = '';
  }
  function useOpeningCutFrames(video) {
    if (video !== openingCutVideo || openingCutFrames || openingCutMode === 'still') return;
    openingCutFrames = loadCutFrames(video, false);
  }
  function playOpeningCut() {
    const video = openingCutVideo;
    if (!video || openingCutMode === 'frames' || openingCutMode === 'still') return;
    const download = openingCutDownloads.get(video);
    if (download?.pending) return;
    if (!video.hasAttribute('src')) {
      if (download?.blob) video.src = URL.createObjectURL(download.blob);
      else attachVideoSource(video);
      releaseOpeningCutDownload(video);
      video.currentTime = 0;
      if (video.requestVideoFrameCallback) {
        openingCutFrameRequest = video.requestVideoFrameCallback(() => {
          openingCutFrameRequest = null;
          if (openingCutVideo === video && openingCutMode === 'waiting') markOpeningCutFrame(video);
        });
      }
    }
    video.play().catch(error => { if (error.name !== 'AbortError') useOpeningCutFrames(video); });
  }
  function markOpeningCutFrame(video) {
    openingCutMode = 'video';
    video.parentElement.dataset.cutMedia = openingCutMode;
    openingCutTime = video.currentTime;
    openingCutWait = 0;
  }
  // The cut has its full beat once it has a picture. If neither motion source is ready promptly,
  // use the opening still rather than blocking the sequence for another download.
  function advanceOpeningCut(dt) {
    const video = openingCutVideo;
    if (openingCutMode === 'still') return true;
    const position = video.currentTime;
    const card = video.parentElement;
    const still = openingCutMode === 'waiting' && card.querySelector('.opening-cut-still');
    if (openingCutMode === 'waiting') {
      openingCutLead += dt;
      if (still?.naturalWidth) openingCutStillTime += dt;
      if (!video.requestVideoFrameCallback && position > 0 && video.readyState >= 2) markOpeningCutFrame(video);
    } else if (openingCutMode === 'video') {
      openingCutWait = position !== openingCutTime ? 0 : openingCutWait + dt;
      openingCutTime = position;
    }
    if (video.error || (openingCutMode === 'waiting' && openingCutLead >= 250) ||
        (!video.ended && openingCutWait >= 250)) useOpeningCutFrames(video);
    const fallback = openingCutFrames;
    if (fallback && (openingCutMode !== 'video' || video.error || openingCutWait >= 250)) {
      drawCutFrame(fallback, openingCardDuration - openingCardRemaining);
      if (fallback.lastFrame >= 0 && openingCutMode !== 'frames') {
        openingCutMode = 'frames';
        card.dataset.cutMedia = openingCutMode;
        video.pause();
        releaseOpeningCutDownload(video);
      }
    }
    if (openingCutMode === 'waiting' && openingCutLead >= 500) {
      openingCutMode = 'still';
      card.dataset.cutMedia = openingCutMode;
      video.pause();
      releaseOpeningCutDownload(video);
      // If the still was already visible while we waited, count that time toward its beat.
      openingCardRemaining = still?.naturalWidth ? Math.max(1, openingCardRemaining - openingCutStillTime + dt) : 1;
    }
    return openingCutMode !== 'waiting';
  }
  function paintHandoff(slide, progress) {
    // For most of the cut none of these changes: only a new value is written. The two showings inherit through the
    // whole chapter and change once each. The two fades change on every frame of the cross, so each is written on
    // its own layer, where it restyles only that layer (football.css).
    const set = (name, value, element = slide) => {
      if (element && element.style.getPropertyValue(name) !== String(value)) element.style.setProperty(name, value);
    };
    // Solid from its first frame, as it rises in on its screen (transitions.css), and fading out over its last quarter
    const content = slide.querySelector(':scope > .moment-content');
    set('--cut-clip-opacity', Math.max(0, Math.min(1, (1 - progress) / .24)), slide.querySelector(':scope > .moment-cut'));
    set('--cut-content-opacity', Math.max(0, Math.min(1, (progress - .73) / .27)), content);
    set('--cut-content-visibility', progress > .73 ? 'visible' : 'hidden');
    set('--cut-clip-visibility', progress < 1 ? 'visible' : 'hidden');
    // Reveal the chapter dots alongside the incoming scene.
    if (progress > .73 && frame.classList.contains('is-cut-playing')) {
      frame.classList.remove('is-cut-playing');
      if (slide.classList.contains('is-chapter-cut-pending')) {
        slide.classList.remove('is-chapter-cut-pending');
        content.inert = false;
        startChapterVideo(videoOf(cur));
        frame.dispatchEvent(new CustomEvent('slideenter', { detail: slide }));
      }
    }
  }
  function loadCutFrames(video, pause = true) {
    const canvas = video.parentElement.querySelector('canvas');
    if (canvas && !canvas.width && canvas.dataset.tileWidth) {
      canvas.width = Number(canvas.dataset.tileWidth);
      canvas.height = Number(canvas.dataset.tileHeight);
    }
    if (canvas) {
      canvas.dataset.tileWidth = canvas.width;
      canvas.dataset.tileHeight = canvas.height;
    }
    const context = canvas?.getContext('2d');
    if (!context) return null;
    const image = new Image();
    image.src = canvas.dataset.source;
    if (pause) video.pause();
    return { canvas, context, image, time:video.currentTime * 1000, lastFrame:-1 };
  }
  function drawCutFrame(fallback, elapsedMs) {
    const { canvas, context, image } = fallback;
    if (!image.complete || !image.naturalWidth) return;
    // The sheets use 24 fps. The athlete excerpts contain 31 frames.
    const index = Math.min((fallback.frameCount ?? 31) - 1, Math.floor(elapsedMs * .024));
    if (index === fallback.lastFrame) return;
    const columns = Math.floor(image.naturalWidth / canvas.width);
    if (!columns) return;
    const tile = index - (fallback.firstFrame ?? 0);
    context.drawImage(image, tile % columns * canvas.width, Math.floor(tile / columns) * canvas.height,
      canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    fallback.lastFrame = index;
    canvas.parentElement.classList.add('cut-using-frames');
  }
  function useHandoffFrames(video) {
    if (handoffVideoOf(cur) !== video || handoffFallback) return;
    handoffFallback = loadCutFrames(video);
    if (!handoffFallback) paintHandoff(slides[cur], 1);
    handoffWait = 0;
  }
  function attachVideoSource(video) {
    if (!video.hasAttribute('src') && video.dataset.src) {
      video.src = video.dataset.src;
      const time = Number(video.dataset.parkedTime);
      if (time > 0) video.currentTime = time;
    }
  }
  function playHandoff(video) {
    attachVideoSource(video);
    video.play().catch(error => { if (error.name !== 'AbortError') useHandoffFrames(video); });
  }
  function playChapterVideo(video) {
    if (!video || openingFallback || openingSplit?.unavailable || videoIntro > 0 || openingHoldsFilm() ||
        waitingForVideoAccept() || (video.ended && video.dataset.videoEndHold) || slides[cur].classList.contains('is-chapter-cut-pending')) return;
    if (openingSplit && !openingSplit.released && video.currentTime >= openingSplit.cue) return;
    attachVideoSource(video);
    video.play().catch(error => {
      if (error.name === 'AbortError' || paused || closed || document.hidden || openingHoldsFilm() || videoOf(cur) !== video) return;
      if (video.muted) useOpeningImage(video);
      else {
        video.muted = true;
        video.play().catch(retry => {
          if (retry.name !== 'AbortError' && !paused && !closed && !document.hidden && !openingHoldsFilm()) useOpeningImage(video);
        });
      }
    });
  }
  function waitingForVideoAccept() {
    return videoAccept && !slides[cur].classList.contains('has-video-started');
  }
  function startChapterVideo(video) {
    if (!video || videoIntro > 0) {
      sound.showing(null, slides[cur].classList.contains('supporter-note') ? .45 : 1);
      return;
    }
    if (waitingForVideoAccept()) {
      slides[cur].classList.add('is-call-ready');
      sound.showing(null, .65);
      return;
    }
    if (video.dataset.videoIntro) slides[cur].classList.add('has-video-started');
    if (!paused) playChapterVideo(video);
    sound.showing(video.hasAttribute('data-silent') ? null : video);
  }
  function useOpeningImage(video, useSheet = true, startAt = video.currentTime) {
    if (videoOf(cur) !== video || openingFallback || openingSplit?.unavailable ||
        (!openingSplit && !video.dataset.motionImage && !video.dataset.frameSheet)) return;
    if (openingSplit?.released) startAt = Math.max(startAt, openingSplit.resumeTime);
    const resumeImage = useSheet && openingSplit?.released && startAt >= openingSplit.cue && openingSplit.resumeImage;
    const image = resumeImage || new Image();
    let surface = image, frames = null;
    if (useSheet && video.dataset.frameSheet) {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 568;
      const context = canvas.getContext('2d');
      if (context) {
        surface = canvas;
        frames = { canvas, context, image, frameCount:Number(video.dataset.frameCount), lastFrame:-1,
          firstFrame:resumeImage ? Math.floor(openingSplit.cue * 24) : 0 };
      }
    }
    if (openingSplit) {
      openingSplit.stop();
      if (!frames) {
        // An animated image cannot seek to the player or pause for the titles.
        openingSplit.unavailable = true;
        video.pause();
        sound.showing(null);
        return;
      }
    }
    image.alt = '';
    surface.className = 'opening-motion';
    surface.hidden = true;
    surface.setAttribute('aria-hidden', 'true');
    const source = frames ? video.dataset.frameSheet : video.dataset.motionImage;
    if (!resumeImage) image.src = source;
    openingFallback = { image, surface, frames, time:frames ? startAt * 1000 : 0,
      duration:(Number(video.dataset.frameCount) / 24 || 4.1) * 1000, wait:0 };
    (openingSplit?.cover.isConnected ? openingSplit.cover : video).after(surface);
    video.pause();
    sound.showing(frames ? video : null);
  }
  // Decode a slide's images ahead of time, so a big one (like the MVP card) doesn't decode in the middle
  // of its slide's entrance animation, and start loading its embeds (an Instagram post takes a moment)
  const warm = s => {
    if (!s) return;
    s.querySelectorAll('img').forEach(img => {
      if (img.decode && !(img.loading === 'lazy' && img.closest('[hidden]'))) img.decode().catch(() => {});
    });
    s.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
  };

  function atSchoolHandoff() {
    return !shared && schoolInfo && cur === slides.length - 1 && slides[cur].matches('.s-next,.s-merch');
  }

  function updateNextChapter() {
    if (!nextChapter) return;
    const jerseyEditor = slides[cur].matches('.s-jersey:not([data-hold])');
    const handoff = atSchoolHandoff();
    nextChapter.toggleAttribute('inert', slides[cur].matches('.opening-chapter') ||
      frame.matches('[data-heroes-hold],.is-locker-sheet') ||
      (cur === slides.length - 1 && !handoff) || (shared && !jerseyEditor));
    const label = handoff ? schoolInfo.getAttribute('aria-label') : jerseyEditor ? 'Preview jersey story' : 'Next chapter';
    if (nextChapter.getAttribute('aria-label') !== label) nextChapter.setAttribute('aria-label', label);
  }

  // The nudge only starts over if the browser works out the arrow's style without it in between, which makes it work
  // out everything else that has changed too. go() changes most of the page, so it drops the nudge before it starts
  // (dropChapterCue) and cues the next one once it's done, with nothing to wait for.
  function dropChapterCue() {
    if (!nextChapter?.classList.contains('is-nudging')) return;
    nextChapter.classList.remove('is-nudging');
    void nextChapter.offsetWidth;
  }
  function cueNextChapter(delay) {
    if (!nextChapter) return;
    dropChapterCue();
    if (nextChapter.inert || delay == null) return;
    nextChapter.style.setProperty('--chapter-cue-delay', `${delay}s`);
    nextChapter.classList.add('is-nudging');
  }

  // The viewer asked for something the story doesn't do here: a tap on a slide that waits for a swipe, a move back
  // from the first slide, a sideways swipe or scroll. The slide can point the way on.
  const promptSlide = kind => slides[cur]?.dispatchEvent(new CustomEvent('storyprompt', { bubbles: true, detail: kind }));
  // Stop playback on slideleave. Reset visible chapter content only once its travel has
  // finished, or immediately before a quick return starts the next visit.
  const departures = new Set();
  // Departures to look into once the frame is drawn, each noting whether the slide is already known to be hidden
  const departureChecks = new Map();
  function finishDeparture(slide) {
    departureChecks.delete(slide);
    if (departures.delete(slide)) slide.dispatchEvent(new CustomEvent('slidehidden', { bubbles:true, detail:slide }));
  }
  // A slide's travel ends with its own visibility transition, to hidden (styles.css, transitions.css): that ending is
  // the answer. Its other transitions and animations ending or cut short may have hidden it too (a fade of its own), and
  // a cut with no travel (reduced motion, the jump back to the start) hides it at once, with no transition to end: for
  // those its style is read. Both wait until the change has been drawn, when the page's style is worked out already.
  // Read as each event came or inside go(), or with the chapters' clean-up (slidehidden) reading it there, the browser
  // worked out the page early, and again for the frame.
  function checkDepartureSoon(slide, hidden = false) {
    if (!departures.has(slide)) return;
    const pending = departureChecks.get(slide);
    if (pending) {
      pending.hidden ||= hidden;
      return;
    }
    const check = { hidden };
    departureChecks.set(slide, check);
    requestAnimationFrame(() => setTimeout(() => {
      if (departureChecks.get(slide) !== check) return;
      departureChecks.delete(slide);
      if (check.hidden || getComputedStyle(slide).visibility === 'hidden') finishDeparture(slide);
    }));
  }
  frame.addEventListener('transitionend', event => checkDepartureSoon(event.target, event.propertyName === 'visibility'));
  for (const type of ['transitioncancel', 'animationend', 'animationcancel']) {
    frame.addEventListener(type, event => checkDepartureSoon(event.target));
  }
  function navigate(i, chapterGesture = false, direct = false) {
    if (document.documentElement.classList.contains('page-exiting')) return;
    if (!closed && i === slides.length && atSchoolHandoff()) {
      schoolInfo.click();
      return;
    }
    if (slides[cur].matches('.opening-chapter')) return;
    if (slides[i]?.matches('.opening-chapter')) {
      promptSlide('back');
      return;
    }
    go(i, false, chapterGesture, direct);
  }
  // "Sound on" scrawls in and out over the opening's lead (football.css), on the lead's clock. The label and the
  // sound button are paused animations, moved along here to keep them on that clock through pauses and slow frames.
  // Moving them restyles those few letters; a clock written on the toolbar for them to read restyled the whole
  // toolbar every frame of the lead.
  let openingLeadAnims = [];
  function paintOpeningLead() {
    if (!openingLeadAnims.length) {
      openingLeadAnims = bottomToolbar.getAnimations({ subtree:true }).filter(animation =>
        animation.animationName === 'sound-button-in' || animation.animationName === 'sound-char-scrawl');
    }
    const at = openingLeadDuration - openingLeadRemaining;
    openingLeadAnims.forEach(animation => { animation.currentTime = at; });
  }
  // Skipping or leaving the opening while the label is up, it scrawls back out from wherever it has got to, a letter
  // at a time, rather than dropping out with the lead.
  function readSoundLabel() {
    const letters = [...bottomToolbar.querySelectorAll('.sound-char')];
    const poses = letters.map(letter => {
      const { opacity, transform, color, textShadow, visibility } = getComputedStyle(letter);
      return { opacity, transform, color, textShadow, visibility };
    });
    const shown = poses.map(pose => pose.visibility === 'visible' && Number(pose.opacity) > .01);
    return shown.includes(true) ? { letters, poses, shown } : null;
  }
  function scrawlOutSoundLabel({ letters, poses, shown }) {
    const accent = getComputedStyle(letters[0]).getPropertyValue('--team-accent').trim() || poses[0].color;
    letters.forEach((letter, k) => {
      if (!shown[k]) return;
      letter.animate([
        { ...poses[k], visibility:'visible' },
        { opacity:0, transform:'translateY(-6px)', color:accent, textShadow:'none', visibility:'hidden' },
      ], { duration:220, delay:k * 30, easing:'ease-in', fill:'backwards' });
    });
  }
  function go(i, fromCover = false, chapterGesture = false, direct = false) {
    const opensJerseyPreview = i > cur && slides[cur].matches('.s-jersey:not(.is-jersey-preview)');
    if (!closed && !fromCover && (!chapterGesture || shared || opensJerseyPreview) && Math.abs(i - cur) === 1 && !slides[cur].dispatchEvent(new CustomEvent('storymove', {
      cancelable: true, detail: Math.sign(i - cur),
    }))) return;
    if (shared && i !== sharedIndex) return;   // a shared link shows its one slide
    if (introRunning) {
      if (awaitingScroll && i === cur + 1) finishIntro(i);
      return;
    }
    if (i < 0) { promptSlide('back'); return; }
    if (i >= slides.length) return;
    dropChapterCue();
    const leaving = slides[cur];
    if (leaving !== slides[i] && leaving.matches('.intro-film')) releaseOpeningCutDownloads();
    const soundLabel = theme && !reduceMotion && i !== cur && openingLeadRemaining > 0 ? readSoundLabel() : null;
    finishDeparture(slides[i]);
    if (theme && leaving.classList.contains('active')) departures.add(leaving);
    const sameSlide = leaving === slides[i];
    const moveFocus = theme && (leaving.contains(document.activeElement) ||
      (fromCover && document.activeElement?.closest('.picker')));
    frame.dispatchEvent(new CustomEvent('slideleave', { detail: slides[cur] }));   // slides.js notes where it got to
    if (!fromCover && i === cur + 1 && openingCardIndex && openingCardIndex === openingCards.length && !openingCardRemaining) {
      theme?.prepareOpeningHandoff?.(openingCards[openingCardIndex - 1], slides[i]);
    }
    watch(null);
    videoOf(cur)?.pause();
    const outgoingCut = handoffVideoOf(cur);
    if (outgoingCut) outgoingCut.pause();
    // Keep the actual film frame, fallback canvas or headline throughout the outgoing travel.
    const keepPicture = departures.has(leaving);
    if (theme && i !== cur) leaving.classList.toggle('was-watching', leaving.classList.contains('has-video-started'));
    if (!videoAccept) leaving.classList.remove('has-video-started');
    const surface = openingFallback?.surface;
    const stadiumFrame = openingSplit?.cover;
    openingSplit?.stop();
    openingSplit = null;
    const clearPicture = () => {
      leaving.classList.remove('is-call-ready', 'cut-using-frames');
      if (leaving.classList.contains('is-chapter-cut-pending')) {
        leaving.classList.remove('is-chapter-cut-pending');
        leaving.querySelector(':scope > .moment-content').inert = false;
      }
      leaving.querySelectorAll('.cut-using-frames').forEach(cut => cut.classList.remove('cut-using-frames'));
      leaving.querySelectorAll('.opening-athlete-cut[data-cut-media]').forEach(cut => delete cut.dataset.cutMedia);
      if (theme && leaving !== slides[i]) {
        for (const video of leaving.querySelectorAll('video[data-src][src]')) {
          if (video.matches('.coach-video') && leaving.classList.contains('has-video-started')) {
            video.dataset.parkedTime = video.currentTime;
          }
          const src = video.getAttribute('src');
          video.removeAttribute('src');
          video.load();
          if (src.startsWith('blob:') && src !== video.dataset.src) URL.revokeObjectURL(src);
        }
        for (const canvas of leaving.querySelectorAll('.opening-athlete-cut canvas,.moment-cut canvas')) {
          canvas.width = canvas.height = 0;
        }
      }
      surface?.remove();
      stadiumFrame?.remove();
      if (stadiumFrame) stadiumFrame.width = stadiumFrame.height = 0;
      leaving.querySelectorAll('.opening-card.is-showing').forEach(card => card.classList.remove('is-showing'));
      const cards = leaving.querySelector('.opening-cards');
      cards?.classList.remove('is-leading');
      if (cards) markOpeningCards(cards, null);
    };
    handoffFallback = null;
    stopOpeningCut(keepPicture);
    openingFallback = null;
    openingTime = openingWait = 0;
    if (keepPicture) {
      leaving.addEventListener('slidehidden', clearPicture, { once:true });
    } else clearPicture();
    if (leaving === slides[i]) finishDeparture(leaving);
    openingCards = reduceMotion ? [] : slides[i].querySelectorAll('.opening-card');
    openingCardIndex = 0;
    openingCardRemaining = 0;
    openingLeadRemaining = 0;
    if (theme) frame.classList.toggle('is-opening-lead', false);   // "Sound on" goes with the lead (football.css)
    openingLeadAnims = [];
    openingResumeWait = 0;
    const chapterCut = slides[i].classList.contains('has-chapter-cut');
    if (theme) {
      frame.classList.toggle('story-back', i < cur);   // which way the story is travelling
      frame.classList.toggle('film-handoff', slides[cur].classList.contains('intro-film') && slides[i].classList.contains('kickoff'));
      frame.classList.toggle('field-handoff', i !== cur && slides[cur].hasAttribute('data-shared-field') && slides[i].hasAttribute('data-shared-field'));
      frame.classList.toggle('attendance-handoff', !reduceMotion && !fromCover &&
        leaving.classList.contains('kickoff') && slides[i].classList.contains('s-games'));
      frame.classList.toggle('coach-finale-handoff', !reduceMotion && !fromCover && i === cur + 1 &&
        leaving.classList.contains('s-coach') && slides[i].classList.contains('s-next'));
      frame.classList.toggle('merch-handoff', (leaving.matches('.s-next.has-custom-finale') && slides[i].matches('.s-merch')) ||
        (leaving.matches('.s-merch') && slides[i].matches('.s-next.has-custom-finale')));
      const entry = slides[i].querySelector(':scope > .moment-cut video');
      const takesCut = chapterCut ? !fromCover && !direct && i === cur + 1 && entry?.dataset.entryClip === keyOf(leaving) &&
        !frame.matches('.film-handoff,.field-handoff,.attendance-handoff,.coach-finale-handoff,.merch-handoff') : !direct && (i > cur || fromCover);
      frame.classList.toggle('moment-handoff', !shared && !reduceMotion && takesCut && !playedCuts.has(slides[i]) && !!entry);
    }
    const hasCut = !!handoffVideoOf(i);
    const pendingChapter = hasCut && chapterCut;
    if (hasCut) playedCuts.add(slides[i]);
    if (theme) slides[i].classList.toggle('has-current-cut', hasCut);
    frame.classList.toggle('is-cut-playing', hasCut);
    if (pendingChapter) {
      slides[i].classList.add('is-chapter-cut-pending');
      slides[i].querySelector(':scope > .moment-content').inert = true;
    }
    if (hasCut) {
      handoffTime = handoffWait = 0;
      paintHandoff(slides[i], 0);
    }
    if (leaving !== slides[i]) leftSlide = leaving;
    cur = i; elapsed = 0; last = null;
    if (introSkip) introSkip.hidden = !(introWatched && slides[cur].matches('.intro-film') && (fromCover || leaving !== slides[cur]));
    slides.forEach((s, k) => {
      s.classList.toggle('before', k < cur);
      if (theme) s.classList.toggle('is-exiting', s === leaving && k !== cur && s.classList.contains('active') && !frame.classList.contains('snap'));
      s.classList.remove('active');
      // Only the slide that's up takes touches and focus: one still travelling away would catch the
      // next swipe, and a field left focused in it would swallow the arrow keys
      if (theme) s.inert = k !== cur;
    });
    // Themes style the frame by which slide is up through this attribute, not :has(.slide.active):
    // :has() on the frame makes the browser restyle every element on each slide change.
    // Start, from the opening screen, plays the same slide on: it waited under the screen with nothing of its own
    // under way, and the swap of the screen's classes restarts what keys on them, so the page isn't worked out an
    // extra time for it inside the tap.
    if (!theme || (sameSlide && !fromCover)) {
      frame.removeAttribute('data-active-slide');
      void frame.offsetWidth;               // replay the animations when reopening the same slide
    }
    slides[cur].classList.add('active');
    frame.setAttribute('data-active-slide', slides[cur].className + (slides[cur].hasAttribute('data-shared-field') ? ' shared-field' : ''));
    if (soundLabel) scrawlOutSoundLabel(soundLabel);
    if (moveFocus) {
      slides[cur].tabIndex = -1;
      slides[cur].focus({ preventScroll:true });
    } else if (announcement && (fromCover || !sameSlide)) {
      announcement.textContent = slides[cur].getAttribute('aria-label') || '';
    }
    if (!theme || !closed) warm(slides[cur]);
    if (!theme) warm(slides[cur + 1]);
    // An untimed chapter opens with a full marker. A timed chapter starts its fill at zero on every visit.
    holdFill();
    segs.forEach((seg, k) => {
      seg.classList.toggle('done', k < cur);
      seg.classList.toggle('current', k === cur);
      if (theme && k === cur) seg.setAttribute('aria-current', 'step');
      else seg.removeAttribute('aria-current');
      if (k === cur) setFill(k, slides[cur].hasAttribute('data-hold') ? 1 : 0);
      else if (!theme && k > cur) setFill(k, 0, fromCover ? 0 : 350);
    });
    if (theme && shortViewport.matches) keepCurrentSegmentVisible();
    frame.classList.toggle('light', slides[cur].dataset.tone === 'light');
    frame.classList.toggle('hold', slides[cur].hasAttribute('data-hold'));   // stays up, no progress bar
    syncPlaybackControls();
    const cue = slides[cur].dataset.nextCue;
    cueNextChapter(cue ? Number(cue) + (hasCut ? 1.1 : 0) :
      slides[cur].matches('.s-pack.is-revealed, .is-jersey-preview') ? .5 : null);
    tip.slideChanged();
    sky.showing(cur === 0);
    const handoff = handoffVideoOf(cur);
    if (handoff) handoff.currentTime = 0;
    const v = videoOf(cur);
    if (leaving.matches('.supporter-note') && slides[cur].matches('.intro-film')) sound.cueOpeningMusic(v);
    const returningToVideo = slides[cur].classList.contains('has-video-started');
    videoIntro = reduceMotion || returningToVideo ? 0 : Number(v?.dataset.videoIntro) || 0;
    videoEndElapsed = 0;
    holdBar();
    videoProgress = slides[cur].querySelector('[data-video-progress]');
    videoAccept = slides[cur].querySelector('[data-video-accept]');
    if (videoProgress) showBar(videoProgress, returningToVideo ? v.currentTime / v.duration || 0 : 0);
    // a phone that won't play it with sound still shows it, silently
    if (v) {
      const cut = Array.from(openingCards).find(card => Number(card.dataset.filmCue) > 0);
      if (cut) openingSplit = guardOpeningCut(v, Number(cut.dataset.filmCue));
      if (!returningToVideo) v.currentTime = 0;
      v.muted = muted;
      if (openingCards[0]?.dataset.filmCue === '0') {
        // Unlock audible playback on the opening tap. Pause in the same task, before a frame advances.
        if (fromCover) v.play().catch(() => {});
        openingLeadRemaining = openingLeadDuration;
        bottomToolbar.style.setProperty('--opening-lead-duration', openingLeadDuration + 'ms');
        bottomToolbar.style.setProperty('--opening-lead-offset', '0ms');
        v.pause();
        slides[cur].querySelector('.opening-cards').classList.add('is-leading');
        frame.classList.add('is-opening-lead');
      }
    }
    setPaused(returningToVideo, false);
    if (handoff) playHandoff(handoff);
    if (!pendingChapter) {
      startChapterVideo(v);
      if (!v && openingCards.length) showOpeningCard();
      if (theme) frame.dispatchEvent(new CustomEvent('slideenter', { detail: slides[cur] }));
    }
    checkDepartureSoon(leaving);   // instant cuts, including reduced motion
  }

  const pauseAnims = (anims, p) => anims.forEach(a => {
    if (p && a.playState === 'running') a.pause();
    if (!p && a.playState === 'paused') a.play();
  });

  // Paused, the story's animations hold still (slides.css, styles.css) under a mark on what can be showing: the slide
  // that's up, one still leaving and the finale's backdrop. A rule for everything under a paused frame had the browser
  // restyle every element of every chapter each time the story paused or went on.
  const finaleBg = frame.querySelector('.finale-bg');
  let pausedMarks = [], leftSlide = null;
  function markPaused(p) {
    const marks = p ? [...new Set([slides[cur], leftSlide, ...departures, finaleBg])].filter(Boolean) : [];
    for (const el of pausedMarks) if (!marks.includes(el)) el.removeAttribute('data-paused');
    for (const el of marks) if (!el.hasAttribute('data-paused')) el.setAttribute('data-paused', '');
    pausedMarks = marks;
  }
  const heldChapterMotion = new Set();
  function togglePlayback() {
    if (!closed) setPaused(!paused, true, true);
  }
  function setPaused(p, updateMedia = true, fromViewer = false) {
    if (theme && p && fromViewer) {
      // CSS keyframes use data-paused. Card flips, drag settling and scripted animations
      // need their own clocks held. Chapter travel and the toolbar fade stay independent.
      for (const animation of slides[cur].getAnimations({subtree:true})) {
        if (animation.effect?.target === slides[cur] || 'animationName' in animation || animation.playState !== 'running') continue;
        animation.pause();
        heldChapterMotion.add(animation);
      }
    } else {
      for (const animation of heldChapterMotion) if (animation.playState === 'paused') animation.play();
      heldChapterMotion.clear();
    }
    paused = p;
    frame.classList.toggle('paused', p);
    if (theme) frame.classList.toggle('show-pause-controls', p && fromViewer);
    markPaused(p);
    pauseBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
    frame.querySelectorAll('[data-video-pause]').forEach(button => button.setAttribute('aria-label', p ? 'Play' : 'Pause'));
    if (introRunning) pauseAnims(introAnims, p);
    pauseAnims(idleAnims, p);
    tip.pause(p);
    sound.pause(p || !!watching);
    if (introRunning && hitPlaying) p ? clipEl.pause() : clipEl.play().catch(() => {});
    const v = videoOf(cur);
    if (!p && updateMedia && (shared || videoAccept) && v?.ended && v.dataset.videoEndHold) {
      v.currentTime = 0;
      videoEndElapsed = 0;
    }
    if (updateMedia && v && !openingFallback) p ? v.pause() : playChapterVideo(v);
    if (updateMedia && openingCutVideo) p || document.hidden ? openingCutVideo.pause() : playOpeningCut();
    const handoff = handoffVideoOf(cur);
    if (updateMedia && handoff && !handoff.ended && !handoffFallback) p || document.hidden ? handoff.pause() : playHandoff(handoff);
    if (p) stopTick();
    else requestTick();
  }

  // The story's clock. It runs once a frame only while something on screen is drawn from it frame by frame (a filmed
  // cut, the opening's cards, a film's fallback frames). A chapter that is only counting down asks for it again after
  // `wait` ms instead: a timer wakes the page without making it produce a frame, and every frame a page produces
  // re-evaluates each animation running on it.
  function requestTick(wait = 0) {
    if (tickRaf || paused || closed || document.hidden) return;
    if (wait) {
      tickTimer ||= setTimeout(() => { tickTimer = 0; tick(performance.now(), true); }, wait);
      return;
    }
    clearTimeout(tickTimer);
    tickTimer = 0;
    tickRaf = requestAnimationFrame(tick);
  }
  function stopTick() {
    cancelAnimationFrame(tickRaf);
    clearTimeout(tickTimer);
    tickRaf = tickTimer = 0;
    last = null;
    holdFill();
    holdBar();
  }
  frame.addEventListener('slideholdchange', event => {
    if (event.target !== slides[cur]) return;
    const held = slides[cur].hasAttribute('data-hold');
    frame.classList.toggle('hold', held);
    elapsed = 0;
    last = null;
    setFill(cur, held ? 1 : 0);
    updateNextChapter();
    cueNextChapter(slides[cur].hasAttribute('data-hold') ? 1.3 : .45);
    requestTick();
  });
  frame.addEventListener('packrevealed', event => {
    if (event.detail !== slides[cur]) return;
    elapsed = 0;
    last = null;
    cueNextChapter(.28);
    requestTick();
  });
  frame.addEventListener('chapterreveal', event => {
    if (event.target === slides[cur]) cueNextChapter(event.detail ?? 0);
  });
  frame.addEventListener('click', event => {
    if (!videoAccept || !videoAccept.contains(event.target) || !waitingForVideoAccept()) return;
    const slide = slides[cur];
    if (closed || !slide.classList.contains('is-call-ready')) return;
    const video = videoOf(cur);
    slide.classList.remove('is-call-ready');
    slide.classList.add('has-video-started');
    sound.stopEffects(slide, .32);
    if (document.activeElement === videoAccept) video?.focus({ preventScroll:true });
    if (paused) setPaused(false, false);
    startChapterVideo(video);
    requestTick();
  });

  function tick(t, onTimer = false) {
    tickRaf = 0;
    if (paused || closed || document.hidden) { last = null; return; }
    // Capped: a frame after the page was hidden counts as one frame, and a stall as one late timer
    const dt = last == null ? 0 : Math.max(0, Math.min(t - last, onTimer ? 500 : 100));
    last = t;
    // How long a whole chapter takes while its progress runs on by itself (showFill), and how soon to look again
    let prog = 0, pace = 0, wait = 120;
    const v = videoOf(cur);
    const handoff = handoffVideoOf(cur);
    const pendingChapter = slides[cur].classList.contains('is-chapter-cut-pending');
    if (handoff && slides[cur].style.getPropertyValue('--cut-clip-visibility') !== 'hidden') {
      if (handoffFallback) {
        const fallback = handoffFallback;
        if (fallback.image.complete && fallback.image.naturalWidth) {
          drawCutFrame(fallback, fallback.time);
          fallback.time += dt;
          paintHandoff(slides[cur], Math.min(1, fallback.time / 1300));
        } else if ((fallback.image.complete && !fallback.image.naturalWidth) || (handoffWait += dt) > (pendingChapter ? 1600 : 4000)) {
          paintHandoff(slides[cur], 1);
        }
      } else {
        handoffWait = handoff.currentTime > handoffTime ? 0 : handoffWait + dt;
        handoffTime = handoff.currentTime;
        if (handoff.error || handoffWait > (pendingChapter ? 900 : 6500)) useHandoffFrames(handoff);
        else if (handoff.duration > 0) paintHandoff(slides[cur], handoff.ended ? 1 : Math.min(1, handoff.currentTime / handoff.duration));
      }
    }
    if (pendingChapter) { requestTick(); return; }
    const introducingVideo = videoIntro > 0;
    if (introducingVideo) {
      videoIntro = Math.max(0, videoIntro - dt);
      if (!videoIntro) startChapterVideo(v);
      else wait = Math.min(wait, videoIntro);
    }
    const nextCard = openingCards[openingCardIndex];
    if (openingSplit && !openingFallback && !v.requestVideoFrameCallback) {
      openingSplit.sample(Math.floor(v.currentTime * 24) / 24);
    }
    if (openingSplit?.released && !openingFallback && !openingSplit.unavailable && !openingCardRemaining) {
      openingSplit.advanceResume(dt);
    }
    const filmEnded = openingSplit?.unavailable || (openingFallback ? openingFallback.time >= openingFallback.duration :
      v?.ended || (v?.error && !v.dataset.frameSheet && !v.dataset.motionImage));
    const filmTime = openingFallback ? openingFallback.time / 1000 : v?.currentTime;
    if (openingLeadRemaining > 0) {
      openingLeadRemaining = Math.max(0, openingLeadRemaining - dt);
      paintOpeningLead();
      if (!openingLeadRemaining) {
        showOpeningCard(v);
        slides[cur].querySelector('.opening-cards').classList.remove('is-leading');
        frame.classList.remove('is-opening-lead');
      }
    } else if (openingCardRemaining > 0) {
      const heldFilm = openingHoldsFilm();
      if (!openingCutVideo || advanceOpeningCut(dt)) openingCardRemaining = Math.max(0, openingCardRemaining - dt);
      const finishedCard = openingCards[openingCardIndex - 1];
      const resumesFilm = finishedCard.dataset.resumeSound && openingSplit && !filmEnded;
      if (resumesFilm && finishedCard.dataset.meterLevel && openingCardRemaining <= openingCardDuration * .28) {
        // The words fly out before the card timer ends. Cut as they disappear,
        // or keep them readable if the phone still needs the first player frame.
        if (!openingShotReady(v)) finishedCard.classList.add('awaiting-player-frame');
        else if (openingCardRemaining <= openingCardDuration * .08) openingCardRemaining = 0;
      }
      if (openingCardRemaining && heldFilm && !openingHoldsFilm() && !openingFallback) playChapterVideo(v);
      if (!openingCardRemaining) {
        // Cut on the title clock if the queued frame is ready.
        if (resumesFilm) {
          if (!openingSplit.released) {
            openingSplit.released = true;
            // A fully opaque cover can make the compositor stop presenting the
            // video underneath it, even while the media clock is advancing.
            openingSplit.cover.style.opacity = '.99';
            openingSplit.frameTime = -1;
            openingTime = openingWait = 0;
            if (!openingFallback) playChapterVideo(v);
          }
          if (!openingShotReady(v)) {
            openingResumeWait += dt;
            if (openingResumeWait < 2000) openingCardRemaining = 1;
            else {
              openingSplit.unavailable = true;
              v.pause();
            }
          } else if (!openingFallback && !openingSplit.playerPainted) openingSplit.cover.remove();
        }
        if (!openingCardRemaining) {
          openingResumeWait = 0;
          stopOpeningCut();
          finishedCard.classList.remove('is-showing', 'awaiting-player-frame');
          if (nextCard?.dataset.filmCue === 'next' || (nextCard?.dataset.filmCue === 'end' && (filmEnded || openingSplit?.unavailable))) showOpeningCard(v);
          else {
            markOpeningCards(finishedCard.parentElement, null);
            if (!filmEnded && finishedCard.dataset.resumeSound) sound.effect(finishedCard.dataset.resumeSound, slides[cur]);
            if (!openingFallback && !v?.ended) playChapterVideo(v);
          }
        }
      }
    } else if (nextCard && (filmEnded || ((!openingFallback || openingFallback.frames) &&
        filmTime >= Number(nextCard.dataset.filmCue) - 1 / 24))) {
      // Cover the last stadium frame, then cue the first player frame behind the titles.
      const cue = Number(nextCard.dataset.filmCue);
      showOpeningCard(v);
      if (cue > 0 && !openingSplit.unavailable && (!Number.isFinite(v.duration) || cue < v.duration)) {
        openingSplit.cued = true;
        const frameRate = Number(v.dataset.frameCount) && v.duration ? Number(v.dataset.frameCount) / v.duration : 24;
        const target = cue + .5 / frameRate;
        if (openingFallback) openingFallback.time = target * 1000;
        else if (!v.error) {
          v.pause();
          v.currentTime = target;
          openingSplit.prepareResume();
        }
      }
    }
    // Whether the opening draws its picture itself, a frame at a time: "Sound on" on the lead's clock, the film or a
    // cut from its frames, lightning behind a headline
    let openingDraws = openingLeadRemaining > 0 || !!openingFallback;
    if (openingCutVideo) {
      openingDraws ||= openingCutMode === 'frames';
    } else if (openingCardRemaining && openingCards[openingCardIndex - 1].dataset.meterLevel) {
      openingDraws ||= !!theme?.drawOpeningLightning?.(openingCards[openingCardIndex - 1],
        openingCardDuration - openingCardRemaining, openingCardDuration);
    }
    const teamIntro = v?.dataset.musicCue === 'end';
    if ((teamIntro || openingSplit || v?.dataset.motionImage || v?.dataset.frameSheet) && !openingSplit?.unavailable &&
        !openingFallback && !openingHoldsFilm() && !v.ended) {
      const position = openingSplit ? openingSplit.frameTime : v.currentTime;
      openingWait = position > openingTime ? 0 : openingWait + dt;
      openingTime = position;
      const stallLimit = openingSplit?.released ? (v.dataset.frameSheet ? 350 : 2000) : openingSplit && v.dataset.frameSheet ? 1200 : 6500;
      // If native playback falls several frames behind the moving cover, finish
      // from its already decoded sheet on the same clock, including the music cue.
      const resumeDelay = openingSplit?.released && openingSplit.resumeImage && openingSplit.cover.isConnected &&
        openingSplit.resumeTime - Math.max(openingSplit.cue, position) > stallLimit / 1000;
      if (!teamIntro && (v.error || openingWait > stallLimit || resumeDelay)) {
        useOpeningImage(v, true, Math.max(0, position));
      }
    }
    if (introducingVideo || waitingForVideoAccept()) {
      prog = 0;
    } else if (openingSplit?.unavailable || (teamIntro && (v.error || openingWait > 6500))) {
      prog = 1;
    } else if (openingFallback) {
      const { image } = openingFallback;
      if (image.complete && image.naturalWidth) {
        if (openingFallback.frames) {
          const visibleTime = openingSplit && !openingSplit.cued && !openingSplit.released
            ? Math.min(openingFallback.time, openingSplit.cue * 1000 - .01) : openingFallback.time;
          drawCutFrame(openingFallback.frames, visibleTime);
          sound.syncOpeningMusic(v, visibleTime / 1000);
        }
        if (openingFallback.surface.hidden && (!openingFallback.frames || openingFallback.frames.lastFrame >= 0)) {
          openingFallback.surface.hidden = false;
        }
        if (!openingHoldsFilm()) openingFallback.time += dt;
      } else if ((image.complete && !image.naturalWidth) || (openingFallback.wait += dt) > 4000) {
        if (openingFallback.frames && v.dataset.motionImage) {
          openingFallback.surface.remove();
          openingFallback = null;
          useOpeningImage(v, false);
        } else openingFallback.time = openingFallback.duration;
      }
      prog = openingFallback ? openingFallback.time / openingFallback.duration : 1;
    } else if (v && !v.error && isFinite(v.duration) && v.duration > 0) {
      prog = v.currentTime / v.duration;
      if (v.ended) prog = 1;
      else if (!v.paused && !v.seeking && v.readyState > 2) pace = v.duration * 1000 / (v.playbackRate || 1);
    } else if (openingLeadRemaining || openingCardRemaining || slides[cur].hasAttribute('data-hold')) {
      prog = 0;                             // a held slide stays until the viewer moves on
    } else {
      const duration = +slides[cur].dataset.duration || 6000;
      if (!paused && !closed && !introRunning && !isWatching() &&
          !document.documentElement.classList.contains('is-loading') &&
          !slides[cur].matches('.s-pack.is-opening') && !slides[cur].querySelector('dialog[open], input:focus')) {
        elapsed += dt;
        pace = duration;
        if (elapsed < duration) wait = Math.min(wait, duration - elapsed);
      }
      // The thank-you note's lines play by themselves once up: the clock looks in when the next one is due
      if (slides[cur].classList.contains('supporter-note')) wait = Math.min(wait, theme.paintSupporterNote(elapsed));
      prog = elapsed / duration;
    }
    const activeCard = openingCardRemaining > 0 ? openingCards[openingCardIndex - 1] : null;
    if (activeCard?.dataset.openingCall) {
      const time = openingCutFrames ? openingCutFrames.lastFrame / 24 : openingCutVideo?.currentTime ??
        (openingCardDuration - openingCardRemaining) / 1000;
      sound.openingCall(activeCard.dataset.openingCall, time);
    }
    if (window.footballSeason?.introCalls && v?.closest('.intro-film') &&
        !openingHoldsFilm() && !filmEnded && !openingResumeWait &&
        (openingFallback?.frames?.lastFrame >= 0 || (!openingFallback && !v.paused && !v.seeking && v.readyState >= 2))) {
      const time = openingFallback ? filmTime : openingSplit?.frameTime ?? filmTime;
      sound.openingCall('film', time);
      if (!reduceMotion) sound.openingCall('resume', time);
    }
    if (openingCards.length && openingCardIndex) {
      const playedCards = openingCardIndex - openingCardRemaining / openingCardDuration;
      // The stadium and player shots contribute to the roll along with the titles and athlete cuts.
      const rollProgress = (playedCards + 2 * Math.min(1, prog)) / (openingCards.length + 2);
      sound.openingDrumroll(slides[cur], rollProgress, activeCard?.dataset.rollSound, openingCardRemaining / 1000);
    }
    if (videoProgress) showBar(videoProgress, Math.min(1, prog), pace, t);
    if (prog >= 1 && !openingCardRemaining && openingCardIndex >= openingCards.length) {
      prog = 1;
      const hold = Number(v?.dataset.videoEndHold) || 0;
      videoEndElapsed += dt;
      if (videoEndElapsed >= hold) {
        if (cur < slides.length - 1 && (!shared || !hold)) {
          if (introSkip && !introWatched && slides[cur].matches('.intro-film')) {
            introWatched = true;
            try { sessionStorage.setItem(introWatchKey, '1'); } catch {}
          }
          // A scroll landing as the timer expires belongs to the outgoing chapter.
          // This also covers the jersey editor automatically switching to its preview.
          if (theme && (!shared || slides[cur].matches('.s-jersey:not([data-hold])'))) {
            ignoreSwipeUntil = performance.now();
            wheelBlockedUntil = Math.max(wheelBlockedUntil, wheelLast + wheelQuietMs);
            wheelSum = 0;
          }
          const from = cur;
          go(cur + 1);
          if (cur !== from) return;   // the next chapter's clock is running; a chapter that kept the story is asked again
        }
        else if (!paused) setPaused(true);
      } else wait = Math.min(wait, hold - videoEndElapsed);
    } else {
      videoEndElapsed = 0;
    }
    const held = slides[cur].hasAttribute('data-hold');
    showFill(held ? 1 : Math.min(1, prog), held ? 0 : pace, t);
    // A held chapter can become interactive while the transition is still fading.
    const showingHandoff = handoff && slides[cur].style.getPropertyValue('--cut-clip-visibility') !== 'hidden';
    if (!showingHandoff && ((held && !v) || (videoIntro <= 0 && waitingForVideoAccept()))) return;
    // An opening card plays by itself once it is up, so unless the opening is drawing, the clock only looks in on the
    // card, as often as a frame would but on a timer: called every frame, it had the page work out each frame of
    // the card's moving words a second time, after the phone's compositor. Waiting on the film for the next card's
    // cue it does run every frame, so the card covers the film in the frame its cue comes up.
    if (openingCardRemaining > 0) wait = Math.min(wait, 16);
    // "Sound on" is small and scrawled a letter at a time. Below the top level the lead's clock moves it along thirty
    // times a second on the same timer, so the phone isn't made to work out the page for every refresh of the lead.
    const slowLead = openingLeadRemaining > 0 && !(window.storyPerf?.high ?? true);
    if (slowLead) wait = Math.min(wait, 33);
    // A film with a playback bar holds on its last frame for a set time (data-video-end-hold): the clock looks in as
    // the film ends, so the hold counts from there
    if (videoProgress && pace && prog < 1) wait = Math.min(wait, Math.max(16, (1 - prog) * pace));
    const everyFrame = showingHandoff || (!slowLead && (openingDraws || (!openingCardRemaining && openingCards[openingCardIndex])));
    requestTick(everyFrame ? 0 : Math.max(4, wait));
  }

  // Swipe up/down to move between slides. The themed recap uses the dedicated pause control.
  const editingInput = () => slides[cur].querySelector('input:focus') !== null;
  const leaveField = () => slides[cur].querySelector('input:focus')?.blur();   // moving on ends the typing
  let chapterTapPending = false, chapterTapCleanup;
  // Its press shows from the moment of contact (.is-pressed, college-football/haptics.js), except while typing: then
  // the tap keeps the field's focus, and shows nothing
  nextChapter?.addEventListener('pointerdown', event => {
    if (editingInput()) event.preventDefault();
  });
  nextChapter?.addEventListener('click', () => {
    if (closed || nextChapter.closest('[inert]') || editingInput() || chapterTapPending) return;
    if (reduceMotion) {
      navigate(cur + 1);
      return;
    }
    const slide = slides[cur];
    const held = slide.hasAttribute('data-hold');
    chapterTapPending = true;
    clearTimeout(chapterTapCleanup);
    nextChapter.classList.remove('is-nudging', 'is-tapping');
    void nextChapter.offsetWidth;
    nextChapter.classList.add('is-tapping');
    chapterTapCleanup = setTimeout(() => nextChapter.classList.remove('is-tapping'), 420);
    setTimeout(() => {
      chapterTapPending = false;
      if (!closed && slides[cur] === slide && slide.hasAttribute('data-hold') === held && !editingInput()) navigate(cur + 1);
    }, 140);
  });
  // A tap away from the field being typed in only puts the keyboard away (pointerup below): it doesn't pause the
  // story, and a tap on the other field doesn't open it. The field is noted as the press begins, before the tap can
  // move focus. A mouse focuses on mousedown, a touch after touchend (iOS); either is stopped on the other field.
  let press = null, suppressSwipeClick = false, typedIn = null;
  const onScrollableProgress = target => theme && shortViewport.matches &&
    target.closest?.('.progress') && nav.scrollHeight > nav.clientHeight;
  const keepFieldClosed = e => {
    if (typedIn && e.target !== typedIn && e.target.closest?.('input')) e.preventDefault();
  };
  frame.addEventListener('mousedown', keepFieldClosed);
  frame.addEventListener('touchend', keepFieldClosed, { passive:false });
  frame.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (e.isTrusted && !e.isPrimary)) return;
    press = typedIn = null;
    suppressSwipeClick = false;
    if (closed || e.target.closest('dialog') ||
        onScrollableProgress(e.target) || (editingInput() && !theme)) return;
    const control = e.target.closest('button, a, input, label, summary, select, textarea, [contenteditable], video[controls], [role="button"], [role="slider"]');
    // Let the jersey fields handle touch, selection and focus changes natively.
    if (control?.matches('.jersey-editor input')) return;
    // A theme's story moves from a swipe anywhere, its controls included (the click is dropped below)
    if (!theme && control && !control.closest('.s-jersey, .chapter-next, .pack-card-turn')) return;
    press = { id:e.pointerId, x:e.clientX, y:e.clientY, slide:cur, startedAt:e.timeStamp, control };
    typedIn = slides[cur].querySelector('input:focus');
    // Animated letters and effects can disappear underneath a finger before it lifts.
    if (theme && !control && e.isTrusted && e.pointerType === 'touch') frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener('pointercancel', e => { if (press?.id === e.pointerId) press = null; });
  function swipeChapter(e) {
    if (press?.id !== e.pointerId || e.defaultPrevented) return false;
    const dy = e.clientY - press.y;
    if (Math.abs(dy) <= 40 || Math.abs(dy) <= Math.abs(e.clientX - press.x)) return false;
    const { slide, startedAt } = press;
    press = null;   // The rest of the drag and its release belong to this one chapter change.
    suppressSwipeClick = true;
    if (slide === cur && startedAt >= ignoreSwipeUntil && !closed) {
      if (typedIn?.matches('.jersey-editor input')) {
        leaveField();
        return true;
      }
      if (theme) leaveField();
      if (!editingInput()) navigate(cur + (dy < 0 ? 1 : -1), true);
    }
    return true;
  }
  if (theme) frame.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons & 1) swipeChapter(e);
  });
  frame.addEventListener('pointerup', e => {
    if (press?.id !== e.pointerId || swipeChapter(e)) return;
    const { x, y, slide, control } = press;
    press = null;
    if (e.defaultPrevented || slide !== cur) return;
    const dx = e.clientX - x, dy = e.clientY - y;
    const tap = Math.abs(dx) < 10 && Math.abs(dy) < 10;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      const swipe = dx > 0 ? 'storyswiperight' : 'storyswipeleft';
      if (!slides[cur].dispatchEvent(new CustomEvent(swipe, { cancelable:true }))) {
        suppressSwipeClick = true;
      } else promptSlide('side');
    } else if (tap && typedIn && control !== typedIn && (!control || control.matches('input'))) {
      leaveField();
    } else if (tap && !control) {
      if (!closed && (watching || performance.now() < backAt)) watch(null);
      else if (theme) {
        // Touch browsers can retarget this tap's click to the Play button that just appeared.
        suppressSwipeClick = true;
        togglePlayback();
      }
      else if (frame.classList.contains('hold')) promptSlide('tap');
      else setPaused(!paused);
    }
  });
  frame.addEventListener('click', e => {
    if (!e.detail || !suppressSwipeClick) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ---------- Watching an embed ----------
  // The favorite-moment slide embeds an Instagram reel, which is Instagram's own page in a frame: this page
  // can't see its video play or stop, and can't pause it. What it can see is a tap going into the frame
  // (the page loses focus to it). From then until the viewer taps back on the story or moves on, the
  // slide's timer stops and the music pauses. Coming back reloads the post, the one way to stop its video.
  let watching = null, backAt = 0;   // the frame being watched; until when a tap counts as coming back
  const isWatching = () => !!watching || slides[cur].hasAttribute('data-watching-highlights');
  function watch(f) {
    if (f === watching) return;
    if (watching) watching.src = watching.src;
    watching = f;
    sound.pause(paused || !!watching);
  }
  addEventListener('blur', () => {
    const f = document.activeElement;
    if (!closed && f?.matches('.embed iframe') && slides[cur].contains(f)) watch(f);
  });
  addEventListener('focus', () => { if (watching) { watch(null); backAt = performance.now() + 600; } });

  // Mouse wheel / trackpad scroll
  let wheelLock = 0, wheelLast = -Infinity, wheelSum = 0;
  function scrollChapter(e) {
    if (e.defaultPrevented || e.ctrlKey || e.target.closest?.('dialog') || onScrollableProgress(e.target)) return;
    e.preventDefault();
    if (closed || (editingInput() && !theme)) return;
    if (!theme) {
      if (wheelLock || Math.abs(e.deltaY) < 20) return;
      wheelLock = Math.sign(e.deltaY);
      navigate(cur + wheelLock);
      setTimeout(() => wheelLock = 0, 700);
      return;
    }
    const now = e.timeStamp;
    if (now - wheelLast >= wheelQuietMs) wheelSum = 0;
    wheelLast = now;
    // Trackpad momentum can surge or reverse briefly. Consume the entire tail,
    // including events over the desktop gutters, until the input has gone quiet.
    if (now < wheelBlockedUntil) {
      wheelBlockedUntil = Math.max(wheelBlockedUntil, now + wheelQuietMs);
      return;
    }
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      if (Math.abs(e.deltaX) >= 20) promptSlide('side');
      return;
    }
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? frame.clientHeight : 1);
    if (!delta) return;
    const direction = Math.sign(delta);
    if (Math.sign(wheelSum) !== direction) wheelSum = 0;
    wheelSum += delta;
    theme.followKickoffScroll?.(wheelSum);
    if (Math.abs(wheelSum) < 40) return;
    wheelSum = 0;
    leaveField();
    navigate(cur + direction, true);
    // Consume momentum from this gesture. A fresh gesture can interrupt the incoming chapter.
    wheelBlockedUntil = now + wheelQuietMs;
  }
  frame.addEventListener('wheel', scrollChapter, { passive:false });
  // On desktop the story occupies the middle of the page. The surrounding gutters scroll it too.
  if (theme) document.addEventListener('wheel', e => {
    if (!closed && !frame.inert && !document.querySelector('dialog[open]') && (e.target === document.body || e.target === document.documentElement)) scrollChapter(e);
  }, { passive:false });
  document.addEventListener('keydown', e => {
    if (closed || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || editingInput() ||
        e.target.closest?.('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]') ||
        document.documentElement.classList.contains('is-loading')) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); if (!theme || !e.repeat) navigate(cur + 1); }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); if (!theme || !e.repeat) navigate(cur - 1); }
    if (e.key === ' ' && !e.target.closest('button, a, summary, video[controls], [role="button"], [role="slider"]') &&
        (theme || !frame.classList.contains('hold'))) {
      e.preventDefault();
      if (!e.repeat) togglePlayback();
    }
  });

  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('show'), 1600);
  }

  pauseBtn.addEventListener('click', togglePlayback);
  scenePlayback?.addEventListener('click', togglePlayback);
  if (theme) {
    // Native dialogs take focus and touch input away from the chapter's playback controls.
    let heldForDialog = null;
    const dialogs = [...document.querySelectorAll('dialog')];
    const syncDialogs = new MutationObserver(() => {
      if (dialogs.some(dialog => dialog.open)) {
        if (!closed && !paused) {
          heldForDialog = slides[cur];
          setPaused(true);
        }
      } else {
        if (heldForDialog === slides[cur] && !closed && paused) setPaused(false);
        heldForDialog = null;
      }
    });
    for (const dialog of dialogs) syncDialogs.observe(dialog, {attributeFilter:['open']});
  }
  // A chapter video's own pause button (data-video-pause, the coach's message) is the story's pause too
  frame.addEventListener('click', e => { if (e.target.closest?.('[data-video-pause]')) togglePlayback(); });

  const muteBtn = document.getElementById('mute');
  // The opening's "Sound on" label scrawls in and out a letter at a time, so each letter is its own span.
  const introSoundLabel = muteBtn.querySelector('.intro-sound-label');
  const setSoundLabel = text => {
    let index = 0;
    introSoundLabel?.replaceChildren(...Array.from(text, character => {
      if (character === ' ') return ' ';
      const letter = document.createElement('span');
      letter.className = 'sound-char';
      letter.style.setProperty('--char-index', index++);
      letter.textContent = character;
      return letter;
    }));
  };
  if (introSoundLabel) setSoundLabel(introSoundLabel.textContent);
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    if (theme) frame.classList.toggle('muted', muted);
    slides.forEach((_, i) => { const v = videoOf(i); if (v) v.muted = muted; });
    // Sound off quiets the videos the viewer plays themselves too, as it did the one message taken for the locker's
    // film, also where the story's sound doesn't carry them (a shared link, the game film)
    frame.querySelectorAll('video[data-own-playback]').forEach(v => { v.muted = muted; });
    muteBtn.querySelector('.on').style.display = muted ? 'none' : '';
    muteBtn.querySelector('.off').style.display = muted ? '' : 'none';
    muteBtn.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    sound.mute(muted);
    const soundStatus = muted ? 'Sound off' : 'Sound on';
    setSoundLabel(soundStatus);
    showToast(soundStatus);
  });

  // ---------- Share ----------
  // Keep the legacy baseball season export and the football Fan Type artwork. The football share dialog
  // handles chapter links separately and does not send this season image for other chapters.
  const shareCard = (() => {
    const files = new Map(), pending = new Map();
    const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
    const value = (sel, fallback) => { const el = frame.querySelector(sel); return el ? Number(el.dataset.value).toLocaleString('en-US') : fallback; };
    const GOLD = theme?.accent || '#E9B949', CREAM = theme?.paper || '#F4EAD5';
    const fontFamily = theme?.fontFamily || 'Archivo';
    const displayStyle = theme?.fontFamily ? 'italic 900' : '900 extra-condensed';
    // Drawing the image and turning it into a file each hold the page for a moment. Made ahead of time, each waits for
    // a gap between frames (or a little while, where the browser has no idle callbacks) rather than landing on a
    // moving screen, for up to 4 s. Once the image is wanted (its chapter is up, or Share was tapped before it was
    // ready) its waits are short, and a wait already under way is cut short (prepare).
    const within = new Map(), waits = new Map();   // kind → how long each wait may now take; kind → the wait under way
    function idle(kind) {
      return new Promise(ok => {
        let id = 0;
        const done = () => { waits.delete(kind); ok(); };
        const wait = () => {
          const ms = within.get(kind) ?? 4000;
          if (window.requestIdleCallback) {
            cancelIdleCallback(id);
            id = requestIdleCallback(done, { timeout: ms });
          } else {
            clearTimeout(id);
            id = setTimeout(done, Math.min(ms, 200));
          }
        };
        waits.set(kind, wait);
        wait();
      });
    }

    async function make(kind) {
      const fan = kind === 'fan' ? theme?.fanShare : null;
      const W = 1080, H = 1920, c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      await Promise.all([`${displayStyle} 100px ${fontFamily}`, `800 40px ${fontFamily}`, `700 40px ${fontFamily}`]
        .map(f => document.fonts.load(f).catch(() => {})));
      const [wordmark, logo, fanIcon] = await Promise.all(theme
        ? [theme.wordmark, fan?.emblem || theme.emblem, fan?.icon].map(src => src && load(src).catch(() => null))
        : [load('bees-wordmark.png'), load('bees-circle-logo.png')]);
      await idle(kind);

      // The season, read off the slides so the image always matches the story
      const recap = [...frame.querySelectorAll('.att-recap .wheel')].map(w => Number(w.dataset.value).toLocaleString('en-US'));
      const stats = theme?.stats || [
        [value('.s-games .wheel', '28'), 'Games'],
        [recap[0] || '252', 'Innings'],
        [recap[2] || '62', 'Home runs'],
        [value('.s-numbers .board li.gold .wheel', '17'), 'Bees wins'],
      ];

      // text helpers: wide-tracked caps (drawn letter by letter, since canvas letter-spacing isn't everywhere)
      // and condensed display type that shrinks to fit
      function tracked(text, x, y, size, color, weight = 800, track = .3) {
        g.font = `${weight} ${size}px ${fontFamily}`; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        const chars = [...text.toUpperCase()], gap = size * track;
        const w = chars.reduce((sum, ch) => sum + g.measureText(ch).width, 0) + gap * (chars.length - 1);
        let cx = x - w / 2;
        for (const ch of chars) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + gap; }
      }
      function display(text, x, y, size, color, maxW) {
        g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        let s = size;
        do { g.font = `${displayStyle} ${s}px ${fontFamily}`; s -= 4; } while (g.measureText(text).width > maxW && s > 20);
        g.fillText(text, x, y);
      }
      async function imageFile(filename) {
        await idle(kind);
        try {
          const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
          return blob && new File([blob], filename, { type: 'image/png' });
        } finally {
          c.width = c.height = 0;
        }
      }

      if (fan) {
        g.fillStyle = theme.background;
        g.fillRect(0, 0, W, H);
        const glow = g.createRadialGradient(W / 2, H * .57, 0, W / 2, H * .57, 740);
        glow.addColorStop(0, GOLD);
        glow.addColorStop(1, 'transparent');
        g.fillStyle = glow;
        g.globalAlpha = .29;
        g.fillRect(0, 0, W, H);
        g.strokeStyle = GOLD;
        g.globalAlpha = .51;
        g.lineWidth = 3;
        g.strokeRect(52, 52, W - 104, H - 104);
        g.globalAlpha = 1;
        if (logo) {
          const ratio = Math.min(275 / logo.width, 180 / logo.height);
          const w = logo.width * ratio, h = logo.height * ratio;
          g.drawImage(logo, (W - w) / 2, 205 - h / 2, w, h);
        } else {
          display(theme.monogram, W / 2, 250, 130, CREAM, 780);
        }
        tracked(theme.subtitle, W / 2, 410, 37, CREAM, 800, .18);
        tracked('My fan type', W / 2, 620, 40, GOLD, 800, .22);
        const titleLines = fan.name.toUpperCase().split(/ (?=\S+$)/);
        titleLines.forEach((line, i) => display(line, W / 2, 814 + 160 * i, 192, CREAM, 880));
        g.fillStyle = GOLD;
        g.fillRect(W / 2 - 90, 1047, 180, 4);
        let detailY = 1180;
        if (fanIcon) {
          const radius = 133, x = W / 2, y = 1240;
          const medal = g.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
          medal.addColorStop(0, '#21101a');
          medal.addColorStop(1, theme.background);
          g.beginPath();
          g.arc(x, y, radius, 0, Math.PI * 2);
          g.fillStyle = medal;
          g.fill();
          g.lineWidth = 5;
          g.strokeStyle = GOLD;
          g.stroke();
          const size = 160 / Math.max(fanIcon.width, fanIcon.height);
          const w = fanIcon.width * size, h = fanIcon.height * size;
          g.drawImage(fanIcon, x - w / 2, y - h / 2, w, h);
          detailY = 1470;
        }
        g.font = `700 42px ${fontFamily}`;
        g.textAlign = 'center';
        g.fillStyle = CREAM;
        const detailLines = [''];
        for (const word of fan.detail.split(' ')) {
          const line = detailLines.at(-1);
          if (line && g.measureText(line + ' ' + word).width > 800) detailLines.push(word);
          else detailLines[detailLines.length - 1] = line ? line + ' ' + word : word;
        }
        detailLines.forEach((line, i) => g.fillText(line, W / 2, detailY + 62 * i));
        display(theme.team.toUpperCase(), W / 2, 1755, 63, CREAM, 820);
        return imageFile(fan.filename);
      }

      // background: plain black (flat, so the PNG stays small)
      g.fillStyle = theme?.background || '#000'; g.fillRect(0, 0, W, H);

      // One column, centered both ways: the wordmark, "2026 Season Wrapped", the logo, the four stats.
      // CAP is the stat numbers' cap height, ROW the step from one stat row to the next, STATS the block's height.
      const mw = 760, mh = wordmark ? Math.min(240, Math.round(mw * wordmark.height / wordmark.width)) : 100;
      const LOGO = 440, CAP = 108, ROW = 250, STATS = ROW + CAP + 48;
      let y = Math.round((H - (mh + 74 + 90 + LOGO + 110 + STATS)) / 2);

      // the wordmark, tinted gold (the PNG is black on clear)
      if (wordmark) {
        const tint = document.createElement('canvas');
        tint.width = mw; tint.height = mh;
        const t = tint.getContext('2d');
        t.drawImage(wordmark, 0, 0, mw, mh); t.globalCompositeOperation = 'source-in'; t.fillStyle = GOLD; t.fillRect(0, 0, mw, mh);
        g.drawImage(tint, (W - mw) / 2, y);
      } else {
        display(theme.team, W / 2, y + mh, 116, CREAM, 930);
      }
      y += mh + 74;
      tracked(theme?.subtitle || '2026 Season Wrapped', W / 2, y, 40, CREAM);
      y += 90;

      // the Bees logo
      if (logo) {
        const h = theme ? Math.min(LOGO, LOGO * logo.height / logo.width) : LOGO;
        const w = theme ? h * logo.width / logo.height : LOGO;
        g.drawImage(logo, (W - w) / 2, y + (LOGO - h) / 2, w, h);
      } else {
        g.fillStyle = GOLD;
        g.fillRect((W - LOGO) / 2, y, LOGO, LOGO);
        display(theme.monogram, W / 2, y + 290, 210, theme.background, LOGO - 60);
      }
      y += LOGO + 110;

      // the four stats, two by two, split by hairlines
      g.fillStyle = theme ? 'rgba(255,255,255,.20)' : 'rgba(233,185,73,.22)';
      g.fillRect(W / 2 - 1, y - 12, 2, STATS + 24); g.fillRect(W / 2 - 390, y + STATS / 2 - 1, 780, 2);
      stats.forEach(([n, label], i) => {
        const x = W / 2 + (i % 2 ? 215 : -215), top = y + (i > 1 ? ROW : 0);
        display(n, x, top + CAP, 150, GOLD, 380);
        tracked(label, x, top + CAP + 48, 30, CREAM, 700, .22);
      });

      return imageFile(theme?.filename || 'bees-wrapped-2026.png');
    }

    return {
      // `soon`: the image is wanted, and each wait before it is ready takes at most this long (ms)
      prepare(kind = 'season', soon) {
        if (soon < (within.get(kind) ?? Infinity)) {
          within.set(kind, soon);
          waits.get(kind)?.();
        }
        if (!pending.has(kind)) pending.set(kind, make(kind).then(file => files.set(kind, file)).catch(() => null));
        return pending.get(kind);
      },
      get(kind) { return files.get(kind); },
      // The image, if it can be had within `ms`: made with the shortest waits from here on
      ready(kind, ms) {
        if (files.has(kind)) return Promise.resolve(files.get(kind));
        return Promise.race([this.prepare(kind, 50), new Promise(ok => setTimeout(ok, ms))]).then(() => files.get(kind));
      },
    };
  })();
  const SHARE_SOON = 1000;   // the longest each of a wanted image's waits for a gap may take (shareCard)

  let shareWaiting = false;
  async function shareStory(kind) {
    if (shareWaiting) return;   // a tap already waiting for its image (below) shares it
    tip.hide();
    // Hold the story while the share sheet is up (and while they're off in another app posting it), then pick
    // up where it was. If they'd paused it themselves, it stays paused.
    const wasPaused = paused;
    if (!wasPaused) setPaused(true);
    // the link opens the slide being shared; the image (when the device can send one) is for Instagram and co.
    const fan = kind === 'fan' ? theme?.fanShare : null;
    const payload = fan ? {
      title: `My fan type: ${fan.name}`,
      text: `I got ${fan.name}! What’s your fan type?`,
    } : {
      title: theme?.title || 'My Salt Lake Bees Wrapped',
      text: `Check out my ${theme ? `${theme.team} Football` : 'Salt Lake Bees'} Wrapped!`,
      url: shareUrl(),
    };
    let file = shareCard.get(kind);
    // Tapped before its image is ready, a share where the image would go waits up to a second for it. share() only
    // works for a few seconds after a tap, so this waits only where the browser can say the tap still counts, and
    // checks again after; elsewhere it goes on without the image at once.
    const activation = navigator.userActivation;
    let tapLapsed = false;
    if (!file && activation?.isActive && (fan || navigator.canShare)) {
      shareWaiting = true;
      file = await shareCard.ready(kind, 1000);
      shareWaiting = false;
      tapLapsed = !activation.isActive;
    }
    try {
      const filePayload = { ...payload, files:[file] };
      if (tapLapsed) showToast(fan ? 'Preparing your fan type image. Try again in a moment.' : 'Preparing your share image. Try again in a moment.');
      else if (file && navigator.canShare?.(filePayload)) await navigator.share(filePayload);
      else if (fan && file && navigator.canShare?.({ files:[file] })) await navigator.share({ files:[file] });
      else if (fan && file) {
        const url = URL.createObjectURL(file);
        const download = document.createElement('a');
        download.href = url;
        download.download = file.name;
        download.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        showToast('Fan type image downloaded');
      } else if (fan) {
        showToast('Preparing your fan type image. Try again in a moment.');
      } else if (navigator.share) await navigator.share(payload);
      else {
        await navigator.clipboard.writeText(`${payload.text}\n${payload.url}`);
        showToast('Share message copied');
      }
    } catch (e) {
      if (e && e.name !== 'AbortError') showToast('Sharing isn’t available here');   // AbortError: they closed the sheet
    }
    if (document.hidden) await new Promise(ok => document.addEventListener('visibilitychange', ok, { once: true }));
    if (!wasPaused && !closed) setPaused(false);
    shareCard.prepare(kind, SHARE_SOON);   // in case it wasn't ready yet
  }
  if (theme?.openChapterShare) {
    theme.shareCurrentChapter = (slide = slides[cur]) => {
      if (closed || slide !== slides[cur] || slide.classList.contains('opening-chapter')) return false;
      const key = keyOf(slide);
      let source = theme.chapterStoryImages?.[key];
      const file = slide.storyShareFile?.();
      if (file) source = { file };
      else if (key === 'fan' && theme.fanShare) source = { file:shareCard.ready('fan', 2000) };
      return theme.openChapterShare({ key, label:slide.getAttribute('aria-label') || 'Season Wrapped', url:shareUrl(), source });
    };
  }
  shareButton.addEventListener('click', () => {
    if (theme?.openChapterShare) theme.shareCurrentChapter();
    else shareStory('season');
  });
  frame.querySelector('[data-share-fan]')?.addEventListener('click', () => {
    if (theme?.openChapterShare) theme.shareCurrentChapter();
    else shareStory('fan');
  });

  // ---------- Fan-type pennant lettering ----------
  // Real felt pennants taper their lettering with the felt: big at the pole, smaller toward the tip. Each
  // letter is sized to the pennant's height where it sits and set on its gently drooping middle, using the
  // real glyph widths once the font has loaded, so any fan-type name fits.
  (async () => {
    const word = frame.querySelector('.pn-word');
    if (!word) return;
    try { await document.fonts.ready; } catch (_) {}
    const NS = 'http://www.w3.org/2000/svg';
    const [x0, top0, bot0, tipX, tipY] = [72, 5, 255, 624, 140];   // the felt body's edges, in its viewBox units
    const top = x => top0 + (x - x0) * (tipY - top0) / (tipX - x0);
    const bot = x => bot0 + (x - x0) * (tipY - bot0) / (tipX - x0);
    const END = x0 + .7 * (tipX - x0);   // the word ends ~70% along, so the taper stays gentle and the tail letters stay big
    // Lay the word out with every letter's size a fixed share k of the pennant's height where it sits
    function layout(k) {
      word.textContent = '';
      let x = 92;
      for (const ch of word.dataset.word.toUpperCase()) {
        const t = document.createElementNS(NS, 'tspan');
        t.textContent = ch;
        word.append(t);
        let size = k * (bot(x) - top(x)), w = 0;
        for (let i = 0; i < 3; i++) {                                 // settle on the size at the letter's middle
          t.setAttribute('font-size', size.toFixed(2));
          w = t.getComputedTextLength();
          size = k * (bot(x + w / 2) - top(x + w / 2));
        }
        t.setAttribute('font-size', size.toFixed(2));
        w = t.getComputedTextLength();
        t.setAttribute('x', x.toFixed(1));
        t.setAttribute('y', ((top(x + w / 2) + bot(x + w / 2)) / 2 + size * .35).toFixed(1));   // centered on the middle line
        x += w + size * .03;
      }
      return x;
    }
    // ...and pick the share that lands the word's end at END (never more than the felt allows)
    let lo = .2, hi = .74;
    for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; if (layout(k) > END) hi = k; else lo = k; }
    layout(lo);
  })();

  // ---------- "Share your story here!" tip ----------
  // A white bubble that springs up over the share button (which hops along with it) the first time
  // the games slide shows. It leaves a few seconds later, or straight away if the viewer moves on
  // or taps share.
  const tip = (() => {
    const el = document.getElementById('share-tip'), btn = document.getElementById('share');
    const slide = frame.querySelector('.s-games');
    const IN = 2600, STAY = 3200;   // ms after the slide opens; ms it stays up
    let anims = [], rise = null, shown = false;
    const clear = () => { anims.forEach(a => a.cancel()); anims = []; rise = null; };

    function show() {
      shown = true;
      // The bubble's own animation is also its clock: it holds for STAY once it is up, pauses with the story, and
      // costs the page nothing while it waits (opacity and transform)
      rise = el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.6)' }, { opacity: 1, transform: 'translateY(0px) scale(1)' }],
        { duration: 450, delay: IN, endDelay: STAY, easing: 'cubic-bezier(.3,1.5,.55,1)', fill: 'both' });
      anims = [
        rise,
        btn.animate([{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.15)', offset: .35 }, { transform: 'none' }],
          { duration: 520, delay: IN, easing: 'ease-out' }),
      ];
      rise.finished.then(hide).catch(() => {});
      if (paused) pauseAnims(anims, true);
    }

    function hide() {
      if (!rise) return;   // not up, or leaving already
      // It leaves from wherever its spring has got to, worked out from the animation rather than asked of the page
      const k = rise.effect.getComputedTiming().progress ?? 0;
      clear();
      if (k < .01) return;   // it hadn't shown yet
      const out = el.animate([
        { opacity: Math.min(1, k), transform: `translateY(${10 * (1 - k)}px) scale(${.6 + .4 * k})` },
        { opacity: 0, transform: 'translateY(6px) scale(.85)' },
      ], { duration: 220, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      anims = [out];
      out.finished.then(() => { if (anims[0] === out) clear(); }).catch(() => {});
    }

    return {
      slideChanged() { if (shared) return; if (slides[cur] === slide) { if (!shown) show(); } else hide(); },
      hide,
      pause: p => pauseAnims(anims, p),
      reset: clear,
    };
  })();

  // ---------- Intro ----------
  // HEYYYYYY sweep → Hey → there → the greeting lifts and the batter clip rises in under it →
  // the hit → both whisk off → a beat of black → the baseball rolls in and flies → its title → scroll cue
  const sweepEl = frame.querySelector('.sweep');
  const greetEl = frame.querySelector('.greeting');
  const heyEl = frame.querySelector('.hey > span');
  const nameEl = frame.querySelector('.name > span');
  const cueEl = frame.querySelector('.cue > span');
  const hitEl = frame.querySelector('.intro-hit');      // the clip plus its impact drawings; moves as one
  const clipEl = frame.querySelector('.hit-clip');
  const burstEl = frame.querySelector('.hit-burst');
  const flashEl = frame.querySelector('.intro-flash');
  const ballEl = frame.querySelector('.intro-ball');
  const seamsEl = frame.querySelector('.ball-seams');
  const floatEl = frame.querySelector('.ball-float');
  const titleEl = frame.querySelector('.intro-title');
  const logoEl = frame.querySelector('.ball-logo');
  const GOLD = '#E9B949', WHITE = '#FFFFFF';
  const HIT = { contact: 42 / 24, whiskAt: 42 / 24 };   // seconds into big-hit.mp4; the batter flicks away on contact
  let introRun = 0, hitPlaying = false;

  // Impact starbursts: three hand-drawn-looking variations, gold spikes with white ones inside
  const bursts = (() => {
    if (!burstEl) return [];
    let seed = 11;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const star = (spikes, inner, outer, turn) => {
      let d = '';
      for (let i = 0; i < spikes * 2; i++) {
        const tip = i % 2 === 0;
        const a = (i + (tip ? rand() * .6 - .3 : 0)) / (spikes * 2) * Math.PI * 2 + turn;
        const r = tip ? outer * (.55 + rand() * .45) : inner * (.75 + rand() * .5);
        d += (i ? 'L' : 'M') + (Math.cos(a) * r).toFixed(1) + ' ' + (Math.sin(a) * r).toFixed(1);
      }
      return d + 'Z';
    };
    return [0, 1, 2].map(k => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = `<path class="gold" d="${star(15, 24, 100, k * .7)}"/><path class="white" d="${star(11, 14, 66, k * .7 + .2)}"/>`;
      burstEl.append(g);
      return g;
    });
  })();

  // Runs cues against the clip's own clock, frame by frame: each fires once, the moment the clip
  // shows its time (or as soon as the clip ends)
  function watchHit(run, cues) {
    const perFrame = 'requestVideoFrameCallback' in clipEl;
    const next = () => perFrame ? clipEl.requestVideoFrameCallback(check) : requestAnimationFrame(() => check());
    function check(_, meta) {
      if (run !== introRun) return;
      const t = meta ? meta.mediaTime : clipEl.currentTime;
      while (cues.length && (t >= cues[0].at - .01 || clipEl.ended)) cues.shift().fn();
      if (cues.length) next();
    }
    next();
  }

  // Speed lines: streaks of sky streaming past as the camera flies after the ball. Their motion is
  // the camera's, read off the screen every frame. The sky is still, so while the batter's scene
  // whisks away the lines move exactly with it. The ball flies right at CRUISE, so while it rolls
  // in they move like the ball minus that flight (fast and angled as the camera catches up,
  // easing to level), and once it's in place they stream straight past at CRUISE. In the black
  // beat between, the camera coasts.
  const sky = (() => {
    const canvas = frame.querySelector('.sky-lines');
    if (!canvas) return { showing() {} };
    const ctx = canvas.getContext('2d');
    const CRUISE = 1.8, MAX = 5;   // the ball's flying speed and the camera's top speed, in screen widths a second
    const rand = (a, b) => a + Math.random() * (b - a);
    const shift = el => { const t = getComputedStyle(el).transform; const m = t === 'none' ? new DOMMatrix() : new DOMMatrix(t); return [m.e, m.f]; };
    let W = 0, H = 0, raf = 0, last = 0, lines = [], vx = 0, vy = 0, goal = [0, 0];
    let prevHit, prevBall, ballStart, ballMoving = false, settled = false, offAt = 0;

    function resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(resize).observe(canvas);

    const streak = speed => Math.min(.55 * W, Math.max(.06 * W, speed * .11));   // longer streaks the faster we go

    // Somewhere on screen, or (upstream) just off the edge the motion will carry it in from
    function place(l, upstream) {
      l.x = rand(0, W); l.y = rand(0, H);
      const s = Math.hypot(vx, vy);
      if (!upstream || s < 1) return;
      const ux = vx / s, uy = vy / s;
      const back = Math.min(ux > 0 ? l.x / ux : ux < 0 ? (l.x - W) / ux : Infinity,
                            uy > 0 ? l.y / uy : uy < 0 ? (l.y - H) / uy : Infinity) + streak(s) * l.lk;   // just off screen
      l.x -= ux * back; l.y -= uy * back;
    }

    function step(dt) {
      let t = null;
      if (settled) t = [-CRUISE * W, 0];   // the ball is in place: steady flight, nothing left to read
      else {
        const hit = shift(hitEl), ball = shift(ballEl);
        ballMoving ||= Math.hypot(ball[0] - ballStart[0], ball[1] - ballStart[1]) > .5;
        if (ballMoving) t = [(ball[0] - prevBall[0]) / dt - CRUISE * W, (ball[1] - prevBall[1]) / dt];
        else if (hit[0] !== prevHit[0] || hit[1] !== prevHit[1]) t = [(hit[0] - prevHit[0]) / dt, (hit[1] - prevHit[1]) / dt];
        settled = ballMoving && !ball[0] && !ball[1];
        prevHit = hit; prevBall = ball;
      }
      if (t) { const s = Math.hypot(t[0], t[1]), k = Math.min(1, MAX * W / (s || 1)); goal = [t[0] * k, t[1] * k]; }
      const ease = 1 - Math.exp(-dt / .08);   // smooths out frame-to-frame jitter
      vx += (goal[0] - vx) * ease; vy += (goal[1] - vy) * ease;
      for (const l of lines) {
        l.x += vx * l.k * dt; l.y += vy * l.k * dt;
        const off = l.x < -.6 * W || l.x > 1.6 * W || l.y < -.6 * W || l.y > H + .6 * W;
        const ahead = (l.x - W / 2) * vx + (l.y - H / 2) * vy > 0;   // past the middle, going away
        if (off && ahead || l.x < -2 * W || l.x > 3 * W || l.y < -2 * W || l.y > H + 2 * W) place(l, true);
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      const s = Math.hypot(vx, vy);
      if (s < 1) return;
      const ux = vx / s, uy = vy / s, len = streak(s);
      ctx.lineCap = 'round';
      for (const l of lines) {
        const tail = len * l.lk, tx = l.x - ux * tail, ty = l.y - uy * tail;
        const g = ctx.createLinearGradient(tx, ty, l.x, l.y);
        g.addColorStop(0, l.gold ? 'rgba(233,185,73,0)' : 'rgba(255,255,255,0)');
        g.addColorStop(1, l.gold ? 'rgba(233,185,73,.7)' : 'rgba(255,255,255,.5)');
        ctx.strokeStyle = g; ctx.lineWidth = l.w;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(l.x, l.y); ctx.stroke();
      }
    }

    function tick(now) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      if (offAt && now > offAt) { cancelAnimationFrame(raf); raf = 0; return; }   // slide 1 has slid away: stop
      if (!dt || frame.classList.contains('paused')) return;
      step(dt); draw();
    }

    return {
      start() {   // call once the whisk and the ball's roll-in are set up
        if (reduceMotion) return;
        cancelAnimationFrame(raf);
        resize();
        vx = vy = 0; goal = [0, 0]; ballMoving = settled = false; offAt = 0;
        prevHit = shift(hitEl); prevBall = ballStart = shift(ballEl);
        lines = Array.from({ length: 14 }, (_, i) => {
          const l = { k: rand(.75, 1.3), lk: rand(.7, 1.3), w: rand(1.4, 2.4), gold: i % 3 === 0 };   // k: depth, lk: length
          place(l, false);
          return l;
        });
        last = performance.now();
        raf = requestAnimationFrame(tick);
      },
      stop() { cancelAnimationFrame(raf); raf = 0; lines = []; ctx.clearRect(0, 0, W, H); },
      // go() says whether the first slide is up. Leaving it, the lines keep streaming through the
      // 0.6s slide transition and then stop; coming back, they pick up again.
      showing(on) {
        if (!lines.length) return;   // not started yet (or stopped for a restart)
        if (!on) { offAt ||= performance.now() + 700; return; }
        offAt = 0;
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      },
    };
  })();

  async function runIntro() {
    introAnims.forEach(a => a.cancel());
    idleAnims.forEach(a => a.cancel());
    introAnims = []; idleAnims = [];
    sky.stop();
    const run = ++introRun;
    clipEl.pause(); clipEl.currentTime = 0; hitPlaying = false;
    introRunning = true; awaitingScroll = false;
    frame.classList.add('intro');
    try { await document.fonts.ready; } catch (_) {}
    if (run !== introRun) return;

    const W = frame.clientWidth, H = frame.clientHeight;
    const pos = { // offsets from center
      heyMid:    [-0.035 * W, 0.008 * H],   // quick in-between hop, a little off the straight path
      heyFinal:  [-0.15 * W, -0.048 * H],
      nameStart: [-0.05 * W,  0.10 * H],
      nameMid:   [-0.01 * W,  0.094 * H],
      nameFinal: [ 0.12 * W,  0.044 * H],
      cue:       [ 0,         0.335 * H],   // under the baseball
    };
    const lift = `translateY(${-0.29 * H}px)`;   // where the greeting moves to make room for the clip
    const t = (x, y, s = 1) => `translate(${x}px, ${y}px) scale(${s})`;
    const add = (el, kf, opts) => { const a = el.animate(kf, { fill: 'both', ...opts }); introAnims.push(a); return a; };
    let at = 1000; // after the start screen fades to black

    if (!reduceMotion) {
      // 1. HEYYYYYY sweeps in from the right and all the way off the left
      const travel = W + sweepEl.offsetWidth + sweepEl.offsetHeight * .2; // extra so the skewed edge clears
      add(sweepEl, [
        { transform: 'translate(0, -50%) skewX(-6deg)' },
        { transform: `translate(${-travel}px, -50%) skewX(-6deg)` }
      ], { duration: 2000, delay: at, easing: 'cubic-bezier(.7,0,1,.4)' });
      at += 2000 + 40;
    }
    const beesFrom = at;   // the bees arrive as HEYYYYYY clears

    // Bees: a few dart and jerk around like real bees through "Hey, there", then zip off when the
    // batter clip comes up. Every run is a fresh random flight. Each bee is one animation (its
    // heading follows its path; the image points head-up), so pausing holds them too.
    function bees(from, until) {
      const rand = (a, b) => a + Math.random() * (b - a);
      const tf = (x, y, r) => `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg)`;
      const face = (dx, dy, prev) => {   // heading toward (dx, dy), kept within half a turn of the last one
        let a = Math.atan2(dx, -dy) * 180 / Math.PI;
        while (a - prev > 180) a -= 360;
        while (a - prev < -180) a += 360;
        return a;
      };
      const span = until - from;
      const all = frame.querySelectorAll('.intro-bee');
      all.forEach((el, n) => {
        const a0 = n / all.length * Math.PI * 2 + rand(-.5, .5);   // each comes in from its own side
        let x = Math.cos(a0) * .9 * W, y = Math.sin(a0) * .8 * H, r = face(-x, -y, 0);
        let t = n * 70 + rand(0, 260);
        const kf = [[0, x, y, r, 'linear'], [t, x, y, r, 'linear']];   // wait just off screen
        while (t < span) {
          const nx = rand(-.36, .36) * W, ny = rand(-.28, .28) * H;   // a spot around the greeting
          r = face(nx - x, ny - y, r);
          t += 90;                                                     // snap to face it...
          kf.push([t, x, y, r, 'cubic-bezier(.2,.9,.3,1)']);
          t += Math.min(420, 170 + Math.hypot(nx - x, ny - y) * .42);  // ...dart there...
          x = nx; y = ny;
          kf.push([t, x, y, r, 'ease-in-out']);
          for (let k = 0, step = rand(80, 200); k < 3; k++) {          // ...and hover with little jerks
            t += step;
            kf.push([t, x + rand(-5, 5), y + rand(-5, 5), r + rand(-14, 14), 'ease-in-out']);
          }
        }
        // the batter's coming up: turn away from the middle and zip off, speeding up
        const out = Math.atan2(y, x) + rand(-.6, .6), ex = x + Math.cos(out) * 1.3 * H, ey = y + Math.sin(out) * 1.3 * H;
        t = Math.max(t, span) + 50;
        r = face(ex - x, ey - y, r);
        kf.push([t, x, y, r, 'cubic-bezier(.55,0,.9,.4)']);
        t += rand(480, 640);
        kf.push([t, ex, ey, r, 'linear']);
        add(el, kf.map(([tm, kx, ky, kr, easing]) => ({ offset: tm / t, transform: tf(kx, ky, kr), opacity: 1, easing })),
          { duration: t, delay: from });
      });
    }

    const snap = (el, x, y, color = WHITE) => add(el, [
      { opacity: 1, transform: t(x, y), color },
      { opacity: 1, transform: t(x, y), color }
    ], { duration: 1, delay: at, fill: 'forwards' });
    const pop = (el, x, y) => add(el, [
      { opacity: 0, transform: t(x, y, .4), color: GOLD },
      { opacity: 1, transform: t(x, y, 1.12), color: GOLD, offset: .6 },
      { opacity: 1, transform: t(x, y, 1), color: GOLD }
    ], { duration: 220, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });

    // Idle pulse: grows and shrinks in place. Kept out of introAnims (in idleAnims) so it
    // follows the pause state on its own.
    const pulse = (el, x, y) => idleAnims.push(el.animate([
      { transform: t(x, y) },
      { transform: t(x, y, 1.06) }
    ], { duration: 800, delay: at, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));

    // 2. Gold "Hey" pops in at center, hops a step off, then snaps up-left in white
    pop(heyEl, 0, 0);
    at += 220 + 50;
    snap(heyEl, ...pos.heyMid, GOLD);
    at += 70;
    snap(heyEl, ...pos.heyFinal);
    at += 30;

    // 3. Gold "there" pops in low-left, hops a step off, then snaps to center-right in white
    pop(nameEl, ...pos.nameStart);
    at += 220 + 80;
    snap(nameEl, ...pos.nameMid, GOLD);
    at += 70;
    snap(nameEl, ...pos.nameFinal);
    at += 80;

    // Both words start their idle pulse together
    if (!reduceMotion) { pulse(heyEl, ...pos.heyFinal); pulse(nameEl, ...pos.nameFinal); }

    // 4. A beat later the greeting lifts and the batter clip rises in under it, already playing.
    //    The clip itself drives what comes next (see watchHit).
    at += 700;
    let whisked = false;
    const whisk = () => { if (!whisked && run === introRun) { whisked = true; outro(); } };
    if (reduceMotion) {
      // The hit flashes and shakes, so it's skipped: hold the greeting a moment, then move on
      const hold = frame.animate([], { duration: at + 1200 });
      introAnims.push(hold);
      hold.finished.then(whisk).catch(() => {});
    } else {
      bees(beesFrom, at + 60);   // they buzz until the batter clip starts coming up
      add(greetEl, [{ transform: 'translateY(0px)' }, { transform: lift }],
        { duration: 550, delay: at, easing: 'cubic-bezier(.3,.9,.3,1)' });
      add(hitEl, [{ opacity: 1, transform: 'translateY(105%)' }, { opacity: 1, transform: 'translateY(0%)' }],
        { duration: 800, delay: at + 60, easing: 'cubic-bezier(.15,.8,.25,1)' });
      const start = frame.animate([], { duration: at + 160 });
      const watchdog = frame.animate([], { duration: at + 160 + (HIT.whiskAt + 3) * 1000 });   // clip stalled or missing
      introAnims.push(start, watchdog);
      start.finished.then(() => {
        if (run !== introRun) return;
        hitPlaying = true;
        clipEl.play().catch(e => { if (e.name !== 'AbortError') whisk(); });
        watchHit(run, [{ at: HIT.contact, fn: impact }, { at: HIT.whiskAt, fn: whisk }]);
      }).catch(() => {});
      watchdog.finished.then(whisk).catch(() => {});
    }
    if (paused) { pauseAnims(introAnims, true); pauseAnims(idleAnims, true); }

    // The impact, over the clip's held contact frame. Stop-motion timing: every drawing is held for
    // two frames. Frame 0 shows the contact, 1-2 flash white, 3-10 are four starbursts with a shake
    // and a zoom punch. The batter flicks away on frame 0, so the bursts go flying off with him.
    function impact() {
      const F = 1000 / 24;
      const hold = (el, steps, from, to) => add(el, [
        ...steps.map(([f, kf]) => ({ ...kf, offset: (f - from) / (to - from), easing: 'steps(1, end)' })),
        { ...steps.at(-1)[1], offset: 1 }
      ], { duration: (to - from) * F, delay: from * F, fill: 'none' });
      hold(flashEl, [[1, { opacity: 1 }]], 1, 3);
      for (const word of [heyEl, nameEl]) hold(word, [[1, { color: '#000' }]], 1, 3);   // dark on the white
      [[3, bursts[0], 'none'], [5, bursts[1], 'none'], [7, bursts[2], 'none'], [9, bursts[0], 'rotate(24deg)']]
        .forEach(([f, g, transform]) => hold(g, [[f, { opacity: 1, transform }]], f, f + 2));
      hold(burstEl, [[3, { scale: .7 }], [5, { scale: 1 }], [7, { scale: 1.12 }], [9, { scale: 1.2 }]], 3, 11);
      hold(hitEl, [[3, { scale: 1.06 }], [5, { scale: 1.035 }], [7, { scale: 1.015 }], [9, { scale: 1 }]], 3, 11);
      const a = .022 * W;
      const shake = [[3, a, -.7 * a], [5, -.9 * a, .5 * a], [7, .6 * a, -.4 * a], [9, -.3 * a, .2 * a]]
        .map(([f, x, y]) => [f, { translate: `${x}px ${y}px` }]);
      hold(hitEl, shake, 3, 11);
      hold(greetEl, shake, 3, 11);
    }

    function outro() {
      at = 0;

      // 5. On impact the camera whips right and up: the batter and the greeting flick away down
      //    and to the left, speeding up all the way off screen
      const away = (el, from, delay) => add(el, reduceMotion
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: from }, { transform: `${from} translate(${-1.5 * W}px, ${0.35 * H}px) skewX(14deg)` }],
        { duration: reduceMotion ? 300 : 160, delay, easing: 'cubic-bezier(.45,.05,.9,.35)', fill: 'forwards' });
      if (!reduceMotion) away(hitEl, 'translateY(0%)', 0).finished
        .then(() => { clipEl.pause(); hitPlaying = false; }).catch(() => {});
      away(greetEl, lift, 20).finished.then(() => {
        // the words are off screen now, so their pulse can stop
        idleAnims = idleAnims.filter(a => {
          const word = a.effect.target === heyEl || a.effect.target === nameEl;
          if (word) a.cancel();
          return !word;
        });
      }).catch(() => {});
      // Speed lines stream past from the moment the camera whips, through the black, and on
      add(frame.querySelector('.sky-lines'), [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: 0 });
      at += 180 + 300;   // the exit (160ms + the greeting's 20ms lag), then a beat of black

      // 6. The baseball rolls in from the right, dropping a little, to the center, spinning very fast
      //    clockwise the whole time
      const roll = { duration: reduceMotion ? 500 : 420, delay: at, easing: 'cubic-bezier(.15,.75,.3,1)' };
      add(ballEl, reduceMotion ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 1, transform: `translate(${W}px, ${-0.15 * H}px)` }, { opacity: 1, transform: 'translate(0px, 0px)' }], roll);
      if (!reduceMotion) idleAnims.push(seamsEl.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
        { duration: 350, delay: at, iterations: Infinity }));
      sky.start();   // now that the whisk and the roll-in exist, the speed lines can follow them
      // Once the ball is centered, the Bees logo fades in over it (it never spins), then pulses
      const landed = at + roll.duration;
      add(logoEl, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 450, delay: landed, easing: 'cubic-bezier(.2,.8,.2,1)' });
      if (!reduceMotion) idleAnims.push(logoEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }],
        { duration: 800, delay: landed + 450, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
      // ...and it starts flying: a gentle bob and streaks off its back (the streaks loop in CSS,
      // and are off for reduced motion)
      // (the bob starts at rest from where the ball landed, so there's no jump)
      if (!reduceMotion) idleAnims.push(floatEl.animate([{ transform: 'translateY(0px)' }, { transform: `translateY(${-0.022 * H}px)` }],
        { duration: 950, delay: landed, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
      add(frame.querySelector('.ball-trail'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: landed });
      at += roll.duration + 100;

      // 7. "The season flew by" slides in from the left above the ball
      add(titleEl, reduceMotion ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: `translateX(${-0.08 * W}px)` }, { opacity: 1, transform: 'translateX(0px)' }],
        { duration: 550, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });
      at += 550 + 700;   // the title's slide-in, then a short beat before the cue

      // 8. Once that's had time to land, the scroll cue, and the viewer can move on
      const [cx, cy] = pos.cue;
      add(cueEl, [
        { opacity: 0, transform: `translate(${cx}px, ${cy + 14}px)` },
        { opacity: 1, transform: `translate(${cx}px, ${cy}px)` }
      ], { duration: 450, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)' });

      const done = frame.animate([], { duration: at + 650 });
      introAnims.push(done);
      if (paused) { pauseAnims(introAnims, true); pauseAnims(idleAnims, true); }
      done.finished.then(() => { awaitingScroll = true; }).catch(() => {});
    }
  }

  // The viewer scrolled: bring in the UI and move on to the next slide
  function finishIntro(next) {
    if (!theme?.openChapterShare) setTimeout(() => shareCard.prepare(), 1500);
    introAnims.forEach(a => a.finish());
    // The scroll cue fades out as the slide goes, then is put away for good
    const fade = cueEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
    introAnims.push(fade);
    fade.finished.then(() => introAnims.filter(a => a.effect && a.effect.target === cueEl).forEach(a => a.cancel())).catch(() => {});
    clipEl.pause(); hitPlaying = false;
    introRunning = false; awaitingScroll = false;
    revealUI();
    go(next);
  }

  function revealUI() {
    frame.classList.remove('intro');
    elapsed = 0;
    const ease = 'cubic-bezier(.2,.8,.2,1)';
    const anim = (el, kf, delay, duration = 320) => el.animate(kf, { duration, delay, easing: ease, fill: 'backwards' });
    anim(frame.querySelector('.logo'), [{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'none' }], 0);
    anim(document.getElementById('close'), [{ opacity: 0, transform: 'scale(.3) rotate(-90deg)' }, { opacity: 1, transform: 'none' }], 30);
    segs.forEach((sg, i) => anim(sg, [{ opacity: 0, transform: 'translateX(12px)' }, { opacity: 1, transform: 'none' }], 60 + i * 30, 260));
    frame.querySelectorAll('.bottom .btn:not(#mute)').forEach((b, i) =>   // the mute button stayed up through the intro
      anim(b, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 90 + i * 40));
  }

  // ---------- Start screen honeycomb ----------
  // Gray cells whose brightness drifts slowly with a smooth noise field.
  const comb = (() => {
    const canvas = frame.querySelector('.comb-bg');
    if (!canvas) return { start() {}, stop() {} };
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, R = 16, running = false, raf = 0, t0 = 0;

    // smooth 3D value noise (x, y, time)
    const perm = new Uint8Array(512);
    (() => { const p = [...Array(256).keys()];
      for (let i = 255; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
      for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; })();
    const h = (x, y, z) => perm[(perm[(perm[x & 255] + y) & 255] + z) & 255] / 255;
    const sm = t => t * t * t * (t * (t * 6 - 15) + 10); // quintic: no visible kinks
    const lerp = (a, b, t) => a + (b - a) * t;
    function noise(x, y, z) {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
      const c = (dx, dy, dz) => h(xi + dx, yi + dy, zi + dz);
      return lerp(
        lerp(lerp(c(0,0,0), c(1,0,0), u), lerp(c(0,1,0), c(1,1,0), u), v),
        lerp(lerp(c(0,0,1), c(1,0,1), u), lerp(c(0,1,1), c(1,1,1), u), v), w);
    }

    let img, dither, bgR, bgG, bgB, depth;
    const DRIFT_X = 14, DRIFT_Y = 10;   // px per second the grid travels up and to the left
    const S3 = Math.sqrt(3);

    function layout() {
      W = Math.round(canvas.clientWidth); H = Math.round(canvas.clientHeight);
      if (!W || !H) return;
      canvas.width = W; canvas.height = H;
      img = ctx.createImageData(W, H);
      R = Math.max(12, W / 22);
      dither = new Float32Array(W * H);
      for (let i = 0; i < dither.length; i++) dither[i] = Math.random() - .5;
      // per row (screen space): faint gold wash from the top, cells darker toward the bottom
      bgR = new Float32Array(H); bgG = new Float32Array(H); bgB = new Float32Array(H); depth = new Float32Array(H);
      for (let y = 0; y < H; y++) {
        const f = y / H;
        const a = f < .3 ? .13 - (.09 * f / .3) : f < .65 ? .04 * (1 - (f - .3) / .35) : 0;
        bgR[y] = 233 * a; bgG[y] = 185 * a; bgB[y] = 73 * a;
        depth[y] = .3 + .7 * Math.pow(1 - f, 1.3);
      }
    }

    // Brightness for one cell, sampled at its position in the (scrolling) world, so the
    // light and dark patches travel with the grid.
    function cellValue(cx, cy, t) {
      const scale = 1 / (R * 5);
      // Two noise layers, each travelling diagonally through the noise volume, so cells
      // never all ease to a stop at the same moment.
      const u = cx * scale, v = cy * scale, T = t * 1.1;
      const n1 = noise(u + .31 * T, v - .17 * T, .23 * u + .41 * v + .5 * T);
      const n2 = noise(1.7 * v + .21 * T + 5.3, 1.7 * u - .27 * T, .37 * v - .19 * u + .45 * T + 9.1);
      const n = Math.min(1, Math.max(0, (n1 * .6 + n2 * .4 - .5) * 1.6 + .5));
      return .03 + .06 * n;
    }

    // Drawn per pixel with dithering: at these dark levels a screen has only a few gray steps,
    // and dithering lets a cell cross each step a few pixels at a time, so fades stay smooth.
    function draw(now) {
      if (!img) return;
      const t = (now - t0) / 1000;
      const Ox = DRIFT_X * t, Oy = DRIFT_Y * t;           // world offset: content moves up-left
      const inr = R * .9 * S3 / 2;

      // brightness for every cell currently on screen
      const rMin = Math.floor(Oy / (1.5 * R)) - 2, rMax = Math.ceil((Oy + H) / (1.5 * R)) + 2;
      const qMin = Math.floor((S3 / 3 * Ox - (Oy + H) / 3) / R) - 2;
      const qMax = Math.ceil((S3 / 3 * (Ox + W) - Oy / 3) / R) + 2;
      const QN = qMax - qMin + 1;
      const vals = new Float32Array(QN * (rMax - rMin + 1));
      for (let r = rMin; r <= rMax; r++) for (let q = qMin; q <= qMax; q++)
        vals[(r - rMin) * QN + (q - qMin)] = cellValue(R * S3 * (q + r / 2), R * 1.5 * r, t);

      const d = img.data;
      for (let y = 0, i = 0; y < H; y++) {
        const wy = y + .5 + Oy;
        const br = bgR[y], bg = bgG[y], bb = bgB[y], dep = depth[y];
        const fr = (2 / 3 * wy) / R;
        for (let x = 0; x < W; x++, i++) {
          const wx = x + .5 + Ox;
          // world pixel -> nearest pointy-top hex (cube rounding)
          const fq = (S3 / 3 * wx - wy / 3) / R, fs = -fq - fr;
          let q = Math.round(fq), r = Math.round(fr);
          const s2 = Math.round(fs);
          const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s2 - fs);
          if (dq > dr && dq > ds) q = -r - s2; else if (dr > ds) r = -q - s2;
          // soft anti-aliased edge: distance from the cell center to its border
          const ox = wx - R * S3 * (q + r / 2), oy = wy - R * 1.5 * r;
          const dist = Math.max(Math.abs(ox), Math.abs(ox * .5 + oy * S3 / 2), Math.abs(ox * .5 - oy * S3 / 2));
          const cov = inr - dist + .5;
          const a = cov <= 0 ? 0 : vals[(r - rMin) * QN + (q - qMin)] * dep * (cov >= 1 ? 1 : cov);
          const n = dither[i], o = i * 4;
          d[o]     = br + a * (200 - br) + n;
          d[o + 1] = bg + a * (200 - bg) + n;
          d[o + 2] = bb + a * (200 - bb) + n;
          d[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    let lastDraw = 0;
    function loop(now) {
      if (!running || document.hidden) { raf = 0; return; }
      // The grid drifts less than half a pixel per 30 Hz frame. Avoid running the
      // full per-pixel noise pass 120 times a second on high-refresh displays.
      const interval = 1000 / 30, delta = now - lastDraw;
      if (delta >= interval - .5) { draw(now); lastDraw = now - Math.max(0, delta - interval) % interval; }
      raf = requestAnimationFrame(loop);
    }

    new ResizeObserver(() => {
      if (frame.classList.contains('is-picking')) { layout(); draw(performance.now()); }
    }).observe(canvas);
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(raf); raf = 0;
      if (running && !document.hidden) raf = requestAnimationFrame(loop);
    });

    return {
      start() {
        if (running) return;
        layout();
        t0 = t0 || performance.now();
        draw(performance.now());
        if (reduceMotion) return;
        running = true;
        raf = requestAnimationFrame(loop);
      },
      stop() { running = false; cancelAnimationFrame(raf); }
    };
  })();

  function stopStory() {
    if (introSkip) introSkip.hidden = true;
    releaseOpeningCutDownloads();
    closed = true; setPaused(true);
    sound.end();
    tip.reset();
  }
  function showPicker() {
    frame.classList.add('is-picking');
    if (theme && !document.documentElement.classList.contains('is-loading')) prepareOpeningCover();
    if (theme) frame.dispatchEvent(new Event('recapcover'));
    if (theme) {
      slides[cur].inert = true;
      segs.forEach((seg, k) => {
        seg.classList.remove('current', 'done');
        setFill(k, 0);
      });
      segs[cur].removeAttribute('aria-current');
      nav.scrollTop = 0;
    }
    comb.start();
  }
  const focusPicker = () => frame.querySelector('.choice').focus({ preventScroll: true });
  const curtain = frame.querySelector('.recap-curtain');
  let pickerTimer, curtainTimer;
  function returnToRecapCover() {
    if (frame.classList.contains('is-picking')) return;
    if (theme) {
      const chapter = slides[cur];
      frame.dispatchEvent(new CustomEvent('slideleave', {detail:chapter}));
      chapter.classList.remove('active', 'is-exiting');
      videoOf(cur)?.pause();
      chapter.dispatchEvent(new CustomEvent('slidehidden', {bubbles:true, detail:chapter}));
    }
    showPicker();
  }
  function finishClose() {
    clearTimeout(pickerTimer);
    clearTimeout(curtainTimer);
    returnToRecapCover();
    if (curtain) curtain.hidden = true;
    frame.classList.remove('is-curtain-up');
    frame.inert = false;
    focusPicker();
  }
  function finishInterruptedClose() {
    if (curtain && !curtain.hidden) finishClose();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finishInterruptedClose();
  });
  addEventListener('pagehide', finishInterruptedClose);
  closeButton.addEventListener('click', () => {
    if (closed || closeButton.disabled) return;
    clearRecapProgress();
    if (theme && shared) {
      const coverUrl = new URL(location.href);
      coverUrl.searchParams.delete('s');
      coverUrl.hash = 'cover';
      location.assign(coverUrl);
      return;
    }
    if (curtain && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame.inert = true;
      curtain.hidden = false;
      frame.classList.add('is-curtain-up');   // the curtain is up: styles that depend on it key on the frame, not :has()
      // Switch under solid black. Returning control does not depend on a compositor animation finishing.
      pickerTimer = setTimeout(returnToRecapCover, 400);
      curtainTimer = setTimeout(finishClose, 1400);
    } else finishClose();
    stopStory();
  });
  function startStory(index = 0) {
    clearRecapProgress();
    if (slides[index].matches('.intro-film')) prepareOpeningCuts();
    // Straight back to the start: .snap turns the slide transition off, so the slides in between
    // don't sweep past on the way. It stays on until the next frame, which is when the finale
    // backdrop (slides.js) has gone too.
    sound.begin(videoOf(index), slides[index].querySelector('.moment-cut video'));   // unlock on the tap
    frame.classList.add('snap');
    if (clipEl) frame.classList.add('intro');
    introRunning = false;
    closed = false;
    playedCuts.clear();
    go(index, true);
    requestAnimationFrame(() => requestAnimationFrame(() => frame.classList.remove('snap')));
    // Keep the football cover's running animations matched while its opacity fades.
    if (theme) frame.classList.replace('is-picking', 'opening-leaving');
    else frame.classList.remove('is-picking');
    setTimeout(comb.stop, 700);
    if (clipEl) runIntro();
    else if (!theme?.openChapterShare) {
      clearTimeout(shareTimer);
      shareTimer = setTimeout(async () => {
        await shareCard.prepare();
        if (theme?.fanShare) shareTimer = setTimeout(() => shareCard.prepare('fan'), 700);
      }, 1200);
    }
  }
  let shareTimer = 0;
  frame.querySelectorAll('.choice').forEach(btn => btn.addEventListener('click', () => startStory()));

  document.addEventListener('touchstart', () => {}, { passive: true });
  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('page-hidden', document.hidden);
    if (slides[cur].matches('.intro-film') && !openingFallback) {
      const film = videoOf(cur);
      if (document.hidden || paused || closed) film?.pause(); else if (!film?.ended) playChapterVideo(film);
    }
    if (openingCutVideo) paused || closed || document.hidden ? openingCutVideo.pause() : playOpeningCut();
    const handoff = handoffVideoOf(cur);
    if (handoff && !handoff.ended && !handoffFallback) paused || document.hidden ? handoff.pause() : playHandoff(handoff);
    last = null;
    if (document.hidden) stopTick();
    else requestTick();
  });
  if (shared) {
    // Shared links stay on one slide. Some slides can still advance their own content.
    if (!slides[sharedIndex].hasAttribute('data-shared-auto')) slides[sharedIndex].setAttribute('data-hold', '');
    frame.classList.add('shared');
    history.replaceState(null, '', shareUrl());   // tidy the address (older links carry c=1)
    closed = false;
    go(sharedIndex);
    if (!theme?.openChapterShare) setTimeout(() => shareCard.prepare('season', SHARE_SOON), 1500);
  } else if (recovery && !clipEl) {
    document.documentElement.classList.remove('is-loading');
    dispatchEvent(new Event('wrappedopeningloaded'));
    if (interruptions >= 2) {
      window.storyPerf?.lower('chapter-recovery', 0);
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.className = 'recap-recovery-skip';
      skip.textContent = recoveryIndex < slides.length - 1 ? 'Skip this chapter' : 'Back to start';
      skip.addEventListener('click', () => {
        skip.remove();
        if (recoveryIndex < slides.length - 1) go(recoveryIndex + 1, true, false, true);
        else { clearRecapProgress(); stopStory(); returnToRecapCover(); }
      });
      frame.append(skip);
      frame.addEventListener('slideleave', ({detail}) => {
        if (detail === slides[recoveryIndex]) skip.remove();
      });
    }
    // Apply choices before the destination's first render. Suppress writes until that chapter enters.
    closed = true;
    theme.jerseyProgress?.restore(recovery.jersey);
    theme.loadoutProgress?.restore(recovery.loadout);
    closed = false;
    sound.begin(null);
    frame.classList.add('snap');
    go(recoveryIndex, true, false, true);
    requestAnimationFrame(() => requestAnimationFrame(() => frame.classList.remove('snap')));
  } else {
    if (theme) closed = true;
    go(0);
    stopStory();
    showPicker();
    if (!theme) focusPicker();
  }
  requestTick();
})();
