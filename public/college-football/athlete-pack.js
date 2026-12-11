(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const slide = document.querySelector('.s-pack');
  const pool = [...(season.athletes ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  if (!pool.length) { slide.remove(); return; }

  let fanSeed = fan.id;
  if (fanSeed == null) {
    const key = 'wrapped-pack-visitor';
    fanSeed = Math.random().toString(36);
    try {
      const saved = localStorage.getItem(key);
      if (saved) fanSeed = saved;
      else localStorage.setItem(key, fanSeed);
    } catch {}
  }
  const seed = JSON.stringify([season.slug, season.season, fanSeed]);
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  // Mulberry32 mixes the full seed before each draw, including the low bits.
  function random() {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ state >>> 15, state | 1);
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61);
    return ((mixed ^ mixed >>> 14) >>> 0) / 2 ** 32;
  }
  const setNumbers = new Map(pool.map((athlete, index) => [athlete.id, index + 1]));
  const cards = [];
  while (cards.length < 3 && pool.length) {
    const index = Math.floor(random() * pool.length);
    cards.push(pool.splice(index, 1)[0]);
  }
  const frame = slide.closest('.frame');
  const clock = window.storyTheme.createChapterClock(slide);
  const perf = window.storyPerf;
  const shop = slide.querySelector('.pack-shop');
  const wrapper = slide.querySelector('.pack-wrapper');
  const stage = slide.querySelector('.pack-stage');
  const flight = slide.querySelector('.pack-card-flight');
  const firstMount = flight.querySelector('.pack-card-mount');
  const cardPrint = firstMount.querySelector('.pack-back-print');   // the back the film's card gives way to
  const cardTemplate = firstMount.cloneNode(true);
  const turn = slide.querySelector('.pack-card-turn');
  const heading = slide.querySelector('.pack-heading');
  const exposure = slide.querySelector('.pack-exposure');
  const instruction = slide.querySelector('.pack-instruction');
  {
    // "Tap to open" lights up a letter at a time with each tap of the hand (transitions.css): read whole, shown as letters
    const readable = document.createElement('span');
    readable.className = 'wheel-sr';
    readable.textContent = instruction.textContent;
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    let index = 0;
    shown.append(...Array.from(instruction.textContent, character => {
      if (character === ' ') return ' ';
      const letter = document.createElement('span');
      letter.className = 'pack-char';
      letter.style.setProperty('--char-index', index++);
      letter.dataset.char = character;   // its white flare (athlete-pack.css)
      letter.textContent = character;
      return letter;
    }));
    instruction.replaceChildren(readable, shown);
  }
  const actions = slide.querySelector('.pack-actions');
  const save = slide.querySelector('.pack-save');
  const share = slide.querySelector('.pack-share');
  const pagination = slide.querySelector('.pack-pagination');
  const previous = pagination.querySelector('.pack-prev');
  const next = pagination.querySelector('.pack-next');
  const announcement = slide.querySelector('.pack-announcement');
  const film = slide.querySelector('.pack-film-video');
  const filmMatte = slide.querySelector('.pack-film-matte');
  const filmLayer = slide.querySelector('.pack-film');
  const filmSway = slide.querySelector('.pack-film-sway');
  const filmPrint = slide.querySelector('.pack-film-print');
  const filmFlap = filmPrint.querySelector('.pack-film-flap');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const scriptUrl = document.currentScript.src;
  const { red, paper } = season.colors;
  const shades = document.createElement('div');
  shades.className = 'pack-card-shades';
  const deck = cards.map((athlete, index) => {
    const mount = index ? cardTemplate.cloneNode(true) : firstMount;
    const canvas = mount.querySelector('.pack-card-front');
    const back = mount.querySelector('.pack-card-back');
    const stats = athlete.stats.slice(0, 3);
    const summary = `${athlete.name}, number ${athlete.number}, ${athlete.position}.`;
    const statSummary = stats.map(([value, label]) => `${value} ${label}`).join(', ');
    const samples = season.cardAnswerSamples;
    const hasPlayerCopy = athlete.walkoutSong || athlete.walkoutReason || athlete.numberReason;
    const sample = !hasPlayerCopy && samples?.length ? samples[(setNumbers.get(athlete.id)-1) % samples.length] : null;
    const { walkoutSong, walkoutReason, numberReason } = sample || athlete;
    const walkout = back.querySelector('.pack-walkout');
    const toggle = walkout.querySelector('.pack-song-toggle');
    const note = walkout.querySelector('.pack-song-note');
    walkout.hidden = !walkoutSong && !walkoutReason;
    if (!walkout.hidden) {
      const credits = walkoutSong?.match(/^(.+)\s+—\s+(.+)$/) || walkoutSong?.match(/^(.+)\s+[-–]\s+(.+)$/);
      const title = credits?.[1] || walkoutSong;
      walkout.querySelector('.pack-song-title').textContent = title || 'Why I chose it';
      walkout.querySelector('.pack-song-artist').textContent = credits?.[2] || '';
      toggle.hidden = !walkoutReason;
      if (!walkoutReason) toggle.before(toggle.querySelector('.pack-song-strip'));
      toggle.setAttribute('aria-label', `Why ${athlete.name} chose ${title || 'this walkout song'}`);
      note.id = `pack-song-note-${index}`;
      toggle.setAttribute('aria-controls', note.id);
      note.querySelector('.pack-song-answer').textContent = walkoutReason || '';
      note.querySelector('small').hidden = !sample;
      note.addEventListener('wheel', event => event.stopPropagation());
      toggle.addEventListener('keydown', event => {
        if (toggle.getAttribute('aria-expanded') !== 'true' || note.scrollHeight <= note.clientHeight) return;
        const distance = { ArrowUp:-32, ArrowDown:32, PageUp:-note.clientHeight, PageDown:note.clientHeight,
          Home:-note.scrollHeight, End:note.scrollHeight }[event.key];
        if (distance === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        note.scrollTop += distance;
      });
    }
    mount.style.setProperty('--card-index', index);
    mount.style.setProperty('--fan-direction', index === 1 ? -1 : 1);
    mount.setAttribute('aria-hidden', 'true');
    back.setAttribute('aria-hidden', 'true');
    back.setAttribute('role', 'group');
    back.setAttribute('aria-label', [summary, `Collector number ${setNumbers.get(athlete.id)}.`, statSummary].filter(Boolean).join(' '));
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', summary);
    if (index) flight.insertBefore(mount, turn);
    // The card's shadow: a mount and rotor of its own under all of the cards (.pack-card-shades, athlete-pack.css),
    // so the rules that move and turn the card move and turn its shadow with it
    const shade = document.createElement('div');
    shade.className = 'pack-card-mount';
    shade.style.setProperty('--card-index', index);
    shade.style.setProperty('--fan-direction', index === 1 ? -1 : 1);
    shade.append(document.createElement('div'));
    shade.firstChild.className = 'pack-card-rotor';
    shade.firstChild.append(document.createElement('i'));
    shades.append(shade);
    const rotors = [mount.querySelector('.pack-card-rotor'), shade.firstChild];
    return { athlete, mount, shade, rotors, canvas, back, stats, numberReason, walkout, toggle, note, file:null, angle:180, spread:1 };
  });
  flight.insertBefore(shades, turn);
  slide.classList.toggle('has-card-deck', deck.length > 1);
  if (deck.length === 1) pagination.dataset.hint = 'details';
  let activeCard = 0;
  slide.storyShareFile = () => deck[activeCard].file;

  function loadImage(source) {
    if (!source) return Promise.resolve(null);
    return new Promise(resolve => {
      const image = new Image();
      // Decoded here, off the main thread, so that drawing it later doesn't stop to decode it
      image.onload = () => image.decode ? image.decode().then(() => resolve(image), () => resolve(image)) : resolve(image);
      image.onerror = () => resolve(null);
      const url = new URL(source, scriptUrl);
      if (url.origin !== location.origin) image.crossOrigin = 'anonymous';
      image.src = url.href;
    });
  }

  // Both faces are laid out on the same 864 × 1200 trim, and drawn at whatever size their canvas is: the size the
  // card is shown at on this screen (faceWidth, below), or the full trim for the picture that Save and Share send.
  const TRIM_WIDTH = 864, TRIM_HEIGHT = 1200;
  const graphite = '#121419';
  const silver = '#c3c7ca';
  const lightInk = isLight(paper) ? paper : '#f8f6ef';
  const jerseyInk = isLight(red) ? '#191a18' : '#fffaf2';

  function isLight(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
      const v = parseInt(pair, 16) / 255;
      return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    });
    return .2126*r + .7152*g + .0722*b > .18;
  }

  function printFace(canvas) {
    const ctx = canvas.getContext('2d');
    const scale = canvas.width / TRIM_WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, TRIM_WIDTH, TRIM_HEIGHT, 12);
    ctx.clip();
    function block(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    block(0, 0, TRIM_WIDTH, TRIM_HEIGHT, graphite);

    // Fit the point size so a long surname keeps its natural letter shapes.
    function type(value, x, baseline, size, width, { weight = '700', color = lightInk, align = 'left', spacing = 0 } = {}) {
      const text = String(value);
      ctx.font = `${weight} ${size}px Barlow, sans-serif`;
      ctx.letterSpacing = `${spacing}px`;
      const scale = Math.min(1, width / (ctx.measureText(text).width || 1));
      ctx.font = `${weight} ${size * scale}px Barlow, sans-serif`;
      ctx.letterSpacing = `${spacing * scale}px`;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(text, x, baseline);
      ctx.letterSpacing = '0px';
      return size * scale;
    }
    function playerName(name, x, baseline, width, size) {
      const parts = name.trim().split(/\s+/);
      const suffix = parts.length > 2 && /^(?:Jr\.?|Sr\.?|II|III|IV|V)$/i.test(parts.at(-1)) ? ' ' + parts.pop() : '';
      const last = parts.pop() + suffix;
      const fitted = type(last.toUpperCase(), x, baseline, size, width, { weight:'900' });
      type(parts.join(' ').toUpperCase(), x+3, baseline-fitted*.74-size*.10, size*.32, width-3, { spacing:2 });
    }
    function cover(image, x, y, w, h, focus = [.5, .43], zoom = 1) {
      const scale = Math.max(w/image.naturalWidth, h/image.naturalHeight) * zoom;
      const sw = w/scale, sh = h/scale;
      const sx = Math.max(0, Math.min(image.naturalWidth - sw, image.naturalWidth*focus[0] - sw/2));
      const sy = Math.max(0, Math.min(image.naturalHeight - sh, image.naturalHeight*focus[1] - sh/2));
      ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    }
    function mark(logo, x, y, w, h) {
      if (!logo) {
        type(season.shortTeam.toUpperCase(), x+w/2, y+h*.70, h*.64, w, { weight:'900', align:'center' });
        return;
      }
      const scale = Math.min(w/logo.naturalWidth, h/logo.naturalHeight);
      const dw = logo.naturalWidth*scale, dh = logo.naturalHeight*scale;
      ctx.drawImage(logo, x+(w-dw)/2, y+(h-dh)/2, dw, dh);
    }
    const foil = ctx.createLinearGradient(0, 0, TRIM_WIDTH, TRIM_HEIGHT*.55);
    foil.addColorStop(0, '#9a9ea2');
    foil.addColorStop(.19, '#eceae4');
    foil.addColorStop(.43, '#767c83');
    foil.addColorStop(.72, '#d6d7d4');
    foil.addColorStop(1, '#777e85');
    return { ctx, block, type, playerName, cover, mark, foil };
  }

  function renderFront({ athlete }, canvas, action, portrait, logo) {
    const { ctx, block, type, playerName, cover, mark, foil } = printFace(canvas);
    // The top shoulder holds the team mark outside the photo. The matching lower step seats the portrait.
    const windowPath = new Path2D('M32 110 H230 L311 29 H812 L834 51 V1029 L805 1058 H641 L610 1089 H53 L32 1068 Z');
    // A narrow strip of diagonal twill ties the shoulder to the spine of the card.
    const spine = ctx.createLinearGradient(0, 0, 172, 0);
    spine.addColorStop(0, '#262a2d');
    spine.addColorStop(.1, graphite);
    spine.addColorStop(.22, '#35393c');
    spine.addColorStop(1, graphite);
    block(0, 0, 154, TRIM_HEIGHT, spine);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 154, TRIM_HEIGHT);
    ctx.clip();
    ctx.beginPath();
    for (let y = 0; y < TRIM_HEIGHT+154; y += 9) {
      ctx.moveTo(0, y);
      ctx.lineTo(154, y-154);
    }
    ctx.strokeStyle = '#ffffff15';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    const numberTab = new Path2D('M169 0 H339 L229 110 H131 Z');
    const bottomTrim = new Path2D('M0 1190 H633 L641 1182 H864 V1200 H0 Z');
    ctx.fillStyle = red;
    ctx.fill(numberTab);
    ctx.fill(bottomTrim);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = foil;
    ctx.lineWidth = 13;
    ctx.stroke(windowPath);

    ctx.save();
    ctx.clip(windowPath);
    const photo = action || portrait;
    if (photo) {
      cover(photo, 32, 29, 802, 1060, action ? athlete.focus : [.5,.35], action ? athlete.cardZoom ?? 1 : 1);
    } else {
      block(32, 29, 802, 1060, red);
      type(athlete.number, 432, 740, 390, 680, { color:jerseyInk, align:'center', weight:'900' });
    }
    // Keep the mid-frame play in daylight. Only the name at the foot needs a dark print underlay.
    const underlay = ctx.createLinearGradient(0, 729, 0, 1089);
    underlay.addColorStop(0, 'rgba(9,11,15,0)');
    underlay.addColorStop(.55, 'rgba(9,11,15,.54)');
    underlay.addColorStop(1, 'rgba(9,11,15,.96)');
    block(32, 729, 802, 360, underlay);
    ctx.restore();
    ctx.strokeStyle = '#202227';
    ctx.lineWidth = 3;
    ctx.stroke(windowPath);

    mark(logo, 26, 21, 106, 71);
    type(`#${athlete.number}`, 201, 78, 57, 91, { color:jerseyInk, weight:'800', align:'center' });
    const hasInset = action && portrait;
    playerName(athlete.name, 56, 1042, hasInset ? 554 : 744, 130);
    if (hasInset) {
      const x = 728, y = 968, radius = 95;
      ctx.beginPath();
      ctx.arc(x, y, radius+7, 0, Math.PI*2);
      ctx.fillStyle = foil;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, radius+2, 0, Math.PI*2);
      ctx.fillStyle = graphite;
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI*2);
      ctx.clip();
      cover(portrait, x-radius, y-radius, radius*2, radius*2, [.5,.33], 1.16);
      ctx.restore();
    }
    const positionInset = 53;
    type(athlete.position.toUpperCase(), positionInset, 1157, 40, TRIM_WIDTH - 2 * positionInset, { spacing:2.2 });
    ctx.restore();
  }

  // Keep the former number story's footprint so hiding it doesn't move the portrait or stats.
  function numberStorySpace(ctx, answer, width, maxHeight) {
    if (!answer) return 0;
    let size = 40;
    while (true) {
      ctx.font = `600 ${size}px Barlow, sans-serif`;
      let line = '', lineCount = 1;
      for (const word of answer.trim().split(/\s+/)) {
        const joined = line ? line + ' ' + word : word;
        if (line && ctx.measureText(joined).width > width) {
          lineCount++;
          line = word;
        } else line = joined;
      }
      const height = 40 + lineCount * (size * 1.12);
      if (height <= maxHeight) return height;
      size *= .9;
    }
  }

  function renderReverse({ athlete, stats, numberReason, walkout }, canvas, action, portrait, logo) {
    const { ctx, type, playerName, cover, block, mark, foil } = printFace(canvas);
    const edge = 44, right = TRIM_WIDTH-edge, span = right-edge;
    const cardNumber = String(setNumbers.get(athlete.id)).padStart(3,'0');
    ctx.fillStyle = red;
    ctx.fill(new Path2D('M0 0 H320 L304 16 H0 Z'));
    mark(logo, edge, 28, 103, 72);
    type(season.team.toUpperCase(), 171, 54, 25, right-171, { color:silver, spacing:2 });
    type(season.mascot.toUpperCase(), 168, 101, 47, right-168, { weight:'900' });
    block(edge, 123, span, 3, foil);

    const photo = portrait || action;
    // Reserve the live strip's space in the printed layout, using the same trim coordinates as the stats.
    const footerTop = 1088;
    const stripHeight = 180;
    const stripBottom = footerTop - 18;
    if (!walkout.hidden) {
      walkout.style.bottom = `${100 * (TRIM_HEIGHT - stripBottom) / TRIM_HEIGHT}%`;
      walkout.style.setProperty('--song-block-height', `${100 * stripHeight / span}cqw`);
    }
    const storyBottom = walkout.hidden ? footerTop : stripBottom - stripHeight - 20;
    const hasDetails = !!numberReason || !walkout.hidden;
    const reservedSpace = numberStorySpace(ctx, numberReason, span-4, storyBottom - 653 + (3-stats.length)*66);
    const widePhoto = !hasDetails && action && portrait && stats.length > 0;
    const statsBottom = hasDetails ? storyBottom - reservedSpace - 32 : widePhoto ? 720 : 1024;
    const rowHeight = hasDetails ? 66 : 80;
    const statsTop = statsBottom - stats.length*rowHeight;
    const photoTop = 153;
    const photoHeight = (stats.length ? statsTop-90 : hasDetails ? statsBottom : 1004) - photoTop;
    const photoWidth = Math.min(369, Math.round(photoHeight*.78));
    const infoX = photo ? edge+photoWidth+30 : edge;
    const infoWidth = right-infoX;
    if (photo) {
      block(edge, photoTop, photoWidth, photoHeight, foil);
      cover(photo, edge+3, photoTop+3, photoWidth-6, photoHeight-6, portrait ? [.5,.33] : athlete.focus);
    }
    const middle = photoTop+photoHeight/2;
    playerName(athlete.name, infoX, middle+24, infoWidth, 96);
    type(`#${athlete.number}  /  ${athlete.position}`, infoX+2, middle+83, 39, infoWidth-2, { weight:'600', color:silver });

    if (stats.length) {
      block(edge, statsTop-62, 8, 38, red);
      type('SEASON STATS', edge+23, statsTop-28, 39, span-23, { weight:'800', spacing:1.6 });
      block(edge, statsTop, span, 3, foil);
      stats.forEach(([value, label], i) => {
        const bottom = statsTop + rowHeight*(i+1);
        const baseline = bottom - (hasDetails ? 15 : 22);
        type(label, edge+4, baseline, 44, span*.63, { weight:'600' });
        type(value, right-4, baseline, 55, span*.32, { align:'right', weight:'800' });
        block(edge, bottom, span, 2, '#62666a');
      });
    }
    if (widePhoto) cover(action, edge, statsBottom+32, span, 1088-statsBottom-32, athlete.focus);
    block(edge, footerTop, span, 4, red);
    type(`${season.season}  /  FOOTBALL`, edge, 1153, 31, span*.65, { color:silver, spacing:2 });
    type(`NO. ${cardNumber}`, right, 1153, 31, 200, { align:'right', color:silver, spacing:2 });
    ctx.restore();
  }

  // Pictures drawn ahead of the moment they're shown wait for a quiet moment, one at a time, so that none of them
  // holds up a frame of whatever is playing.
  const chores = [];
  let choring = false, visit = 0, onPack = false;
  let revealWork;
  const owns = version => onPack && visit === version;
  const whenIdle = window.requestIdleCallback
    ? run => window.requestIdleCallback(run, { timeout:2000 })
    : run => setTimeout(run, 200);
  function later(chore) {
    chores.push(chore);
    if (choring) return;
    choring = true;
    whenIdle(async function next() {
      const job = chores.shift();
      try { if (onPack && job) await job(); } catch (error) { setTimeout(() => { throw error; }); }
      if (chores.length) whenIdle(next);
      else choring = false;
    });
  }
  const scratch = (width, height) => Object.assign(document.createElement('canvas'),
    { width:Math.max(1, Math.round(width)), height:Math.max(1, Math.round(height)) });
  // A finished picture is handed to the canvas that shows it as a bitmap, which a browser keeps the way it keeps a
  // photo. A canvas that has been drawn on can be copied out again for every frame the page draws, however still it
  // is, on a phone that draws canvases without its graphics chip. The canvas it was drawn on is emptied unless it is
  // kept for something else. `opaque` says nothing shows through the picture, so nothing behind it needs drawing.
  const showing = new WeakMap();
  function show(canvas, picture, { opaque = false } = {}) {
    const sink = window.createImageBitmap && canvas.getContext('bitmaprenderer', { alpha:!opaque });
    const spent = () => { picture.width = picture.height = 0; };
    if (!sink) {
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext('2d').drawImage(picture, 0, 0);
      spent();
      return Promise.resolve(true);
    }
    showing.set(canvas, picture);
    return createImageBitmap(picture).then(bitmap => {
      spent();
      if (showing.get(canvas) !== picture || !onPack) { bitmap.close(); return false; }   // a newer picture is on its way
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      sink.transferFromImageBitmap(bitmap);
      return true;
    }, () => { spent(); return false; });
  }
  // How sharp a picture that is drawn once needs to be: the screen's own pixels, fewer on a phone drawing at a lower
  // level (perf.js). These hold the chapter's content (the pack, the cards and their small print), so they stay sharper
  // than a canvas of soft light would.
  const sharpness = () => Math.min(window.devicePixelRatio || 1, perf.pick(3, 2, 1.5));

  // A face is drawn at the width the card is shown at, and never larger than its print size. Close to print size it
  // is drawn at exactly that, and Save and Share send it as it is. The card's box follows the film while the pack
  // opens, so its resting width is the last one measured outside of that.
  let cardWidth = 0;
  function faceWidth() {
    if (phase !== 'opening') cardWidth = parseFloat(getComputedStyle(flight).width) || cardWidth;
    const width = Math.ceil(cardWidth * sharpness());
    return !cardWidth || width > TRIM_WIDTH * .9 ? TRIM_WIDTH : width;
  }
  const face = width => scratch(width, Math.ceil(width * TRIM_HEIGHT / TRIM_WIDTH));
  // The fronts are drawn before the pack is opened. Each is only drawn again if the card is later shown larger. One
  // drawn at print size is also the picture that Save and Share send, and is kept until that has been made.
  function printFront(card) {
    const width = faceWidth();
    if (!onPack || !card.art || card.frontWidth >= width) return;
    const print = face(card.frontWidth = width);
    renderFront(card, print, ...card.art);
    show(card.canvas, print);
  }
  // A card's stats face replaces the standard back it came out of the pack with once the cards are out: drawn while
  // its front is showing, it is ready behind it for the first turn.
  function printBack(card) {
    const width = faceWidth();
    if (!onPack || !card.art || phase !== 'revealed' || card.backWidth >= width) return;
    const print = face(card.backWidth = width);
    renderReverse(card, print, ...card.art);
    show(card.back.querySelector('canvas'), print).then(shown => { if (shown) card.mount.classList.add('has-player-back'); });
  }
  // Prepare only the displayed card's attachment, so Share can use the next user gesture.
  function printFile(card) {
    if (!onPack || card !== deck[activeCard] || !card.art || card.file || card.filing) return;
    const version = visit;
    card.filing = version;
    const print = scratch(TRIM_WIDTH, TRIM_HEIGHT);
    renderFront(card, print, ...card.art);
    print.toBlob(blob => {
      print.width = print.height = 0;
      if (card.filing === version) card.filing = null;
      if (!blob || !owns(version) || card !== deck[activeCard]) return;
      card.file = new File([blob], `${season.slug}-${card.athlete.id}-${season.season}.png`, { type:'image/png' });
      syncCardActions();
    }, 'image/png');
  }

  let cardArtwork;
  function prepareCard(card) {
    const version = visit;
    if (!owns(version)) return;
    card.ready ??= Promise.all([
      loadImage(card.athlete.action), loadImage(card.athlete.portrait),
      cardArtwork ??= Promise.all([
        loadImage(season.artwork?.openingEmblem || season.artwork?.emblem),
        ...['600', '700', '800', '900', 'italic 900'].map(weight => document.fonts.load(`${weight} 32px Barlow`).catch(() => [])),
      ]),
    ]).then(([action, portrait, [logo]]) => {
      if (owns(version)) card.art = [action, portrait, logo];
    });
    return card.ready;
  }

  function readyCard(card, exportCard = false) {
    const version = visit;
    later(async () => {
      if (!owns(version)) return;
      await prepareCard(card);
      if (!owns(version)) return;
      printFront(card);
      if (card === deck[activeCard] || card.angle % 360 === 0) printBack(card);
      if (exportCard) printFile(card);
    });
  }

  // ---------- Pictures of what stands still ----------
  // A picture drawn several times smaller, halved a step at a time so that all of it counts toward the result (a canvas
  // only samples neighbouring pixels).
  function shrunk(image, width, height) {
    let source = image, w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
    while (w > width * 2 && h > height * 2) {
      const half = scratch(w = Math.ceil(w / 2), h = Math.ceil(h / 2));
      half.getContext('2d').drawImage(source, 0, 0, w, h);
      if (source !== image) source.width = source.height = 0;
      source = half;
    }
    return source;
  }
  // A CSS linear-gradient over a box, for a canvas: the same angle, line and stops.
  function gradient(ctx, x, y, w, h, degrees, stops) {
    const angle = degrees * Math.PI / 180, dx = Math.sin(angle), dy = -Math.cos(angle);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2;
    const fill = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    return fill;
  }
  // Moves a canvas into an element's own box, placed and turned as its CSS has it (2D transforms).
  function enter(ctx, element) {
    const style = getComputedStyle(element);
    const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat);
    const turn = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
    ctx.translate(element.offsetLeft + originX, element.offsetTop + originY);
    ctx.transform(turn.a, turn.b, turn.c, turn.d, turn.e, turn.f);
    ctx.translate(-originX, -originY);
    return style;
  }
  // A Gaussian blur of an opaque picture's pixels and a gain: filter:blur() brightness().
  function soften({ data, width, height }, sigma, gain) {
    const radius = Math.max(1, Math.ceil(sigma * 3)), taps = radius * 2 + 1, kernel = new Float32Array(taps);
    let total = 0;
    for (let i = 0; i < taps; i++) total += kernel[i] = Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma));
    const count = width * height, across = new Float32Array(count * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < taps; k++) {
          const at = (y * width + Math.min(width - 1, Math.max(0, x + k - radius))) * 4, weight = kernel[k];
          r += data[at] * weight;
          g += data[at + 1] * weight;
          b += data[at + 2] * weight;
        }
        const to = (y * width + x) * 3;
        across[to] = r;
        across[to + 1] = g;
        across[to + 2] = b;
      }
    }
    const scale = gain / (total * total);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < taps; k++) {
          const at = (Math.min(height - 1, Math.max(0, y + k - radius)) * width + x) * 3, weight = kernel[k];
          r += across[at] * weight;
          g += across[at + 1] * weight;
          b += across[at + 2] * weight;
        }
        const to = (y * width + x) * 4;
        data[to] = r * scale;
        data[to + 1] = g * scale;
        data[to + 2] = b * scale;
        data[to + 3] = 255;
      }
    }
  }

  // The team store behind the pack is one still picture: the photo, the team's color and marks on the merchandise and
  // two cartons of packs on the counter, all out of focus and dimmed (.pack-shop, athlete-pack.css). Blurred live, a
  // phone blurs the whole screen again on every frame that anything moves in front of it. It is drawn once here
  // instead, small because it is out of focus, already blurred and dimmed, and shown in the store's place. The
  // store's own elements stay, unseen, for their places and turns, and show again if the picture can't be drawn.
  const shopPicture = shop.appendChild(document.createElement('canvas'));
  let shopArt, shopSize = '';
  async function bakeShop() {
    const width = shop.offsetWidth, height = shop.offsetHeight;
    // athlete-pack.css: filter:blur(clamp(4px,1.4cqw,7px)) brightness(.54)
    const blur = Math.max(4, Math.min(7, slide.clientWidth * .014)), dim = .54;
    if (!width || !height || shopSize === `${width} ${height} ${blur}`) return;
    shopArt ||= Promise.all(['art/pack-team-store.webp', 'art/pack-store-fabric.webp',
      season.artwork?.emblem || season.artwork?.openingEmblem, season.artwork?.cardPack || 'art/athlete-pack.webp'].map(loadImage));
    const version = visit;
    const [store, fabric, emblem, packArt] = await shopArt;
    if (!owns(version) || !store || !fabric || !packArt) return;
    const canvas = scratch(width * Math.min(1, 2.2 / blur), height * Math.min(1, 2.2 / blur));
    const fine = canvas.width / width;   // canvas pixels to one of the store's
    const ctx = canvas.getContext('2d', { willReadFrequently:true });
    const clear = 'rgba(0,0,0,0)';
    ctx.scale(fine, canvas.height / height);
    ctx.drawImage(shrunk(store, canvas.width, canvas.height), 0, 0, width, height);
    // The team's color, multiplied into the fabric (.pack-shop::before)
    const dye = scratch(canvas.width, canvas.height), dyeCtx = dye.getContext('2d');
    dyeCtx.fillStyle = '#a6aeba';
    dyeCtx.fillRect(0, 0, dye.width, dye.height);
    dyeCtx.globalAlpha = .92;
    dyeCtx.fillStyle = red;
    dyeCtx.fillRect(0, 0, dye.width, dye.height);
    dyeCtx.globalAlpha = 1;
    dyeCtx.globalCompositeOperation = 'destination-in';
    dyeCtx.drawImage(shrunk(fabric, dye.width, dye.height), 0, 0, dye.width, dye.height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(dye, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    const contain = (target, image, w, h) => {
      const fit = Math.min(w / image.naturalWidth, h / image.naturalHeight);
      const dw = image.naturalWidth * fit, dh = image.naturalHeight * fit;
      target.drawImage(shrunk(image, dw * fine, dh * fine), (w - dw) / 2, (h - dh) / 2, dw, dh);
    };
    if (emblem) {
      for (const mark of shop.querySelectorAll('.shop-mark')) {
        ctx.save();
        ctx.globalAlpha = enter(ctx, mark).opacity;
        contain(ctx, emblem, mark.offsetWidth, mark.offsetHeight);
        ctx.restore();
      }
    }
    for (const tray of shop.querySelectorAll('.shop-tray')) {
      const row = tray.firstElementChild, tw = tray.offsetWidth, th = tray.offsetHeight;
      const pw = row.offsetWidth, ph = row.offsetHeight, margin = th * .5;
      // One printed pack (.shop-pack-row > i and its ::after), drawn at twice the size it is used at
      const pack = scratch(pw * fine * 2, ph * fine * 2), packCtx = pack.getContext('2d');
      const print = scratch(pack.width, pack.height), printCtx = print.getContext('2d');
      const foil = shrunk(packArt, pack.width, pack.height);
      printCtx.scale(print.width / pw, print.height / ph);
      if (emblem) printCtx.drawImage(shrunk(emblem, pw * .54 * fine * 2, ph * .33 * fine * 2), pw * .23, ph * .67 * .37, pw * .54, ph * .33);
      printCtx.fillStyle = gradient(printCtx, 0, 0, pw, ph, 148,
        [[0, clear], [.55, clear], [.55, paper], [.6, paper], [.6, red], [.68, red], [.68, clear], [1, clear]]);
      printCtx.fillRect(0, 0, pw, ph);
      printCtx.globalCompositeOperation = 'destination-in';
      printCtx.drawImage(foil, 0, 0, pw, ph);
      packCtx.drawImage(foil, 0, 0, pack.width, pack.height);
      packCtx.drawImage(print, 0, 0);
      // The carton, flat: its back, the rows of packs standing in it, and its front lip (.shop-tray and its ::before
      // and ::after), with room around it for the packs that stand taller
      const flat = scratch((tw + margin * 2) * fine * 2, (th + margin * 2) * fine * 2), flatCtx = flat.getContext('2d');
      flatCtx.scale(flat.width / (tw + margin * 2), flat.height / (th + margin * 2));
      flatCtx.translate(margin, margin);
      flatCtx.beginPath();
      for (const [x, y] of [[0, .69], [.08, 0], [.92, 0], [1, .69], [1, 1], [0, 1]]) flatCtx.lineTo(x * tw, th * (.25 + y * .75));
      flatCtx.fillStyle = gradient(flatCtx, 0, th * .25, tw, th * .75, 100, [[0, '#393b40'], [.4, '#181a1e'], [1, '#37393d']]);
      flatCtx.fill();
      for (const row of tray.children) {
        for (const standing of row.children) {
          flatCtx.save();
          flatCtx.translate(row.offsetLeft, row.offsetTop);
          enter(flatCtx, standing);
          // drop-shadow(0 -1px 1px #15171b): a drop shadow's blur is the deviation, half what a canvas counts as the same blur
          flatCtx.shadowColor = '#15171b';
          flatCtx.shadowBlur = fine * 4;
          flatCtx.shadowOffsetY = -fine * 2;
          flatCtx.drawImage(pack, 0, 0, pw, ph);
          flatCtx.restore();
        }
      }
      flatCtx.fillStyle = gradient(flatCtx, 0, th * .75, tw, th * .25, 180, [[0, '#545860'], [1, '#2c2f34']]);
      flatCtx.fillRect(0, th * .75, tw, th * .25);
      flatCtx.fillStyle = gradient(flatCtx, 0, th * .75, tw, th * .25, 165,
        [[0, clear], [.62, clear], [.62, red], [.75, red], [.75, clear], [1, clear]]);
      flatCtx.fillRect(0, th * .75, tw, th * .25);
      flatCtx.fillStyle = '#a3a6aa';
      flatCtx.fillRect(0, th * .75 - 2, tw, 2);
      // Stood on the counter at its angle (the tray's 3D turn), a strip at a time, then set down with its shadow
      const style = getComputedStyle(tray), turn = new DOMMatrix(style.transform);
      const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat);
      const seen = (x, y) => {
        const point = turn.transformPoint(new DOMPoint(x - originX, y - originY));
        return [tray.offsetLeft + originX + point.x / point.w, tray.offsetTop + originY + point.y / point.w];
      };
      const stood = scratch(canvas.width, canvas.height), stoodCtx = stood.getContext('2d');
      const strips = 16, strip = (tw + margin * 2) / strips, tall = th + margin * 2;
      for (let i = 0; i < strips; i++) {
        const x = i * strip - margin;
        const [ax, ay] = seen(x, -margin), [bx, by] = seen(x + strip, -margin), [cx, cy] = seen(x, th + margin);
        stoodCtx.setTransform((bx - ax) / strip * fine, (by - ay) / strip * fine, (cx - ax) / tall * fine, (cy - ay) / tall * fine, ax * fine, ay * fine);
        // each strip runs a little under the next, so no seam shows between them
        stoodCtx.drawImage(flat, i * flat.width / strips, 0, flat.width / strips * 1.1, flat.height, 0, 0, strip * 1.1, tall);
      }
      ctx.save();
      // drop-shadow(1px 5px 3px #05070bc4), its blur doubled the same way
      ctx.shadowColor = '#05070bc4';
      ctx.shadowBlur = 6 * fine;
      ctx.shadowOffsetX = fine;
      ctx.shadowOffsetY = 5 * fine;
      ctx.drawImage(stood, 0, 0, width, height);
      ctx.restore();
    }
    // The aisle's own shade, top and bottom (.pack-shop::after)
    const aisle = ctx.createLinearGradient(0, 0, 0, height);
    for (const [at, color] of [[0, '#0b101b66'], [.31, '#0b101b00'], [.31, '#11182400'], [.6, '#11182414'], [.96, '#090e188c']]) aisle.addColorStop(at, color);
    ctx.fillStyle = aisle;
    ctx.fillRect(0, 0, width, height);
    try {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      soften(pixels, blur * fine, dim);
      ctx.putImageData(pixels, 0, 0);
    } catch { return; }   // art from another site that doesn't share its pixels: the store stays as it is
    shopSize = `${width} ${height} ${blur}`;
    if (await show(shopPicture, canvas, { opaque:true }) && owns(version)) shop.classList.add('is-baked');
  }

  // The sealed face stays in the same place even if the phone drops its video decoder.
  const sealedImage = filmLayer.querySelector('.pack-film-still');
  const showSealedImage = () => slide.classList.add('has-pack-still');
  sealedImage.addEventListener('load', showSealedImage, {once:true});
  if (sealedImage.complete && sealedImage.naturalWidth) showSealedImage();
  slide.classList.add('has-pack-film');

  let phase = 'sealed', focusReveal = false, filmCallback = 0, filmGuard = 0;
  let matteReady = false;
  const hasVideoFrameCallback = typeof film.requestVideoFrameCallback === 'function';
  const foilTearFrame = 6; // The foil first splits here, 250 ms into the 24 fps clip.
  const lastTrackedFrame = 45;
  let lastFilmFrame = -1, filmBend = 0, filmDrop = 0, filmLift = 0;

  // One row per exposed frame (8–45), measured in the film’s 420 × 630 coordinate space.
  // Each row starts with the full card bounds, followed by the visible edge behind the foil.
  const firstTrackedFrame = 8;
  const cardTrack = [
    [76, 111, 338, 570, 227, 108, 196, 158, 179, 202, 140, 369, 140, 194, 136, 151, 125, 130, 102, 111],
    [76, 114, 338, 573, 312, 110, 278, 109, 272, 115, 257, 116, 254, 119, 210, 115, 142, 115, 127, 117, 122, 126, 99, 126, 101, 130, 114, 136, 115, 140, 134, 156, 141, 171, 141, 238, 145, 277, 143, 350, 147, 356, 157, 356, 185, 328, 186, 319, 199, 306, 199, 300, 217, 282, 246, 282, 268, 263, 279, 248, 279, 211, 299, 191, 300, 177, 322, 151, 322, 138, 327, 132, 324, 129, 324, 122],
    [76, 118, 338, 576, 314, 128, 248, 127, 247, 118, 208, 113, 129, 116, 135, 121, 200, 118, 217, 121, 217, 127, 99, 126, 101, 130, 114, 136, 115, 140, 134, 157, 140, 170, 140, 230, 145, 277, 141, 356, 144, 365, 143, 392, 146, 399, 143, 410, 139, 413, 144, 414, 144, 426, 154, 413, 175, 395, 168, 387, 168, 380, 182, 360, 186, 345, 208, 311, 215, 292, 250, 239, 262, 212, 319, 145, 308, 144],
    [76, 121, 338, 580, 328, 128, 278, 127, 277, 123, 247, 116, 215, 113, 151, 114, 151, 119, 202, 117, 223, 121, 223, 127, 98, 126, 99, 129, 113, 135, 114, 140, 133, 156, 140, 174, 139, 229, 144, 276, 141, 356, 145, 428, 157, 415, 195, 346],
    [76, 124, 338, 583, 325, 127, 98, 126, 112, 135, 114, 140, 133, 156, 140, 174, 143, 326, 146, 327, 140, 354, 143, 364, 142, 392, 145, 393, 143, 424, 155, 409, 233, 270],
    [76, 124, 338, 583, 323, 128, 98, 126, 99, 130, 112, 136, 113, 141, 133, 156, 140, 170, 140, 238, 144, 277, 141, 357, 145, 394, 142, 428, 174, 397, 167, 390, 167, 383, 191, 338, 254, 231],
    [76, 124, 338, 584, 323, 128, 95, 126, 97, 131, 113, 136, 114, 140, 133, 156, 140, 171, 140, 238, 144, 277, 141, 356, 145, 394, 140, 428, 172, 398, 165, 391, 166, 382, 247, 242],
    [76, 125, 338, 584, 321, 127, 99, 126, 100, 130, 113, 136, 114, 140, 133, 156, 141, 175, 140, 238, 144, 277, 141, 356, 142, 393, 145, 394, 142, 406, 143, 419, 139, 427, 170, 399, 164, 393, 166, 379, 235, 259],
    [76, 125, 338, 584, 321, 128, 98, 127, 112, 136, 113, 141, 133, 156, 141, 175, 140, 238, 144, 277, 141, 356, 142, 393, 145, 394, 143, 419, 138, 427, 170, 399, 164, 393, 168, 375, 235, 258],
    [76, 114, 338, 573, 326, 122, 323, 127, 262, 127, 262, 121, 277, 117, 230, 114, 230, 126, 98, 125, 98, 132, 104, 131, 114, 136, 115, 141, 134, 157, 141, 175, 141, 260, 145, 277, 143, 326, 146, 328, 142, 337, 143, 392, 147, 396, 154, 396, 160, 389, 236, 258],
    [76, 117, 341, 577, 333, 117, 330, 120, 85, 119, 95, 119, 96, 133, 102, 132, 112, 137, 113, 142, 134, 161, 138, 171, 144, 328, 140, 357, 142, 393, 146, 396, 192, 343, 189, 336, 208, 304],
    [68, 109, 343, 570, 342, 117, 331, 112, 79, 109, 72, 115, 70, 134, 67, 135, 93, 143, 101, 141, 111, 148, 110, 153, 118, 156, 131, 168, 137, 181, 139, 271, 142, 287, 141, 402, 148, 403, 192, 352, 189, 344, 236, 269],
    [69, 85, 347, 547, 315, 85, 205, 85, 161, 95, 87, 94, 73, 110, 71, 142, 68, 143, 105, 151, 112, 161, 134, 178, 139, 189, 140, 279, 143, 295, 141, 317, 142, 343, 145, 345, 141, 354, 142, 409, 145, 411, 183, 368, 184, 359, 251, 254, 328, 149, 335, 131, 347, 120, 337, 106],
    [70, 88, 348, 549, 335, 88, 205, 88, 174, 96, 82, 96, 72, 106, 71, 146, 68, 147, 102, 153, 111, 164, 132, 179, 139, 193, 142, 347, 145, 348, 140, 363, 143, 404, 153, 404, 175, 377, 198, 355, 192, 353, 193, 347, 259, 242, 326, 153, 333, 133, 349, 121, 346, 99],
    [72, 90, 350, 551, 340, 95, 81, 92, 73, 97, 73, 159, 92, 166, 100, 164, 108, 171, 107, 177, 112, 176, 130, 191, 135, 200, 138, 293, 142, 309, 139, 330, 141, 358, 144, 359, 144, 363, 141, 364, 139, 385, 141, 423, 144, 426, 171, 384, 197, 356, 198, 347, 233, 291, 301, 190, 317, 170, 322, 170, 324, 152, 329, 143, 342, 131, 349, 130, 347, 102],
    [71, 90, 350, 551, 338, 93, 82, 90, 73, 101, 73, 160, 82, 170, 101, 173, 106, 183, 111, 183, 129, 199, 134, 209, 135, 268, 138, 296, 141, 297, 138, 332, 142, 365, 139, 374, 140, 429, 143, 432, 173, 389, 199, 361, 197, 354, 313, 181, 328, 170, 330, 154, 344, 140, 349, 139, 349, 106],
    [71, 90, 350, 551, 338, 93, 84, 90, 77, 92, 73, 102, 73, 179, 89, 187, 96, 184, 105, 190, 106, 194, 129, 212, 133, 222, 139, 343, 137, 349, 140, 363, 137, 402, 139, 445, 165, 408, 195, 377, 194, 369, 273, 252, 329, 180, 332, 180, 333, 173, 342, 159, 351, 154, 347, 153, 347, 104],
    [70, 90, 350, 551, 340, 95, 327, 91, 152, 93, 151, 90, 85, 90, 75, 94, 73, 181, 70, 182, 86, 186, 96, 185, 105, 190, 106, 196, 114, 199, 129, 213, 134, 227, 134, 281, 140, 328, 139, 377, 142, 378, 138, 387, 139, 445, 163, 412, 193, 380, 192, 374, 274, 254, 319, 194, 334, 181, 337, 170, 347, 156, 350, 156, 347, 154, 347, 126, 354, 125, 348, 124, 347, 105],
    [70, 91, 351, 552, 341, 96, 285, 94, 284, 91, 216, 91, 215, 94, 209, 94, 208, 91, 192, 91, 191, 94, 144, 93, 143, 90, 86, 90, 76, 94, 73, 182, 87, 186, 87, 191, 82, 196, 91, 185, 106, 190, 106, 196, 114, 199, 130, 214, 135, 228, 135, 282, 140, 329, 139, 378, 142, 379, 138, 388, 137, 404, 140, 414, 139, 446, 165, 411, 193, 383, 193, 375, 251, 287, 317, 195, 334, 180, 338, 168, 349, 157, 347, 105],
    [69, 91, 351, 553, 341, 96, 332, 95, 331, 92, 304, 92, 303, 95, 247, 94, 246, 91, 168, 91, 167, 94, 87, 90, 75, 95, 69, 102, 75, 102, 74, 183, 68, 185, 81, 185, 89, 189, 90, 186, 95, 186, 104, 191, 106, 196, 127, 214, 132, 224, 133, 283, 139, 329, 138, 378, 141, 379, 136, 405, 139, 415, 138, 444, 142, 444, 165, 412, 199, 378, 196, 376, 197, 370, 252, 287, 306, 212, 335, 180, 343, 162, 350, 158, 347, 155, 348, 110],
    [69, 92, 352, 554, 340, 97, 80, 94, 75, 106, 72, 203, 75, 207, 83, 204, 97, 212, 108, 223, 112, 235, 121, 320, 127, 337, 128, 411, 132, 418, 133, 451, 143, 449, 178, 400, 207, 369, 206, 364, 306, 221, 335, 188, 341, 189, 341, 179, 352, 167, 347, 165, 350, 138, 348, 111],
    [68, 93, 352, 555, 339, 98, 78, 96, 74, 107, 73, 267, 70, 268, 79, 307, 90, 322, 89, 337, 97, 355, 97, 367, 101, 371, 108, 399, 108, 411, 110, 415, 115, 416, 113, 423, 118, 447, 125, 452, 122, 458, 125, 463, 123, 472, 128, 471, 130, 475, 143, 460, 151, 458, 147, 458, 146, 453, 189, 396, 216, 370, 216, 363, 289, 267, 335, 213, 351, 212, 352, 200, 346, 198, 347, 109],
    [67, 94, 353, 556, 340, 98, 86, 95, 75, 102, 71, 313, 68, 322, 75, 336, 76, 351, 87, 367, 87, 376, 95, 386, 100, 399, 105, 400, 109, 418, 107, 425, 114, 437, 114, 451, 119, 450, 122, 454, 122, 459, 119, 460, 121, 472, 126, 473, 127, 480, 145, 459, 155, 457, 151, 457, 150, 452, 169, 425, 191, 399, 216, 376, 216, 371, 250, 334, 301, 270, 340, 228, 348, 227, 352, 216, 351, 199, 347, 197, 347, 109],
    [65, 91, 351, 553, 339, 94, 331, 95, 330, 91, 224, 91, 223, 95, 74, 93, 70, 379, 64, 382, 95, 417, 104, 442, 103, 449, 110, 464, 113, 464, 117, 471, 117, 478, 111, 478, 117, 484, 119, 493, 107, 505, 152, 457, 160, 456, 156, 455, 156, 451, 207, 400, 235, 381, 235, 374, 351, 257, 348, 253, 348, 106],
    [63, 92, 350, 554, 341, 94, 328, 93, 327, 90, 231, 90, 230, 94, 186, 94, 185, 90, 71, 93, 74, 94, 71, 103, 70, 419, 79, 417, 96, 437, 96, 448, 101, 452, 105, 466, 116, 477, 118, 495, 154, 457, 181, 453, 174, 453, 173, 448, 196, 421, 232, 397, 234, 390, 252, 372, 279, 351, 333, 297, 347, 288, 350, 282, 349, 106],
    [61, 93, 350, 555, 340, 95, 79, 93, 72, 99, 70, 501, 66, 503, 70, 504, 89, 526, 94, 526, 145, 471, 161, 461, 195, 456, 195, 453, 218, 434, 215, 432, 216, 427, 348, 343, 348, 104],
    [62, 93, 350, 556, 340, 95, 79, 93, 71, 100, 69, 499, 66, 505, 92, 527, 101, 523, 103, 517, 123, 495, 149, 472, 165, 464, 194, 460, 206, 446, 206, 441, 213, 438, 224, 426, 310, 374, 348, 357, 348, 104],
    [63, 93, 349, 556, 339, 95, 79, 93, 71, 100, 68, 495, 78, 505, 87, 507, 98, 519, 103, 519, 142, 477, 162, 463, 247, 461, 195, 461, 194, 455, 198, 445, 229, 420, 238, 418, 237, 413, 279, 383, 347, 343, 348, 107],
    [61, 111, 354, 575, 342, 113, 103, 111, 102, 114, 77, 114, 69, 124, 69, 566, 75, 573, 126, 573, 158, 545, 249, 544, 250, 533, 264, 519, 264, 492, 271, 488, 259, 488, 256, 481, 267, 471, 312, 449, 333, 433, 348, 431, 349, 124, 353, 123, 347, 121],
    [61, 106, 354, 572, 78, 106, 69, 116, 69, 557, 73, 567, 144, 567, 145, 574, 148, 566, 252, 565, 266, 551, 277, 547, 290, 537, 304, 534, 332, 514, 346, 513, 349, 118, 342, 108, 336, 106],
    [61, 92, 355, 558, 76, 92, 69, 105, 69, 545, 73, 556, 182, 558, 339, 554, 349, 547, 346, 546, 349, 209, 354, 208, 354, 155, 349, 154, 349, 106, 353, 105, 351, 101, 346, 102, 345, 95, 335, 92],
    [60, 83, 355, 548, 70, 85, 60, 99, 61, 531, 64, 540, 72, 547, 336, 547, 343, 544, 352, 530, 354, 99, 351, 92, 345, 86, 336, 83],
    [60, 79, 355, 544, 69, 81, 60, 94, 61, 526, 65, 537, 72, 543, 337, 542, 344, 539, 352, 525, 352, 89, 338, 79],
    [60, 77, 355, 542, 70, 79, 60, 93, 61, 525, 64, 534, 72, 541, 342, 539, 352, 523, 354, 93, 351, 86, 337, 77],
    [60, 77, 355, 542, 70, 79, 60, 93, 61, 526, 64, 534, 72, 541, 342, 539, 352, 524, 354, 94, 351, 86, 345, 80, 336, 77],
    [60, 77, 355, 543, 70, 79, 60, 92, 61, 526, 64, 534, 73, 542, 342, 539, 350, 530, 352, 523, 354, 94, 351, 86, 345, 80, 334, 77],
    [60, 77, 355, 544, 70, 79, 60, 93, 61, 526, 64, 534, 73, 541, 108, 542, 337, 541, 344, 538, 352, 523, 354, 93, 351, 86, 337, 77],
    [60, 77, 355, 544, 70, 79, 60, 93, 61, 525, 64, 533, 76, 541, 332, 543, 343, 540, 352, 526, 352, 87, 346, 80, 338, 77],
  ];
  const percent = (value, length) => `${value / length * 100}%`;
  // Upper left and right corners of the printed foil on frames 5–9 of the 420 × 630 crop.
  // The lower tip stays at (140, 425). Frame 10 exposes the silver underside.
  const flapTrack = [
    [142, 120, 365, 120],
    [150, 118, 365, 120],
    [171, 115, 365, 120],
    [227, 110, 366, 126],
    [307, 110, 376, 177],
  ];
  // The grey screened over the back art to match the film's card, which is lit brighter as the pack opens, by frame
  const cardLift = { 27:55, 28:55, 29:51, 30:43, 31:25, 32:15, 33:2 };
  // Down each column of the crop, the card shows from its top to the foil's edge. Sampled every 3 units from right to
  // left, the outline's lowest point traces that edge across the card and out over its rim. Where the card shows to
  // its bottom (or its rounded lower corners), the edge passes below its rim.
  function foilEdge(left, top, right, bottom, points) {
    const steps = Math.ceil((right - left) / 3), edge = [];
    for (let step = 0; step <= steps; step++) {
      const x = right - (right - left) * step / steps;
      let low = -Infinity;
      for (let i = 0; i < points.length; i += 2) {
        const ax = points[i], ay = points[i + 1], bx = points[(i + 2) % points.length], by = points[(i + 3) % points.length];
        if ((ax < x) !== (bx < x)) low = Math.max(low, ay + (x - ax) / (bx - ax) * (by - ay));
      }
      edge.push([x, low]);
    }
    const first = edge.findIndex(([, y]) => y > -Infinity), last = edge.findLastIndex(([, y]) => y > -Infinity);
    return edge.map(([x, y], i) => {
      const low = y > -Infinity ? y : edge[i < first ? first : last][1];   // the rim beyond the outline takes the nearest column
      const corner = Math.min(x - left, right - x) < 22;
      return [x, low > bottom - (corner ? 22 : 4) ? bottom + 3 : Math.max(top - 3, low)];
    });
  }
  function paintFilm(index) {
    if (index === lastFilmFrame) return;
    lastFilmFrame = index;
    // The matte is an 8-column, 6-row sheet in the same frame order as the film.
    filmMatte.style.maskPosition = `${percent(index % 8, 7)} ${percent(Math.floor(index / 8), 5)}`;
    const flap = flapTrack[index - 5];
    const flapGone = index >= 5 + flapTrack.length;
    if (filmFlap.hidden !== flapGone) filmFlap.hidden = flapGone;
    if (flap) {
      const [lx, ly, rx, ry] = flap;
      // Map the sealed top edge (140,120)–(365,120) around the pinned lower tip.
      filmFlap.style.transform = `matrix(${(rx-lx)/225},${(ry-ly)/225},${(140-lx)/305},${(425-ly)/305},0,0)`;
    } else if (index < 5) {
      filmFlap.style.transform = '';
    }
    // The print and the film's fade only change from frame 25, and the properties below are set on the elements that
    // use them: each write restyles everything under the element it is set on.
    const bend = Math.max(0, limit((index - 25) / 11, 1));
    if (bend !== filmBend) filmPrint.style.setProperty('--print-bend', filmBend = bend);
    // The wrapper starts to drop on frame 25 and reaches the crop's bottom edge by 30: the film's bottom fades in that time
    const drop = Math.min(1, Math.max(0, (index - 25) / 5));
    if (drop !== filmDrop) filmMatte.style.setProperty('--film-fade', (filmDrop = drop) * drop * (3 - 2 * drop));
    // From frame 27 the wrapper falls farther than the film shows. The film sinks under the live card, which holds
    // still, so the pack slides away from the card as it falls.
    const fall = Math.min(1, Math.max(0, (index - 27) / 10));
    const sink = .22 * fall * fall * 630;   // in the crop's units
    filmLayer.style.translate = sink ? `0 ${sink / 6.3}%` : '';
    slide.classList.toggle('is-film-sinking', sink > 0);
    const lift = cardLift[index] ?? 0;
    if (lift !== filmLift) cardPrint.style.setProperty('--film-card-lift', `rgb(${filmLift = lift} ${lift} ${lift})`);
    const track = cardTrack[index - firstTrackedFrame];
    slide.classList.toggle('has-film-card', Boolean(track));
    if (!track) return;
    const [left, top, right, bottom, ...points] = track;
    const width = right - left, height = bottom - top;
    const path = [], card = (x, y) => `${((x - left) / width * 100).toFixed(2)}% ${((y - top) / height * 100).toFixed(2)}%`;
    if (sink) {
      // The film's own card, rim and all, is cut out of the sinking film, and the live card carries the card's back
      // in its place, down to the sunken foil's edge
      const hole = [], crop = (x, y) => `${(x / 4.2).toFixed(2)}% ${(y / 6.3).toFixed(2)}%`;
      const edge = foilEdge(left, top, right, bottom, points);
      for (const [x, y] of [[left - 3, top - 3], [right + 3, top - 3], [right + 3, edge[0][1]], ...edge, [left - 3, edge.at(-1)[1]]]) {
        const foil = y > top;   // on the foil's edge, below the card's top
        hole.push(crop(x, foil ? y - 1.5 : y));   // the film's card reaches just under the live card's edge
        path.push(card(x, foil ? y + sink : y));
      }
      // Closed on its first point, the hole's outline joins the frame's there and back, covering nothing
      film.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${hole.join(',')},${hole[0]})`;
    } else {
      film.style.clipPath = '';
      for (let i = 0; i < points.length; i += 2) path.push(card(points[i], points[i + 1]));
    }
    flight.style.setProperty('--film-card-x', (left + right) / 840 - .5);
    flight.style.setProperty('--film-card-y', (top + bottom) / 1260 - .5);
    flight.style.setProperty('--film-card-w', width / 420);
    flight.style.setProperty('--film-card-h', height / 630);
    flight.style.clipPath = `polygon(${path.join(',')})`;
  }

  function scheduleFilmFrame() {
    if (filmCallback) return;
    filmCallback = hasVideoFrameCallback
      ? film.requestVideoFrameCallback(tickFilm)
      : requestAnimationFrame(tickFilm);
  }

  function tickFilm(_now, metadata) {
    filmCallback = 0;
    if (!slide.matches('.active.is-filming')) return;
    const index = metadata ? Math.round(metadata.mediaTime * 24) : Math.floor(film.currentTime * 24 + .08);
    if (index < 1 || film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      scheduleFilmFrame();
      return;
    }
    if (filmPrint.parentElement !== filmMatte) {
      filmMatte.append(filmPrint);
      slide.classList.add('has-moving-foil');
    }
    if (index !== lastFilmFrame) clearTimeout(filmGuard);
    if (lastFilmFrame < foilTearFrame && index >= foilTearFrame) window.sound?.effect('foilRip', wrapper);
    paintFilm(Math.min(lastTrackedFrame, index));
    scheduleFilmFrame();
  }

  function stopFilm() {
    if (hasVideoFrameCallback) film.cancelVideoFrameCallback(filmCallback);
    else cancelAnimationFrame(filmCallback);
    filmCallback = 0;
    film.pause();
    clearTimeout(filmGuard);
  }

  function revealFilmDeck() {
    if (!slide.matches('.active.is-filming')) return;
    if (lastFilmFrame < 1) { filmFailed(); return; }
    stopFilm();
    paintFilm(lastTrackedFrame);
    flight.style.clipPath = '';
    slide.classList.add('has-finished-pack-film');
    void flight.offsetWidth;
    if (deck.length > 1) slide.classList.replace('is-filming', 'is-film-fanning');
    else flipFilmDeck('is-filming');
  }

  // The live cards take over where the film's card was, and grow to their own place as the first one turns. They are
  // laid out in that place at once and carried to it from the film's: one move and one scale of the whole flight,
  // which a phone's graphics chip does alone. Resized on the way instead, every card, ray and flare in the flight
  // was laid out and painted again on each frame of the turn.
  let flightMove = null;
  function flipFilmDeck(after) {
    const place = () => ['left', 'top', 'width', 'height'].map(side => parseFloat(getComputedStyle(flight)[side]));
    const [left, top, width, height] = place();
    slide.classList.replace(after, 'is-film-flipping');
    const [restLeft, restTop, restWidth, restHeight] = place();
    if (!restWidth || !restHeight) return;
    flightMove = flight.animate({
      transform:[`translate(${left - restLeft}px,${top - restTop}px) scale(${width / restWidth},${height / restHeight})`, 'none'],
    }, { duration:680, easing:'ease' });
  }

  function filmFailed() {
    if (!slide.matches('.active.is-filming')) return;
    stopFilm();
    slide.classList.remove('has-pack-film', 'has-film-card', 'has-moving-foil', 'is-filming');
    flight.style.clipPath = '';
  }

  film.addEventListener('error', filmFailed);
  film.addEventListener('ended', revealFilmDeck);
  function armFilmGuard() {
    clearTimeout(filmGuard);
    filmGuard = setTimeout(filmFailed, 4500);
  }
  film.addEventListener('waiting', () => {
    if (slide.matches('.active.is-filming') && !film.paused) armFilmGuard();
  });
  function playFilm() {
    armFilmGuard();
    film.play().catch(error => { if (error.name !== 'AbortError') filmFailed(); });
    scheduleFilmFrame();
  }
  const syncFilmPlayback = () => {
    if (!slide.classList.contains('is-filming')) return;
    if (!slide.classList.contains('active') || document.hidden || frame.classList.contains('paused')) stopFilm();
    else if (film.paused && !film.ended) playFilm();
  };
  new MutationObserver(syncFilmPlayback).observe(frame, { attributeFilter:['class'] });
  document.addEventListener('visibilitychange', syncFilmPlayback);

  const swipeDistance = 20; // CSS pixels of sideways travel to turn one page in the deck
  let cardDrag = null, skipTurnClick = false;
  let deckMotion = null, motionFrame = 0, peekFrame = 0;
  let edgeBounce = null;

  const limit = (amount, maximum) => Math.max(-maximum, Math.min(maximum, amount));
  const clamp = value => Math.max(0, Math.min(1, value));
  const mix = (from, to, progress) => from + (to - from) * progress;
  const easeOut = progress => 1 - (1 - progress) ** 3;

  function syncCardActions() {
    save.disabled = share.disabled = !deck[activeCard].file;
  }

  function setSongOpen(card, open) {
    card.note.setAttribute('aria-hidden', String(!open));
    card.toggle.setAttribute('aria-expanded', String(open));
    if (open) card.toggle.setAttribute('aria-describedby', card.note.id);
    else {
      card.toggle.removeAttribute('aria-describedby');
      card.note.scrollTop = 0;
    }
  }

  function describeCard() {
    const { angle, back, canvas } = deck[activeCard];
    const front = Math.abs(angle / 180) % 2 === 1;
    turn.setAttribute('aria-label', front ? 'Turn card to the back' : 'Turn card to the front');
    canvas.setAttribute('aria-hidden', String(!front));
    back.setAttribute('aria-hidden', String(front));
    back.inert = front;
    if (phase === 'revealed') {
      const description = (front ? canvas : back).getAttribute('aria-label');
      announcement.textContent = `Card ${activeCard + 1} of ${deck.length}. ${description}`;
    }
  }

  function showCard(index, prepareExport = true) {
    if (index < 0 || index >= deck.length) return;
    const changed = activeCard !== index;
    if (changed) {
      if (pagination.dataset.hint === 'swipe') pagination.dataset.hint = 'details';
      flight.classList.remove('is-card-press');
      const old = deck[activeCard];
      if (old.mount.contains(document.activeElement)) turn.focus({ preventScroll:true });
      setSongOpen(old, false);
    }
    if (changed) deck[activeCard].file = null;
    activeCard = index;
    if (prepareExport && phase === 'revealed' && !revealWork) readyCard(deck[index], true);
    flight.style.setProperty('--deck-position', index);
    deck.forEach(({ mount, shade }, position) => {
      mount.inert = position !== index;
      mount.setAttribute('aria-hidden', String(position !== index));
      shade.classList.toggle('is-current', position === index);   // pressed in with its card (transitions.css)
    });
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === deck.length - 1));
    describeCard();
    syncCardActions();
    if (changed) window.sound?.effect('card', turn);
  }
  showCard(0);

  function setSpread(card, spread) {
    card.spread = spread;
    card.mount.style.setProperty('--card-spread', spread);
    card.shade.style.setProperty('--card-spread', spread);
  }

  const PEEK_TIME = 490, PEEK_STAGGER = 165;   // each card behind fans out in turn
  function peekDeck(delay) {
    clock.cancel(peekFrame);
    const cardsBehind = deck.filter(card => card.spread < 1);
    if (!cardsBehind.length) return;
    const start = clock.now();
    const initial = cardsBehind.map(card => card.spread);
    function step(now) {
      cardsBehind.forEach((card, index) => {
        const progress = easeOut(clamp((now - start - delay - index * PEEK_STAGGER) / PEEK_TIME));
        setSpread(card, mix(initial[index], 1, progress));
      });
      if (cardsBehind.at(-1).spread < 1) peekFrame = clock.frame(step);
    }
    peekFrame = clock.frame(step);
  }

  function paintSwipe(progress) {
    const landed = progress === 1 && deckMotion.progress < 1 && deckMotion.target > activeCard;
    deckMotion.progress = progress;
    flight.style.setProperty('--deck-position', mix(activeCard, deckMotion.target, progress));
    flight.style.setProperty('--swipe-progress', progress);
    if (landed && !reduce.matches) {
      // Compress into the left pile, then spring past the resting edge and settle.
      edgeBounce?.forEach(bounce => bounce.cancel());
      edgeBounce = [deck[activeCard].mount, deck[activeCard].shade].map(piece => piece.animate([
        { transform:'none', easing:'ease-out' },
        { offset:.20, transform:'translateX(-4px) skewX(-1.4deg) scale(.968,1.015)', easing:'ease-in-out' },
        { offset:.51, transform:'translateX(5px) skewX(.85deg) scale(1.018,.993)', easing:'ease-in-out' },
        { offset:.76, transform:'translateX(-2px) skewX(-.3deg) scale(.995,1.003)', easing:'ease-in-out' },
        { transform:'none' },
      ], { duration:360 }));
    }
  }

  function clearSwipe() {
    clock.cancel(motionFrame);
    deckMotion = null;
    flight.style.setProperty('--deck-position', activeCard);
    flight.style.removeProperty('--swipe-progress');
  }

  function startSwipe(target) {
    clock.cancel(peekFrame);
    flight.classList.remove('is-deck-rebounding');
    flight.style.removeProperty('--deck-edge');
    deckMotion = { target, direction:Math.sign(activeCard - target), span:flight.clientWidth * 1.06, progress:0, destination:0 };
  }

  function settleSwipe(destination) {
    if (!deckMotion) { peekDeck(0); return; }
    clock.cancel(motionFrame);
    const motion = deckMotion;
    const { target, progress } = motion;
    deckMotion.destination = destination;
    const start = clock.now();
    const parking = destination && target > activeCard;
    const duration = parking ? 310 * (1 - progress)
      : destination ? mix(300, 510, 1 - progress) : mix(180, 380, progress);
    function step(now) {
      const time = duration ? clamp((now - start) / duration) : 1;
      // Carry a little speed into contact rather than coasting to a stop before the bounce.
      const travel = parking ? time * (1.6 - .6 * time) : easeOut(time);
      paintSwipe(mix(progress, destination, travel));
      if (time < 1) {
        motionFrame = clock.frame(step);
        return;
      }
      clearSwipe();
      if (destination) {
        deck.forEach(card => setSpread(card, 1));
        showCard(target);
        if (motion.nextStep) browseCard(motion.nextStep);
      } else {
        peekDeck(0);
      }
    }
    motionFrame = clock.frame(step);
  }

  function browseCard(step) {
    const settling = deckMotion?.destination === 1;
    const index = (settling ? deckMotion.target : activeCard) + step;
    if (index < 0 || index >= deck.length || cardDrag) return;
    if (settling) {
      deckMotion.nextStep = step;
      return;
    }
    if (reduce.matches) { showCard(index); return; }
    if (deckMotion && deckMotion.target !== index) clearSwipe();
    if (!deckMotion) startSwipe(index);
    settleSwipe(1);
  }

  const pullTitle = 'Legendary Pull!';
  let settleTitle, pullCheer;
  let cheeredForPull = false;

  function cheerForPull(skipped = false) {
    if (cheeredForPull || !slide.classList.contains('active')) return;
    cheeredForPull = true;
    window.sound?.crowdCue?.('legendary', slide, skipped ? { skipped:true } : undefined);
  }

  function revealTitle() {
    if (phase !== 'opening' || slide.classList.contains('is-pull-title')) return;
    if (reduce.matches || !window.storyTheme?.buildChapterTitle) { finish(); return; }
    slide.classList.add('is-pull-title');
    heading.textContent = pullTitle;
    settleTitle = window.storyTheme.buildChapterTitle(slide, heading);
  }

  function finish({ leaving = false } = {}) {
    if (phase !== 'opening') return;
    clock.cancel(pullCheer);
    phase = 'revealed';
    settleTitle?.();
    settleTitle = null;
    stopFilm();
    // The film has played its one time: let go of its decoder, which phones have few of
    film.removeAttribute('src');
    film.load();
    flight.style.clipPath = '';
    flightMove?.cancel();
    flightMove = null;
    slide.classList.remove('is-filming', 'is-film-fanning', 'is-film-flipping', 'is-pull-lit', 'is-pull-title');
    if (slide.classList.contains('has-pack-film')) slide.classList.add('has-finished-pack-film');
    slide.classList.replace('is-opening', 'is-revealed');
    wrapper.hidden = true;
    instruction.hidden = true;
    // Leaving during the opening finishes the deck for the next visit.
    // Keep the buttons hidden until that visit so they never flash on the outgoing slide.
    actions.hidden = leaving;
    pagination.hidden = false;
    turn.hidden = false;
    flight.removeAttribute('aria-hidden');
    heading.classList.remove('chapter-intro-heading');
    // An interrupted or reduced-motion opening can skip the title build entirely.
    if (heading.textContent !== pullTitle) {
      heading.textContent = pullTitle;
      heading.removeAttribute('aria-label');
    }
    const peeking = !leaving && !reduce.matches && slide.classList.contains('active');
    if (peeking) {
      deck.slice(1).forEach(card => setSpread(card, 0));
      peekDeck(335);
    }
    frame.dispatchEvent(new CustomEvent('packrevealed', { detail:slide }));
    showCard(activeCard, false);
    if (!leaving) cheerForPull(true);
    if (!leaving) {
      clearTimeout(revealWork);
      revealWork = setTimeout(() => {
        revealWork = 0;
        readyCard(deck[activeCard], true);
      }, peeking ? 335 + PEEK_TIME + PEEK_STAGGER * Math.max(0, deck.length - 2) : 0);
    }
    if (!leaving && focusReveal && slide.classList.contains('active')) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll:true });
    }
  }

  function open(fromKeyboard = false) {
    slide.classList.remove('is-pack-pressed');
    if (phase !== 'sealed' || !slide.classList.contains('active')) return;
    deck.forEach(printFront);   // drawn already, unless the pack is opened the moment the recap has loaded
    phase = 'opening';
    focusReveal = fromKeyboard;
    stage.style.setProperty('--tear', 1);
    wrapper.setAttribute('aria-disabled','true');
    if (!reduce.matches) {
      // The pack comes to rest from wherever it is: flying in (the film's own box) or bobbing and rattling (its sway)
      const filmed = matteReady && !film.error;
      slide.classList.toggle('has-pack-film', filmed);
      const pieces = filmed ? [filmLayer, filmSway] : [wrapper];
      const poses = pieces.map(piece => {
        const { translate, rotate } = getComputedStyle(piece);
        return { translate, rotate };
      });
      if (filmed) slide.classList.add('is-filming');
      pieces.forEach((piece, index) => {
        piece.animate([poses[index], { translate:'none', rotate:'none' }], { duration:150, easing:'ease-out' });
      });
    }
    slide.classList.add('is-opening');
    if (reduce.matches) { finish(); return; }
    if (slide.classList.contains('is-filming')) {
      if (!film.hasAttribute('src')) film.src = film.dataset.src;
      playFilm();
    }
  }

  // A finger or the mouse pressing on the sealed pack pushes it in where it's pressed (.is-pack-pressed, --press-x/-y,
  // transitions.css). Letting go opens it, once the press has bottomed out, so even a quick tap shows it; let go off
  // the pack, or swipe away, and it springs back. A key opens it at once.
  const PRESS_HOLD = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--press-in')) * 1000 || 200;
  let pressedAt = -Infinity, pendingOpen = 0;
  const unpress = () => { if (!pendingOpen) slide.classList.remove('is-pack-pressed'); };
  function setPressPoint(target, event, box) {
    const across = (value, start, size) => limit((value - start) / size * 2 - 1, 1).toFixed(3);
    target.style.setProperty('--press-x', across(event.clientX, box.left, box.width));
    target.style.setProperty('--press-y', across(event.clientY, box.top, box.height));
  }
  wrapper.addEventListener('pointerdown', event => {
    if (phase !== 'sealed' || !slide.classList.contains('active') || event.button > 0 || reduce.matches) return;
    const box = (slide.classList.contains('has-pack-film') ? wrapper : wrapper.querySelector('.pack-sleeve')).getBoundingClientRect();
    setPressPoint(stage, event, box);
    pressedAt = performance.now();
    slide.classList.add('is-pack-pressed');
  });
  wrapper.addEventListener('pointercancel', unpress);
  wrapper.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') unpress(); });
  wrapper.addEventListener('pointerup', () => setTimeout(unpress, 80));   // unless the tap's click has come to open it
  wrapper.addEventListener('click', event => {
    const fromKeyboard = event.detail === 0;
    const wait = fromKeyboard || !slide.classList.contains('is-pack-pressed') ? 0 : pressedAt + PRESS_HOLD - performance.now();
    clock.cancel(pendingOpen);
    pendingOpen = 0;
    if (wait <= 0) { open(fromKeyboard); return; }
    pendingOpen = clock.after(() => { pendingOpen = 0; open(); }, wait);
  });
  flight.addEventListener('animationstart', event => {
    if (!slide.classList.contains('active')) return;
    if (event.animationName === 'pack-card-flip' && firstMount.contains(event.target) && phase === 'opening' && !reduce.matches) {
      slide.classList.add('is-pull-lit');
    }
  });
  flight.addEventListener('animationend', event => {
    if (!slide.classList.contains('active')) return;
    if (event.animationName === 'pack-card-fan' && slide.classList.contains('is-film-fanning')) flipFilmDeck('is-film-fanning');
    if (event.animationName === 'pack-card-flip' && firstMount.contains(event.target)) revealTitle();
  });
  exposure.addEventListener('animationstart', event => {
    if (event.target !== exposure || event.animationName !== 'pack-light-clear' || phase !== 'opening') return;
    const fade = exposure.getAnimations().find(animation => animation.animationName === event.animationName);
    if (!fade) return;
    // The artwork lands when the white exposure clears, after the wrapper tear and flip.
    const remaining = fade.effect.getComputedTiming().endTime - fade.currentTime;
    pullCheer = clock.after(cheerForPull, Math.max(0, remaining - 500));
  });
  exposure.addEventListener('animationend', event => {
    if (!slide.classList.contains('active')) return;
    if (event.animationName === 'pack-light-white') revealTitle();
    else if (event.animationName === 'pack-light-clear') finish();
  });
  previous.addEventListener('click', () => browseCard(-1));
  next.addEventListener('click', () => browseCard(1));
  slide.addEventListener('keydown', event => {
    if (phase !== 'revealed' || event.altKey || event.ctrlKey || event.metaKey) return;
    const card = deck[activeCard];
    if (event.key === 'Escape' && card.toggle.getAttribute('aria-expanded') === 'true') {
      setSongOpen(card, false);
      card.toggle.focus({ preventScroll:true });
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (!event.repeat) browseCard(event.key === 'ArrowRight' ? 1 : -1);
  });
  // Trackpad momentum can deliver many wheel events after a single two-finger swipe.
  let lastWheel = -Infinity, wheelAxis, wheelTravel, wheelMoved;
  slide.addEventListener('wheel', event => {
    if (phase !== 'revealed' || deck.length < 2 || event.ctrlKey || (!event.deltaX && !event.deltaY)) return;
    if (event.timeStamp - lastWheel >= 200) {
      wheelAxis = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? 'x' : 'y';
      wheelTravel = 0;
      wheelMoved = false;
    }
    lastWheel = event.timeStamp;
    if (wheelAxis !== 'x') return;
    event.preventDefault();
    if (wheelMoved) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? slide.clientWidth : 1;
    wheelTravel += event.deltaX * unit;
    if (Math.abs(wheelTravel) >= swipeDistance) {
      wheelMoved = true;
      browseCard(Math.sign(wheelTravel));
    }
  }, { passive:false });

  flight.addEventListener('pointerdown', event => {
    const control = event.target.closest('button');
    if (control !== turn && control !== deck[activeCard].toggle) return;
    if (phase !== 'revealed' || event.button !== 0 || !event.isPrimary) return;
    const settling = deckMotion?.destination === 1;
    if (!settling) clock.cancel(motionFrame);
    flight.classList.remove('is-deck-rebounding');
    const cardBox = turn.getBoundingClientRect();
    skipTurnClick = Boolean(deckMotion) || event.clientX < cardBox.left || event.clientX > cardBox.right;
    const pressCard = control === turn && !skipTurnClick && !reduce.matches;
    flight.classList.toggle('is-card-press', pressCard);
    if (pressCard) setPressPoint(flight, event, cardBox);
    const offset = deckMotion && !settling ? deckMotion.progress * deckMotion.span * deckMotion.direction : 0;
    cardDrag = { id:event.pointerId, x:event.clientX, y:event.clientY, offset, axis:null, settling };
    control.setPointerCapture(event.pointerId);
  });
  function trackDrag(event) {
    if (cardDrag?.id !== event.pointerId) return;
    const dx = event.clientX - cardDrag.x;
    const dy = event.clientY - cardDrag.y;
    if (!cardDrag.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
      if (Math.abs(dx) >= Math.abs(dy)) cardDrag.axis = 'x';
      else if (Math.abs(dy) > Math.abs(dx) * 1.3) cardDrag.axis = 'y';
      skipTurnClick = true;
      deck[activeCard].toggle.classList.remove('is-pressed');
      flight.classList.remove('is-card-press');
    }
    if (cardDrag.axis !== 'x' || deck.length < 2) return;
    event.preventDefault(); // Keep a sideways swipe in the deck even if the finger later drifts vertically.
    if (reduce.matches || (cardDrag.settling && deckMotion?.destination)) return;
    const offset = cardDrag.offset + dx;
    const target = activeCard - Math.sign(offset);
    if (deckMotion && target !== deckMotion.target) clearSwipe();
    if (target < 0 || target >= deck.length) {
      flight.style.setProperty('--deck-edge', `${limit(offset * .18, 25)}px`);
      return;
    }
    if (target === activeCard) return;
    if (!deckMotion) startSwipe(target);
    paintSwipe(clamp(Math.abs(offset) / deckMotion.span));
  }
  flight.addEventListener('pointermove', trackDrag);
  flight.addEventListener('pointerup', event => {
    if (cardDrag?.id !== event.pointerId) return;
    trackDrag(event);
    const dx = event.clientX - cardDrag.x;
    const { axis, settling, offset } = cardDrag;
    cardDrag = null;
    if (axis === 'x' && deck.length > 1) {
      const travel = dx + offset;
      const commit = Math.abs(travel) >= swipeDistance;
      if (reduce.matches || (settling && deckMotion?.destination)) {
        if (commit) browseCard(-Math.sign(travel));
      } else {
        settleSwipe(Number(commit));
      }
    } else if (deckMotion && !deckMotion.destination) {
      settleSwipe(0);
    }
    releaseEdge();
  });
  function releaseEdge() {
    if (!flight.style.getPropertyValue('--deck-edge')) return;
    flight.classList.add('is-deck-rebounding');
    flight.style.removeProperty('--deck-edge');
  }
  flight.addEventListener('lostpointercapture', () => {
    if (!cardDrag) return;
    cardDrag = null;
    deck[activeCard].toggle.classList.remove('is-pressed');
    flight.classList.remove('is-card-press');
    if (!deckMotion?.destination) settleSwipe(0);
    releaseEdge();
  });
  flight.addEventListener('click', event => {
    if (phase !== 'revealed' || deckMotion || (skipTurnClick && event.detail !== 0)) return;
    const card = deck[activeCard];
    const control = event.target.closest('button');
    if (control === card.toggle) {
      control.classList.remove('is-pressed');
      setSongOpen(card, card.toggle.getAttribute('aria-expanded') !== 'true');
      return;
    }
    if (control !== turn) return;
    pagination.dataset.hint = 'done';
    setSongOpen(card, false);
    printBack(card);   // drawn already, unless the card is turned the moment it lands
    card.mount.classList.add('has-player-back');
    card.angle += 180;
    for (const rotor of card.rotors) rotor.style.setProperty('--pack-card-turn', `${card.angle}deg`);
    describeCard();
    if (!event.detail && !card.back.inert && !card.toggle.hidden) card.toggle.focus({ preventScroll:true });
  });

  function resetDeckMotion() {
    edgeBounce?.forEach(bounce => bounce.cancel());
    edgeBounce = null;
    const destination = deckMotion?.destination ? deckMotion.target : activeCard;
    cardDrag = null;
    clearSwipe();
    clock.cancel(peekFrame);
    deck.forEach(card => setSpread(card, 1));
    flight.classList.remove('is-deck-rebounding', 'is-card-press');
    flight.style.removeProperty('--deck-edge');
    if (destination !== activeCard) showCard(destination);
  }
  reduce.addEventListener('change', () => {
    if (reduce.matches) { resetDeckMotion(); finish(); }
  });
  // A turned or resized screen: the still pictures are drawn for its new shape, and the cards if they're now larger
  let resized = 0;
  addEventListener('resize', () => {
    clearTimeout(resized);
    resized = setTimeout(() => {
      if (!onPack) return;
      later(bakeShop);
      later(() => deck.forEach(card => {
        printFront(card);
        if (card.backWidth) printBack(card);
      }));
    }, 300);
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    onPack = false;
    clearTimeout(revealWork);
    revealWork = 0;
    chores.length = 0;
    clock.cancel(pendingOpen);
    clock.cancel(pullCheer);
    pendingOpen = 0;
    clock.cancel(motionFrame);
    clock.cancel(peekFrame);
    if (phase === 'opening') stopFilm();
    if (slide.classList.contains('is-pull-lit') && !reduce.matches) {
      // The reveal also lights up the player controls, which live outside the slide.
      for (const bar of frame.querySelectorAll(':scope > :is(.top,.progress)')) {
        const opacity = getComputedStyle(bar).opacity;
        queueMicrotask(() => {
          if (!slide.classList.contains('active')) bar.animate([{opacity}, {}], {duration:240, easing:'ease-out'});
        });
      }
    }
  });
  frame.addEventListener('slidehidden', event => {
    if (event.detail !== slide) return;
    slide.classList.remove('is-pack-pressed', 'is-hinting');
    setSongOpen(deck[activeCard], false);
    releaseAction();
    resetDeckMotion();
    finish({ leaving:true });
    if (onPack) return;
    visit++;
    cardArtwork = shopArt = null;
    shopSize = '';
    shop.classList.remove('is-baked');
    for (const card of deck) {
      card.art = card.ready = card.file = card.filing = null;
      card.frontWidth = card.backWidth = 0;
      card.mount.classList.remove('has-player-back');
    }
    for (const canvas of [shopPicture, ...flight.querySelectorAll('canvas')]) {
      showing.delete(canvas);
      canvas.width = canvas.height = 0;
    }
    syncCardActions();
  });
  // Still on the sealed pack seven seconds into a visit, as at kickoff (kickoff.js), the screen dims under "Tap to
  // open" and the hand (.is-hinting, athlete-pack.css) until the pack is opened or the viewer moves on. Counted afresh
  // each visit, and not while paused or out of sight.
  const HINT_AFTER = 7000;
  let hintTimer = 0, waiting = false;
  const watchHint = () => {
    const now = phase === 'sealed' && slide.classList.contains('active');
    if (now === waiting) return;
    waiting = now;
    clock.cancel(hintTimer);
    if (!waiting) {
      if (slide.classList.contains('active')) slide.classList.remove('is-hinting');
      return;
    }
    hintTimer = clock.after(() => slide.classList.add('is-hinting'), HINT_AFTER);
  };
  const hintWatch = new MutationObserver(watchHint);
  for (const target of [slide, frame]) hintWatch.observe(target, { attributes:true, attributeFilter:['class'] });
  watchHint();

  // Coming back to cards already pulled deals them in again (transitions.css). On the first visit the sealed pack
  // waits for the heading's first build (season.js) and comes in once it has settled (.is-first-visit). The mark
  // stays until the next visit, so the pack's entrance keeps its timing all the way through.
  let visited = false;
  frame.addEventListener('slideenter', event => {
    if (event.detail !== slide) return;
    onPack = true;
    readyCard(deck[activeCard], phase === 'revealed');
    for (const card of deck) if (card !== deck[activeCard]) readyCard(card);
    later(bakeShop);
    if (!visited && !reduce.matches) loadImage('art/pack-opening-mask.webp').then(image => { matteReady = Boolean(image); });
    actions.hidden = phase !== 'revealed';
    slide.classList.toggle('is-returning', phase === 'revealed');
    slide.classList.toggle('is-first-visit', !visited);
    visited = true;
  });

  function downloadCard(cardFile = deck[activeCard].file) {
    if (!cardFile) return;
    const url = URL.createObjectURL(cardFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = cardFile.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announcement.textContent = 'Card download started.';
  }
  // The buttons show their press from the moment of contact (.is-pressed, haptics.js). Leaving lets go of them.
  const releaseAction = () => actions.querySelectorAll('.is-pressed').forEach(button => button.classList.remove('is-pressed'));
  save.addEventListener('click', () => downloadCard());
  share.addEventListener('click', async () => {
    const { athlete, file:cardFile } = deck[activeCard];
    if (!cardFile) return;
    if (window.storyTheme.shareCurrentChapter?.(slide)) return;
    const attachment = { files:[cardFile] };
    if (!navigator.canShare?.(attachment)) { downloadCard(cardFile); return; }
    const payload = {
      title: `My ${athlete.name} trading card`,
      text: `Look who I pulled! Check out my ${athlete.name} trading card.`,
      ...attachment,
    };
    try { await navigator.share(navigator.canShare(payload) ? payload : attachment); }
    catch (error) { if (error.name !== 'AbortError') downloadCard(cardFile); }
  });
})();
