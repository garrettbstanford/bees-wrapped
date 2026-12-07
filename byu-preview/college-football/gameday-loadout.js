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
  const stages = [
    {
      key: 'locations', heading: 'Where are you watching\nthe big game?',
      defaults: [shared('Stadium', 'stadium'), shared('Fan Cave', 'fan-cave'), shared('Tailgate', 'tailgate')],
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
      return [{label, image:option.image ? new URL(option.image, base).href : '', theme:option.theme, uniform:option.uniform}];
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
  let location = currentCard.firstElementChild;
  let underLocation = underCard.firstElementChild;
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
  let locationMotion;
  let locationDrag;
  let locationSettle = [];
  let ringPosition = 0, ringTarget = 0, ringFrame;
  let demoTimer, demoFrame, demoDismissed = false, selectDemoSeen = false;
  let swipeDemoCompleted = false;
  let introSeen = false;
  let press, lastTap, backTimer;
  let marker, lastQuestionLetter, questionTimer, selectionDemoPending = false;
  let hintTimer, hintHideTimer, locationHintTimer, hintsStarted = false;

  let result;
  function loadResult() {
    return result ??= import(new URL('gameday-result.js', base)).then(({setupGamedayResult}) =>
      setupGamedayResult(slide, season));
  }

  const markerReady = import(new URL('animated-marker.js', base)).then(({createAnimatedMarker}) => {
    marker = createAnimatedMarker({
      color:'currentColor',
      isPaused:() => document.hidden || frame.classList.contains('paused'),
    });
    markerSlot.append(marker.svg);
  }, () => {});

  function playQuestionMarker() {
    const letter = lastQuestionLetter;
    markerReady.then(() => {
      if (letter !== lastQuestionLetter || !slide.classList.contains('active') || heading.hidden || content.inert) return;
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
    clearTimeout(questionTimer);
    content.classList.remove('is-presenting-question', 'is-docking-question', 'is-revealing-choices');
    dots.inert = false;
    if (stages[step]) {
      hintsStarted = true;
      resetGestureHint();
      if (step === 0) locationHintTimer = setTimeout(() => showGestureHint(true), 10000);
    }
    if (selectionDemoPending) {
      selectionDemoPending = false;
      showSelectionDemo();
    } else {
      scheduleLocationDemo(240);
    }
  }

  function revealPresentedQuestion() {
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
    clearTimeout(questionTimer);
    if (content.inert) return;
    if (!motion.matches) {
      revealPresentedQuestion();
      return;
    }
    if (stages[step]) {
      const dockGrowth = Number(getComputedStyle(heading).getPropertyValue('--loadout-question-dock-growth'));
      const scale = Math.min(1.95 / dockGrowth, (content.clientWidth - 32) / heading.offsetWidth);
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
    questionTimer = setTimeout(() => {
      if (!slide.classList.contains('active') || !content.classList.contains('is-presenting-question')) return;
      if (stages[step]) finishQuestionPresentation();
      else revealPresentedQuestion();
    }, 3600);
  }

  heading.addEventListener('animationstart', event => {
    if (event.animationName === 'title-letter-in' && event.target === lastQuestionLetter) playQuestionMarker();
  });
  heading.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-question-dock') revealPresentedQuestion();
  });
  postTitle.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-result-title-dock') revealPresentedQuestion();
  });
  dots.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-dots-reveal') finishQuestionPresentation();
  });
  locationDemo.addEventListener('animationend', event => {
    if (event.animationName === 'loadout-select-demo-out') stopLocationDemo();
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
  for (const cue of [introContinue.firstElementChild, locationDemo.querySelector('.loadout-demo-swipe-copy')]) {
    cue.replaceChildren(...buildTitleLetters(cue.textContent, 0, 'pack-char'));
  }
  function setGestureHint(visible) {
    gestureHint.classList.toggle('is-visible', visible);
    gestureHint.setAttribute('aria-hidden', String(!visible));
  }

  function resetGestureHint() {
    clearTimeout(hintTimer);
    clearTimeout(hintHideTimer);
    setGestureHint(hintsStarted && step === 1);
    if (hintsStarted && step === 0) hintTimer = setTimeout(showGestureHint, 4000);
  }

  function showGestureHint(locationReminder = false) {
    if (!hintsStarted) return;
    clearTimeout(hintTimer);
    if ((!locationReminder && press) || !locationDemo.hidden) {
      if (locationReminder) locationHintTimer = setTimeout(() => showGestureHint(true), 250);
      else hintTimer = setTimeout(showGestureHint, 250);
      return;
    }
    if (gestureHint.classList.contains('is-visible')) return;
    setGestureHint(true);
    hintHideTimer = setTimeout(resetGestureHint, 2600);
  }

  function stopGestureHints() {
    hintsStarted = false;
    clearTimeout(locationHintTimer);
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

  async function decorateFanCave() {
    const roomUrl = new URL('art/loadout/fan-cave.webp', base).href;
    const option = stages[0].options.find(option => option.image === roomUrl);
    if (!option) return;
    const mark = season.artwork.emblem || season.artwork.openingEmblem;
    const [room, helmet, pennantMark, screen] = await Promise.all([
      loadArt(roomUrl), loadArt('art/loadout/fan-cave-helmet.webp'), loadArt(mark), loadArt(settings?.fanCaveScreen),
    ]);
    if (!room) return;
    const result = document.createElement('canvas');
    result.width = 720;
    result.height = 1080;
    const ink = result.getContext('2d');
    ink.drawImage(room, 0, 0, result.width, result.height);

    // The props and screen are registered to the shared room's 720 × 1080 artwork.
    if (screen) {
      const scale = Math.max(316 / screen.width, 186 / screen.height);
      const width = 316 / scale, height = 186 / scale;
      ink.drawImage(screen, (screen.width - width) / 2, (screen.height - height) / 2, width, height, 228, 225, 316, 186);
    }

    ink.save();
    ink.translate(603, 231);
    ink.shadowColor = '#130b07b0';
    ink.shadowBlur = 5;
    ink.shadowOffsetY = 3;
    ink.fillStyle = season.colors.red;
    ink.beginPath();
    ink.moveTo(-40, 0);
    ink.lineTo(40, 0);
    ink.lineTo(0, 115);
    ink.fill();
    ink.shadowColor = 'transparent';
    ink.fillStyle = season.colors.paper;
    ink.fillRect(-44, -4, 88, 5);
    if (pennantMark) {
      const scale = Math.min(47 / pennantMark.width, 33 / pennantMark.height);
      const width = pennantMark.width * scale, height = pennantMark.height * scale;
      ink.drawImage(pennantMark, -width / 2, 32 - height / 2, width, height);
    }
    ink.font = '800 17px Barlow, sans-serif';
    ink.textBaseline = 'middle';
    ink.textAlign = 'center';
    ink.fillText(season.shortTeam, 0, pennantMark ? 65 : 39, pennantMark ? 32 : 52);
    ink.restore();

    if (helmet) {
      const shell = document.createElement('canvas');
      shell.width = helmet.width;
      shell.height = helmet.height;
      const paint = shell.getContext('2d', { willReadFrequently:true });
      paint.fillStyle = season.helmet?.color || season.colors.red;
      paint.fillRect(0, 0, 1, 1);
      const color = paint.getImageData(0, 0, 1, 1).data;
      paint.clearRect(0, 0, 1, 1);
      paint.drawImage(helmet, 0, 0);
      const pixels = paint.getImageData(0, 0, shell.width, shell.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const red = pixels.data[i], green = pixels.data[i + 1], blue = pixels.data[i + 2];
        // The green mask limits the tint to the shell and preserves the faceguard and lighting.
        const coverage = Math.min(1, Math.max(0, (green - Math.max(red, blue) - 8) / 36));
        const light = (red * .21 + green * .72 + blue * .07) / 128;
        for (let channel = 0; channel < 3; channel++) {
          const tinted = color[channel] * (.22 + light * .78) + Math.max(0, light - 1) * 50;
          pixels.data[i + channel] += (tinted - pixels.data[i + channel]) * coverage;
        }
      }
      paint.putImageData(pixels, 0, 0);
      const height = 105 * shell.height / shell.width;
      ink.save();
      ink.shadowColor = '#140d08d0';
      ink.shadowBlur = 6;
      ink.shadowOffsetY = 3;
      ink.drawImage(shell, 551, 454 - height, 105, height);
      ink.restore();
    }

    const decorated = await encodeArt(result, .87);
    if (!decorated) return;
    option.image = decorated;
    if (location.src === roomUrl) location.src = option.image;
    if (underLocation.src === roomUrl) underLocation.src = option.image;
    if (postVenue.src === roomUrl) postVenue.src = option.image;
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
    image.src = option.image;
    image.addEventListener('error', () => image.remove(), { once:true });
    if (option.theme) {
      getTeamGearArt(option).then(src => {
        if (src) image.src = src;
      });
    }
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
  }

  uniformSource?.addEventListener('jerseyrendered', () => {
    for (const canvas of slide.querySelectorAll('.loadout-prop canvas')) copyUniform(canvas);
    if (step === stages.length) loadResult().then(view => view.refresh());
  });

  function setVenue(image, venue) {
    image.parentElement.classList.toggle('is-fan-cave', venue.label.toLowerCase() === 'fan cave');
    if (!venue.image) {
      image.hidden = true;
      image.removeAttribute('src');
      return false;
    }
    if (image.src === venue.image) {
      image.hidden = image.complete && !image.naturalWidth;
      return false;
    }
    image.hidden = false;
    image.src = venue.image;
    return true;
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
    cancelAnimationFrame(ringFrame);
    const start = ringPosition;
    if (!motion.matches || start === ringTarget) {
      paintItemRing(ringTarget);
      return;
    }
    const startTime = performance.now();
    function tick(now) {
      const time = motion.matches ? Math.min(1, (now - startTime) / 580) : 1;
      const spring = 1 - Math.exp(-7 * time) * (Math.cos(13 * time) + 7 / 13 * Math.sin(13 * time));
      paintItemRing(time === 1 ? ringTarget : start + (ringTarget - start) * spring);
      if (time < 1) ringFrame = requestAnimationFrame(tick);
    }
    ringFrame = requestAnimationFrame(tick);
  }

  function showItemRing(alreadyMounted) {
    const {options, key} = stages[step];
    if (!alreadyMounted) {
      cancelAnimationFrame(ringFrame);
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

  function showScene(direction = 0) {
    const venue = stages[0].options[step === 0 ? preview : choices[0]];
    if (setVenue(location, venue)) {
      locationMotion?.cancel();
      if (motion.matches) locationMotion = location.animate([
        { opacity:.5, transform:`translateX(${direction * 4}%) scale(1.085)` }, { opacity:1, transform:'none' },
      ], { duration:340, easing:'ease-out' });
    }
    const sameStage = scene.dataset.stage === String(step);
    scene.dataset.stage = step;
    if (step > 0 && step < stages.length) {
      showItemRing(sameStage);
    } else {
      cancelAnimationFrame(ringFrame);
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

  function showChoice(direction = 0, { keepName = false } = {}) {
    const option = stages[step].options[preview];
    if (!keepName) setAnimatedText(choiceName, option.label);
    hit.setAttribute('aria-label', `Lock in ${option.label}`);
    for (const [index, dot] of Array.from(dots.children).entries()) {
      dot.setAttribute('aria-pressed', String(index === preview));
    }
    showScene(direction);
  }

  function browse(index, direction) {
    if (index === preview || (!locationDemo.hidden && !interruptSwipeDemo()) || locationDrag) return;
    resetGestureHint();
    if (step === 0) skipLocationDemo();
    lastTap = null;
    preview = index;
    showChoice(direction);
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

  function dragLocation(distance, { fadeLabel = true } = {}) {
    const width = scene.clientWidth;
    const offset = Math.max(-width, Math.min(width, distance));
    const venues = stages[0].options;
    const index = (preview + (offset < 0 ? 1 : -1) + venues.length) % venues.length;
    if (locationDrag?.index !== index) {
      locationMotion?.cancel();
      setVenue(underLocation, venues[index]);
      underCard.hidden = false;
      scene.classList.add('is-location-dragging');
    }
    const progress = Math.abs(offset) / width;
    const lift = motion.matches ? Math.min(1, progress / .42) : 0;
    const held = motion.matches && scene.classList.contains('is-location-pressed');
    const scale = (held ? .97 : 1) - (held ? .08 : .11) * lift;
    locationDrag = { offset, index, width, scale };
    currentCard.style.transform = locationCardTransform(offset, width, scale);
    currentCard.style.borderRadius = `${(held ? 12 : 0) + (held ? 18 : 30) * lift}px`;
    if (fadeLabel) choiceName.style.opacity = Math.max(0, 1 - Math.abs(offset) / Math.min(84, width * .23));
    const dotProgress = Math.min(1, progress / .7);
    for (const [dotIndex, dot] of Array.from(dots.children).entries()) {
      dot.style.setProperty('--loadout-dot-focus', dotIndex === preview ? 1 - dotProgress : dotIndex === index ? dotProgress : 0);
    }
  }

  function stopLocationDemo() {
    clearTimeout(demoTimer);
    cancelAnimationFrame(demoFrame);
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
    stopLocationDemo();
    commitSelection();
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
    clearTimeout(demoTimer);
    demoTimer = setTimeout(() => {
      if (!slide.classList.contains('active') || press || locationDrag) return;
      lastTap = null;
      locationDemo.classList.toggle('is-interruptible', swipeDemoCompleted);
      locationDemo.hidden = false;
      const width = scene.clientWidth;
      // Time, horizontal travel as a fraction of the card, hand opacity, and grip.
      const beats = [[0, 0, 0, 0], [160, 0, 1, 0], [390, 0, 1, 1], [820, -.14, 1, 1],
        [1430, .17, 1, 1], [1810, 0, 1, 1], [2010, 0, 0, 1]];
      let previous = performance.now(), elapsed = 0, beat = 1;
      function tick(now) {
        const delta = document.hidden || frame.classList.contains('paused') ? 0 : Math.min(now - previous, 80);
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
        demoFrame = requestAnimationFrame(tick);
      }
      locationDemo.style.opacity = 0;
      demoFrame = requestAnimationFrame(tick);
    }, delay);
  }

  frame.addEventListener('pointerdown', event => {
    if (!locationDemo.hidden && !interruptSwipeDemo()) event.stopPropagation();
  }, { capture:true });
  document.addEventListener('wheel', event => {
    if (event.ctrlKey || locationDemo.hidden || interruptSwipeDemo()) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture:true, passive:false });

  function finishLocationDrag(commit) {
    const drag = locationDrag;
    if (!drag) return;
    lastTap = null;
    if (commit) {
      setAnimatedText(choiceName, stages[0].options[drag.index].label);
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
        showChoice(0, { keepName:true });
        showSelectionDemo();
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
      ...Array.from(dots.children, (dot, index) => dot.animate([
        { '--loadout-dot-focus':dot.style.getPropertyValue('--loadout-dot-focus') },
        { '--loadout-dot-focus':index === (commit ? drag.index : preview) ? 1 : 0 },
      ], timing)),
    ];
    if (!commit) locationSettle.push(choiceName.animate([{ opacity:choiceName.style.opacity }, { opacity:1 }], timing));
    locationSettle[0].onfinish = finish;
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

  function lockIn({ showHeart = false } = {}) {
    if (hit.hidden || content.inert || (!locationDemo.hidden && !interruptSwipeDemo()) || locationDrag) return;
    if (step === 0) skipLocationDemo();
    lastTap = null;
    if (showHeart) {
      locationDemo.classList.add('is-confirming');
      locationDemo.hidden = false;
      return;
    }
    commitSelection();
  }

  function commitSelection() {
    choices[step] = preview;
    step += 1;
    preview = choices[step] ?? 0;
    render(true);
  }
  hit.addEventListener('click', event => {
    if (event.detail === 0) lockIn();   // keyboard and assistive technology activation
  });
  hit.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || locationDrag) return;
    if (step === 0) skipLocationDemo();
    press = { id:event.pointerId, x:event.clientX, y:event.clientY, time:event.timeStamp };
    hit.setPointerCapture(event.pointerId);
    if (step === 0) scene.classList.add('is-location-pressed');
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
      dragLocation(dx);
    } else if (motion.matches) {
      press.ringStart ??= ringPosition;
      cancelAnimationFrame(ringFrame);
      const travel = Math.max(-.88, Math.min(.88, dx / (scene.clientWidth * .36)));
      paintItemRing(press.ringStart + travel);
    }
  });
  function cancelPress(event) {
    if (press?.id !== event.pointerId) return;
    if (press.ringStart !== undefined) settleItemRing();
    press = lastTap = null;
    scene.classList.remove('is-location-pressed');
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
    if (locationDrag) {
      event.preventDefault();
      dragLocation(dx);
      scene.classList.remove('is-location-pressed');
      finishLocationDrag(pickerSwipe);
      return;
    }
    scene.classList.remove('is-location-pressed');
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
    step -= 1;
    preview = choices[step];
    render(true);
  }
  back.addEventListener('click', () => {
    if (back.hidden || !locationDemo.hidden || backTimer) return;
    if (!motion.matches) {
      goBack();
      return;
    }
    back.classList.remove('is-nudging', 'is-tapping');
    void back.offsetWidth;
    back.classList.add('is-tapping');
    backTimer = setTimeout(() => {
      backTimer = null;
      if (locationDemo.hidden) goBack();
    }, 140);
  });
  back.addEventListener('animationend', event => {
    if (event.animationName === 'chapter-arrow-bounce') back.classList.remove('is-tapping');
  });
  function finishIntro() {
    intro.hidden = true;
    content.inert = false;
    heading.focus({ preventScroll:true });
    presentQuestion();
  }
  intro.addEventListener('animationend', event => {
    if (event.target !== intro) return;
    if (event.animationName === 'loadout-intro-backdrop') introContinue.hidden = false;
    else if (event.animationName === 'loadout-intro-fade') finishIntro();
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
    if (intro.hidden || introSeen) return;
    clearTimeout(watchTimeout);
    stopwatch.pause();
    intro.classList.add('is-watch-still');
    intro.classList.remove('is-watch-waiting');
  }
  function syncStopwatch() {
    if (intro.hidden || introSeen || !motion.matches || document.hidden || frame.matches('.paused,.is-picking') ||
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
    clearTimeout(watchTimeout);
    intro.classList.remove('is-watch-waiting');
  });
  stopwatch.addEventListener('seeked', syncStopwatch);
  stopwatch.addEventListener('error', showStopwatchStill);
  const watchPlayback = new MutationObserver(syncStopwatch);
  for (const target of [frame, document.documentElement]) {
    watchPlayback.observe(target, { attributes:true, attributeFilter:['class'] });
  }
  document.addEventListener('visibilitychange', syncStopwatch);

  motion.addEventListener('change', () => {
    syncStopwatch();
    if (motion.matches) return;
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
      decorateFanCave();
      for (const {options} of stages) {
        for (const option of options) {
          if (option.theme) getTeamGearArt(option);
          else if (option.image) new Image().src = option.image;
        }
      }
    }
    if (event.detail !== slide) return;
    loadResult();
    intro.classList.remove('is-continuing');
    introContinue.hidden = motion.matches;
    introContinue.disabled = false;
    intro.classList.remove('is-watch-still');
    intro.classList.toggle('is-watch-waiting', !introSeen && motion.matches);
    intro.hidden = introSeen;
    content.inert = !introSeen;
    syncStopwatch();
    if (step === stages.length && !post.hidden) return;
    render();
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    press = lastTap = null;
    clearTimeout(questionTimer);
    stopGestureHints();
    cancelAnimationFrame(ringFrame);
    clearTimeout(backTimer);
    backTimer = null;
    back.classList.remove('is-nudging', 'is-tapping');
    scene.classList.remove('is-location-pressed');
    stopLocationDemo();
    resetLocationDrag();
    intro.hidden = true;
    syncStopwatch();
    if (stopwatch.currentTime) stopwatch.currentTime = 0;
    marker?.reset();
    content.classList.remove('is-presenting-question', 'is-docking-question', 'is-revealing-choices', 'is-result-ready');
  });
})();
