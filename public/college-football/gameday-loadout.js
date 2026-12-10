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
  const stadiumLabel = season.venue?.trim() || 'Stadium';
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
      const name = option?.label?.trim();
      const label = stage.key === 'locations' && name?.toLowerCase() === 'stadium' ? stadiumLabel : name;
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
  const track = scene.querySelector('.loadout-venue-stack');
  const locationGap = parseFloat(getComputedStyle(track).getPropertyValue('--location-gap'));
  const firstCard = track.firstElementChild;
  const locationCards = stages[0].options.map((option, index) =>
    index === 0 ? firstCard : track.appendChild(firstCard.cloneNode(true)));
  const locationImages = locationCards.map(card => card.querySelector('.loadout-location'));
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
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // The scene's size, kept by an observer: a drag reads it every frame, just after moving things, where asking the
  // page would make it lay itself out again first.
  let measuredWidth = 0;
  new ResizeObserver(([{contentRect}]) => {
    measuredWidth = contentRect.width;
  }).observe(scene);
  const sceneWidth = () => measuredWidth || scene.clientWidth;
  const choices = [0, 0, 0];
  let step = 0, committedSteps = 0;
  let preview = 0;
  let locationDrag;
  let locationSettle = [];
  let ringPosition = 0, ringTarget = 0, ringFrame;
  let demoFrame, tutorialSeen = false;
  let introSeen = false;
  let press, lastTap, backTimer;
  let marker, lastQuestionLetter, questionTimer;

  const clock = window.storyTheme.createChapterClock();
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
    artModule?.setLocationMoving(Boolean(playing && locationDrag));
    if (playing && !wasPlaying) releaseAnimations(heldForPause);
    else if (!playing && wasPlaying) holdAnimations(slide.getAnimations({subtree:true}), heldForPause, notHeld);
    syncStopwatch();
    syncVenues();
  }

  const roomUrl = new URL(fanCave.image, base).href;
  const sharedRoom = stages[0].options.find(option => option.image === roomUrl);
  const tailgateUrl = new URL(tailgate.image, base).href;
  const sharedTailgate = stages[0].options.find(option => option.image === tailgateUrl);
  const stadium = stages[0].options.find(option => option.label.toLowerCase() === stadiumLabel.toLowerCase())
    ?? (settings?.replaceStadium && settings.locations?.length && stages[0].options.find(option =>
      option !== sharedRoom && option !== sharedTailgate && option.label === settings.locations[0].label?.trim()));
  const preparedVenues = new Map();
  const movingVenues = new Map();
  let venueQueue = Promise.resolve(), result, resultView, venueVisit = 0;
  const currentVenue = () => stages[0].options[step === 0 ? preview : choices[0]];
  function releaseOtherVenues(keep) {
    for (const [venue, dispose] of movingVenues) {
      if (venue === keep) continue;
      dispose();
      movingVenues.delete(venue);
      preparedVenues.delete(venue);
    }
    for (const venue of preparedVenues.keys()) if (venue !== keep) preparedVenues.delete(venue);
  }
  function prepareVenue(venue) {
    if (!onChapter || !venue || venue !== currentVenue()) return;
    const moving = motion.matches && !window.storyPerf?.low;
    const room = venue === sharedRoom || venue === sharedTailgate;
    if (room && edgeSources.has(venue) && (!moving || movingVenues.has(venue))) return;
    if (!room && (venue !== stadium || !moving)) return;
    if (!preparedVenues.has(venue)) {
      const version = venueVisit;
      const current = () => onChapter && version === venueVisit && venue === currentVenue() && preparedVenues.get(venue) === ready;
      const ready = venueQueue.then(() => current() ? buildVenue(venue, current) : null).catch(() => null);
      preparedVenues.set(venue, ready);
      venueQueue = ready.then(() => {});
      ready.then(lighting => {
        if (!lighting && preparedVenues.get(venue) === ready) preparedVenues.delete(venue);
      });
    }
    return preparedVenues.get(venue);
  }
  async function buildVenue(venue, current) {
    if (venue === stadium) {
      const {prepareStadiumLighting, releaseStadiumLighting, setupStadiumAir} =
        await import(new URL('loadout-stadium.js', base));
      if (!current()) return;
      const lighting = await prepareStadiumLighting(stadium.image, settings?.stadiumLightMap, season.colors, loadPixels, current).catch(() => null);
      if (!current() || !motion.matches || window.storyPerf?.low) {
        releaseStadiumLighting(lighting);
        return;
      }
      const {sync, dispose} = setupStadiumAir(slide, season.colors, lighting, venueDrawing);
      venueSyncs.add(sync);
      movingVenues.set(venue, () => { venueSyncs.delete(sync); dispose(); });
      syncVenues();
      return lighting;
    }
    const sources = [];
    async function read(path) {
      const picture = await loadPixels(path);
      if (picture?.close) sources.push(picture);
      return picture;
    }
    let sceneArt;
    try {
      if (venue === sharedRoom) {
        const {renderFanCave} = await import(new URL('fan-cave.js', base));
        sceneArt = await renderFanCave(season, roomUrl, stadium?.image, read, current);
      } else {
        const {renderTailgate} = await import(new URL('loadout-tailgate.js', base));
        sceneArt = await renderTailgate(season, tailgateUrl, read, current);
      }
    } finally {
      for (const bitmap of sources) bitmap.close();
    }
    if (!sceneArt) return;
    // The personalized still survives the chapter. Rebuild only the moving layers on a return.
    if (current() && !edgeSources.has(venue)) await installVenue(venue, sceneArt.canvas, current);
    if (current() && motion.matches && !window.storyPerf?.low && (sceneArt.drawFrame || sceneArt.syncVideo)) {
      movingVenues.set(venue, playVenue(venue, sceneArt));
    } else {
      sceneArt.canvas.width = sceneArt.canvas.height = 0;
    }
  }
  function loadResult() {
    return result ??= import(new URL('gameday-result.js', base)).then(({setupGamedayResult}) =>
      resultView = setupGamedayResult(slide, season, async () => {
        const gear = stages[2].options[choices[2]];
        if (gear.theme) await getTeamGearArt(gear).catch(() => null);
        return prepareVenue(stages[0].options[choices[0]]);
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
      if (!motion.matches) {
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
    if (step === 0 && !tutorialSeen && motion.matches) {
      dots.inert = false;
      showSwipeDemo();
    } else {
      finishLocationTutorial();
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
    if (!motion.matches) {
      playQuestionMarker();
      finishQuestionPresentation();
      return;
    }
    content.classList.add('is-revealing-choices');
  }

  function presentQuestion() {
    clock.cancel(questionTimer);
    if (content.inert) return;
    dots.inert = true;
    setGestureHint(false);
    if (!motion.matches) {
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
    if (event.animationName === 'loadout-select-demo-out') clock.whenPlaying(finishLocationTutorial);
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
  const postView = postVenue.parentElement;
  const views = [...locationImages.map(image => image.parentElement), postView];
  const venueSyncs = new Set();
  function syncVenues() {
    for (const sync of venueSyncs) sync();
  }
  // The venue shows through the intro once its backdrop starts to clear.
  let sceneShown = false;
  function viewShown(view) {
    if (view === postView) return content.classList.contains('is-result-ready');
    return (sceneShown || intro.hidden) && view.parentElement.matches('.loadout-current-card,[data-side]');
  }
  // The location is in focus under its docked question and in the finished post.
  function viewSharp(view) {
    if (view === postView) return true;
    return step === 0 && !content.inert &&
      (!content.classList.contains('is-presenting-question') || content.classList.contains('is-docking-question'));
  }
  // Hidden views skip drawing. Reduced motion uses a still, and 0 holds the
  // current frame during a swipe. Positive values set the animation frame rate.
  function venueDrawing(view) {
    if (!onChapter || !viewShown(view)) return false;
    if (!motion.matches || window.storyPerf?.low) return 'still';
    const perf = window.storyPerf;
    if (!playing || perf?.low || locationDrag) return 0;
    return !perf || perf.high ? 30 : viewSharp(view) ? 20 : 0;
  }

  async function installVenue(venue, canvas, current) {
    // Encode the personalized still once, between frames. It also supplies the export and blurred edges.
    const art = await artTools();
    await art.spareTime();
    if (!current()) return;
    const decorated = await encodeArt(canvas, .9);
    if (!decorated) return;
    // The dressed picture is also what its soft edges are made from.
    const still = current() && await loadArt(decorated);
    if (!still || !current()) { URL.revokeObjectURL(decorated); return; }
    edgeSources.set(venue, decorated);
    for (const view of views) paintEdge(view);
    const original = venue.image;
    venue.image = decorated;
    venueByImage.set(decorated, venue);
    for (const image of [...locationImages, postVenue]) {
      if (image.src !== original) continue;
      // The moving venue covers its picture; a still one crossfades to its dressed copy.
      const covered = image.parentElement.querySelector('.loadout-venue-motion');
      if (motion.matches && !locationDrag && viewShown(image.parentElement) &&
          !covered && image.complete && image.naturalWidth) {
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
    const homeImage = locationImages[stages[0].options.indexOf(venue)];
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
      const target = content.classList.contains('is-result-ready') && isVenue(postVenue, venue) ? postVenue : homeImage;
      const mode = venueDrawing(target.parentElement);
      const visible = onChapter && mode !== false && mode !== 'still' && isVenue(target, venue) && !content.inert;
      const shownIn = canvas.parentElement;
      if (visible && drawFrame && canvas.parentElement !== target.parentElement) target.after(canvas);
      if (!visible) canvas.remove();
      if (shownIn && shownIn !== canvas.parentElement) stopFollowing(shownIn);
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
    return () => {
      venueSyncs.delete(sync);
      cancelAnimationFrame(request);
      syncVideo?.(null, false);
      const view = canvas.parentElement;
      canvas.remove();
      if (view) stopFollowing(view);
      canvas.width = canvas.height = 0;
    };
  }
  const venueByImage = new Map(stages[0].options.filter(option => option.image).map(option => [option.image, option]));
  const isVenue = (image, venue) => venueByImage.get(image.src) === venue;
  const venueWatch = new MutationObserver(records => {
    syncVenues();
    for (const {target} of records) if (target.localName === 'img') paintEdgeSoon(target.parentElement);
  });
  for (const target of [slide, content, scene, ...locationCards]) {
    venueWatch.observe(target, {attributes:true, attributeFilter:['class','data-side','inert']});
  }
  for (const image of [...locationImages, postVenue]) {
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
    const version = venueVisit;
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
      if (version !== venueVisit) { copy?.close?.(); return null; }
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
    if (!onChapter) return;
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
    const ready = edgeCache.get(key) ?? makeEdge(want.path, geometry, align, dim).catch(() => null);
    edgeCache.delete(key);
    edgeCache.set(key, ready);
    // Keep the card and post crops handy without retaining every size of the phone's browser toolbar.
    if (edgeCache.size > views.length * 2) edgeCache.delete(edgeCache.keys().next().value);
    ready.then(made => {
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
    const version = venueVisit;
    const current = () => onChapter && version === venueVisit;
    const source = await edgeCopy(path);
    if (!source || !current()) return null;
    return artModule.softEdge((ink, width, height) => drawEdgePicture(ink, source, width, height, align, dim),
      geometry.viewWidth, geometry.viewHeight, geometry, artModule.slicer(current));
  }
  // Edges drawn the quick way (liveEdge), kept for the few ways an edge last lay over a view (each venue's zoom in a
  // card, the post's).
  function quickEdge({key, geometry}) {
    const drawer = quickEdges.get(key) ?? artModule.liveEdge(geometry.viewWidth, geometry.viewHeight, geometry);
    quickEdges.delete(key);
    quickEdges.set(key, drawer);
    if (quickEdges.size > 4) {
      const oldest = quickEdges.keys().next().value;
      quickEdges.get(oldest).dispose();
      quickEdges.delete(oldest);
    }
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
    const show = () => clock.whenPlaying(() => {
      image.classList.add('is-art-ready');
      image.parentElement?.classList.add('has-art');
    });
    image.addEventListener('load', show, {once:true});
    image.addEventListener('error', () => image.remove(), { once:true });
    if (option.theme) {
      getTeamGearArt(option).catch(() => null).then(src => { image.src = src || option.image; });
    } else image.src = option.image;
    if (image.complete && image.naturalWidth) queueMicrotask(show);
    return image;
  }

  function copyUniform(canvas) {
    if (!onChapter) return;
    canvas.width = canvas.height = 480;
    if (!window.storyTheme.drawGearJersey?.(canvas)) {
      canvas.width = canvas.height = 0;
      window.storyTheme.prepareGearJersey?.(slide).then(() => {
        if (!onChapter || !canvas.isConnected) return;
        canvas.width = canvas.height = 480;
        if (!window.storyTheme.drawGearJersey?.(canvas)) canvas.width = canvas.height = 0;
      });
      return;
    }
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
    if (!motion.matches || start === ringTarget) {
      paintItemRing(ringTarget);
      return;
    }
    const startTime = clock.now();
    function tick(now) {
      const time = motion.matches ? Math.min(1, (now - startTime) / 580) : 1;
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
    const index = step === 0 ? preview : choices[0];
    const venue = stages[0].options[index];
    locationCards.forEach((card, i) => card.classList.toggle('loadout-current-card', i === index));
    releaseOtherVenues(venue);
    if (introSeen) prepareVenue(venue);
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
    if (previous && crossfade && motion.matches && getComputedStyle(choiceName).visibility === 'visible') {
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
    if (nextStep !== null || dots.inert) return;
    if (locationDrag) {
      if (locationSettle.length) locationDrag.next = {index, direction};
      return;
    }
    if (index === preview) return;
    lastTap = null;
    if (step === 0 && motion.matches) {
      dragLocation(-(direction ?? Math.sign(index - preview)), {index, fadeLabel:false});
      finishLocationDrag(true);
    } else {
      preview = index;
      showChoice({crossfade:true});
    }
  }

  function swipe(direction) {
    const length = stages[step].options.length;
    const from = locationDrag?.next?.index ?? (locationDrag?.committing ? locationDrag.index : preview);
    browse((from + direction + length) % length, direction);
  }

  function resetLocationDrag() {
    if (!locationDrag) return;
    for (const animation of locationSettle) animation.cancel();
    locationSettle = [];
    locationCards[preview].style.removeProperty('transform');
    locationCards[locationDrag.index].style.removeProperty('transform');
    locationCards[locationDrag.index].removeAttribute('data-side');
    locationDrag = null;
    artModule?.setLocationMoving(false);
    scene.classList.remove('is-location-dragging');
    track.style.removeProperty('transform');
    choiceName.style.removeProperty('opacity');
  }

  // Both cards lift most halfway across. Each leans toward its own side and
  // meets the track upright at either end, including when a drag is reversed.
  function cardPose(side, progress) {
    const lift = 4 * progress * (1 - progress);
    return `rotate(${side * 2.5 * lift}deg) scale(${1 - .075 * lift})`;
  }

  function dragLocation(distance, { index, fadeLabel = true } = {}) {
    const width = sceneWidth();
    if (!width || stages[0].options.length < 2) return;
    const stride = width + locationGap;
    const offset = Math.max(-stride, Math.min(stride, distance));
    const venues = stages[0].options;
    const direction = offset === 0 ? locationDrag?.direction ?? 1 : -Math.sign(offset);
    index ??= (preview + direction + venues.length) % venues.length;
    if (!locationDrag || locationDrag.index !== index || locationDrag.direction !== direction) {
      if (locationDrag) {
        const previous = locationCards[locationDrag.index];
        previous.removeAttribute('data-side');
        previous.style.removeProperty('transform');
      }
      locationCards[index].dataset.side = direction === 1 ? 'right' : 'left';
      locationDrag = {index, direction};
      artModule?.setLocationMoving(playing);
      scene.classList.add('is-location-dragging');
    }
    track.style.transform = `translate3d(${offset / width * 100}%,0,0)`;
    locationDrag.progress = Math.abs(offset) / stride;
    if (motion.matches) {
      locationCards[preview].style.transform = cardPose(-direction, locationDrag.progress);
      locationCards[index].style.transform = cardPose(direction, locationDrag.progress);
    }
    if (fadeLabel) choiceName.style.opacity = Math.max(0, 1 - Math.abs(offset) / Math.min(84, width * .23));
  }

  function stopLocationDemo() {
    clock.cancel(demoFrame);
    if (locationDemo.hidden) return;
    locationDemo.hidden = true;
    locationDemo.classList.remove('is-select-demo', 'is-confirming');
    locationDemo.style.removeProperty('opacity');
  }

  function finishLocationTutorial() {
    stopLocationDemo();
    tutorialSeen = true;
    dots.inert = false;
    setGestureHint(Boolean(stages[step]));
  }
  demoHeart.addEventListener('animationend', () => {
    if (!locationDemo.classList.contains('is-confirming')) return;
    clock.whenPlaying(() => {
      stopLocationDemo();
      commitSelection();
    });
  });

  function showSwipeDemo() {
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
        locationDemo.style.removeProperty('opacity');
        locationDemo.classList.add('is-select-demo');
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

      demoFrame = clock.frame(tick);
    }
    locationDemo.style.opacity = 0;
    demoFrame = clock.frame(tick);
  }

  function finishLocationDrag(commit) {
    const drag = locationDrag;
    if (!drag) return;
    drag.committing = commit;
    drag.finish = finish;
    lastTap = null;
    if (commit) {
      setChoiceName(stages[0].options[drag.index].label, true);
      choiceName.style.removeProperty('opacity');
    }
    function finish() {
      if (locationDrag !== drag) return;
      resetLocationDrag();
      if (commit) {
        preview = drag.index;
        showChoice({ keepName:true });
      }
      if (drag.next) browse(drag.next.index, drag.next.direction);
    }
    if (!motion.matches) {
      finish();
      return;
    }
    const timing = { duration:commit ? 300 : 180, easing:'cubic-bezier(.22,.72,.25,1)', fill:'forwards' };
    const end = commit ? `calc(var(--location-stride) * ${-drag.direction})` : '0%';
    locationSettle = [
      track.animate([
        { transform:track.style.transform },
        { transform:`translate3d(${end},0,0)` },
      ], timing),
    ];
    // Sample the same curve as the gesture so the compositor can finish the
    // slide, tilt and scale together after the finger lifts.
    for (const [card, side] of [[locationCards[preview], -drag.direction], [locationCards[drag.index], drag.direction]]) {
      const poses = [0, .25, .5, .75, 1].map(fraction => {
        const progress = drag.progress + ((commit ? 1 : 0) - drag.progress) * fraction;
        return {transform:cardPose(side, progress)};
      });
      locationSettle.push(card.animate(poses, timing));
    }
    if (!commit) locationSettle.push(choiceName.animate([{ opacity:choiceName.style.opacity }, { opacity:1 }], timing));
    locationSettle[0].onfinish = () => clock.whenPlaying(finish);
  }

  // Catch a moving card where the finger finds it. Read its position only on
  // that first touch, then follow the finger without measuring the page again.
  function grabLocation() {
    if (!locationSettle.length) return 0;
    const card = locationCards[locationDrag.committing ? locationDrag.index : preview];
    const box = scene.getBoundingClientRect();
    const bounds = card.getBoundingClientRect();
    const offset = ((bounds.left + bounds.width / 2) - (box.left + box.width / 2)) * sceneWidth() / box.width;
    delete locationDrag.next;
    locationDrag.finish();
    return offset;
  }

  function render(focusHeading = false) {
    const stage = stages[step];
    slide.classList.toggle('has-loadout', !stage);
    heading.hidden = !stage;
    marker?.reset();
    content.classList.remove('is-presenting-question', 'is-docking-question', 'is-revealing-choices', 'is-result-ready');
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
        dot.addEventListener('click', () => browse(index));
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
    if (!prop || !motion.matches) return;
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
    if (nextStep !== null || hit.hidden || content.inert || dots.inert || locationDrag) return;
    lastTap = null;
    if (!locationDemo.hidden) finishLocationTutorial();
    dots.inert = true;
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
    content.classList.toggle('is-arriving-step', motion.matches);
    render(true);
  }

  function changeStep(to) {
    if (nextStep !== null) return;
    clock.cancel(backTimer);
    backTimer = null;
    nextStep = to;
    if (!motion.matches) { finishStepChange(); return; }
    marker?.stop();
    clock.cancel(questionTimer);
    clock.cancel(ringFrame);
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
    committedSteps = step + 1;
    frame.dispatchEvent(new Event('recapchoice'));
    if (step === stages.length - 1) window.sound?.crowdCue?.('loadout', slide);
    changeStep(step + 1);
  }
  hit.addEventListener('click', event => {
    if (event.detail === 0) lockIn();   // keyboard and assistive technology activation
  });
  hit.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || nextStep !== null || dots.inert) return;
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
    event.preventDefault();
    if (step === 0) {
      press.locationOffset ??= grabLocation();
      dragLocation(press.locationOffset + dx);
    } else if (motion.matches) {
      press.ringStart ??= ringPosition;
      clock.cancel(ringFrame);
      const travel = Math.max(-.88, Math.min(.88, dx / (sceneWidth() * .36)));
      paintItemRing(press.ringStart + travel);
    }
  });
  function cancelPress(event) {
    if (press?.id !== event.pointerId) return;
    if (press.ringStart !== undefined) settleItemRing();
    if (press.locationOffset !== undefined) finishLocationDrag(false);
    press = lastTap = null;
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
    const startOffset = press.locationOffset;
    press = null;
    if (step === 0 && (startOffset !== undefined || pickerSwipe)) {
      event.preventDefault();
      dragLocation((startOffset ?? grabLocation()) + dx);
      finishLocationDrag(pickerSwipe && locationDrag?.direction === -Math.sign(dx));
      return;
    }
    if (locationDrag) return;
    if (pickerSwipe) {
      event.preventDefault();
      swipe(dx < 0 ? 1 : -1);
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
    committedSteps = step - 1;
    frame.dispatchEvent(new Event('recapchoice'));
    changeStep(step - 1);
  }
  back.addEventListener('click', () => {
    if (nextStep !== null || back.hidden || !locationDemo.hidden || backTimer) return;
    if (!motion.matches) {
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
    frame.dispatchEvent(new Event('recapchoice'));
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
    if (event.animationName === 'loadout-intro-backdrop') enableContinue();
    else if (event.animationName === 'loadout-intro-fade') clock.whenPlaying(finishIntro);
  });
  introContinue.addEventListener('click', () => {
    if (introSeen) return;
    introSeen = true;
    introContinue.disabled = true;
    if (motion.matches) intro.classList.add('is-continuing');
    else finishIntro();
  });

  let watchTimeout;
  function preloadStopwatch() {
    if (!motion.matches || window.storyPerf?.low || stopwatch.hasAttribute('src') || intro.classList.contains('is-watch-still')) return;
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
    releaseStopwatch();
  }
  // Once the still stands in for good, the clip lets its decoder go, after the crossfade (gameday-loadout.css). Left
  // up behind the still as a paused video while the intro waits for its tap, it was painted again for every frame the
  // page drew around it (the venue moves behind the words).
  function releaseStopwatch() {
    setTimeout(() => {
      if (!intro.classList.contains('is-watch-still') || stopwatch.hidden) return;
      if (stopwatch.hasAttribute('src')) {
        stopwatch.removeAttribute('src');
        stopwatch.load();
      }
      stopwatch.hidden = true;
    }, 400);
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
    if (!onChapter || !slide.classList.contains('active') || intro.hidden || introSeen || !motion.matches || document.hidden || frame.matches('.paused,.is-picking') ||
      document.documentElement.classList.contains('is-loading')) {
      clearTimeout(watchTimeout);
      stopwatch.pause();
      return;
    }
    if (window.storyPerf?.low) { if (!intro.classList.contains('is-watch-still')) showStopwatchStill(); return; }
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
  // Landed, the clip's last frame is its still (stopwatch-poster.webp is that frame), so the still takes over, once it
  // is ready to show, and the clip goes.
  const stopwatchStill = stopwatch.parentElement.querySelector('img');
  stopwatch.addEventListener('ended', () => {
    if (!stopwatchStill) { showStopwatchStill(); return; }
    stopwatchStill.loading = 'eager';
    stopwatchStill.decode().then(() => {
      if (stopwatch.ended) showStopwatchStill();
    }, () => { if (stopwatch.ended) showStopwatchStill(); });
  });
  const watchPlayback = new MutationObserver(syncPlayback);
  for (const target of [frame, document.documentElement]) {
    watchPlayback.observe(target, { attributes:true, attributeFilter:['class'] });
  }
  document.addEventListener('visibilitychange', syncPlayback);

  motion.addEventListener('change', () => {
    syncStopwatch();
    if (motion.matches) return;
    if (locationSettle.length) locationDrag.finish();
    else if (locationDrag) for (const card of locationCards) card.style.removeProperty('transform');
    for (const fading of slide.querySelectorAll('.loadout-choice-label.is-leaving,.loadout-previous-art')) fading.remove();
    finishStepChange();
    content.classList.remove('is-arriving-step');
    setWatchWaiting(false);
    if (!locationDemo.hidden && !locationDemo.classList.contains('is-confirming')) finishLocationTutorial();
    if (content.classList.contains('is-presenting-question')) revealPresentedQuestion();
    if (intro.hidden) return;
    if (introSeen) finishIntro();
    else enableContinue();
  });
  for (const image of locationImages) {
    image.addEventListener('error', () => { image.hidden = true; });
  }
  slide.addEventListener('dragstart', event => {
    if (step === stages.length) event.preventDefault();
  });
  // The first view needs just its own photograph and lighting. Start dressing
  // the neighbouring cards once the viewer has continued into the picker.
  window.storyTheme.loadoutProgress = {
    read: () => introSeen ? choices.slice(0, committedSteps) : null,
    restore(committed) {
      if (!Array.isArray(committed) || committed.length > stages.length ||
          committed.some((value, index) => !Number.isInteger(value) || !stages[index].options[value])) return;
      committed.forEach((value, index) => { choices[index] = value; });
      committedSteps = step = committed.length;
      preview = choices[step] ?? 0;
      introSeen = tutorialSeen = true;
      intro.hidden = true;
      content.inert = false;
    },
  };

  let warmup;
  function warmChoices() {
    return warmup ??= (async () => {
      const jersey = frame.querySelector('.s-jersey.is-exiting');
      if (jersey && getComputedStyle(jersey).visibility !== 'hidden') {
        await new Promise(resolve => jersey.addEventListener('slidehidden', resolve, { once:true }));
      }
      if (!onChapter) return;
      stages[0].options.forEach((venue, index) => setVenue(locationImages[index], venue));
      const version = venueVisit;
      await prepareVenue(currentVenue());
      if (!onChapter || version !== venueVisit) return;
      const image = locationImages[stages[0].options.indexOf(currentVenue())];
      if (image?.hasAttribute('src')) await image.decode().catch(() => {});
      slide.classList.add('has-ready-art');
    })();
  }
  function enableContinue() {
    warmChoices().then(() => clock.whenPlaying(() => {
      if (!introSeen) introContinue.hidden = false;
    }));
  }
  frame.addEventListener('slideenter', event => {
    if (event.detail !== slide) return;
    onChapter = true;
    warmChoices();
    if (!introSeen) preloadStopwatch();
    syncPlayback();
    if (initialized) {
      if (introSeen) prepareVenue(currentVenue());
      for (const view of views) paintEdgeSoon(view);
      for (const canvas of slide.querySelectorAll('.loadout-prop canvas')) copyUniform(canvas);
      if (step === stages.length) loadResult().then(view => view.refresh());
      return;
    }
    initialized = true;
    introContinue.hidden = true;
    intro.hidden = introSeen;
    content.inert = !introSeen;
    setWatchWaiting(!introSeen && motion.matches);
    syncStopwatch();
    render();
    if (!motion.matches) enableContinue();
    artTools().then(() => {
      for (const view of views) paintEdge(view);
    });
    if (!playing) holdAnimations(slide.getAnimations({subtree:true}), heldForPause, notHeld);
  });
  frame.addEventListener('slidehidden', ({detail}) => {
    if (detail !== slide || onChapter) return;
    venueVisit++;
    warmup = null;
    releaseOtherVenues(null);
    preparedVenues.clear();
    edgeWants.clear();
    edgeFits.clear();
    following.clear();
    for (const drawer of quickEdges.values()) drawer.dispose();
    quickEdges.clear();
    edgeCache.clear();
    edgeCopies.clear();
    for (const copy of edgeCopiesMade.values()) copy.close?.();
    edgeCopiesMade.clear();
    venuesCopied = false;
    for (const edge of edges.values()) {
      edge.width = edge.height = 0;
      edge.hidden = true;
      delete edge.dataset.made;
    }
    for (const canvas of slide.querySelectorAll('.loadout-prop canvas')) canvas.width = canvas.height = 0;
    if (stopwatch.hasAttribute('src')) {
      stopwatch.removeAttribute('src');
      stopwatch.load();
    }
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    if (press?.ringStart !== undefined) settleItemRing();
    if (press?.axis === 'horizontal' && locationDrag && !locationSettle.length) finishLocationDrag(false);
    press = lastTap = null;
    onChapter = false;
    resultView?.park();
    syncPlayback();
    // Keep the same DOM, including partial letters, the marker stroke, the
    // dragged card and the result. A return resumes those exact layers.
  });
})();
