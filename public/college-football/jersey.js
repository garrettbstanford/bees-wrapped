(() => {
  const slide = document.querySelector('.s-jersey');
  const season = window.footballSeason;
  if (season.chapters?.jersey === false) {
    slide?.remove();
    return;
  }
  if (!slide) return;
  const frame = slide.closest('.frame');
  const fan = window.footballFan;
  const settings = season.jersey ?? {};
  const assetRoot = new URL('.', document.currentScript.src);
  const editor = slide.querySelector('.jersey-editor');
  const content = slide.querySelector('.jersey-content');
  const actions = slide.querySelector('.jersey-actions');
  const story = slide.querySelector('.jersey-story');
  const hearts = slide.querySelector('.jersey-hearts');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const touchScreen = matchMedia('(pointer: coarse)');
  const viewport = window.visualViewport;
  const locationTag = story.querySelector('.jersey-story-location');
  const locationPin = locationTag.querySelector('path').getAttribute('d');
  const shine = slide.querySelector('.jersey-shine');
  const heading = slide.querySelector('.chapter-intro-heading');
  const displayCase = slide.querySelector('.jersey-case');
  const nameField = editor.elements['jersey-name'];
  const numberField = editor.elements['jersey-number'];
  const swatches = slide.querySelectorAll('.jersey-swatches button');
  const schoolColor = season.colors.red;
  const uniforms = {
    team: {
      color:settings.color ?? schoolColor, lettering:settings.lettering ?? season.colors.paper,
      outline:settings.outline ?? '#20191d', stripes:settings.sleeveStripes ?? [],
    },
    white: {
      color:'#f5f4f1', lettering:schoolColor, outline:'#202125',
      stripes:[schoolColor, '#f5f4f1', schoolColor],
    },
    black: {
      color:'#202125', lettering:'#f5f4f1', outline:schoolColor,
      stripes:[schoolColor, '#f5f4f1', schoolColor],
    },
  };
  let uniformColor = 'team';
  const shareButtons = [...slide.querySelectorAll('.jersey-share, .jersey-social')];
  const status = slide.querySelector('.jersey-status');
  const cabinet = slide.querySelector('.jersey-cabinet');
  const reopen = slide.querySelector('.jersey-reopen');
  const canvas = slide.querySelector('.jersey-uniform');
  const previous = slide.querySelector('.jersey-previous');
  const previousInk = previous.getContext('2d');
  let colorFade;
  const context = canvas.getContext('2d');
  const size = canvas.width;
  const print = document.createElement('canvas');
  const printInk = print.getContext('2d', { willReadFrequently:true });
  const nameY = settings.nameY ?? .303;
  const numberY = settings.numberY ?? .505;
  const printWidth = 440;
  const printX = (size - printWidth) / 2;
  const printTop = Math.min(size - 3, Math.max(2, Math.floor(Math.min(nameY, numberY - .13) * size) - 50));
  print.width = printWidth;
  print.height = Math.min(size - printTop - 2, Math.ceil(Math.max(nameY, numberY + .13) * size) + 45 - printTop);
  editor.style.setProperty('--jersey-name-y', `${nameY * 100}%`);
  editor.style.setProperty('--jersey-number-y', `${numberY * 100}%`);
  const defaultNumber = String(settings.defaultNumber ?? '26');
  locationTag.hidden = !season.venue && !season.city;
  if (settings.verified === false) story.querySelector('.jersey-story-verified')?.remove();
  let artwork;
  let saved;
  let file;
  let heartTimer;

  function loadImage(path) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = new URL(path, assetRoot);
    });
  }

  function readFields() {
    return {
      name: (nameField.value.trim() || season.mascot).toLocaleUpperCase(),
      number: numberField.value || defaultNumber,
      color: uniformColor,
    };
  }

  function makeUniform(source) {
    const uniform = document.createElement('canvas');
    uniform.width = uniform.height = size;
    const ink = uniform.getContext('2d');
    const scale = Math.min(720 / source.width, 720 / source.height);
    const width = source.width * scale;
    const height = source.height * scale;
    const x = (size - width) / 2;
    const y = (size - height) / 2;
    const palette = uniforms[uniformColor];
    const colors = [palette.color, ...palette.stripes].map(color => {
      ink.fillStyle = '#ffffff';
      ink.fillStyle = color;
      ink.fillRect(0, 0, 1, 1);
      return ink.getImageData(0, 0, 1, 1).data;
    });
    ink.clearRect(0, 0, size, size);
    ink.drawImage(source, x, y, width, height);
    const fabric = ink.getImageData(0, 0, size, size);
    const light = new Uint8ClampedArray(size * size);
    for (let i = 0; i < fabric.data.length; i += 4) {
      if (!fabric.data[i + 3]) continue;
      light[i / 4] = .2126 * fabric.data[i] + .7152 * fabric.data[i + 1] + .0722 * fabric.data[i + 2];
      if (settings.preserveArtworkColors && uniformColor === 'team') continue;
      const px = ((i / 4) % size - x) / width;
      const py = (Math.floor(i / 4 / size) - y) / height;
      const fromEdge = Math.min(px, 1 - px);
      // Project stripes across the sleeves at the same angle as the cuff.
      const stripe = Math.floor((py + fromEdge * .55 - .335) / .024);
      const color = fromEdge < .235 && py < .52 && stripe >= 0 ? colors[stripe + 1] ?? colors[0] : colors[0];
      const fabricLight = light[i / 4] / 255;
      const shade = .23 + .77 * fabricLight;
      const shine = Math.max(0, fabricLight - .62) * .32;
      for (let channel = 0; channel < 3; channel++) {
        fabric.data[i + channel] = color[channel] * shade + (255 - color[channel]) * shine;
      }
    }
    ink.putImageData(fabric, 0, 0);
    return { uniform, light, width, height };
  }

  function applyLettering(design) {
    printInk.clearRect(0, 0, printWidth, print.height);
    printInk.textAlign = 'center';
    printInk.textBaseline = 'middle';
    printInk.lineJoin = 'bevel';
    printInk.strokeStyle = uniforms[design.color].outline;
    printInk.fillStyle = uniforms[design.color].lettering;
    function letter(text, y, fontSize, maxWidth, edge, spacing) {
      printInk.font = `900 ${fontSize}px Barlow, sans-serif`;
      printInk.letterSpacing = `${spacing}px`;
      printInk.lineWidth = design.color === 'black' ? edge * 1.6 : edge;
      printInk.strokeText(text, printWidth / 2, y * size - printTop, maxWidth);
      printInk.fillText(text, printWidth / 2, y * size - printTop, maxWidth);
    }
    if (saved || document.activeElement !== nameField) letter(design.name, nameY, 60, 340, 3, 4);
    if (saved || document.activeElement !== numberField) letter(design.number, numberY, 227, 345, 8, 8);

    const flat = printInk.getImageData(0, 0, printWidth, print.height).data;
    const shaped = printInk.createImageData(printWidth, print.height);
    const { light } = artwork;
    // Warp the transfer around folds, then light it with the photographed fabric and its mesh.
    for (let y = 2; y < print.height - 2; y++) {
      for (let x = 8; x < printWidth - 8; x++) {
        const fabricIndex = (y + printTop) * size + x + printX;
        const dx = Math.max(-5, Math.min(5, Math.round((light[fabricIndex + 8] - light[fabricIndex - 8]) / 24)));
        const dy = Math.max(-4, Math.min(4, Math.round((light[fabricIndex + 7 * size] - light[fabricIndex - 7 * size]) / 30)));
        const sx = x + dx;
        const sy = y + dy;
        if (sx < 0 || sx >= printWidth || sy < 0 || sy >= print.height) continue;
        const from = (sy * printWidth + sx) * 4;
        if (!flat[from + 3] || !light[fabricIndex]) continue;
        const to = (y * printWidth + x) * 4;
        const shade = .32 + .78 * light[fabricIndex] / 255 - ((x + y) % 3 === 0 ? .033 : 0);
        shaped.data[to] = flat[from] * shade;
        shaped.data[to + 1] = flat[from + 1] * shade;
        shaped.data[to + 2] = flat[from + 2] * shade;
        shaped.data[to + 3] = flat[from + 3] * .95;
      }
    }
    printInk.putImageData(shaped, 0, 0);
    context.drawImage(print, printX, printTop);
  }

  function renderJersey(design = saved ?? readFields()) {
    canvas.setAttribute('aria-label', `${design.name}, number ${design.number}, on a ${design.color === 'team' ? 'team color' : design.color} jersey in a display case`);
    if (!artwork) return;
    context.clearRect(0, 0, size, size);
    context.drawImage(artwork.uniform, 0, 0);
    applyLettering(design);
    if (settings.backNeckMark && artwork.logo) {
      const mark = artwork.logo;
      const scale = Math.min(95 / mark.width, 55 / mark.height);
      const width = mark.width * scale;
      const height = mark.height * scale;
      context.drawImage(mark, (size - width) / 2, size * .22 - height / 2, width, height);
    }
    canvas.dataset.rendered = '';
    canvas.dispatchEvent(new Event('jerseyrendered'));
  }

  function playEditShine() {
    slide.classList.add('has-committed-edit');
    shine.classList.remove('is-edit-shining');
    if (reducedMotion.matches) return;
    void shine.offsetWidth;
    shine.classList.add('is-edit-shining');
  }

  function captureVisibleColor() {
    const opacity = Number(getComputedStyle(previous).opacity);
    colorFade?.cancel();
    if (opacity > 0) {
      // A second tap starts from the blend already on screen.
      previousInk.globalCompositeOperation = 'destination-in';
      previousInk.fillStyle = `rgba(0,0,0,${opacity})`;
      previousInk.fillRect(0, 0, size, size);
      previousInk.globalCompositeOperation = 'destination-over';
    } else {
      previousInk.clearRect(0, 0, size, size);
    }
    previousInk.drawImage(canvas, 0, 0);
    previousInk.globalCompositeOperation = 'source-over';
  }

  function drawLocationTag(ink) {
    if (locationTag.hidden) return;
    const title = season.venue || season.city;
    const detail = season.venue && season.city;
    ink.save();
    const titleFont = '800 54px Barlow, sans-serif';
    const detailFont = '600 43px Barlow, sans-serif';
    ink.font = titleFont;
    const titleWidth = ink.measureText(title).width;
    ink.font = detailFont;
    const textWidth = Math.min(820, Math.max(titleWidth, detail ? ink.measureText(detail).width : 0));
    const left = 540 - (textWidth + 70) / 2;
    ink.fillStyle = ink.strokeStyle = '#fff';
    ink.shadowColor = '#000a';
    ink.shadowBlur = 10;
    ink.shadowOffsetY = 3;
    ink.font = titleFont;
    ink.fillText(title, left + 70, 374 + (detail ? -4 : 17), textWidth);
    if (detail) {
      ink.font = detailFont;
      ink.fillText(detail, left + 70, 417, textWidth);
    }
    ink.translate(left, 374 - 27);
    ink.scale(2.25, 2.25);
    ink.lineWidth = 1.7;
    ink.stroke(new Path2D(locationPin));
    ink.restore();
  }

  function renderStory() {
    const output = document.createElement('canvas');
    output.width = 1080;
    output.height = 1920;
    const ink = output.getContext('2d');
    const background = ink.createRadialGradient(540, 1040, 0, 540, 1040, 990);
    background.addColorStop(0, season.colors.red);
    background.addColorStop(1, season.colors.background);
    ink.fillStyle = background;
    ink.fillRect(0, 0, 1080, 1920);
    ink.fillStyle = '#ffffff45';
    ink.fillRect(62, 85, 956, 6);
    ink.fillStyle = season.colors.paper;
    ink.fillRect(62, 85, 593, 6);
    const logo = artwork.logo;
    const logoWidth = logo ? Math.min(130, 95 * logo.width / logo.height) : 0;
    if (logo) {
      const logoHeight = logoWidth * logo.height / logo.width;
      ink.drawImage(logo, 62, 175 - logoHeight / 2, logoWidth, logoHeight);
    }
    const titleX = logo ? 212 : 62;
    ink.font = '800 50px Barlow, sans-serif';
    ink.fillText(season.team, titleX, 178, 1018 - titleX);
    ink.font = '600 35px Barlow, sans-serif';
    ink.fillText(`${season.season} Season Wrapped`, titleX, 226, 1018 - titleX);
    drawLocationTag(ink);
    ink.drawImage(artwork.cabinet, 56, 476, 968, 968);
    ink.save();
    ink.shadowColor = '#000b';
    ink.shadowBlur = 22;
    ink.shadowOffsetY = 12;
    ink.drawImage(canvas, 56, 476, 968, 968);
    ink.restore();
    ink.textAlign = 'center';
    ink.font = '900 102px Barlow, sans-serif';
    ink.fillText('MY GAME DAY', 540, 1565, 940);
    ink.font = '900 120px Barlow, sans-serif';
    ink.fillText('JERSEY', 540, 1677, 940);
    return output;
  }

  function prepareShare() {
    if (!artwork || !saved) return;
    const design = saved;
    renderStory().toBlob(blob => {
      if (saved !== design) return;
      if (!blob) { status.textContent = 'The story image couldn’t be prepared.'; return; }
      file = new File([blob], `${season.slug}-jersey-story.png`, { type:'image/png' });
      shareButtons.forEach(button => { button.disabled = false; });
    }, 'image/png');
  }

  function holdPreview(hold) {
    slide.toggleAttribute('data-hold', hold);
    slide.dispatchEvent(new Event('slideholdchange', { bubbles:true }));
  }

  function stopHeartFlurries() {
    clearTimeout(heartTimer);
    hearts.querySelectorAll('.jersey-heart-flurry').forEach(heart => heart.remove());
  }

  function playHeartFlurry() {
    const count = 4 + Math.floor(Math.random() * 9);
    const wave = document.createDocumentFragment();
    let delay = 0;
    for (let i = 0; i < count; i++) {
      const heart = hearts.firstElementChild.cloneNode(true);
      heart.classList.add('jersey-heart-flurry');
      heart.style.setProperty('--drift', `${Math.round(Math.random() * 58 - 26)}px`);
      heart.style.setProperty('--flurry-delay', `${delay}ms`);
      heart.addEventListener('animationend', () => heart.remove(), { once:true });
      wave.append(heart);
      delay += 12 + Math.round(Math.random() * 94);
    }
    hearts.append(wave);
    heartTimer = setTimeout(playHeartFlurry, delay + 1300 + Math.random() * 4300);
  }

  function syncHeartFlurries() {
    stopHeartFlurries();
    if (!document.hidden && !reducedMotion.matches && slide.matches('.active.is-jersey-preview')) {
      heartTimer = setTimeout(playHeartFlurry, 1000 + Math.random() * 2100);
    }
  }
  reducedMotion.addEventListener('change', syncHeartFlurries);
  document.addEventListener('visibilitychange', syncHeartFlurries);

  const spotlights = slide.querySelector('.jersey-spotlights'), glare = slide.querySelector('.jersey-glare');
  const beams = slide.querySelectorAll('.jersey-spotlights i');
  // CSS animation keyframes do not reliably expose the animated cone angle. Read
  // the painted light, including its lens flare and the pool falling on the case.
  const lightLayers = [
    ...Array.from(beams, beam => [beam, null, ['opacity', 'transform', 'rotate', 'scale', '--beam-spread']]),
    [spotlights, '::before', ['opacity']],
    [spotlights, '::after', ['opacity', 'translate']],
    [glare, null, ['opacity']],
    [glare, '::before', ['scale']],
    [glare, '::after', ['scale']],
  ];
  let lightBlends = [], returningLight = null;

  function readLighting() {
    return lightLayers.map(([element, pseudo, properties]) => {
      const style = getComputedStyle(element, pseudo);
      return Object.fromEntries(properties.map(key => [key, style.getPropertyValue(key)]));
    });
  }
  function clearLightBlends() {
    for (const blend of lightBlends) blend.cancel();
    lightBlends = [];
  }
  function blendLighting(pose, leaving = false) {
    clearLightBlends();
    if (reducedMotion.matches) return;
    // An empty final keyframe follows the underlying CSS, including the lamp's
    // idle sway. A second gesture can interrupt this blend at its painted pose.
    lightBlends = lightLayers.map(([element, pseudoElement], i) => element.animate([pose[i], {}], {
      id:leaving ? 'slide-exit' : '', pseudoElement, duration:360, easing:'cubic-bezier(.28,0,.24,1)',
    }));
    syncLightPlayback();
  }
  function syncLightPlayback() {
    const paused = frame.matches('.paused') || document.documentElement.classList.contains('is-loading');
    for (const blend of lightBlends) {
      if (paused && blend.playState === 'running') blend.pause();
      else if (!paused && blend.playState === 'paused') blend.play();
    }
  }
  const lightWatch = new MutationObserver(syncLightPlayback);
  for (const el of [frame, document.documentElement]) lightWatch.observe(el, { attributes:true, attributeFilter:['class'] });
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) clearLightBlends(); });

  function lightEntrance() {
    return [spotlights, glare].flatMap(el => el.getAnimations({ subtree:true })).filter(a =>
      a instanceof CSSAnimation && a.effect.getTiming().iterations !== Infinity && a.playState !== 'finished');
  }
  function settleLighting(pose) {
    for (const entrance of lightEntrance()) entrance.finish();
    blendLighting(pose);
  }

  function showPreview() {
    if (saved) return;
    const light = !reducedMotion.matches && lightEntrance().length ? readLighting() : null;
    // Going on before the entrance is over: the title settles straight into place, and a jersey not yet in fades in
    // with the story around it (jersey.css)
    heading?.dispatchEvent(new Event('chaptertitlehurry'));
    const caseShown = Number(getComputedStyle(displayCase).opacity);
    if (caseShown < 1 && !reducedMotion.matches) {
      displayCase.style.setProperty('--jersey-case-from', caseShown);
      slide.classList.add('is-jersey-case-late');
    }
    colorFade?.cancel();
    shine.classList.remove('is-edit-shining');
    saved = readFields();
    renderJersey();
    const focusEditor = editor.contains(document.activeElement);
    editor.inert = true;
    reopen.hidden = false;
    actions.inert = false;
    story.removeAttribute('aria-hidden');
    holdPreview(true);
    slide.classList.remove('is-jersey-entering');
    slide.classList.add('is-jersey-preview', 'has-seen-jersey-reveal');
    if (light) settleLighting(light);
    syncHeartFlurries();
    if (focusEditor) reopen.focus({ preventScroll:true });
    prepareShare();
  }

  function showEditor(focusName = false) {
    saved = file = null;
    shareButtons.forEach(button => { button.disabled = true; });
    reopen.hidden = true;
    actions.inert = true;
    editor.inert = false;
    story.setAttribute('aria-hidden', 'true');
    slide.classList.remove('is-jersey-preview');
    stopHeartFlurries();
    holdPreview(false);
    status.textContent = '';
    if (focusName) nameField.focus({ preventScroll:true });
    renderJersey();
  }

  const shared = new URLSearchParams(location.search).get('s')?.split('.')[0] === 'jersey';
  const nameParts = fan.name?.trim().split(/\s+/) ?? [];
  nameField.value = shared || fan.recipientType === 'company' ? '' :
    (fan.lastName?.trim() || (nameParts.length > 1 ? nameParts.at(-1) : ''));
  nameField.placeholder = season.mascot;
  numberField.value = defaultNumber;
  numberField.placeholder = defaultNumber;
  const swatchGroup = slide.querySelector('.jersey-swatches');
  const selectedSwatch = () => [...swatches].findIndex(swatch => swatch.dataset.uniform === uniformColor);
  // A swipe through the colors changes the jersey as it passes each one, and shines once it lets go (shine = false)
  function selectUniform(index, shine = true) {
    const button = swatches[index];
    const color = button.dataset.uniform;
    if (saved || uniformColor === color) return;
    const animate = artwork && !reducedMotion.matches;
    if (animate) captureVisibleColor();
    uniformColor = color;
    swatchGroup.style.setProperty('--selected-swatch', index);
    for (const swatch of swatches) swatch.setAttribute('aria-pressed', String(swatch === button));
    if (artwork) Object.assign(artwork, makeUniform(artwork.source));
    renderJersey();
    if (animate) {
      colorFade = previous.animate([{ opacity:1 }, { opacity:0 }], {
        duration:460, easing:'cubic-bezier(.35,0,.2,1)',
      });
      if (shine) playEditShine();
    }
  }
  for (const [index, button] of swatches.entries()) {
    button.style.setProperty('--swatch', uniforms[button.dataset.uniform].color);
    button.addEventListener('click', () => selectUniform(index));
  }

  // Swiping sideways on the editor turns through the colors the way pages scroll: a swipe to the left brings on the
  // next color. A drag along the colors themselves carries the ring under the finger. Either way the ring follows
  // (--swatch-at, jersey.css), stretching a little past the first and last colors, and the jersey changes as it
  // passes each one. Let go and the ring springs onto the nearest color, or on to the next one with a flick. A
  // trackpad's sideways scroll does the same, settling once it goes quiet. Each step is claimed (preventDefault)
  // before the story's own swipe handling sees it (app.js, which registers after this).
  const lastSwatch = swatches.length - 1;
  const swipeReady = () => slide.classList.contains('active') && !saved && !editor.contains(document.activeElement) &&
    getComputedStyle(swatchGroup).visibility === 'visible';
  let swipe = null, wheelSwipe = null, swiped = false;
  function startSwipe(along) {
    const ring = new DOMMatrix(getComputedStyle(swatchGroup, '::after').transform);   // from wherever it is now
    const step = swatches[0].getBoundingClientRect().width;
    swatchGroup.classList.add('is-swiping');
    return {
      from:ring.m41 / step, first:selectedSwatch(), samples:[],
      unit:along ? step : -Math.max(frame.getBoundingClientRect().width * .35, step * 2),
    };
  }
  function trackSwipe(gesture, offset, time) {
    const raw = gesture.from + offset / gesture.unit;
    const near = Math.min(lastSwatch, Math.max(0, raw));
    const over = raw - near;
    swatchGroup.style.setProperty('--swatch-at', near + Math.sign(over) * (1 - 1 / (Math.abs(over) * 1.2 + 1)) * .45);
    gesture.samples.push([time, raw]);
    while (time - gesture.samples[0][0] > 100) gesture.samples.shift();
    const current = selectedSwatch();
    if (Math.abs(near - current) > .55) {   // past the halfway mark, with a little give so it can't flicker there
      selectUniform(Math.round(near), false);
      navigator.vibrate?.(8);
    }
    return raw;
  }
  function settleSwipe(gesture, raw, velocity = 0) {
    const near = Math.round(Math.min(lastSwatch, Math.max(0, raw)));
    const flung = Math.round(Math.min(lastSwatch, Math.max(0, raw + velocity * 150)));
    swatchGroup.classList.remove('is-swiping');
    swatchGroup.style.removeProperty('--swatch-at');
    selectUniform(Math.max(near - 1, Math.min(near + 1, flung)), false);
    if (selectedSwatch() !== gesture.first && artwork && !reducedMotion.matches) playEditShine();
  }

  frame.addEventListener('pointerdown', event => {
    swipe = null;
    swiped = false;
    if (event.button !== 0 || !event.isPrimary || wheelSwipe || !slide.contains(event.target) || !swipeReady()) return;
    // A field keeps a press of its own on a mouse, which focuses on the way down
    if (event.target.closest('input') && event.pointerType === 'mouse') return;
    swipe = { id:event.pointerId, x:event.clientX, y:event.clientY, along:swatchGroup.contains(event.target), gesture:null };
  });
  frame.addEventListener('pointermove', event => {
    if (swipe?.id !== event.pointerId) return;
    if (!swipe.gesture) {
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) swipe = null;   // the story's up-and-down swipe
      if (!swipe || Math.abs(dx) <= 10 || !swipeReady()) return;
      swipe.x = event.clientX;   // counted from here, so the ring doesn't jump the slack taken up
      swipe.gesture = startSwipe(swipe.along);
      swiped = true;
      frame.setPointerCapture(event.pointerId);
      for (const button of swatches) button.classList.remove('is-pressed');
    }
    event.preventDefault();
    trackSwipe(swipe.gesture, event.clientX - swipe.x, event.timeStamp);
  });
  function endSwipe(event) {
    if (swipe?.id !== event.pointerId) return;
    const { gesture, x } = swipe;
    swipe = null;
    if (!gesture) return;
    event.preventDefault();
    const raw = trackSwipe(gesture, event.clientX - x, event.timeStamp);
    const [start, from] = gesture.samples[0];
    const velocity = event.type === 'pointerup' && event.timeStamp > start ? (raw - from) / (event.timeStamp - start) : 0;
    settleSwipe(gesture, raw, velocity);
  }
  frame.addEventListener('pointerup', endSwipe);
  frame.addEventListener('pointercancel', endSwipe);
  // A swipe is no tap: it doesn't press a color it started on, or open a field to type
  frame.addEventListener('touchend', event => { if (swiped) event.preventDefault(); }, { passive:false });
  swatchGroup.addEventListener('click', event => {
    if (!swiped || !event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  slide.addEventListener('wheel', event => {
    if (!wheelSwipe && (swipe?.gesture || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || !swipeReady())) return;
    event.preventDefault();
    wheelSwipe ??= { gesture:startSwipe(false), offset:0 };
    wheelSwipe.offset -= event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? frame.clientWidth : 1);
    const raw = trackSwipe(wheelSwipe.gesture, wheelSwipe.offset, event.timeStamp);
    clearTimeout(wheelSwipe.quiet);
    wheelSwipe.quiet = setTimeout(() => {
      settleSwipe(wheelSwipe.gesture, raw);
      wheelSwipe = null;
    }, 140);
  }, { passive:false });
  renderJersey();
  editor.addEventListener('input', event => {
    if (event.target === numberField) {
      const number = numberField.value.replace(/[^0-9]/g, '').slice(0, 2);
      if (number !== numberField.value) numberField.value = number;
    }
    // The native input displays its own text until blur commits it to the jersey.
    if (!editor.contains(document.activeElement)) renderJersey();
  });
  editor.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    editor.requestSubmit();
  });
  editor.addEventListener('submit', event => {
    event.preventDefault();
    document.activeElement.blur();
  });
  shine.addEventListener('animationend', () => {
    shine.classList.remove('is-edit-shining');
    if (!saved && !editor.contains(document.activeElement)) slide.dispatchEvent(new Event('chapterreveal', { bubbles:true }));
  });
  // The reveal is over once the controls are in: a return visit opens on the lit room
  editor.addEventListener('animationend', event => {
    if (event.target === editor && event.animationName === 'jersey-controls-in') slide.classList.add('has-seen-jersey-reveal');
  });
  function fitEditorToViewport() {
    const editing = touchScreen.matches && slide.classList.contains('active') && editor.contains(document.activeElement);
    if (!editing) {
      content.classList.remove('is-keyboard-compact');
      return;
    }
    const bounds = frame.getBoundingClientRect();
    const viewportTop = viewport?.offsetTop ?? 0;
    const top = Math.max(0, viewportTop - bounds.top);
    const bottom = Math.min(bounds.height, viewportTop + (viewport?.height ?? innerHeight) - bounds.top);
    const height = bottom - top;
    const compact = height < 500 || height < bounds.height - 60;
    content.classList.toggle('is-keyboard-compact', compact);
    if (compact) {
      content.style.setProperty('--jersey-viewport-top', `${top}px`);
      content.style.setProperty('--jersey-viewport-height', `${height}px`);
    }
  }
  viewport?.addEventListener('resize', fitEditorToViewport);
  viewport?.addEventListener('scroll', fitEditorToViewport);
  window.addEventListener('resize', fitEditorToViewport);
  editor.addEventListener('focusin', fitEditorToViewport);
  editor.addEventListener('focusout', () => requestAnimationFrame(fitEditorToViewport));

  editor.querySelectorAll('input').forEach(field => {
    const key = field === nameField ? 'name' : 'number';
    let original;
    field.addEventListener('focus', () => {
      original = readFields()[key];
      editor.classList.add('has-edited');
      if (!touchScreen.matches) field.select();
      renderJersey();
    });
    field.addEventListener('blur', () => {
      renderJersey();
      if (readFields()[key] === original) return;
      playEditShine();
    });
  });
  reopen.addEventListener('click', () => showEditor(true));
  slide.addEventListener('storymove', event => {
    if (event.detail > 0 && !saved) {
      event.preventDefault();
      showPreview();
    } else if (event.detail < 0 && saved) {
      event.preventDefault();
      showEditor();
    }
  });

  function download(image, service) {
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.href = url;
    link.download = image.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    status.textContent = service ? `Story image downloaded. Upload it in ${service}.` : 'Story image downloaded.';
  }

  actions.addEventListener('click', async event => {
    const button = event.target.closest('.jersey-share, .jersey-social');
    if (!button) return;
    if (!file) return;
    const image = file;
    const service = button.dataset.social;
    const attachment = { files:[image] };
    const payload = {
      title: 'My gameday jersey',
      text: `Check out the ${season.shortTeam || season.team} jersey I made!`,
      ...attachment,
    };
    try {
      if (navigator.canShare?.(attachment)) {
        if (service) status.textContent = `Choose ${service}, or save the image and add it to your story in the app.`;
        await navigator.share(navigator.canShare(payload) ? payload : attachment);
      }
      else download(image, service);
    } catch (error) {
      if (error.name !== 'AbortError') download(image, service);
    }
  });

  function revealArtwork() {
    if (!artwork || !slide.classList.contains('active') || slide.classList.contains('has-seen-jersey-reveal')) return;
    slide.classList.add(reducedMotion.matches ? 'has-seen-jersey-reveal' : 'is-jersey-entering');
  }

  let loading;
  function loadArtwork() {
    const logo = season.artwork?.openingEmblem || season.artwork?.emblem;
    const uniformPath = settings.artwork ?? 'art/jersey-blank.webp';
    return loading ??= Promise.all([
      loadImage('art/jersey-display-case.webp'),
      loadImage(uniformPath),
      logo ? loadImage(logo).catch(() => null) : null,
      document.fonts.load('900 100px Barlow').catch(() => []),
      document.fonts.load('800 54px Barlow').catch(() => []),
      document.fonts.load('600 43px Barlow').catch(() => []),
    ]).then(async ([caseImage, uniform, logo]) => {
      if (!slide.classList.contains('active') && getComputedStyle(slide).visibility === 'visible') {
        await new Promise(resolve => slide.addEventListener('slidehidden', resolve, { once:true }));
      }
      artwork = { cabinet:caseImage, source:uniform, ...makeUniform(uniform), logo };
      cabinet.style.backgroundImage = `url("${caseImage.src}")`;
      shine.style.maskImage = `url("${uniform.src}")`;
      shine.style.maskSize = `${100 * artwork.width / size}% ${100 * artwork.height / size}%`;
      renderJersey();
      prepareShare();
      revealArtwork();
    }).catch(() => {
      status.textContent = 'The jersey artwork is temporarily unavailable.';
    });
  }
  window.storyTheme.drawGearJersey = async thumbnail => {
    await loadArtwork();
    if (!artwork || !thumbnail.isConnected) return;
    const side = Math.max(artwork.width, artwork.height);
    const inset = (size - side) / 2;
    const ink = thumbnail.getContext('2d');
    ink.imageSmoothingQuality = 'high';
    ink.drawImage(canvas, inset, inset, side, side, 0, 0, thumbnail.width, thumbnail.height);
    thumbnail.hidden = false;
  };
  // Warm the artwork one chapter before the editor opens.
  // The first visit opens on the spotlight swinging through the camera (.is-first-visit, transitions.css). The mark
  // stays until the next visit, so that entrance keeps its timing all the way through.
  let visited = false;
  frame.addEventListener('slideenter', event => {
    if (event.detail === slide || event.detail === slide.previousElementSibling || event.detail?.matches('.s-loadout')) loadArtwork();
    if (event.detail !== slide) return;
    slide.classList.toggle('is-first-visit', !visited);
    visited = true;
    if (returningLight) {
      settleLighting(returningLight);
      returningLight = null;
    }
    revealArtwork();
    syncHeartFlurries();
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail === slide) {
      if (slide.matches('.active') && !reducedMotion.matches) blendLighting(readLighting(), true);
      if (editor.contains(document.activeElement)) document.activeElement.blur();
      clearTimeout(heartTimer);
    }
  });
  frame.addEventListener('slidehidden', event => {
    if (event.detail === slide) {
      // A quick reversal ends the departure while the room is still visible.
      returningLight = !reducedMotion.matches && getComputedStyle(slide).visibility === 'visible' ? readLighting() : null;
      clearLightBlends();
      content.classList.remove('is-keyboard-compact');
      colorFade?.cancel();
      stopHeartFlurries();
      slide.classList.remove('is-jersey-entering', 'has-committed-edit', 'is-jersey-case-late');
      shine.classList.remove('is-edit-shining');
    }
  });
})();
