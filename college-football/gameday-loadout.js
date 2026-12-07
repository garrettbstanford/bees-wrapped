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
      defaults: [shared('Popcorn', 'popcorn'), shared('Loaded Nachos', 'nachos'), shared('Soft Pretzel', 'pretzel')],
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
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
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
  let onChapter = false, initialized = false, nextStep = null;
  const heldTransitions = new Set();
  function syncPlayback() {
    const playing = onChapter && !document.hidden && !frame.matches('.paused,.is-picking');
    clock.play(playing);
    const wasPaused = slide.classList.contains('is-loadout-paused');
    slide.classList.toggle('is-loadout-paused', !playing);
    if (playing) {
      for (const animation of heldTransitions) if (animation.playState === 'paused') animation.play();
      heldTransitions.clear();
    } else if (!wasPaused) {
      // CSS keyframes pause through the class above. Keep card swipes and
      // in-progress focus/opacity transitions on the same frame as the artwork.
      for (const animation of slide.getAnimations({subtree:true})) {
        const target = animation.effect?.target;
        if (!target || target === slide || target.classList.contains('loadout-presentation')) continue;
        const time = animation.currentTime;
        if (animation instanceof CSSAnimation) {
          // Resolve the CSS pause on this tick so a reveal cannot advance one more frame.
          if (animation.pending && animation.playState === 'paused' && time != null) animation.currentTime = time;
          continue;
        }
        if (animation.playState !== 'running') continue;
        animation.pause();
        if (time != null) animation.currentTime = time;
        heldTransitions.add(animation);
      }
    }
    syncStopwatch();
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
    if (event.animationName === 'title-letter-in' && event.target === lastQuestionLetter) clock.whenPlaying(playQuestionMarker);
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

  async function encodeArt(canvas, quality) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
    return blob ? URL.createObjectURL(blob) : null;
  }

  async function installVenue(venue, sceneArt) {
    const decorated = sceneArt && await encodeArt(sceneArt.canvas, .9);
    if (!decorated) return;
    if (!await loadArt(decorated)) { URL.revokeObjectURL(decorated); return; }
    if (initialized) await new Promise(resolve => clock.whenPlaying(resolve));
    const original = venue.image;
    venue.image = decorated;
    for (const image of [location, underLocation, postVenue]) {
      if (image.src !== original) continue;
      if (motion.matches && image.complete && image.naturalWidth && image.getClientRects().length) {
        const previous = image.cloneNode(false);
        previous.classList.add('loadout-previous-art');
        previous.addEventListener('animationend', () => previous.remove(), {once:true});
        image.parentElement.append(previous);
      }
      image.src = decorated;
    }
    if (sceneArt.drawFrame || sceneArt.syncVideo) playVenue(venue, sceneArt);
  }

  function playVenue(venue, {canvas, drawFrame, syncVideo}) {
    // The image behind this canvas is also the still used by the PNG exporter.
    canvas.className = 'loadout-venue-motion ' + (venue === sharedRoom ? 'loadout-room-motion' : 'loadout-tailgate-motion');
    canvas.setAttribute('aria-hidden', 'true');
    let request = 0, last = null, elapsed = 0;
    function tick(now) {
      if (last === null || now - last >= 32) {
        elapsed += last === null ? 0 : Math.min(now - last, 100) / 1000;
        drawFrame(elapsed);
        last = now;
      }
      request = requestAnimationFrame(tick);
    }
    function sync() {
      let target = content.classList.contains('is-result-ready') ? postVenue : location;
      if (step === 0 && target.src !== venue.image && !underCard.hidden) target = underLocation;
      const visible = target.src === venue.image && motion.matches && !content.inert;
      if (visible && drawFrame && canvas.parentElement !== target.parentElement) target.after(canvas);
      if (!visible) canvas.remove();
      const playing = visible && onChapter && !document.hidden && !frame.matches('.paused,.is-picking');
      syncVideo?.(visible ? target : null, playing);
      if (playing && drawFrame) {
        if (!request) request = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(request);
        request = 0;
        last = null;
      }
    }
    const observer = new MutationObserver(sync);
    for (const target of [slide, frame, content, currentCard, underCard]) {
      observer.observe(target, {attributes:true, attributeFilter:['class','hidden','inert']});
    }
    for (const image of [location, underLocation, postVenue]) {
      observer.observe(image, {attributes:true, attributeFilter:['src']});
    }
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  const gearArt = new Map();

  function getTeamGearArt(option) {
    if (!gearArt.has(option)) gearArt.set(option, renderTeamGear(option));
    return gearArt.get(option);
  }

  async function renderTeamGear(option) {
    const art = await loadArt(option.image);
    if (!art) return null;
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
    const pixels = ink.getImageData(0, 0, canvas.width, canvas.height);
    const midtone = foam ? .24 : .42;
    for (let i = 0; i < pixels.data.length; i += 4) {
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
    image.addEventListener('load', () => clock.whenPlaying(() => image.classList.add('is-art-ready')), {once:true});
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
    if (nextStep !== null || index === preview || (!locationDemo.hidden && !interruptSwipeDemo()) || locationDrag) return;
    resetGestureHint();
    if (step === 0) skipLocationDemo();
    lastTap = null;
    if (step === 0 && motion.matches) {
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
    const tilt = motion.matches ? Math.max(-6, Math.min(6, offset / width * 14)) : 0;
    return `translateX(${offset}px) rotate(${tilt}deg) scale(${scale})`;
  }

  function dragLocation(distance, { index, fadeLabel = true } = {}) {
    const width = scene.clientWidth;
    const offset = Math.max(-width, Math.min(width, distance));
    const venues = stages[0].options;
    index ??= (preview + (offset < 0 ? 1 : -1) + venues.length) % venues.length;
    if (locationDrag?.index !== index) {
      setVenue(underLocation, venues[index]);
      underCard.hidden = false;
      scene.classList.add('is-location-dragging');
    }
    const progress = Math.abs(offset) / width;
    const lift = motion.matches ? Math.min(1, progress / .42) : 0;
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
    if (selectDemoSeen || step !== 0 || !motion.matches || !slide.classList.contains('active')) return;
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
    if (demoDismissed || !motion.matches || step !== 0 || content.inert) return;
    clock.cancel(demoTimer);
    demoTimer = clock.after(() => {
      if (!slide.classList.contains('active') || press || locationDrag) return;
      lastTap = null;
      locationDemo.classList.toggle('is-interruptible', swipeDemoCompleted);
      locationDemo.hidden = false;
      const width = scene.clientWidth;
      // Time, horizontal travel as a fraction of the card, hand opacity, and grip.
      const beats = [[0, 0, 0, 0], [160, 0, 1, 0], [390, 0, 1, 1], [820, -.14, 1, 1],
        [1430, .17, 1, 1], [1810, 0, 1, 1], [2010, 0, 0, 1]];
      let previous = clock.now(), elapsed = 0, beat = 1;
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
    if (!motion.matches) {
      finish();
      return;
    }
    const timing = { duration:commit ? 250 : 210, easing:'cubic-bezier(.22,.72,.25,1)', fill:'forwards' };
    // Allow the tilted corners to clear the viewport before swapping the cards.
    const end = commit ? Math.sign(drag.offset) * (drag.width + scene.clientHeight * .055) : 0;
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
    clock.cancel(demoTimer);
    content.style.setProperty('--loadout-leave-opacity', getComputedStyle(content).getPropertyValue('--loadout-step-opacity'));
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
    } else if (motion.matches) {
      press.ringStart ??= ringPosition;
      clock.cancel(ringFrame);
      const travel = Math.max(-.88, Math.min(.88, dx / (scene.clientWidth * .36)));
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
      distance >= Math.abs(dy) * .9 && (distance >= Math.min(52, scene.clientWidth * .13) || flick);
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
    heading.focus({ preventScroll:true });
    presentQuestion();
  }
  intro.addEventListener('animationend', event => {
    if (event.target !== intro) return;
    if (event.animationName === 'loadout-intro-backdrop') clock.whenPlaying(() => { introContinue.hidden = false; });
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
    if (!motion.matches || stopwatch.hasAttribute('src')) return;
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
    intro.classList.remove('is-watch-waiting');
  }
  function syncStopwatch() {
    if (!onChapter || !slide.classList.contains('active') || intro.hidden || introSeen || !motion.matches || document.hidden || frame.matches('.paused,.is-picking') ||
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
    intro.classList.remove('is-watch-waiting');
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
    if (motion.matches) return;
    for (const fading of slide.querySelectorAll('.loadout-choice-label.is-leaving,.loadout-previous-art')) fading.remove();
    finishStepChange();
    content.classList.remove('is-arriving-step');
    intro.classList.remove('is-watch-waiting');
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
  let warmed = false;
  frame.addEventListener('slideenter', event => {
    if (!introSeen && (event.detail === slide || event.detail === slide.previousElementSibling)) preloadStopwatch();
    if (!warmed && (event.detail === slide || event.detail === slide.previousElementSibling)) {
      warmed = true;
      if (stadium) {
        stadiumReady = import(new URL('loadout-stadium.js', base)).then(async ({prepareStadiumLighting, setupStadiumAir}) => {
          const lighting = await prepareStadiumLighting(stadium.image, settings?.stadiumLightMap, season.colors, loadArt).catch(() => null);
          setupStadiumAir(slide, season.colors, lighting);
          return lighting;
        });
      }
      if (sharedRoom) {
        roomReady = import(new URL('fan-cave.js', base))
          .then(({renderFanCave}) => renderFanCave(season, roomUrl, stadium?.image, loadArt))
          .then(art => installVenue(sharedRoom, art)).catch(() => {});
      }
      if (sharedTailgate) {
        tailgateReady = import(new URL('loadout-tailgate.js', base))
          .then(({renderTailgate}) => renderTailgate(season, tailgateUrl, loadArt))
          .then(art => installVenue(sharedTailgate, art)).catch(() => {});
      }
      for (const {options} of stages) {
        for (const option of options) {
          if (option.theme) getTeamGearArt(option);
          else if (option.image) new Image().src = option.image;
        }
      }
    }
    if (event.detail !== slide) return;
    onChapter = true;
    syncPlayback();
    if (initialized) return;
    initialized = true;
    loadResult();
    introContinue.hidden = motion.matches;
    intro.classList.toggle('is-watch-waiting', motion.matches);
    intro.hidden = false;
    content.inert = true;
    syncStopwatch();
    render();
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
