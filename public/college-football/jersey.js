(() => {
  const slide = document.querySelector('.s-jersey');
  const season = window.footballSeason;
  if (season.chapters?.jersey === false) {
    slide?.remove();
    return;
  }
  if (!slide) return;
  const frame = slide.closest('.frame');
  const perf = window.storyPerf;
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
  const swatchGroup = slide.querySelector('.jersey-swatches');
  const swatches = swatchGroup.querySelectorAll('button');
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
  const shadow = slide.querySelector('.jersey-shadow');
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
  const printHeight = Math.min(size - printTop - 2, Math.ceil(Math.max(nameY, numberY + .13) * size) + 45 - printTop);
  editor.style.setProperty('--jersey-name-y', `${nameY * 100}%`);
  editor.style.setProperty('--jersey-number-y', `${numberY * 100}%`);
  const defaultNumber = String(settings.defaultNumber ?? '26');
  locationTag.hidden = !season.venue && !season.city;
  if (settings.verified === false) story.querySelector('.jersey-story-verified')?.remove();
  let artwork;
  let saved;
  let file;
  slide.storyShareFile = () => file;
  let exporting;
  let heartTimer;
  let shareTimer;

  function loadImage(path) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = new URL(path, assetRoot);
    });
  }

  // A picture that will be read as pixels. Fetched as a file and decoded from that, the decoding is done off the
  // page's own thread; an <img> drawn to a canvas is decoded on it, at that moment.
  // The <img> comes first all the same, onto the copy the page already holds (the loading script reads the jersey
  // chapters ahead): once the file is fetched the browser forgets that copy, and a picture asked for after that goes
  // back to the site, which a slow or dropped connection may not answer. Where the page holds no copy yet, the <img>
  // goes ahead of pictures that are not needed so soon. The file is asked for once the <img> has it (at once, for a
  // copy the page holds: a busy page can be seconds late to say so), from the browser's cache where the site lets it
  // keep one. A bitmap not made within five seconds of the first ask, or not made at all, leaves the <img> to be
  // drawn as before, and the file is no longer downloaded, nor asked for if the <img> came later than that: from a
  // site that lets the browser keep no copy, over a slow connection, a second download would only hold the jersey
  // back. Not one second: the jersey is asked for as the chapter before it opens, and a slow phone busy with that
  // entrance can take four to make the bitmap.
  function loadPixels(path) {
    const url = new URL(path, assetRoot);
    const image = new Image();
    image.fetchPriority = 'high';
    const loaded = new Promise((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = reject;
    });
    image.src = url;
    if (!window.createImageBitmap) return loaded;
    const giveUp = new AbortController();
    const late = new Promise((resolve, reject) => setTimeout(() => {
      giveUp.abort();
      reject();
    }, 5000));
    const bitmap = (image.complete ? Promise.resolve() : loaded)
      .then(() => fetch(url, { cache:'force-cache', signal:giveUp.signal }))
      .then(response => response.ok ? response.blob() : Promise.reject(response.status))
      .then(picture => createImageBitmap(picture));
    return Promise.race([bitmap, late]).catch(() => {
      bitmap.then(picture => picture.close(), () => {});   // one that comes after all is let go
      return loaded;
    });
  }

  // A spare moment between the frames of whatever is on screen (soon enough, where the browser can't say)
  const whenIdle = (work, timeout) => window.requestIdleCallback ?
    requestIdleCallback(work, { timeout }) : setTimeout(work, Math.min(timeout, 120));
  const stopIdle = window.requestIdleCallback ? id => cancelIdleCallback(id) : clearTimeout;
  // Work done to the end at once, from a generator, which pauses between small pieces of it
  function finish(work) {
    for (;;) {
      const piece = work.next();
      if (piece.done) return piece.value;
    }
  }
  // The same work done in the page's spare moments: as many pieces as each has room for, then on in the next. A
  // moment that came late (the page is busy), or that the browser can't measure, takes a small slice, a tenth
  // of a second apart, so the jersey is still ready within a few seconds. When the viewer arrives at the jersey the
  // rest is done straight through: it can't show without it.
  function spareWork(work, current) {
    return new Promise((resolve, reject) => {
      let wait = 0, hurry = slide.classList.contains('active');
      function next(deadline) {
        wait = 0;
        const idle = deadline && !deadline.didTimeout;
        const until = performance.now() + 5;
        const room = () => hurry || (performance.now() < until && (!idle || deadline.timeRemaining() > 2));
        try {
          if (!current()) {
            frame.removeEventListener('slideenter', arrive);
            work.return();
            return resolve(null);
          }
          for (;;) {
            const piece = work.next();
            if (piece.done) {
              frame.removeEventListener('slideenter', arrive);
              return resolve(piece.value);
            }
            if (!room()) { wait = whenIdle(next, 100); return; }
          }
        } catch (error) {
          frame.removeEventListener('slideenter', arrive);
          reject(error);
        }
      }
      function arrive(event) {
        if (event.detail !== slide) return;
        hurry = true;
        if (!wait) return;
        stopIdle(wait);
        next();
      }
      frame.addEventListener('slideenter', arrive);
      if (hurry) next();
      else wait = whenIdle(next, 2000);
    });
  }

  function readFields() {
    return {
      name: (nameField.value.trim() || season.mascot).toLocaleUpperCase(),
      number: numberField.value || defaultNumber,
      color: uniformColor,
    };
  }

  // The blank uniform as photographed, read once: where it sits in the case, its pixels, and how light each one is
  // (its folds and mesh), which shades both its colors and the lettering. A generator: it pauses every few rows.
  function* readFabric(source) {
    const scale = Math.min(720 / source.width, 720 / source.height);
    const width = source.width * scale;
    const height = source.height * scale;
    const x = (size - width) / 2;
    const y = (size - height) / 2;
    const left = Math.floor(x);
    const top = Math.floor(y);
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(x + width) - left;
    sheet.height = Math.ceil(y + height) - top;
    const ink = sheet.getContext('2d', { willReadFrequently:true });
    ink.drawImage(source, x - left, y - top, width, height);
    const fabric = ink.getImageData(0, 0, sheet.width, sheet.height);
    sheet.width = sheet.height = 0;
    const light = new Uint8ClampedArray(size * size);
    yield;
    for (let row = 0, i = 0; row < fabric.height; row++) {
      for (let at = (row + top) * size + left, end = at + fabric.width; at < end; at++, i += 4) {
        if (fabric.data[i + 3]) light[at] = .2126 * fabric.data[i] + .7152 * fabric.data[i + 1] + .0722 * fabric.data[i + 2];
      }
      if (row % 24 === 23) yield;
    }
    return { fabric, light, x, y, left, top, width, height };
  }

  function colorBytes(color) {
    printInk.clearRect(0, 0, 1, 1);
    printInk.fillStyle = '#ffffff';
    printInk.fillStyle = color;
    printInk.fillRect(0, 0, 1, 1);
    return printInk.getImageData(0, 0, 1, 1).data;
  }

  // The uniform in one of its colors, kept once made, so going back to a color costs nothing: a color takes the
  // fabric's own light and shade, and the sleeve stripes are projected across the sleeves at the same angle as the
  // cuff. Kept only once it is done (dyeing pauses every few rows).
  const dyeUniform = (name, art = artwork) => art.dyes.get(name) ?? finish(dyeing(name, art));
  function* dyeing(name, { fabric, light, x, y, left, top, width, height, dyes }) {
    const dyed = new ImageData(new Uint8ClampedArray(fabric.data), fabric.width, fabric.height);
    if (settings.preserveArtworkColors && name === 'team') {
      dyes.clear();
      dyes.set(name, dyed);
      return dyed;
    }
    const palette = uniforms[name];
    // each color at every lightness the fabric has: darker in the folds, with a sheen where it is lightest
    const tints = [palette.color, ...palette.stripes].map(color => {
      const bytes = colorBytes(color);
      const tint = new Uint8ClampedArray(256 * 3);
      for (let level = 0; level < 256; level++) {
        const fabricLight = level / 255;
        const shade = .23 + .77 * fabricLight;
        const shine = Math.max(0, fabricLight - .62) * .32;
        for (let channel = 0; channel < 3; channel++) {
          tint[level * 3 + channel] = bytes[channel] * shade + (255 - bytes[channel]) * shine;
        }
      }
      return tint;
    });
    const { data } = dyed;
    for (let row = 0, i = 0; row < fabric.height; row++) {
      const py = (row + top - y) / height;
      const lightRow = (row + top) * size + left;
      for (let column = 0; column < fabric.width; column++, i += 4) {
        if (!data[i + 3]) continue;
        let tint = tints[0];
        if (py < .52) {
          const px = (column + left - x) / width;
          const fromEdge = Math.min(px, 1 - px);
          if (fromEdge < .235) {
            const stripe = Math.floor((py + fromEdge * .55 - .335) / .024);
            if (stripe >= 0) tint = tints[stripe + 1] ?? tints[0];
          }
        }
        const level = light[lightRow + column] * 3;
        data[i] = tint[level];
        data[i + 1] = tint[level + 1];
        data[i + 2] = tint[level + 2];
      }
      if (row % 24 === 23) yield;
    }
    dyes.clear();
    dyes.set(name, dyed);
    return dyed;
  }

  // The jersey's shadow on the back of the case: its outline, 4px down and blurred by 6px at a phone's size (what
  // drop-shadow(0 4px 6px) gives; a canvas counts the same blur as 12). It is all blur, so it is drawn once into a
  // small canvas of its own (.jersey-shadow) rather than left to a filter, which a phone works out again whenever
  // the light over the case moves.
  function castShadow(source, { x, y, width, height }) {
    const ink = shadow.getContext('2d');
    const scale = shadow.width / size;
    const unit = shadow.width / 340;   // a CSS pixel, with the case at its usual size on a phone
    const aside = shadow.width * 2;    // the outline itself is drawn off the canvas: only its shadow lands on it
    ink.clearRect(0, 0, shadow.width, shadow.height);
    ink.imageSmoothingQuality = 'high';
    ink.shadowColor = '#000c';
    ink.shadowBlur = 12 * unit;
    ink.shadowOffsetX = aside;
    ink.shadowOffsetY = 4 * unit;
    ink.drawImage(source, x * scale - aside, y * scale, width * scale, height * scale);
  }

  function* applyLettering(design, art) {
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
    const { light } = art;
    yield;
    // Warp the transfer around folds, then light it with the photographed fabric and its mesh.
    for (let y = 2; y < print.height - 2; y++) {
      if (y % 24 === 0) yield;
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

  function describeJersey(design) {
    canvas.setAttribute('aria-label', `${design.name}, number ${design.number}, on a ${design.color === 'team' ? 'team color' : design.color} jersey in a display case`);
  }
  function renderJersey(design = saved ?? readFields()) {
    describeJersey(design);
    if (!artwork) return;
    finish(drawJersey(design, artwork));
    showJersey();
  }
  // The jersey drawn on its canvas (a generator: the lettering pauses every few rows)
  function* drawJersey(design, art) {
    context.clearRect(0, 0, size, size);
    context.putImageData(dyeUniform(uniformColor, art), art.left, art.top);
    yield* applyLettering(design, art);
    if (settings.backNeckMark && art.logo) {
      const mark = art.logo;
      const scale = Math.min(95 / mark.width, 55 / mark.height);
      const width = mark.width * scale;
      const height = mark.height * scale;
      context.drawImage(mark, (size - width) / 2, size * .22 - height / 2, width, height);
    }
  }
  function showJersey() {
    thumbnail.width = thumbnail.height = 480;
    const inset = size * .1;
    thumbnail.getContext('2d').drawImage(canvas, inset, inset, size * .8, size * .8, 0, 0, 480, 480);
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

  // The image is only shared from here, so a viewer who has already moved on has it made on the way back
  // (slideenter, below) rather than in the next chapter's entrance. One already being packed is not made again.
  function prepareShare() {
    clearTimeout(shareTimer);
    if (!artwork || !saved || file || exporting === saved || !slide.classList.contains('active')) return;
    const design = saved;
    const output = renderStory();
    exporting = design;
    output.toBlob(blob => {
      output.width = output.height = 0;
      if (exporting === design) exporting = null;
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

  const chapterClock = window.storyTheme.createChapterClock(slide);
  // The hearts are sent up from here rather than by CSS animations: once anything in the page listens for an
  // animation's turns (Chrome's own controls on a video do), the browser stops on the page's main thread at every turn
  // of every endless CSS animation, some five page frames a turn for these. The rise, each step eased out, is in pixels
  // from the story card's width (its own, should the story be shown scaled). Every pose names the same moves in the
  // same order, still ones included: with a pose that named fewer, the browser blended whole matrices and Chrome set
  // each rise up again on every frame the page drew, each time asking for another (as the social hearts found,
  // social-post.css), some eight page frames a second for the four hearts alone.
  const RISE = 1320;
  let storyWidth = 0;
  function riseFrames({ start, span, drift }) {
    const height = storyWidth * .288;
    const at = share => (start + share * RISE) / span;
    const pose = (opacity, x, y, scale, turn) => ({ opacity, transform:`translate(${x}px,${y}px) scale(${scale}) rotate(${turn}deg)` });
    const top = pose(0, drift, -height, .74, 0);
    return [
      { offset:0, ...pose(0, 0, 0, .38, 0) },
      { offset:at(0), ...pose(0, 0, 0, .38, 0), easing:'ease-out' },
      { offset:at(.13), ...pose(1, drift * .45, height * -.22, 1.07, -9), easing:'ease-out' },
      { offset:at(.4), ...pose(.92, drift + 3, height * -.63, .96, 6), easing:'ease-out' },
      { offset:at(.57), ...pose(.6, drift - 2, height * -.84, .88, -4), easing:'ease-out' },
      { offset:at(.72), ...top },
      { offset:1, ...top },
    ];
  }
  const rises = new Map();   // each heart's rise under way → where it sits in its span and how far it drifts
  function rise(heart, place, timing) {
    const animation = heart.animate(riseFrames(place), timing);
    rises.set(animation, place);
    return animation;
  }
  function settle(animation) {
    if (animation.playState !== 'finished') animation.cancel();
    rises.delete(animation);
  }
  // The card's size comes from the layout, read after it (a ResizeObserver hears then): a rise under way when it
  // changes goes on at the new height, as a rise drawn from the card's size in CSS did
  new ResizeObserver(([entry]) => {
    if (!entry.contentRect.width) return;
    storyWidth = entry.contentRect.width;
    for (const [animation, place] of rises) animation.effect.setKeyframes(riseFrames(place));
  }).observe(hearts.parentElement);
  // Paused, or in a tab out of sight, the story holds the hearts where they are, as it holds the rest of the chapter
  // (app.js marks the slide data-paused and the page page-hidden: slides.css, styles.css)
  function holdHearts() {
    const held = slide.hasAttribute('data-paused') || document.hidden;
    for (const animation of rises.keys()) {
      if (held && animation.playState === 'running') animation.pause();
      else if (!held && animation.playState === 'paused') animation.play();
    }
  }

  // Four hearts rise in turn, each on its own beat, for as long as the story is up
  const beatHearts = Array.from(hearts.children, heart => [heart, {
    start:0, span:RISE, drift:parseFloat(heart.style.getPropertyValue('--drift')) || 0,
  }, 480 + Number(heart.style.getPropertyValue('--beat')) * 330]);
  let beats = [];
  function syncBeats() {
    const on = !reducedMotion.matches && slide.matches('.active.is-jersey-preview');
    if (on === beats.length > 0) return;
    beats.forEach(settle);
    beats = on ? beatHearts.map(([heart, place, delay]) => rise(heart, place, { duration:RISE, delay, iterations:Infinity, fill:'both' })) : [];
    holdHearts();
  }

  // A flurry's hearts are kept once made and sent up again by the next one: taking a heart out of the page as it
  // fades costs a phone a layout of the whole story, a dozen times a flurry. They go up one after another but on one
  // clock: each rise sits at its own moment in a span all of them share. Started each after a delay of its own, the
  // hearts had the page work out the story again as each one set off, some 30 to 60 page frames a flurry against 20.
  const spareHearts = [];
  let flurries = [];
  function rest(flurry) {
    if (!flurries.includes(flurry)) return;
    flurries = flurries.filter(other => other !== flurry);
    for (const animation of flurry) {
      settle(animation);
      spareHearts.push(animation.effect.target);
    }
  }

  function stopHeartFlurries() {
    chapterClock.cancel(heartTimer);
    flurries.forEach(rest);
  }

  function playHeartFlurry() {
    const count = perf.count(4 + Math.floor(Math.random() * 9));   // fewer at a time on a slower phone
    const places = [];
    let delay = 0;
    for (let i = 0; i < count; i++) {
      places.push([spareHearts.pop() ?? hearts.appendChild(hearts.firstElementChild.cloneNode(true)), delay, Math.round(Math.random() * 58 - 26)]);
      delay += 12 + Math.round(Math.random() * 94);
    }
    const span = places.at(-1)[1] + RISE;
    const flurry = places.map(([heart, start, drift]) => rise(heart, { start, span, drift }, span));
    flurries.push(flurry);
    holdHearts();
    flurry[0].finished.then(() => rest(flurry), () => {});
    heartTimer = chapterClock.after(playHeartFlurry, delay + 1300 + Math.random() * 4300);
  }
  // The beats go with the story card (.active.is-jersey-preview), the hearts hold with the story (data-paused)
  new MutationObserver(() => {
    syncBeats();
    holdHearts();
  }).observe(slide, { attributes:true, attributeFilter:['class', 'data-paused'] });

  function syncHeartFlurries() {
    stopHeartFlurries();
    if (!document.hidden && !reducedMotion.matches && slide.matches('.active.is-jersey-preview')) {
      heartTimer = chapterClock.after(playHeartFlurry, 1000 + Math.random() * 2100);
    }
  }
  reducedMotion.addEventListener('change', () => {
    syncBeats();
    syncHeartFlurries();
  });
  document.addEventListener('visibilitychange', () => {
    holdHearts();
    syncHeartFlurries();
  });

  const spotlights = slide.querySelector('.jersey-spotlights'), glare = slide.querySelector('.jersey-glare');
  const beams = slide.querySelectorAll('.jersey-spotlights i');
  // CSS animation keyframes do not reliably expose the animated cone angle. Read
  // the painted light, including the lamp's glare and the pool falling on the case.
  const lightLayers = [
    ...Array.from(beams, beam => [beam, null, ['opacity', 'transform', 'rotate', 'scale', '--beam-spread']]),
    [spotlights, '::before', ['opacity']],
    [spotlights, '::after', ['opacity', 'translate']],
    [glare, null, ['opacity']],
    [glare, '::before', ['opacity']],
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
    if (!leaving) {
      lightBlends.forEach((blend, i) => blend.finished.then(() => freeIdleLight(...lightLayers[i]), () => {}));
    }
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

  const isOn = ({ effect }, target, pseudo) => effect.target === target && (effect.pseudoElement || '') === (pseudo || '');
  const isIdle = light => light instanceof CSSAnimation && light.effect.getTiming().iterations === Infinity;
  // Chrome leaves an animation to the page's main thread for good if, as it starts, something else on the same element
  // animates the same property where only the page can: the light's idle sway and breathing (transitions.css) under
  // the blends above, which also carry the cone (--beam-spread), or under a later visit's entrance. A finished blend
  // still counts for as long as it is kept (lightBlends). Drawn by the page, the idle light asked for a frame of the
  // whole story 25 to 50 times a second for as long as the room was up. Once a blend or an entrance on an element is
  // over, its finished blend is let go and its idle light set to the time it is already at, which has Chrome look
  // again and take it over; nothing on screen changes.
  function freeIdleLight(target, pseudo) {
    for (const blend of lightBlends) if (blend.playState === 'finished' && isOn(blend, target, pseudo)) blend.cancel();
    for (const light of [spotlights, glare].flatMap(el => el.getAnimations({ subtree:true }))) {
      if (isOn(light, target, pseudo) && isIdle(light) && light.playState === 'running') light.currentTime = light.currentTime;
    }
  }
  // The first visit's light starts to sway and breathe only as each part's entrance ends (transitions.css), and is set
  // on the light's own clock: the pool's drift, under way since the entrance began and held whenever the light is. So
  // it keeps the time it would have kept from the start.
  const lit = { 'jersey-light-on':'is-lit', 'jersey-glare-on':'is-lit', 'jersey-pool':'is-pool-lit' };
  for (const el of [spotlights, glare]) el.addEventListener('animationend', event => {
    const { target, pseudoElement } = event;
    const mark = slide.classList.contains('is-first-visit') && lit[event.animationName];
    if (!mark) {
      freeIdleLight(target, pseudoElement);
      return;
    }
    target.classList.add(mark);
    const lights = [spotlights, glare].flatMap(element => element.getAnimations({ subtree:true }));
    const clock = lights.find(light => light.animationName === 'jersey-pool-drift');
    if (!clock) return;
    for (const light of lights) {
      if (light === clock || !isOn(light, target, pseudoElement) || !isIdle(light)) continue;
      if (clock.startTime !== null && light.playState === 'running') light.startTime = clock.startTime;
      else light.currentTime = clock.currentTime;
    }
  });

  function lightEntrance() {
    return [spotlights, glare].flatMap(el => el.getAnimations({ subtree:true })).filter(a =>
      a instanceof CSSAnimation && a.effect.getTiming().iterations !== Infinity && a.playState !== 'finished');
  }
  function settleLighting(pose) {
    const entrances = lightEntrance();
    for (const entrance of entrances) entrance.finish();
    blendLighting(pose);
    // A first visit's flash cut short keeps its look as it fades, the lamp's light added to the beams under it
    // (transitions.css), until the glare has settled to its glow. Left while it fades, the chapter keeps that look as
    // it goes, as it does when left mid-flash, and drops it once out of sight (slidehidden).
    const fading = entrances.some(entrance => entrance.animationName === 'jersey-glare-on') &&
      lightBlends.find(blend => isOn(blend, glare));
    if (!fading) return;
    glare.classList.add('is-flash-fading');
    const settled = () => glare.classList.remove('is-flash-fading');
    fading.finished.then(settled, () => { if (slide.classList.contains('active')) settled(); });
  }

  // The case and the heading sit elsewhere, and the case at another size, in the story preview. They are laid out
  // once where they are going and carried there from where they were by a transform, which a phone moves without
  // laying the chapter out again on every frame of the move.
  const carried = [[displayCase, 520], [heading, 480]].filter(([element]) => element);
  function settleCarried() {
    for (const [element] of carried) {
      for (const move of element.getAnimations()) if (move.id === 'jersey-carry') move.cancel();
    }
  }
  function carry(change) {
    const moving = !reducedMotion.matches && slide.classList.contains('active');
    const from = moving && carried.map(([element]) => element.getBoundingClientRect());   // mid-move, where it has got to
    change();
    settleCarried();
    if (!moving) return;
    carried.forEach(([element, duration], i) => {
      const to = element.getBoundingClientRect();
      if (!from[i].width || !to.width) return;
      const unit = element.offsetWidth / to.width;   // the page's own pixels, should the story be shown scaled
      const x = (from[i].left + from[i].width / 2 - to.left - to.width / 2) * unit;
      const y = (from[i].top + from[i].height / 2 - to.top - to.height / 2) * unit;
      const scale = from[i].width / to.width;
      if (Math.abs(x) < .5 && Math.abs(y) < .5 && Math.abs(scale - 1) < .002) return;
      element.animate([{ transform:`translate(${x}px,${y}px) scale(${scale})` }, { transform:'none' }],
        { id:'jersey-carry', duration, easing:'cubic-bezier(.22,.7,.21,1)' });
    });
  }

  let jerseyCheer, replayJerseyCheer = false;
  function cancelJerseyCheer() {
    chapterClock.cancel(jerseyCheer);
    canvas.removeEventListener('jerseyrendered', queueJerseyCheer);
  }
  function queueJerseyCheer() {
    if (!saved || !slide.classList.contains('active')) return;
    const settle = displayCase.getAnimations().find(animation => animation.id === 'jersey-carry') ??
      story.getAnimations().find(animation => animation.transitionProperty === 'transform');
    const cue = () => {
      const moving = settle && settle.playState !== 'idle' && settle.playState !== 'finished';
      if (moving && settle.effect.getComputedTiming().endTime - settle.currentTime > 250) {
        jerseyCheer = chapterClock.frame(cue);
      } else {
        window.sound?.crowdCue?.('jersey', slide, { skipped:!moving, replay:replayJerseyCheer });
        replayJerseyCheer = false;
      }
    };
    jerseyCheer = chapterClock.frame(cue);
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
    frame.dispatchEvent(new Event('recapchoice'));
    renderJersey();
    const focusEditor = editor.contains(document.activeElement);
    editor.inert = true;
    swatchGroup.inert = true;
    reopen.hidden = false;
    actions.classList.add('is-revealing');
    actions.inert = false;
    story.removeAttribute('aria-hidden');
    holdPreview(true);
    carry(() => {
      slide.classList.remove('is-jersey-entering');
      slide.classList.add('is-jersey-preview', 'has-seen-jersey-reveal');
    });
    if (artwork) queueJerseyCheer();
    else canvas.addEventListener('jerseyrendered', queueJerseyCheer, { once:true });
    if (light) settleLighting(light);
    syncHeartFlurries();
    if (focusEditor) reopen.focus({ preventScroll:true });
    // The story image is drawn and packed once the case has settled into the story card: it is a big picture, and
    // made at once it would stall the first frames of that move. The share buttons wait for it either way.
    clearTimeout(shareTimer);
    shareTimer = setTimeout(prepareShare, reducedMotion.matches ? 0 : 560);
  }

  function showEditor(focusName = false) {
    cancelJerseyCheer();
    clearTimeout(shareTimer);
    saved = file = null;
    frame.dispatchEvent(new Event('recapchoice'));
    shareButtons.forEach(button => { button.disabled = true; });
    reopen.hidden = true;
    actions.inert = true;
    editor.inert = false;
    swatchGroup.inert = false;
    story.setAttribute('aria-hidden', 'true');
    carry(() => slide.classList.remove('is-jersey-preview'));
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
    getComputedStyle(swatches[0]).visibility === 'visible';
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
  shine.addEventListener('animationend', event => {
    if (event.pseudoElement) return;   // the band's sweep (jersey.css) ends with the glint's own fade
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
      settleCarried();   // over the keyboard the case goes straight to its place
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
  reopen.addEventListener('click', () => {
    replayJerseyCheer = true;
    showEditor(true);
  });
  actions.addEventListener('transitionend', event => {
    if (event.target === actions && event.propertyName === 'opacity' && actions.inert) actions.classList.remove('is-revealing');
  });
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
    if ((!button.dataset.social || button.dataset.social === 'Instagram') && window.storyTheme.shareCurrentChapter?.(slide)) return;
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

  const thumbnail = document.createElement('canvas');
  thumbnail.width = thumbnail.height = 0;
  let loading, artVisit = 0;
  function releaseArtwork() {
    artVisit++;
    artwork = loading = null;
    cabinet.style.removeProperty('background-image');
    shine.style.removeProperty('mask-image');
    for (const surface of [canvas, shadow, previous, print]) surface.width = surface.height = 0;
  }

  function loadArtwork(owner = slide) {
    const logo = season.artwork?.openingEmblem || season.artwork?.emblem;
    const uniformPath = settings.artwork ?? 'art/jersey-blank.webp';
    const version = artVisit;
    const current = () => version === artVisit && (slide.classList.contains('active') || owner.classList.contains('active'));
    return loading ??= Promise.all([
      loadImage('art/jersey-display-case.webp').catch(() => null),
      loadPixels(uniformPath).catch(() => null),
      logo ? loadImage(logo).catch(() => null) : null,
      document.fonts.load('900 100px Barlow').catch(() => []),
      document.fonts.load('800 54px Barlow').catch(() => []),
      document.fonts.load('600 43px Barlow').catch(() => []),
    ]).then(async ([caseImage, uniform, logo]) => {
      try {
        if (!current() || !uniform || !caseImage) return;
        canvas.width = canvas.height = size;
        shadow.width = shadow.height = 300;
        previous.width = previous.height = size;
        print.width = printWidth;
        print.height = printHeight;
        const art = await spareWork(function* () {
          const fabric = { ...(yield* readFabric(uniform)), dyes:new Map() };
          yield* dyeing(uniformColor, fabric);
          castShadow(uniform, fabric);
          const art = { cabinet:caseImage, logo, ...fabric };
          yield;
          yield* drawJersey(saved ?? readFields(), art);
          return art;
        }(), current);
        if (!art || !current()) return;
        artwork = art;
        cabinet.style.backgroundImage = `url("${caseImage.src}")`;
        shine.style.maskImage = `url("${new URL(uniformPath, assetRoot)}")`;
        shine.style.maskSize = `${100 * artwork.width / size}% ${100 * artwork.height / size}%`;
        describeJersey(saved ?? readFields());
        showJersey();
        prepareShare();
        revealArtwork();
      } finally {
        uniform?.close?.();
        if (version === artVisit && !slide.classList.contains('active')) releaseArtwork();
      }
    }).catch(() => {
      if (current()) status.textContent = 'The jersey artwork is temporarily unavailable.';
    }).finally(() => {
      if (version === artVisit && !artwork) loading = null;
    });
  }

  function drawThumbnail(target) {
    if (!thumbnail.width) return false;
    const ink = target.getContext('2d');
    ink.imageSmoothingQuality = 'high';
    ink.drawImage(thumbnail, 0, 0, target.width, target.height);
    target.hidden = false;
    return true;
  }
  window.storyTheme.drawGearJersey = drawThumbnail;
  window.storyTheme.prepareGearJersey = owner => thumbnail.width ? Promise.resolve() : loadArtwork(owner);
  window.storyTheme.jerseyProgress = {
    read: () => saved,
    restore(design) {
      if (!design || typeof design.name !== 'string' || design.name.length > 40 ||
          !/^\d{1,2}$/.test(design.number) || !Object.hasOwn(uniforms, design.color)) return;
      nameField.value = design.name;
      numberField.value = design.number;
      const index = [...swatches].findIndex(button => button.dataset.uniform === design.color);
      if (index >= 0) selectUniform(index, false);
      showPreview();
    },
  };
  releaseArtwork();
  let visited = false;
  frame.addEventListener('slideenter', event => {
    if (event.detail !== slide) return;
    if (!artwork) loadArtwork();
    if (saved && !file) prepareShare();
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
      clearTimeout(shareTimer);
      cancelJerseyCheer();
      if (slide.matches('.active') && !reducedMotion.matches) blendLighting(readLighting(), true);
      if (editor.contains(document.activeElement)) document.activeElement.blur();
      stopHeartFlurries();   // gone as the chapter's hearts go, with .active
    }
  });
  frame.addEventListener('slidehidden', event => {
    if (event.detail === slide) {
      // A quick reversal ends the departure while the room is still visible.
      returningLight = !reducedMotion.matches && getComputedStyle(slide).visibility === 'visible' ? readLighting() : null;
      clearLightBlends();
      glare.classList.remove('is-flash-fading');
      content.classList.remove('is-keyboard-compact');
      colorFade?.cancel();
      stopHeartFlurries();
      slide.classList.remove('is-jersey-entering', 'has-committed-edit', 'is-jersey-case-late');
      shine.classList.remove('is-edit-shining');
      if (!slide.classList.contains('active')) releaseArtwork();
    }
  });
})();
