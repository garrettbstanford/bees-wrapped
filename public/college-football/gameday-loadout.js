(() => {
  const season = window.footballSeason;
  const slide = document.querySelector('.s-loadout');
  if (!slide) return;
  const settings = season.gamedayLoadout;
  if (settings === false) {
    slide.remove();
    return;
  }

  const base = document.currentScript.src;
  const shared = (label, filename) => ({ label, image: 'art/loadout/' + filename + '.webp' });
  const fanCave = shared('Fan Cave', 'fan-cave');
  const tailgate = shared('Tailgate', 'tailgate');
  const stages = [
    {
      key: 'locations', heading: 'Where are you watching\nthe big game?',
      defaults: [
        { label: 'Stadium', image: season.artwork?.openingStadium || season.artwork?.stadium },
        fanCave, tailgate,
      ],
    },
    {
      key: 'snacks', heading: 'What are you snacking on?',
      defaults: [shared('Popcorn', 'popcorn'), shared('Loaded Nachos', 'nachos'), shared('Hot Dog', 'hot-dog')],
    },
    {
      key: 'gear', heading: 'What are you bringing?',
      defaults: [
        { ...shared('Foam Finger', 'foam-finger'), theme: 'foam' },
        { ...shared('Blanket', 'blanket'), theme: 'blanket' },
        season.chapters?.jersey === false ? shared('Rally Towel', 'towel') : { label: 'Uniform', uniform: true },
      ],
    },
  ];
  for (const stage of stages) {
    const custom = settings?.[stage.key] ?? [];
    const defaults = stage.key === 'locations' && custom.length && settings.replaceStadium
      ? stage.defaults.slice(1) : stage.defaults;
    const labels = new Set();
    stage.options = [...custom, ...defaults].flatMap(option => {
      const label = option?.label?.trim();
      const key = label?.toLowerCase();
      if (!key || labels.has(key)) return [];
      labels.add(key);
      const art = stage.key === 'locations' && key === 'fan cave' ? fanCave : option;
      return [{label, image:art.image ? new URL(art.image, base).href : '', theme:art.theme, uniform:art.uniform}];
    }).slice(0, 3);
  }

  const frame = slide.closest('.frame');
  const intro = slide.querySelector('.loadout-intro');
  const introContinue = slide.querySelector('.loadout-intro-continue');
  const stopwatch = intro.querySelector('.loadout-stopwatch video');
  const content = slide.querySelector('.loadout-content');
  const heading = slide.querySelector('h3');
  const question = heading.querySelector('.loadout-question-text');
  const markerSlot = heading.querySelector('.loadout-marker');
  const choiceName = slide.querySelector('.loadout-choice-name');
  const scene = slide.querySelector('.loadout-scene');
  let currentCard = scene.querySelector('.loadout-current-card');
  let underCard = scene.querySelector('.loadout-under-card');
  let location = currentCard.querySelector('img');
  let underLocation = underCard.querySelector('img');
  const items = slide.querySelector('.loadout-items');
  const browser = slide.querySelector('.loadout-browser');
  const dots = slide.querySelector('.loadout-dots');
  const post = slide.querySelector('.loadout-result-post');
  const postTitle = post.querySelector('.loadout-result-title');
  const postVenue = post.querySelector('.loadout-post-venue');
  const resultActions = slide.querySelector('.loadout-result-actions');
  const postItems = post.querySelector('.loadout-post-items');
  const gestureHint = browser.querySelector('.loadout-gesture');
  const back = slide.querySelector('.loadout-back');
  const hit = slide.querySelector('.loadout-hit');
  const locationDemo = slide.querySelector('.loadout-location-demo');
  const demoHand = locationDemo.querySelector('.loadout-demo-hand');
  const demoHeart = locationDemo.querySelector('.loadout-demo-heart');
  const [demoOutline, demoKnuckles] = demoHand.children;
  const uniformSource = frame.querySelector('.jersey-uniform');
  // motion is only listened to; the setting is read from a list of its own. In Chrome a read between a change and its
  // event (in a frame callback, a drag or an animation's end) takes the event from the list it reads, and the
  // listeners would never hear of the change.
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const motionNow = matchMedia('(prefers-reduced-motion: no-preference)');
  // The scene's size, kept by an observer: a drag reads it every frame, just after moving things, where asking the
  // page would make it lay itself out again first.
  const sceneSize = {width:0, height:0};
  new ResizeObserver(([{contentRect}]) => {
    sceneSize.width = contentRect.width;
    sceneSize.height = contentRect.height;
  }).observe(scene);
  const sceneWidth = () => sceneSize.width || scene.clientWidth;
  const choices = [0, 0, 0];
  let step = 0;
  let preview = 0;
  let locationDrag;
  let locationSettle = [];
  let ringPosition = 0, ringTarget = 0, ringFrame;
  let demoTimer, demoFrame, demoDismissed = false, selectDemoSeen = false;
  let swipeDemoCompleted = false;
  let introSeen = false;
  let press, lastTap, backTimer;
  let marker, lastQuestionLetter, questionTimer, selectionDemoPending = false;
  let hintTimer, hintHideTimer, locationHintTimer, hintsStarted = false;

  // All delays and JS-driven motion use time spent playing this chapter. A
  // parked clock schedules no frames or timeouts while another chapter is up.
  const clock = (() => {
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
    return {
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
  })();
  let onChapter = false, initialized = false, nextStep = null, playing = false;
  // Animations held still for a while, each set to start again together: everything in the chapter while it is
  // paused or off screen, the intro while its stopwatch clip loads, and the questions while one step fades out.
  // Held one by one, where a class on the chapter pausing everything under it would restyle every element.
  function holdAnimations(animations, held, except = () => false) {
    for (const animation of animations) {
      const target = animation.effect?.target;
      if (!target || except(target) || animation.playState !== 'running') continue;
      // Keep the frame showing now, so a reveal cannot advance one more frame.
      const time = animation.currentTime;
      animation.pause();
      if (time != null) animation.currentTime = time;
      held.add(animation);
    }
  }
  function releaseAnimations(held) {
    for (const animation of held) if (animation.playState === 'paused') animation.play();
    held.clear();
  }
  const heldForPause = new Set(), heldForWatch = new Set(), heldForStep = new Set();
  // The presentation's fade and the slide's own travel belong to the recap.
  const notHeld = target => target === slide || target.classList.contains('loadout-presentation');
  function syncPlayback() {
    const wasPlaying = playing;
    playing = onChapter && !document.hidden && !frame.matches('.paused,.is-picking') &&
      !document.documentElement.classList.contains('is-loading');
    clock.play(playing);
    if (playing && !wasPlaying) releaseAnimations(heldForPause);
    else if (!playing && wasPlaying) holdAnimations(slide.getAnimations({subtree:true}), heldForPause, notHeld);
    syncStopwatch();
    syncVenues();
  }

  const roomUrl = new URL(fanCave.image, base).href;
  const sharedRoom = stages[0].options.find(option => option.image === roomUrl);
  const tailgateUrl = new URL(tailgate.image, base).href;
  const sharedTailgate = stages[0].options.find(option => option.image === tailgateUrl);
  const stadium = stages[0].options.find(option => option.label.toLowerCase() === 'stadium')
    ?? (settings?.replaceStadium && settings.locations?.length && stages[0].options.find(option =>
      option !== sharedRoom && option !== sharedTailgate && option.label === settings.locations[0].label?.trim()));
  let roomReady, tailgateReady, stadiumReady, result;
  function loadResult() {
    return result ??= import(new URL('gameday-result.js', base)).then(({setupGamedayResult}) =>
      setupGamedayResult(slide, season, async () => {
        const gear = stages[2].options[choices[2]];
        if (gear.theme) await getTeamGearArt(gear).catch(() => null);
        if (postVenue.closest('.is-stadium')) return stadiumReady;
        if (postVenue.closest('.is-shared-fan-cave')) return roomReady;
        if (postVenue.closest('.is-shared-tailgate')) return tailgateReady;
      }));
  }

  const markerReady = import(new URL('animated-marker.js', base)).then(({createAnimatedMarker}) => {
    marker = createAnimatedMarker({
      color:'currentColor',
      clock,
    });
    markerSlot.append(marker.svg);
  }, () => {});

  function playQuestionMarker() {
    const letter = lastQuestionLetter;
    markerReady.then(() => {
      if (letter !== lastQuestionLetter || nextStep !== null || heading.hidden || content.inert) return;
      if (!motionNow.matches) {
        marker?.play();
      } else if (content.classList.contains('is-presenting-question')) {
        const dock = () => content.classList.add('is-docking-question');
        if (marker) marker.play(dock);
        else dock();
      }
    });
  }

  function finishQuestionPresentation() {
    if (nextStep !== null) return;
    clock.cancel(questionTimer);
    content.classList.remove('is-presenting-question', 'is-docking-question', 'is-revealing-choices');
    dots.inert = false;
    if (stages[step]) {
      hintsStarted = true;
      resetGestureHint();
      if (step === 0) locationHintTimer = clock.after(() => showGestureHint(true), 10000);
    }
    if (selectionDemoPending) {
      selectionDemoPending = false;
      showSelectionDemo();
    } else {
      scheduleLocationDemo(240);
    }
  }

  function revealPresentedQuestion() {
    if (nextStep !== null) return;
    if (!stages[step]) {
      content.classList.add('is-result-ready');
      finishQuestionPresentation();
      slide.dispatchEvent(new CustomEvent('chapterreveal', { bubbles:true, detail:.8 }));
      return;
    }
    if (!motionNow.matches) {
      playQuestionMarker();
      finishQuestionPresentation();
      return;
    }
    content.classList.add('is-revealing-choices');
  }

  function presentQuestion() {
    clock.cancel(questionTimer);
    if (content.inert) return;
    if (!motionNow.matches) {
      revealPresentedQuestion();
      return;
    }
    if (stages[step]) {
      const scale = Math.min(1.8, (content.clientWidth - 24) / heading.offsetWidth);
      heading.style.setProperty('--loadout-question-scale', scale);
    } else {
      const title = postTitle.getBoundingClientRect();
      const bounds = content.getBoundingClientRect();
      const offset = bounds.top + bounds.height * .46 - (title.top + title.height / 2);
      postTitle.style.setProperty('--loadout-result-title-shift', `${offset}px`);
    }
    dots.inert = true;
    content.classList.add('is-presenting-question');
    // A missed or cancelled title animation must never leave the items and browse controls hidden.
    questionTimer = clock.after(function recoverPresentation() {
      if (!content.classList.contains('is-presenting-question') || nextStep !== null) return;
      if (!stages[step]) { revealPresentedQuestion(); return; }
      if (content.classList.contains('is-revealing-choices')) { finishQuestionPresentation(); return; }
      if (content.classList.contains('is-docking-question')) revealPresentedQuestion();
      else content.classList.add('is-docking-question');
      questionTimer = clock.after(recoverPresentation, 1200);
    }, 3600);
  }

  heading.addEventListener('animationstart', event => {
    // Every level lands the letters with intro-letter-in, their color and bloom in animations of their own
    // (gameday-loadout.css).
    if (event.animationName === 'intro-letter-in' && event.target === lastQuestionLetter) {
      clock.whenPlaying(playQuestionMarker);
    }
  });
  heading.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-question-dock') clock.whenPlaying(() => {
      if (content.classList.contains('is-docking-question')) revealPresentedQuestion();
    });
  });
  postTitle.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-result-title-dock') clock.whenPlaying(() => {
      if (!stages[step] && content.classList.contains('is-presenting-question')) revealPresentedQuestion();
    });
  });
  dots.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-dots-reveal') clock.whenPlaying(() => {
      if (content.classList.contains('is-revealing-choices')) finishQuestionPresentation();
    });
  });
  locationDemo.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-select-demo-out') clock.whenPlaying(stopLocationDemo);
  });

  function buildTitleLetters(text, index = 0, className = 'opening-letter') {
    return Array.from(text, character => {
      if (character === ' ') return document.createTextNode(' ');
      const letter = document.createElement('span');
      letter.className = className;
      letter.textContent = character;
      if (className === 'pack-char') letter.dataset.char = character;
      letter.style.setProperty(className === 'pack-char' ? '--char-index' : '--i', index++);
      return letter;
    });
  }

  function setAnimatedText(target, text, letterIndex = 0) {
    const words = text.split(' ').flatMap((value, index) => {
      const word = document.createElement('span');
      word.className = 'loadout-letter-word';
      const letters = buildTitleLetters(value, letterIndex);
      letterIndex += letters.length;
      word.append(...letters);
      return index ? [document.createTextNode(' '), word] : [word];
    });
    target.replaceChildren(...words);
    return letterIndex;
  }

  for (const word of intro.querySelectorAll('.loadout-time-words > span,.loadout-intro-kicker > span,.loadout-title-word')) {
    word.replaceChildren(...buildTitleLetters(word.textContent));
  }
  for (const cue of [introContinue.querySelector('.pack-instruction'), ...locationDemo.querySelectorAll('.loadout-demo-cue')]) {
    cue.replaceChildren(...buildTitleLetters(cue.textContent, 0, 'pack-char'));
  }
  function setGestureHint(visible) {
    gestureHint.classList.toggle('is-visible', visible);
    gestureHint.setAttribute('aria-hidden', String(!visible));
  }

  function resetGestureHint() {
    clock.cancel(hintTimer);
    clock.cancel(hintHideTimer);
    setGestureHint(hintsStarted && step === 1);
    if (hintsStarted && step === 0) hintTimer = clock.after(showGestureHint, 4000);
  }

  function showGestureHint(locationReminder = false) {
    if (!hintsStarted) return;
    clock.cancel(hintTimer);
    if ((!locationReminder && press) || !locationDemo.hidden) {
      if (locationReminder) locationHintTimer = clock.after(() => showGestureHint(true), 250);
      else hintTimer = clock.after(showGestureHint, 250);
      return;
    }
    if (gestureHint.classList.contains('is-visible')) return;
    setGestureHint(true);
    hintHideTimer = clock.after(resetGestureHint, 2600);
  }

  function stopGestureHints() {
    hintsStarted = false;
    clock.cancel(locationHintTimer);
    resetGestureHint();
  }

  content.addEventListener('pointerdown', resetGestureHint);
  content.addEventListener('pointerup', resetGestureHint);

  async function loadArt(path) {
    if (!path) return null;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = new URL(path, base).href;
    return image.decode().then(() => image, () => null);
  }

  // Pictures the venues are built from are read as pixels. Fetched as a file and decoded from that, they are
  // decoded off the page's own thread; an <img> drawn to a canvas is decoded on it, at that moment. Given a height,
  // the picture is also shrunk to it as it arrives, in one short moment on the page's thread.
  function loadPixels(path, height) {
    if (!path) return Promise.resolve(null);
    if (!window.createImageBitmap) return loadArt(path);
    return fetch(new URL(path, base))
      .then(response => response.ok ? response.blob() : Promise.reject(response.status))
      .then(picture => createImageBitmap(picture, height ? {resizeHeight:height, resizeQuality:'medium'} : {}))
      .catch(() => loadArt(path));
  }

  let artModule;
  // The venue work hurries while the chapter is showing, and waits while the viewer drags a card or the ring (not
  // while the swipe demo drags one: that repeats for as long as the viewer stays at the venue question).
  const artTools = () => import(new URL('loadout-art.js', base)).then(module => {
    if (!artModule) module.pace({urgent:() => onChapter,
      busy:() => onChapter && (press?.axis === 'horizontal' || Boolean(locationDrag && locationDemo.hidden))});
    return artModule = module;
  });

  async function encodeArt(canvas, quality) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    return blob ? URL.createObjectURL(blob) : null;
  }

  // ---------- The venues in motion ----------
  const views = [currentCard, underCard].map(card => card.querySelector('.loadout-location-view'));
  const postView = postVenue.parentElement;
  views.push(postView);
  const venueSyncs = new Set();
  function syncVenues() {
    for (const sync of venueSyncs) sync();
  }
  // The venue shows through the intro once its backdrop starts to clear.
  let sceneShown = false;
  function viewShown(view) {
    if (view === postView) return content.classList.contains('is-result-ready');
    return (sceneShown || intro.hidden) && !view.parentElement.hidden;
  }
  // In focus: the venue question once it has docked, and the finished post. Behind the questions after it, and
  // behind the post, the venue is blurred. A venue being swiped away, or swiped in, is not looked at closely either.
  function viewSharp(view) {
    if (view === postView) return true;
    return step === 0 && !content.inert && !scene.classList.contains('is-location-dragging') &&
      (!content.classList.contains('is-presenting-question') || content.classList.contains('is-docking-question'));
  }
  // How a venue's moving picture draws in a view now: false leaves it as it is, 'still' shows it at rest (reduced
  // motion), 0 holds it where it is (drawn once if it never was), and a number keeps it moving at that many frames
  // a second. It moves only where it can be seen, while the chapter plays. Below the top level it holds still where
  // it is not in focus (a blur over it would be drawn again for each of its frames, and a swipe wants every frame
  // for the cards) and its slow drift moves at 20 frames a second; a weak phone holds every venue still.
  function venueDrawing(view) {
    if (!motionNow.matches) return 'still';
    if (!viewShown(view)) return false;
    const perf = window.storyPerf;
    if (!playing || perf?.low) return 0;
    return !perf || perf.high ? 30 : viewSharp(view) ? 20 : 0;
  }

  async function installVenue(venue, sceneArt) {
    if (!sceneArt) return;
    // The encoder copies the finished picture back from where it was drawn, a large copy, in a moment of its own. It
    // takes that copy at once, so the venue can start to move straight after.
    await (await artTools()).spareTime();
    const encoded = encodeArt(sceneArt.canvas, .9);
    if (sceneArt.drawFrame || sceneArt.syncVideo) playVenue(venue, sceneArt);
    const decorated = await encoded;
    if (!decorated) return;
    // The dressed picture is also what its soft edges are made from.
    const [still] = await Promise.all([loadArt(decorated), edgeCopy(decorated)]);
    if (!still) { URL.revokeObjectURL(decorated); return; }
    edgeSources.set(venue, decorated);
    for (const view of views) paintEdge(view);
    if (initialized) await new Promise(resolve => clock.whenPlaying(resolve));
    const original = venue.image;
    venue.image = decorated;
    venueByImage.set(decorated, venue);
    for (const image of [location, underLocation, postVenue]) {
      if (image.src !== original) continue;
      // The moving venue covers its picture; a still one crossfades to its dressed copy.
      const covered = image.parentElement.querySelector('.loadout-venue-motion');
      if (motionNow.matches && !covered && image.complete && image.naturalWidth && image.getClientRects().length) {
        const previous = image.cloneNode(false);
        previous.classList.add('loadout-previous-art');
        previous.addEventListener('animationend', () => previous.remove(), {once:true});
        image.parentElement.append(previous);
      }
      image.src = decorated;
    }
  }

  function playVenue(venue, {canvas, drawFrame, syncVideo}) {
    // The image behind this canvas is also the still used by the PNG exporter.
    canvas.className = 'loadout-venue-motion ' + (venue === sharedRoom ? 'loadout-room-motion' : 'loadout-tailgate-motion');
    canvas.setAttribute('aria-hidden', 'true');
    let request = 0, last = null, elapsed = 0, rate = 0, followed = 0, unfollowed = 0;
    // Its soft edge moves with it, once it has moved from the still picture the edge was first made from: from
    // every third frame at 30 a second, every second at 20 (ten times a second, which carries the blurred drift at
    // the sides), each time with a few small draws. Most of that is the first, from the frame: the frame is drawn
    // out then instead of when the page next paints, so it moves work more than it adds. Frames that come slower
    // than asked for keep that share, so a phone short of time spends no more of it on the edge.
    const follow = () => {
      followed = elapsed;
      unfollowed = 0;
      followMotion(canvas.parentElement, canvas);
    };
    function tick(now) {
      if (last === null || now - last >= 1000 / rate - 2.5) {
        elapsed += last === null ? 0 : Math.min(now - last, 100) / 1000;
        drawFrame(elapsed);
        last = now;
        if (elapsed && ++unfollowed >= Math.round(rate / 10)) follow();
      }
      request = requestAnimationFrame(tick);
    }
    function sync() {
      let target = content.classList.contains('is-result-ready') ? postVenue : location;
      if (step === 0 && !isVenue(target, venue) && !underCard.hidden) target = underLocation;
      const mode = venueDrawing(target.parentElement);
      const visible = isVenue(target, venue) && mode !== 'still' && !content.inert;
      const shownIn = canvas.parentElement;
      if (visible && drawFrame && canvas.parentElement !== target.parentElement) target.after(canvas);
      if (!visible) canvas.remove();
      // The view it left may already follow the venue that came in (a drag turned back): that edge stays.
      if (shownIn && shownIn !== canvas.parentElement && following.get(shownIn) === canvas) stopFollowing(shownIn);
      rate = visible && typeof mode === 'number' ? mode : 0;
      // Held where it stands, in a new view or the same one, its edge shows the frame it holds.
      if (elapsed && canvas.parentElement && (canvas.parentElement !== shownIn || !rate && followed !== elapsed)) follow();
      syncVideo?.(visible ? target : null, rate > 0);
      if (rate && drawFrame) {
        if (!request) request = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(request);
        request = 0;
        last = null;
      }
    }
    venueSyncs.add(sync);
    sync();
  }
  const venueByImage = new Map(stages[0].options.filter(option => option.image).map(option => [option.image, option]));
  const isVenue = (image, venue) => venueByImage.get(image.src) === venue;
  const venueWatch = new MutationObserver(records => {
    syncVenues();
    for (const {target} of records) if (target.localName === 'img') paintEdgeSoon(target.parentElement);
  });
  for (const target of [slide, content, scene, currentCard, underCard]) {
    venueWatch.observe(target, {attributes:true, attributeFilter:['class','hidden','inert']});
  }
  for (const image of [location, underLocation, postVenue]) {
    venueWatch.observe(image, {attributes:true, attributeFilter:['src']});
  }
  motion.addEventListener('change', syncVenues);
  window.storyPerf?.onChange(syncVenues);

  // ---------- Soft edges ----------
  // The venue goes a little soft toward the sides of its frame (loadout-art.js): a small blurred copy of it, faded in
  // toward the edges, lies over each view. A still venue's is made once for its picture and the view's size
  // (softEdge, a slice at a time); a moving venue's is drawn again from its frames as it draws them (liveEdge). A
  // view that shows before its still edge is made has one drawn the moving venue's way meanwhile.
  const edgeSources = new Map();   // venue → its dressed picture, once there is one
  const edgeCache = new Map();     // what an edge was made from → the edge, once made
  const edgeFits = new Map();      // view → how its edge lies over it
  const edgeWants = new Map();     // view → the still edge it wants, what that is made from, and what of it is drawn
  const following = new Map();     // view → the moving venue its edge follows
  const quickEdges = new Map();    // how an edge lies over a view → the liveEdge that draws it there
  const edges = new Map(views.map(view => {
    const edge = document.createElement('canvas');
    edge.className = 'loadout-venue-edge';
    edge.setAttribute('aria-hidden', 'true');
    edge.hidden = true;
    view.append(edge);
    return [view, edge];
  }));
  // Edges are at most 384 pixels long: they are drawn from a copy of the picture not much larger, decoded away from
  // the page's thread where the browser can, shrunk as it arrives, and kept instead of the picture itself.
  const edgeCopyHeight = 576;
  const edgeCopies = new Map();       // picture → its small copy, on its way
  const edgeCopiesMade = new Map();   // picture → its small copy, once there
  function edgeCopy(path) {
    if (!edgeCopies.has(path)) edgeCopies.set(path, loadPixels(path, edgeCopyHeight).then(picture => {
      if (!picture || picture.height <= edgeCopyHeight * 1.1) return picture;
      // A browser that would not shrink it: shrink it here, once, and let the large copy go.
      const scale = edgeCopyHeight / picture.height;
      const copy = artModule.canvasAt(Math.max(1, Math.round(picture.width * scale)), edgeCopyHeight);
      const ink = copy.getContext('2d');
      ink.imageSmoothingQuality = 'high';
      ink.drawImage(picture, 0, 0, copy.width, copy.height);
      picture.close?.();
      return copy;
    }).then(copy => {
      if (copy) edgeCopiesMade.set(path, copy);
      return copy;
    }));
    return edgeCopies.get(path);
  }
  function edgeGeometry(view) {
    // A card's frame is the scene; a view can be zoomed past it and anchored off its left edge.
    const frameBox = view === postView ? view.parentElement : scene;
    const style = getComputedStyle(view);
    const zoom = parseFloat(style.getPropertyValue('--venue-zoom')) || 1;
    const anchor = parseFloat(style.getPropertyValue('--venue-anchor-x')) || 0;
    const frameWidth = frameBox.clientWidth, frameHeight = frameBox.clientHeight;
    return {frameWidth, frameHeight, frameX:(1 - zoom) * anchor * frameWidth, frameY:0,
      viewWidth:frameWidth * zoom, viewHeight:frameHeight * zoom};
  }
  function paintEdge(view) {
    const edge = edges.get(view), image = view.querySelector('img');
    const venue = venueByImage.get(image.src);
    const geometry = artModule && image.getAttribute('src') && !image.hidden && edgeGeometry(view);
    if (!geometry?.frameWidth || !geometry.frameHeight) {
      edge.hidden = true;
      delete edge.dataset.made;
      edgeFits.delete(view);
      edgeWants.delete(view);
      return;
    }
    const style = getComputedStyle(image);
    const align = style.objectPosition.split(' ').map(value => parseFloat(value) / 100);
    const fit = Object.values(geometry).map(Math.round).join() + ';' + align;
    if (edgeFits.get(view)?.key !== fit) {
      edgeFits.set(view, {key:fit, geometry, align});
      const moving = following.get(view);
      if (moving) followMotion(view, moving);
    }
    // A venue already dressed draws its edge from the dressed picture, which is never dimmed.
    const source = edgeSources.get(venue);
    const dim = !source && /brightness\(([\d.]+)\)/.exec(style.filter)?.[1];
    const key = [source ? venue.label : image.src, dim, fit].join();
    if (edge.dataset.made === key) return;
    // The same venue keeps its old edge until the new one is ready; another venue's goes at once (where it shows, a
    // stand-in follows straight after).
    if (edge.dataset.venue !== venue?.label && !following.has(view)) edge.hidden = true;
    edge.dataset.made = key;
    edge.dataset.venue = venue?.label ?? '';
    const want = {path:source ?? image.src, dim, made:false, standIn:false};
    edgeWants.set(view, want);
    if (!edgeCache.has(key)) edgeCache.set(key, makeEdge(want.path, geometry, align, dim));
    edgeCache.get(key).then(made => {
      if (!made || edgeWants.get(view) !== want) return;
      want.made = true;
      if (following.has(view)) return;
      edge.width = made.width;
      edge.height = made.height;
      edge.getContext('2d').drawImage(made, 0, 0);
      edge.hidden = false;
    });
    standInSoon(view);
  }
  // A venue's picture as its edges are made from it.
  function drawEdgePicture(ink, source, width, height, [alignX = .5, alignY = .5], dim) {
    artModule.drawCover(ink, source, 0, 0, width, height, alignX, alignY);
    if (!dim) return;
    // The plain room shows dimmed until it is lit (gameday-loadout.css).
    const operation = ink.globalCompositeOperation;
    ink.globalCompositeOperation = 'multiply';
    ink.fillStyle = `rgb(${[dim, dim, dim].map(value => value * 255).join(' ')})`;
    ink.fillRect(0, 0, width, height);
    ink.globalCompositeOperation = operation;
  }
  async function makeEdge(path, geometry, align, dim) {
    const source = await edgeCopy(path);
    if (!source) return null;
    return artModule.softEdge((ink, width, height) => drawEdgePicture(ink, source, width, height, align, dim),
      geometry.viewWidth, geometry.viewHeight, geometry);
  }
  // Edges drawn the quick way (liveEdge), kept for the few ways an edge last lay over a view (each venue's zoom in a
  // card, the post's).
  function quickEdge({key, geometry}) {
    const drawer = quickEdges.get(key) ?? artModule.liveEdge(geometry.viewWidth, geometry.viewHeight, geometry);
    quickEdges.delete(key);
    quickEdges.set(key, drawer);
    if (quickEdges.size > 4) quickEdges.delete(quickEdges.keys().next().value);
    return drawer;
  }
  // The edge of a view a moving venue shows in, drawn from the frame it has just drawn (or holds).
  function followMotion(view, canvas) {
    const fit = edgeFits.get(view), edge = edges.get(view);
    if (!fit || !edge) return;
    following.set(view, canvas);
    quickEdge(fit).paint(edge, (ink, width, height) => artModule.drawCover(ink, canvas, 0, 0, width, height, ...fit.align));
    edge.hidden = false;
  }
  // A still edge is the work of many slices, which come only as the page can spare them: seldom while a card is
  // swiped or the chapter arrives. A view that shows, or is about to (the card a swipe brings in, the venue as the
  // intro clears), before its edge is made has one drawn the quick way from the same small copy in the meantime:
  // within a level or so of the one that replaces it, for a few milliseconds.
  const standInsDue = new Set();
  function standInSoon(view) {
    if (!standInsDue.size) queueMicrotask(standIn);
    standInsDue.add(view);
  }
  function standIn() {
    for (const view of standInsDue) {
      const want = edgeWants.get(view), fit = edgeFits.get(view);
      if (!want || want.made || want.standIn || following.has(view) || !onChapter || !viewShown(view)) continue;
      const copy = edgeCopiesMade.get(want.path);
      if (!copy) {
        edgeCopy(want.path).then(copy => copy && standInSoon(view));
        continue;
      }
      want.standIn = true;
      const edge = edges.get(view);
      quickEdge(fit).paint(edge, (ink, width, height) => drawEdgePicture(ink, copy, width, height, fit.align, want.dim));
      edge.hidden = false;
    }
    standInsDue.clear();
  }
  // The small copies of the venues a swipe can bring in are asked for once the venue shows, ready for their stand-ins
  // by the first swipe or swipe demo: not as the chapter arrives, since each is shrunk on the page's thread as it
  // comes in.
  let venuesCopied = false;
  venueSyncs.add(() => {
    for (const view of views) standInSoon(view);
    if (venuesCopied || !artModule || !onChapter || !(sceneShown || intro.hidden)) return;
    venuesCopied = true;
    for (const venue of stages[0].options) if (venue.image && !edgeSources.has(venue)) edgeCopy(venue.image);
  });
  // Once it leaves, the view's picture is still again, and so is its edge.
  function stopFollowing(view) {
    if (!following.delete(view)) return;
    delete edges.get(view).dataset.made;
    paintEdge(view);
  }
  // The other venues' edges, made while the first one is up, so a swipe finds them ready. The card that waits
  // under the one in front lends its style for each.
  async function prepareEdges() {
    await artTools();
    for (const venue of stages[0].options) {
      if (step !== 0 || !underCard.hidden || locationDrag || nextStep !== null) return;
      if (!venue.image || location.src === venue.image) continue;
      setVenue(underLocation, venue);
      paintEdge(underLocation.parentElement);
      await edgeCache.get(edges.get(underLocation.parentElement).dataset.made);
    }
  }
  // A view not yet shown (the chapter's entrance, behind its intro) is measured with the next frame, which works
  // out the chapter's new styles anyway, rather than at once, which would work them out twice. One that shows
  // is measured at once: its new picture should not show for a frame with the old one's edge.
  const edgesDue = new Set();
  let edgeFrame = 0;
  function paintEdgeSoon(view) {
    if (viewShown(view)) {
      paintEdge(view);
      return;
    }
    edgesDue.add(view);
    edgeFrame ||= requestAnimationFrame(() => {
      edgeFrame = 0;
      for (const view of edgesDue) paintEdge(view);
      edgesDue.clear();
    });
  }
  const edgeResize = new ResizeObserver(() => { for (const view of views) paintEdge(view); });
  edgeResize.observe(scene);
  edgeResize.observe(postView.parentElement);

  const gearArt = new Map();

  function getTeamGearArt(option) {
    if (!gearArt.has(option)) gearArt.set(option, renderTeamGear(option));
    return gearArt.get(option);
  }

  async function renderTeamGear(option) {
    const [art, {slicer}] = await Promise.all([loadPixels(option.image), artTools()]);
    if (!art) return null;
    const pause = slicer();
    await pause();
    const canvas = document.createElement('canvas');
    canvas.width = art.width;
    canvas.height = art.height;
    const ink = canvas.getContext('2d', { willReadFrequently:true });
    const { red, deep = red, paper = '#fff' } = season.colors;
    const foam = option.theme === 'foam';
    const colors = [deep, red, paper].map(color => {
      ink.clearRect(0, 0, 1, 1);
      ink.fillStyle = color;
      ink.fillRect(0, 0, 1, 1);
      return ink.getImageData(0, 0, 1, 1).data;
    });
    ink.clearRect(0, 0, 1, 1);
    ink.drawImage(art, 0, 0);
    await pause();
    const pixels = ink.getImageData(0, 0, canvas.width, canvas.height);
    const midtone = foam ? .24 : .42;
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (i % 65536 === 0) await pause();
      if (!pixels.data[i + 3]) continue;
      const light = (.2126 * pixels.data[i] + .7152 * pixels.data[i + 1] + .0722 * pixels.data[i + 2]) / 255;
      const tone = light < midtone ? 0 : 1;
      const blend = tone ? (light - midtone) / (1 - midtone) : light / midtone;
      for (let channel = 0; channel < 3; channel++) {
        pixels.data[i + channel] = colors[tone][channel] * (1 - blend) + colors[tone + 1][channel] * blend;
      }
    }
    ink.putImageData(pixels, 0, 0);
    if (foam) {
      const mark = await loadArt(season.artwork?.emblem) ?? await loadArt(season.artwork?.openingEmblem);
      if (mark) {
        const size = Math.min(canvas.width * .3 / mark.width, canvas.height * .17 / mark.height);
        const width = mark.width * size, height = mark.height * size;
        ink.shadowColor = paper;
        ink.shadowBlur = 2;
        ink.drawImage(mark, canvas.width * .55 - width / 2, canvas.height * .78 - height / 2, width, height);
      }
    }
    return encodeArt(canvas, .9);
  }

  function optionImage(option) {
    const image = document.createElement('img');
    image.alt = '';
    image.draggable = false;
    image.addEventListener('load', () => clock.whenPlaying(() => {
      image.classList.add('is-art-ready');
      image.parentElement?.classList.add('has-art');
    }), {once:true});
    image.addEventListener('error', () => image.remove(), { once:true });
    if (option.theme) {
      getTeamGearArt(option).catch(() => null).then(src => { image.src = src || option.image; });
    } else image.src = option.image;
    return image;
  }

  function copyUniform(canvas) {
    if (!uniformSource?.hasAttribute('data-rendered')) return;
    // The editor centers the uniform inside a square with space around the garment.
    const size = uniformSource.width * .8;
    const offset = (uniformSource.width - size) / 2;
    canvas.width = canvas.height = 480;
    canvas.getContext('2d').drawImage(uniformSource, offset, offset, size, size, 0, 0, 480, 480);
    canvas.hidden = false;
    canvas.classList.add('is-art-ready');
    canvas.parentElement?.classList.add('has-art');
  }

  // The chosen-item shine needs the uniform as an image URL to mask its light to the garment.
  let uniformMask, uniformRefresh;
  function uniformMaskUrl(canvas) {
    return uniformMask ??= new Promise(resolve => canvas.toBlob(resolve))
      .then(blob => blob && URL.createObjectURL(blob));
  }

  uniformSource?.addEventListener('jerseyrendered', () => {
    uniformMask?.then(url => url && URL.revokeObjectURL(url));
    uniformMask = null;
    clock.cancel(uniformRefresh);
    if (slide.querySelector('.loadout-prop canvas')) uniformRefresh = clock.frame(() => {
      for (const canvas of slide.querySelectorAll('.loadout-prop canvas')) copyUniform(canvas);
      if (step === stages.length) loadResult().then(view => view.refresh());
    });
  });

  function setVenue(image, venue) {
    if (image.src !== venue.image) image.parentElement.querySelector('.loadout-previous-art')?.remove();
    const surface = image.closest('.loadout-location-card,.loadout-post-art');
    surface.classList.toggle('is-shared-fan-cave', venue === sharedRoom);
    surface.classList.toggle('is-shared-tailgate', venue === sharedTailgate);
    surface.classList.toggle('is-stadium', venue === stadium);
    if (!venue.image) {
      image.hidden = true;
      image.removeAttribute('src');
      return;
    }
    if (image.src === venue.image) {
      image.hidden = image.complete && !image.naturalWidth;
      return;
    }
    image.hidden = false;
    image.src = venue.image;
  }

  function createProp(option, kind) {
    const prop = document.createElement('div');
    prop.className = 'loadout-prop';
    prop.dataset.kind = kind;
    const label = document.createElement('span');
    setAnimatedText(label, option.label);
    prop.append(label);
    if (option.uniform) {
      const canvas = document.createElement('canvas');
      canvas.hidden = true;
      prop.prepend(canvas);
      copyUniform(canvas);
    } else if (option.image) {
      prop.prepend(optionImage(option));
    }
    return prop;
  }

  function paintItemRing(position) {
    ringPosition = position;
    const count = items.children.length;
    for (const [index, item] of Array.from(items.children).entries()) {
      const angle = (index + position) * 2 * Math.PI / count;
      const depth = (1 + Math.cos(angle)) / 2;
      const side = Math.sin(angle);
      item.style.setProperty('--ring-x', side);
      item.style.setProperty('--ring-lift', depth - 1);
      item.style.setProperty('--ring-scale', .39 + .61 * depth);
      item.style.opacity = .24 + .76 * depth ** 2;
      item.style.zIndex = Math.round(depth * 100);
    }
  }

  function settleItemRing() {
    clock.cancel(ringFrame);
    const start = ringPosition;
    if (!motionNow.matches || start === ringTarget) {
      paintItemRing(ringTarget);
      return;
    }
    const startTime = clock.now();
    function tick(now) {
      const time = motionNow.matches ? Math.min(1, (now - startTime) / 580) : 1;
      const spring = 1 - Math.exp(-7 * time) * (Math.cos(13 * time) + 7 / 13 * Math.sin(13 * time));
      paintItemRing(time === 1 ? ringTarget : start + (ringTarget - start) * spring);
      if (time < 1) ringFrame = clock.frame(tick);
    }
    ringFrame = clock.frame(tick);
  }

  function showItemRing(alreadyMounted) {
    const {options, key} = stages[step];
    if (!alreadyMounted) {
      clock.cancel(ringFrame);
      items.replaceChildren(...options.map(option => createProp(option, key)));
      ringTarget = -preview;
      paintItemRing(ringTarget);
      return;
    }
    // Pick the nearest equivalent slot, including when the carousel wraps.
    const count = options.length;
    const shift = ((preview + ringTarget) % count + count) % count;
    ringTarget += shift > count / 2 ? count - shift : -shift;
    settleItemRing();
  }

  function showScene() {
    const venue = stages[0].options[step === 0 ? preview : choices[0]];
    setVenue(location, venue);
    const sameStage = scene.dataset.stage === String(step);
    scene.dataset.stage = step;
    if (step > 0 && step < stages.length) {
      showItemRing(sameStage);
    } else {
      clock.cancel(ringFrame);
      items.replaceChildren();
      if (step === stages.length) {
        for (let index = 1; index < stages.length; index++) {
          const {options, key} = stages[index];
          postItems.append(createProp(options[choices[index]], key));
        }
        setVenue(postVenue, venue);
      }
    }
  }

  function setChoiceName(text, crossfade) {
    const previous = choiceName.lastElementChild;
    if (previous && crossfade && motionNow.matches && getComputedStyle(choiceName).visibility === 'visible') {
      previous.setAttribute('aria-hidden', 'true');
      previous.style.setProperty('--label-opacity', choiceName.style.opacity || 1);
      previous.classList.add('is-leaving');
      previous.addEventListener('animationend', event => {
        if (event.target === previous) previous.remove();
      });
    } else choiceName.replaceChildren();
    const label = document.createElement('span');
    label.className = 'loadout-choice-label';
    setAnimatedText(label, text);
    choiceName.append(label);
  }

  function showChoice({ keepName = false, crossfade = false } = {}) {
    const option = stages[step].options[preview];
    if (!keepName) setChoiceName(option.label, crossfade);
    hit.setAttribute('aria-label', `Lock in ${option.label}`);
    for (const [index, dot] of Array.from(dots.children).entries()) {
      dot.setAttribute('aria-pressed', String(index === preview));
    }
    showScene();
  }

  function browse(index, direction) {
    if (nextStep !== null || index === preview || (!locationDemo.hidden && !interruptSwipeDemo()) || locationDrag) return;
    resetGestureHint();
    if (step === 0) skipLocationDemo();
    lastTap = null;
    if (step === 0 && motionNow.matches) {
      dragLocation(-direction, {index, fadeLabel:false});
      finishLocationDrag(true, false);
    } else {
      preview = index;
      showChoice({crossfade:true});
    }
  }

  function swipe(direction) {
    const length = stages[step].options.length;
    browse((preview + direction + length) % length, direction);
  }

  function resetLocationDrag() {
    if (!locationDrag) return;
    for (const animation of locationSettle) animation.cancel();
    locationSettle = [];
    locationDrag = null;
    scene.classList.remove('is-location-dragging');
    currentCard.style.removeProperty('transform');
    currentCard.style.removeProperty('border-radius');
    underCard.style.removeProperty('transform');
    underCard.hidden = true;
    choiceName.style.removeProperty('opacity');
    for (const dot of dots.children) dot.style.removeProperty('--loadout-dot-focus');
  }

  function locationCardTransform(offset, width, scale) {
    const tilt = motionNow.matches ? Math.max(-6, Math.min(6, offset / width * 14)) : 0;
    return `translateX(${offset}px) rotate(${tilt}deg) scale(${scale})`;
  }

  function dragLocation(distance, { index, fadeLabel = true } = {}) {
    const width = sceneWidth();
    const offset = Math.max(-width, Math.min(width, distance));
    const venues = stages[0].options;
    index ??= (preview + (offset < 0 ? 1 : -1) + venues.length) % venues.length;
    if (locationDrag?.index !== index) {
      setVenue(underLocation, venues[index]);
      underCard.hidden = false;
      scene.classList.add('is-location-dragging');
    }
    const progress = Math.abs(offset) / width;
    const lift = motionNow.matches ? Math.min(1, progress / .42) : 0;
    const scale = 1 - .11 * lift;
    locationDrag = { offset, index, width, scale };
    currentCard.style.transform = locationCardTransform(offset, width, scale);
    currentCard.style.borderRadius = `${30 * lift}px`;
    if (fadeLabel) choiceName.style.opacity = Math.max(0, 1 - Math.abs(offset) / Math.min(84, width * .23));
    const dotProgress = Math.min(1, progress / .7);
    for (const [dotIndex, dot] of Array.from(dots.children).entries()) {
      dot.style.setProperty('--loadout-dot-focus', dotIndex === preview ? 1 - dotProgress : dotIndex === index ? dotProgress : 0);
    }
  }

  function stopLocationDemo() {
    clock.cancel(demoTimer);
    clock.cancel(demoFrame);
    if (locationDemo.hidden) return;
    locationDemo.hidden = true;
    locationDemo.classList.remove('is-select-demo', 'is-confirming', 'is-interruptible');
    locationDemo.style.removeProperty('opacity');
    resetLocationDrag();
  }

  function showSelectionDemo() {
    if (selectDemoSeen || step !== 0 || !motionNow.matches || !slide.classList.contains('active')) return;
    if (content.classList.contains('is-presenting-question')) {
      selectionDemoPending = true;
      return;
    }
    selectDemoSeen = true;
    lastTap = null;
    locationDemo.classList.add('is-select-demo');
    locationDemo.hidden = false;
  }
  demoHeart.addEventListener('animationend', () => {
    if (!locationDemo.classList.contains('is-confirming')) return;
    clock.whenPlaying(() => {
      stopLocationDemo();
      commitSelection();
    });
  });

  function skipLocationDemo() {
    demoDismissed = true;
    stopLocationDemo();
  }

  function interruptSwipeDemo() {
    if (!locationDemo.classList.contains('is-interruptible')) return false;
    skipLocationDemo();
    return true;
  }

  function scheduleLocationDemo(delay) {
    if (demoDismissed || !motionNow.matches || step !== 0 || content.inert) return;
    clock.cancel(demoTimer);
    demoTimer = clock.after(() => {
      if (!slide.classList.contains('active') || press || locationDrag) return;
      lastTap = null;
      locationDemo.classList.toggle('is-interruptible', swipeDemoCompleted);
      locationDemo.hidden = false;
      const width = sceneWidth();
      // Time, horizontal travel as a fraction of the card, hand opacity, and grip.
      const beats = [[0, 0, 0, 0], [160, 0, 1, 0], [390, 0, 1, 1], [820, -.14, 1, 1],
        [1430, .17, 1, 1], [1810, 0, 1, 1], [2010, 0, 0, 1]];
      let previous = clock.now(), elapsed = 0, beat = 1, shownGrip;
      function tick(now) {
        const delta = Math.min(now - previous, 80);
        elapsed += delta;
        previous = now;
        while (beat < beats.length && elapsed >= beats[beat][0]) beat++;
        if (beat === beats.length) {
          swipeDemoCompleted = true;
          stopLocationDemo();
          scheduleLocationDemo(3000);
          return;
        }
        const [start, from, fromOpacity, fromGrip] = beats[beat - 1];
        const [end, to, toOpacity, toGrip] = beats[beat];
        const fraction = (elapsed - start) / (end - start);
        const eased = fraction * fraction * (3 - 2 * fraction);
        const mix = (a, b) => a + (b - a) * eased;
        const offset = width * mix(from, to);
        const opacity = mix(fromOpacity, toOpacity);
        const grip = mix(fromGrip, toGrip);
        demoHand.style.transform = `translateX(${offset}px) rotate(${offset / width * 22}deg)`;
        locationDemo.style.opacity = opacity;
        // The hand closes once, then holds its grip through the swipe: a path set again, even to the same shape, is
        // laid out and drawn again.
        if (grip !== shownGrip) {
          shownGrip = grip;
          const fingerTop = 4.75 + 9.5 * grip;
          const thumbX = 5.5 + 3.75 * grip;
          const thumbY = 22.7 + 1.6 * grip;
          const thumbRadius = 2.4 - .8 * grip;
          demoOutline.setAttribute('d', `M12 19 V${fingerTop + 2.25}
            C12 ${fingerTop - .75} ${16.5 + 1.4 * grip} ${fingerTop - .75} ${16.5 + .75 * grip} ${fingerTop + 2.25}
            L16.5 16 l2.4-.8 3.4 1 2.9.3 a3 3 0 0 1 2.6 3.2 l-.5 5.4 a11 11 0 0 1-2.7 6.3
            l-.4 1.3h-12l-.4-2.1 L${thumbX} ${thumbY}
            A${thumbRadius} ${thumbRadius} 0 0 1 ${9 + 2 * grip} ${19.5 + 2.4 * grip} L12 ${22.1 - 1.9 * grip} Z`);
          demoKnuckles.style.opacity = grip;
        }

        dragLocation(offset, { fadeLabel:false });
        demoFrame = clock.frame(tick);
      }
      locationDemo.style.opacity = 0;
      demoFrame = clock.frame(tick);
    }, delay);
  }

  function finishLocationDrag(commit, showHint = true) {
    const drag = locationDrag;
    if (!drag) return;
    lastTap = null;
    if (commit) {
      setChoiceName(stages[0].options[drag.index].label, true);
      choiceName.style.removeProperty('opacity');
    }
    function finish() {
      if (locationDrag !== drag) return;
      if (commit) {
        // Keep the revealed card at its final size as it becomes the active layer.
        currentCard.classList.replace('loadout-current-card', 'loadout-under-card');
        underCard.classList.replace('loadout-under-card', 'loadout-current-card');
        [currentCard, underCard] = [underCard, currentCard];
        [location, underLocation] = [underLocation, location];
        location.className = 'loadout-location';
        underLocation.className = 'loadout-location-under';
        underCard.style.removeProperty('border-radius');
        preview = drag.index;
      }
      resetLocationDrag();
      if (commit) {
        showChoice({ keepName:true });
        if (showHint) showSelectionDemo();
      }
    }
    if (!motionNow.matches) {
      finish();
      return;
    }
    const timing = { duration:commit ? 250 : 210, easing:'cubic-bezier(.22,.72,.25,1)', fill:'forwards' };
    // Allow the tilted corners to clear the viewport before swapping the cards.
    const end = commit ? Math.sign(drag.offset) * (drag.width + (sceneSize.height || scene.clientHeight) * .055) : 0;
    const { transform, borderRadius } = currentCard.style;
    locationSettle = [
      currentCard.animate([
        { transform, borderRadius },
        { transform:locationCardTransform(end, drag.width, commit ? drag.scale : 1), borderRadius:commit ? borderRadius : '0px' },
      ], timing),
      ...Array.from(dots.children, (dot, index) => {
        const from = dot.style.getPropertyValue('--loadout-dot-focus');
        const to = index === (commit ? drag.index : preview) ? 1 : 0;
        // Settle onto the end value already set underneath, so the dots' transition has nothing to fade back from
        // when the drag styles come off.
        dot.style.setProperty('--loadout-dot-focus', to);
        return dot.animate([{ '--loadout-dot-focus':from }, { '--loadout-dot-focus':to }], timing);
      }),
    ];
    if (!commit) locationSettle.push(choiceName.animate([{ opacity:choiceName.style.opacity }, { opacity:1 }], timing));
    locationSettle[0].onfinish = () => clock.whenPlaying(finish);
  }

  function render(focusHeading = false) {
    const stage = stages[step];
    stopGestureHints();
    slide.classList.toggle('has-loadout', !stage);
    heading.hidden = !stage;
    marker?.reset();
    content.classList.remove('is-presenting-question', 'is-docking-question', 'is-revealing-choices', 'is-result-ready');
    selectionDemoPending = false;
    dots.inert = false;
    if (stage) {
      const lines = stage.heading.split('\n');
      heading.setAttribute('aria-label', lines.join(' '));
      let letterIndex = 0;
      const animatedLines = lines.map(text => {
        const line = document.createElement('span');
        line.className = 'loadout-question-line';
        letterIndex = setAnimatedText(line, text, letterIndex);
        return line;
      });
      const finalLine = animatedLines.at(-1);
      lastQuestionLetter = finalLine.lastElementChild.lastElementChild;
      finalLine.append(markerSlot);
      question.replaceChildren(...animatedLines);
    } else {
      setAnimatedText(postTitle.children[0], 'Your Gameday');
      setAnimatedText(postTitle.children[1], 'is set!');
      const selection = stages.map((entry, index) => entry.options[choices[index]].label);
      postTitle.setAttribute('aria-label', `Your Gameday is set! ${selection.join(', ')}.`);
    }
    browser.hidden = !stage;
    post.hidden = resultActions.hidden = Boolean(stage);
    postItems.replaceChildren();
    if (step === 0) back.classList.remove('is-nudging', 'is-tapping');
    else if (back.hidden || !focusHeading) back.classList.add('is-nudging');
    back.hidden = step === 0;
    if (step > 0) back.setAttribute('aria-label', `Back to ${['location', 'snacks', 'gear'][step - 1]}`);
    hit.hidden = !stage;
    dots.replaceChildren();
    if (stage) {
      stage.options.forEach((option, index) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.setAttribute('aria-label', `Preview ${option.label}`);
        dot.addEventListener('click', () => browse(index, Math.sign(index - preview)));
        dots.append(dot);
      });
      showChoice();
    } else {
      showScene();
      loadResult().then(view => view.refresh());
    }
    presentQuestion();
    if (focusHeading) (stage ? heading : postTitle).focus({ preventScroll:true });
  }

  // A double-tapped snack or piece of gear squeezes, pulses back and catches the light while the heart pops
  // (gameday-loadout.css). The sweep is masked to the item's outline, so it waits for the art's URL.
  function celebrateChoice() {
    const prop = items.children[preview];
    if (!prop || !motionNow.matches) return;
    prop.classList.add('is-chosen');
    const glints = document.createElement('div');
    glints.className = 'loadout-prop-glints';
    prop.append(glints);
    const art = prop.querySelector(':is(img,canvas):not([hidden])');
    if (!art) return;
    Promise.resolve(art.tagName === 'CANVAS' ? uniformMaskUrl(art) : art.currentSrc || art.src).then(url => {
      if (!url || !prop.isConnected) return;
      const shine = document.createElement('div');
      shine.className = 'loadout-prop-shine';
      shine.style.setProperty('--loadout-prop-mask', `url(${JSON.stringify(url)})`);
      prop.append(shine);
    }, () => {});
  }

  function lockIn({ showHeart = false } = {}) {
    if (nextStep !== null || hit.hidden || content.inert || (!locationDemo.hidden && !interruptSwipeDemo()) || locationDrag) return;
    if (step === 0) skipLocationDemo();
    lastTap = null;
    if (showHeart) {
      if (step > 0) celebrateChoice();
      locationDemo.classList.add('is-confirming');
      locationDemo.hidden = false;
      return;
    }
    commitSelection();
  }

  function finishStepChange() {
    if (nextStep === null) return;
    step = nextStep;
    nextStep = null;
    preview = choices[step] ?? 0;
    content.classList.remove('is-changing-step');
    releaseAnimations(heldForStep);
    content.classList.toggle('is-arriving-step', motionNow.matches);
    render(true);
  }

  function changeStep(to) {
    if (nextStep !== null) return;
    clock.cancel(backTimer);
    backTimer = null;
    nextStep = to;
    if (!motionNow.matches) { finishStepChange(); return; }
    marker?.stop();
    clock.cancel(questionTimer);
    clock.cancel(ringFrame);
    clock.cancel(demoTimer);
    content.style.setProperty('--loadout-leave-opacity', getComputedStyle(content).getPropertyValue('--loadout-step-opacity'));
    // The step fades out as it stands: its letters, items and hints stop where they are.
    holdAnimations(content.getAnimations({subtree:true}), heldForStep, target => target === content);
    content.classList.remove('is-arriving-step');
    content.classList.add('is-changing-step');
  }

  content.addEventListener('animationend', event => {
    if (event.target !== content) return;
    if (event.animationName === 'loadout-step-out') clock.whenPlaying(finishStepChange);
    if (event.animationName === 'loadout-step-in') content.classList.remove('is-arriving-step');
  });

  function commitSelection() {
    if (nextStep !== null || !stages[step]) return;
    choices[step] = preview;
    changeStep(step + 1);
  }
  hit.addEventListener('click', event => {
    if (event.detail === 0) lockIn();   // keyboard and assistive technology activation
  });
  hit.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || nextStep !== null || (locationDrag && !locationDemo.classList.contains('is-interruptible'))) return;
    if (step === 0 && locationDemo.hidden) skipLocationDemo();
    press = { id:event.pointerId, x:event.clientX, y:event.clientY, time:event.timeStamp };
    hit.setPointerCapture(event.pointerId);
  });
  hit.addEventListener('pointermove', event => {
    if (press?.id !== event.pointerId) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    if (!press.axis) {
      const x = Math.abs(dx), y = Math.abs(dy);
      if (x >= 10 && x >= y * .9) press.axis = 'horizontal';
      else if (y >= 24 && y > x * 1.15) press.axis = 'vertical';
    }
    if (press.axis !== 'horizontal') return;
    if (!locationDemo.hidden && !interruptSwipeDemo()) return;
    event.preventDefault();
    if (step === 0) {
      dragLocation(dx);
    } else if (motionNow.matches) {
      press.ringStart ??= ringPosition;
      clock.cancel(ringFrame);
      const travel = Math.max(-.88, Math.min(.88, dx / (sceneWidth() * .36)));
      paintItemRing(press.ringStart + travel);
    }
  });
  function cancelPress(event) {
    if (press?.id !== event.pointerId) return;
    if (press.ringStart !== undefined) settleItemRing();
    press = lastTap = null;
    finishLocationDrag(false);
  }
  hit.addEventListener('pointercancel', cancelPress);
  hit.addEventListener('lostpointercapture', cancelPress);
  hit.addEventListener('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    const distance = Math.abs(dx);
    const flick = distance >= 22 && distance >= (event.timeStamp - press.time) * .32;
    const pickerSwipe = press.axis !== 'vertical' &&
      distance >= Math.abs(dy) * .9 && (distance >= Math.min(52, sceneWidth() * .13) || flick);
    const itemDragged = step > 0 && press.axis === 'horizontal';
    press = null;
    if (locationDrag && !locationDemo.hidden) {
      if (Math.abs(dy) > 14 || !interruptSwipeDemo()) return;
    }
    if (locationDrag) {
      event.preventDefault();
      dragLocation(dx);
      finishLocationDrag(pickerSwipe);
      return;
    }
    if (pickerSwipe) {
      event.preventDefault();
      if (step === 0) {
        dragLocation(dx);
        finishLocationDrag(true);
      } else swipe(dx < 0 ? 1 : -1);
      return;
    }
    if (itemDragged) {
      event.preventDefault();
      lastTap = null;
      settleItemRing();
      return;
    }
    if (Math.hypot(dx, dy) > 14) {
      lastTap = null;
      return;
    }
    if (lastTap && event.timeStamp - lastTap.time <= 375 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= 30) lockIn({ showHeart:true });
    else lastTap = { time:event.timeStamp, x:event.clientX, y:event.clientY };
  });
  slide.addEventListener('keydown', event => {
    if (hit.hidden || content.inert) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      swipe(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (!event.repeat && (event.target === heading || event.target === hit) &&
        (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      lockIn();
    }
  });
  function goBack() {
    lastTap = null;
    changeStep(step - 1);
  }
  back.addEventListener('click', () => {
    if (nextStep !== null || back.hidden || !locationDemo.hidden || backTimer) return;
    if (!motionNow.matches) {
      goBack();
      return;
    }
    back.classList.remove('is-nudging', 'is-tapping');
    void back.offsetWidth;
    back.classList.add('is-tapping');
    backTimer = clock.after(() => {
      backTimer = null;
      if (locationDemo.hidden) goBack();
    }, 140);
  });
  back.addEventListener('animationend', event => {
    if (event.animationName === 'chapter-arrow-bounce') back.classList.remove('is-tapping');
  });
  function finishIntro() {
    if (!slide.classList.contains('active')) return;
    intro.hidden = true;
    content.inert = false;
    heading.focus({ preventScroll:true });
    presentQuestion();
  }
  intro.addEventListener('animationstart', event => {
    if (event.target !== intro || event.animationName !== 'loadout-intro-backdrop') return;
    sceneShown = true;
    syncVenues();
  });
  intro.addEventListener('animationend', event => {
    if (event.target !== intro) return;
    if (event.animationName === 'loadout-intro-backdrop') clock.whenPlaying(() => { introContinue.hidden = false; });
    else if (event.animationName === 'loadout-intro-fade') clock.whenPlaying(finishIntro);
  });
  introContinue.addEventListener('click', () => {
    if (introSeen) return;
    introSeen = true;
    introContinue.disabled = true;
    if (motionNow.matches) intro.classList.add('is-continuing');
    else finishIntro();
  });

  let watchTimeout;
  function preloadStopwatch() {
    if (!motionNow.matches || stopwatch.hasAttribute('src')) return;
    const appleBrowser = /iPhone|iPad|iPod|Version\/[\d.]+.*Safari/.test(navigator.userAgent);
    const appleVideo = appleBrowser && stopwatch.canPlayType('video/mp4; codecs="hvc1"');
    stopwatch.preload = 'auto';
    stopwatch.src = new URL(appleVideo ? 'art/loadout/stopwatch-apple.mp4' : 'art/loadout/stopwatch.webm', base).href;
  }
  function showStopwatchStill() {
    if (intro.hidden || introSeen || !slide.classList.contains('active')) return;
    clearTimeout(watchTimeout);
    stopwatch.pause();
    intro.classList.add('is-watch-still');
    setWatchWaiting(false);
  }
  // The intro waits on its stopwatch clip: its words and backdrop hold until the clip plays, or its still stands in.
  // They are held as the frame they first show in begins: asked for as the chapter arrives, their animations would
  // have the page lay out the whole chapter change there, and again once the rest of the change is in.
  let watchHold = 0;
  function setWatchWaiting(waiting) {
    intro.classList.toggle('is-watch-waiting', waiting);
    cancelAnimationFrame(watchHold);
    if (waiting) watchHold = requestAnimationFrame(() => {
      if (!intro.classList.contains('is-watch-waiting')) return;
      // Ones already held for a pause wait for the clip as well.
      const animations = intro.getAnimations({subtree:true});
      for (const animation of animations) if (heldForPause.delete(animation)) heldForWatch.add(animation);
      holdAnimations(animations, heldForWatch);
    });
    else if (playing) releaseAnimations(heldForWatch);
    else {
      for (const animation of heldForWatch) heldForPause.add(animation);
      heldForWatch.clear();
    }
  }
  function syncStopwatch() {
    if (!onChapter || !slide.classList.contains('active') || intro.hidden || introSeen || !motionNow.matches || document.hidden || frame.matches('.paused,.is-picking') ||
      document.documentElement.classList.contains('is-loading')) {
      clearTimeout(watchTimeout);
      stopwatch.pause();
      return;
    }
    if (!stopwatch.paused || stopwatch.seeking || stopwatch.ended || intro.classList.contains('is-watch-still')) return;
    preloadStopwatch();
    if (intro.classList.contains('is-watch-waiting')) watchTimeout = setTimeout(showStopwatchStill, 850);
    stopwatch.play().catch(error => {
      if (error.name !== 'AbortError') showStopwatchStill();
    });
  }
  stopwatch.addEventListener('playing', () => {
    if (!slide.classList.contains('active')) return;
    clearTimeout(watchTimeout);
    setWatchWaiting(false);
  });
  stopwatch.addEventListener('seeked', syncStopwatch);
  stopwatch.addEventListener('error', showStopwatchStill);
  const watchPlayback = new MutationObserver(syncPlayback);
  for (const target of [frame, document.documentElement]) {
    watchPlayback.observe(target, { attributes:true, attributeFilter:['class'] });
  }
  document.addEventListener('visibilitychange', syncPlayback);

  motion.addEventListener('change', () => {
    syncStopwatch();
    if (motionNow.matches) return;
    for (const fading of slide.querySelectorAll('.loadout-choice-label.is-leaving,.loadout-previous-art')) fading.remove();
    finishStepChange();
    content.classList.remove('is-arriving-step');
    setWatchWaiting(false);
    if (!locationDemo.classList.contains('is-confirming')) stopLocationDemo();
    if (content.classList.contains('is-presenting-question')) revealPresentedQuestion();
    if (intro.hidden) return;
    if (introSeen) finishIntro();
    else introContinue.hidden = false;
  });
  for (const image of [location, underLocation]) {
    image.addEventListener('error', () => { image.hidden = true; });
  }
  slide.addEventListener('dragstart', event => {
    if (step === stages.length) event.preventDefault();
  });
  // The venues are dressed and lit ahead of time, starting once the chapter before has settled: each is the work of
  // seconds on a slow phone, and its own entrance should not share them. It runs in slices between frames (see
  // loadout-art.js), the first venue first. While this chapter shows, it hurries (artTools).
  let warming, warmTimer;
  function warmUp() {
    clearTimeout(warmTimer);
    if (warming) return warming;
    if (!introSeen) preloadStopwatch();
    stadiumReady = stadium && import(new URL('loadout-stadium.js', base)).then(async ({prepareStadiumLighting, setupStadiumAir}) => {
      const lighting = await prepareStadiumLighting(stadium.image, settings?.stadiumLightMap, season.colors, loadPixels).catch(() => null);
      venueSyncs.add(setupStadiumAir(slide, season.colors, lighting, venueDrawing));
      syncVenues();
      return lighting;
    });
    const build = (venue, module, render) => {
      const art = import(new URL(module, base)).then(render).catch(() => null);
      return art.then(made => installVenue(venue, made)).catch(() => {});
    };
    warming = (async () => {
      await artTools();
      for (const view of views) paintEdgeSoon(view);
      await stadiumReady;
      for (const {options} of stages) {
        for (const option of options) {
          if (option.theme) await getTeamGearArt(option).catch(() => null);
          else if (option.image) new Image().src = option.image;
        }
      }
      if (sharedRoom) await (roomReady = build(sharedRoom, 'fan-cave.js', ({renderFanCave}) =>
        renderFanCave(season, roomUrl, stadium?.image, loadPixels)));
      if (sharedTailgate) await (tailgateReady = build(sharedTailgate, 'loadout-tailgate.js', ({renderTailgate}) =>
        renderTailgate(season, tailgateUrl, loadPixels)));
      prepareEdges();
    })();
    // The result waits on each of these; until their turn comes, it waits on the whole run.
    roomReady ??= warming;
    tailgateReady ??= warming;
    return warming;
  }
  frame.addEventListener('slideenter', event => {
    if (event.detail === slide.previousElementSibling && !warming) {
      clearTimeout(warmTimer);
      warmTimer = setTimeout(warmUp, 3500);
    }
    if (event.detail !== slide) return;
    warmUp();
    if (!introSeen) preloadStopwatch();
    onChapter = true;
    syncPlayback();
    if (initialized) return;
    initialized = true;
    loadResult();
    introContinue.hidden = motionNow.matches;
    intro.hidden = false;
    content.inert = true;
    setWatchWaiting(motionNow.matches);
    syncStopwatch();
    render();
    if (!playing) holdAnimations(slide.getAnimations({subtree:true}), heldForPause, notHeld);
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    if (press?.ringStart !== undefined) settleItemRing();
    if (press?.axis === 'horizontal' && locationDrag && !locationSettle.length) finishLocationDrag(false);
    press = lastTap = null;
    onChapter = false;
    syncPlayback();
    // Keep the same DOM, including partial letters, the marker stroke, the
    // dragged card and the result. A return resumes those exact layers.
  });
})();
