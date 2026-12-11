// The donor series at the end of the recap: a short thank-you that deals the recipient their gold member card, then
// a members-only locker room to look around, by turning the phone or swiping, with three gifts in it.
(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const frame = document.getElementById('frame');
  const note = frame.querySelector('.supporter-note');
  const locker = frame.querySelector('.s-locker');
  if (!note || !locker) return;
  const club = season.donorClub;
  const member = fan.donorClub;
  // Only a recipient the team's records show in its club sees the series.
  if (!club?.name || !member) {
    for (const slide of [note, locker, ...frame.querySelectorAll('.member-card-pocket, .member-card-backdrop')]) slide.remove();
    return;
  }
  const base = document.currentScript.src;
  const asset = path => path ? new URL(path, base).href : '';
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

  // ---------- The thank-you ----------
  // Past the "Psst!", the lines scrawl in a word at a time, each word's letters rising in one after another, lit in
  // the team accent, and settling (scrawl, below). A card's lines share one clock, so its second line follows the
  // first. A screen reader reads each line whole, from a hidden copy.
  const LETTER = 22, WORD = 55, LINE = 180;   // ms from one letter, word or line to the next
  // The team can put its own words to the thanks and the last line (donorClub.thanksLine, donorClub.nextLine);
  // otherwise they read "Thanks for backing [team] Football." and "What's next is members only."
  for (const [selector, line] of [['.supporter-thanks h2', club.thanksLine], ['.supporter-saved h2', club.nextLine]]) {
    if (line?.trim()) note.querySelector(selector).textContent = line.trim();
  }
  const writing = new Map();   // each card's letters, with the ms into its lines that each one rises
  for (const beat of note.querySelectorAll('.supporter-beat')) {
    let at = 0;
    const letters = [];
    writing.set(beat, letters);
    for (const line of beat.querySelectorAll('[data-words]')) {
      const said = document.createElement('span');
      said.className = 'supporter-said';
      said.textContent = line.textContent.replace(/\s+/g, ' ').trim();
      (function split(node) {
        for (const child of [...node.childNodes]) {
          if (child.nodeType !== Node.TEXT_NODE) { split(child); continue; }
          const words = document.createDocumentFragment();
          for (const part of child.textContent.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) { words.append(' '); continue; }
            const word = document.createElement('span');
            word.className = 'supporter-word';
            word.setAttribute('aria-hidden', 'true');
            for (const character of part) {
              // The letter, and its copy lit in the accent laid over it (donor-club.css)
              const letter = document.createElement('span');
              letter.className = 'supporter-char';
              const glyph = document.createElement('span');
              const lit = document.createElement('span');
              lit.className = 'supporter-lit';
              glyph.textContent = lit.textContent = character;
              letter.append(glyph, lit);
              word.append(letter);
              letters.push({ glyph, lit, at });
              at += LETTER;
            }
            at += WORD;
            words.append(word);
          }
          child.replaceWith(words);
        }
      })(line);
      line.prepend(said);
      at += LINE;
    }
  }
  let noteLength = 0, currentBeat = null, noteComplete = false;
  const beats = [...note.querySelectorAll('.supporter-beat')].map(element => {
    const startsAt = noteLength;
    noteLength += Number(element.dataset.duration);
    return { element, startsAt, endsAt:noteLength, letters:writing.get(element), scrawl:[], way:'' };
  });
  note.dataset.duration = noteLength;
  const finalBeat = beats.at(-1);
  const finalLetter = finalBeat.letters.at(-1)?.glyph;

  // A letter rises in lit in the accent, with a glow, and settles to the line's own color. Leaving, the line runs it
  // backwards in the same word-by-word order, twice as fast: each letter lights up again and lifts away. The lit copy
  // makes the motion: it rises and fades in where the letter will be, the letter shows under it once it has settled,
  // and the copy fades off it; leaving, the copy fades back in over the letter, which goes from under it, and lifts
  // away. Each one's motion spans its whole line, with the letter's own moment marked inside it, so a line's letters
  // start and stop together: started and stopped a few hundredths of a second apart, they had the phone's main thread
  // look in, and work out the style of every letter still moving, dozens of times a second. The copy is laid beside
  // the letter rather than inside it: the letter moving with its copy moving inside it kept that going on every frame.
  // A letter's ms rising in, and the share of them it takes to settle; its ms lifting away, and the share of them it
  // takes to light up first
  const RISE = 500, SETTLED = .35, LEAVE = 350, LIT = .45;
  const LOW = 'translateY(.16em)', HIGH = 'translateY(-.16em)';
  // The letter shows, or goes, at a moment of its line
  const swap = (at, from, to) => [
    { offset:0, opacity:from }, { offset:at, opacity:from }, { offset:at, opacity:to }, { offset:1, opacity:to },
  ];
  // Paused, or in a tab out of sight, the story holds its animations still (app.js marks the note data-paused and the
  // page page-hidden: slides.css, styles.css), and these with them
  const heldStill = () => note.hasAttribute('data-paused') || document.hidden;
  const heldByPause = new Set();
  function scrawl(item, way) {
    if (item.way === way) return;
    for (const animation of item.scrawl) animation.cancel();
    item.scrawl = [];
    item.way = way;
    if (!way || !item.letters.length || !motion.matches) return;
    const play = (element, keyframes, duration, fill) => {
      const animation = element.animate(keyframes, { duration, fill });
      if (heldStill()) {
        animation.pause();
        heldByPause.add(animation);
      }
      item.scrawl.push(animation);
    };
    const last = item.letters.at(-1).at;
    if (way === 'in') {
      // A line written behind another's exit waits for the last of its letters to lift away
      const from = item.element.previousElementSibling?.querySelector('[data-words]') ? 450 : 120;
      const length = from + last + RISE;
      for (const { glyph, lit, at } of item.letters) {
        const start = (from + at) / length, settled = (from + at + RISE * SETTLED) / length;
        play(glyph, swap(settled, 0, 1), length, 'backwards');
        play(lit, [
          { offset:0, opacity:0, transform:LOW }, { offset:start, opacity:0, transform:LOW, easing:'ease-out' },
          { offset:settled, opacity:1, transform:'none', easing:'ease-out' },
          { offset:(from + at + RISE) / length, opacity:0, transform:'none' }, { offset:1, opacity:0, transform:'none' },
        ], length, 'backwards');
      }
    } else {
      const length = last * .4 + LEAVE;
      for (const { glyph, lit, at } of item.letters) {
        const lifts = (at * .4 + LEAVE * LIT) / length;
        play(glyph, swap(lifts, 1, 0), length, 'forwards');
        play(lit, [
          { offset:0, opacity:0, transform:'none' }, { offset:at * .4 / length, opacity:0, transform:'none', easing:'ease-in' },
          { offset:lifts, opacity:1, transform:'none', easing:'ease-in' },
          { offset:(at * .4 + LEAVE) / length, opacity:0, transform:HIGH }, { offset:1, opacity:0, transform:HIGH },
        ], length, 'forwards');
      }
    }
  }
  const stopScrawls = () => beats.forEach(item => scrawl(item, ''));
  function holdScrawls() {
    if (heldStill()) {
      for (const item of beats) for (const animation of item.scrawl) {
        if (animation.playState !== 'running') continue;
        animation.pause();
        heldByPause.add(animation);
      }
    } else {
      for (const animation of heldByPause) if (animation.playState === 'paused') animation.play();
      heldByPause.clear();
    }
  }
  new MutationObserver(holdScrawls).observe(note, { attributeFilter:['data-paused'] });
  document.addEventListener('visibilitychange', holdScrawls);
  // Asked for less motion, the lines stand written; asked again for motion, the lines on screen play again
  motion.addEventListener('change', () => {
    stopScrawls();
    if (!motion.matches || !note.classList.contains('active') || note.classList.contains('is-returning')) return;
    for (const item of beats) {
      const { classList } = item.element;
      scrawl(item, classList.contains('is-showing') ? 'in' : classList.contains('is-leaving') ? 'out' : '');
    }
  });
  // Gone from the screen, the note's lines stop where they are; they start again from the first when it comes back
  note.addEventListener('slidehidden', stopScrawls);
  // app.js paints the note as its clock runs. The member card comes in with the line marked data-card and stays. On
  // the last line the story waits with it (data-hold), for the viewer to turn it over, until they move on.
  // Each line plays by itself once it is up (scrawl), so the note only changes when the next line is due:
  // painting answers how many ms of the clock that is (Infinity on the last), for the clock to look in then.
  const cardFrom = beats.find(item => item.element.hasAttribute('data-card'))?.startsAt ?? Infinity;
  window.storyTheme.paintSupporterNote = elapsed => {
    const beat = beats.find(item => elapsed < item.endsAt) ?? beats.at(-1);
    const due = beat === beats.at(-1) ? Infinity : beat.endsAt - elapsed;
    if (beat === currentBeat) return due;
    note.classList.toggle('shows-card', beat.startsAt >= cardFrom);
    placeCard();
    const hold = beat === finalBeat && beat.startsAt >= cardFrom;
    if (hold !== note.hasAttribute('data-hold')) {
      note.toggleAttribute('data-hold', hold);
      note.dispatchEvent(new Event('slideholdchange', { bubbles:true }));
    }
    for (const item of beats) {
      // Only the card just before leaves; starting over, the last one is simply gone
      const leaving = item === currentBeat && item.endsAt === beat.startsAt;
      item.element.classList.toggle('is-leaving', leaving);
      item.element.classList.toggle('is-showing', item === beat);
      item.element.setAttribute('aria-hidden', String(item !== beat));
      scrawl(item, item === beat ? 'in' : leaving ? 'out' : '');
    }
    currentBeat = beat;
    return due;
  };

  // ---------- The member card ----------
  // A gold edition of the trading cards (athlete-pack.js), on the same print: the front is the club's mark struck over
  // the stadium with the member's name at its foot, the back their own season. A tap turns it over, as on the cards.
  const card = frame.querySelector('.supporter-card');
  const cardTurner = card.querySelector('.supporter-card-turn');
  const sides = { front:card.querySelector('.club-card-front'), back:card.querySelector('.club-card-back') };
  const cardLabel = note.querySelector('.supporter-card-label');
  const level = club.levels?.find(item => item.id === member.level) ?? { label: member.level };
  const levelLabel = level.label || 'Member';
  const memberTitle = levelLabel.toLowerCase() === 'member' ? 'Member' : `${levelLabel} member`;
  const holder = fan.recipientType === 'company' ? fan.name?.trim() :
    fan.name?.trim() || [fan.firstName, fan.lastName].filter(Boolean).join(' ').trim();
  const shortName = club.shortName || club.name;
  // The giving organization the club belongs to, if any, such as an athletic fund over its sports' clubs
  const parent = club.foundation?.name ? { name:club.foundation.name, shortName:club.foundation.shortName || club.foundation.name } : null;
  const fill = { shortName, events: `${shortName} events` };
  frame.querySelectorAll('[data-club]').forEach(el => { el.textContent = fill[el.dataset.club] ?? ''; });
  const metal = /^#[0-9a-f]{6}$/i.test(level.color ?? '') ? level.color : '#c9a45c';   // gold unless the level has its own
  card.style.setProperty('--club-metal', metal);
  const since = Number(member.since);
  const seasons = Number.isInteger(since) && since <= season.season ? season.season - since + 1 : 0;
  const memberLine = seasons ? `Member since ${since}` : memberTitle;
  const frontLine = seasons ? `${shortName} member since ${since}` : `${shortName} ${memberTitle}`;
  // The back's header: the organization over the club, or the club over the level
  const [kicker, title] = parent ? [parent.name, club.name] : [club.name, memberTitle];
  const nameLines = parent ? [memberTitle, seasons ? `Since ${since}` : ''] : [memberLine, ''];
  const [[homeGames] = [], [winsSeen] = [], [pointsSeen] = []] = window.storyTheme.stats ?? [];
  const memberStats = [
    ...(homeGames ? [[homeGames === 1 ? 'Home game' : 'Home games', homeGames], [winsSeen === 1 ? 'Win seen' : 'Wins seen', winsSeen],
      ['Points seen', pointsSeen.toLocaleString('en-US')]] : []),
    ...(seasons ? [[seasons === 1 ? 'Member season' : 'Member seasons', seasons]] : []),
  ];
  sides.front.querySelector('canvas').setAttribute('aria-label', `${club.name} ${memberTitle.toLowerCase()} card${holder ? ` for ${holder}` : ''}, ${memberLine.toLowerCase()}`);
  sides.back.querySelector('canvas').setAttribute('aria-label', `Your season: ${memberStats.map(([label, value]) => `${value} ${label.toLowerCase()}`).join(', ')}`);
  for (const face of Object.values(sides)) face.querySelector('canvas').setAttribute('role', 'img');

  const loadImage = src => new Promise(resolve => {
    if (!src) return resolve(null);
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) +
    parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const ink = '#f6f0e4', body = mix(metal, '#0b0906', .9), pale = mix(metal, '#ffffff', .3);
  let cardRequested = false, cardVisit = 0;
  function prepareMemberCard() {
    if (cardRequested) return;
    cardRequested = true;
    const version = cardVisit;
    Promise.all([
      loadImage(asset(season.artwork.openingStadium)),
      loadImage(asset(club.logo || season.artwork.openingEmblem || season.artwork.emblem)),
      ...['900', '800', '700', '600'].map(weight => document.fonts.load(`${weight} 100px Barlow`).catch(() => {})),
    ]).then(([stadium, logo]) => {
      const idle = draw => window.requestIdleCallback ? requestIdleCallback(draw, { timeout:2000 }) : setTimeout(draw, 120);
      idle(() => {
        if (version !== cardVisit) return;
        printSide(sides.front.querySelector('canvas'), stadium, logo, printFront, version);
        idle(() => { if (version === cardVisit) printSide(sides.back.querySelector('canvas'), stadium, logo, printBack, version); });
      });
    });
  }

  // The trading cards' print kit (athlete-pack.js printFace), in the metal: foil, type that fits, a photo cover, the mark.
  // A side is drawn on a sheet of its own and handed to the card's canvas as a bitmap, which a browser keeps the way it
  // keeps a photo, as the trading cards are: a canvas drawn on can be copied out again for every frame the page draws,
  // however still it is, on a phone that draws canvases without its graphics chip.
  const memberCanvases = Object.values(sides).map(side => side.querySelector('canvas'));
  const memberPrintSizes = memberCanvases.map(canvas => [canvas.width, canvas.height]);
  function printSide(canvas, stadium, logo, draw, version) {
    [canvas.width, canvas.height] = memberPrintSizes[memberCanvases.indexOf(canvas)];
    const sheet = window.createImageBitmap ?
      Object.assign(document.createElement('canvas'), { width:canvas.width, height:canvas.height }) : canvas;
    const ctx = sheet.getContext('2d');
    const foil = ctx.createLinearGradient(0, 0, sheet.width, sheet.height * .55);
    [[0, mix(metal, '#000000', .3)], [.19, mix(metal, '#ffffff', .62)], [.43, mix(metal, '#000000', .38)],
      [.72, mix(metal, '#ffffff', .42)], [1, mix(metal, '#000000', .32)]].forEach(([at, color]) => foil.addColorStop(at, color));
    const block = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    function type(value, x, baseline, size, width, { weight = '700', color = ink, align = 'left', spacing = 0 } = {}) {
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
    function memberName(x, baseline, width, size) {
      const parts = holder?.split(/\s+/) ?? [];
      if (fan.recipientType === 'company' || parts.length < 2) {
        type((holder || memberTitle).toUpperCase(), x, baseline, size, width, { weight:'900' });
        return;
      }
      const fitted = type(parts.pop().toUpperCase(), x, baseline, size, width, { weight:'900' });
      type(parts.join(' ').toUpperCase(), x + 3, baseline - fitted * .74 - size * .1, size * .32, width - 3, { spacing:2 });
    }
    function mark(x, y, w, h) {
      if (!logo) { type(season.shortTeam.toUpperCase(), x + w / 2, y + h * .7, h * .64, w, { weight:'900', align:'center' }); return; }
      const fit = Math.min(w / logo.naturalWidth, h / logo.naturalHeight);
      ctx.drawImage(logo, x + (w - logo.naturalWidth * fit) / 2, y + (h - logo.naturalHeight * fit) / 2, logo.naturalWidth * fit, logo.naturalHeight * fit);
    }
    // The card's picture: the stadium at night in a gold print, its lights' haze, and the club's mark struck in the metal
    function scene(x, y, w, h, markY) {
      block(x, y, w, h, mix(metal, '#000000', .8));
      if (stadium) {
        const W = stadium.naturalWidth, H = stadium.naturalHeight;
        const scale = Math.max(w / W, h / H) * 1.3, sw = w / scale, sh = h / scale;
        ctx.drawImage(stadium, (W - sw) / 2, clamp(H * .55 - sh / 2, 0, H - sh), sw, sh, x, y, w, h);
        ctx.globalCompositeOperation = 'color';
        ctx.globalAlpha = .42;
        block(x, y, w, h, metal);
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'screen';
      const haze = ctx.createRadialGradient(x + w / 2, y + h * .4, 30, x + w / 2, y + h * .4, Math.max(w, h) * .6);
      haze.addColorStop(0, mix(metal, '#000000', .5));
      haze.addColorStop(1, '#000000');
      block(x, y, w, h, haze);
      ctx.globalCompositeOperation = 'source-over';
      if (!logo) return;
      const fit = Math.min(w * .5 / logo.naturalWidth, h * .3 / logo.naturalHeight);
      const mw = Math.round(logo.naturalWidth * fit), mh = Math.round(logo.naturalHeight * fit);
      const stamp = document.createElement('canvas');
      stamp.width = mw;
      stamp.height = mh;
      const press = stamp.getContext('2d');
      press.drawImage(logo, 0, 0, mw, mh);
      press.globalCompositeOperation = 'color';   // keeps the mark's light and shade, in the metal
      press.fillStyle = metal;
      press.fillRect(0, 0, mw, mh);
      press.globalCompositeOperation = 'destination-in';
      press.drawImage(logo, 0, 0, mw, mh);
      ctx.save();
      ctx.shadowColor = mix(metal, '#000000', .25);
      ctx.shadowBlur = w * .055;
      ctx.drawImage(stamp, x + (w - mw) / 2, y + h * markY - mh / 2);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, sheet.width, sheet.height, 12);
    ctx.clip();
    block(0, 0, sheet.width, sheet.height, body);
    draw({ ctx, foil, block, type, memberName, mark, scene, width:sheet.width, height:sheet.height });
    ctx.restore();
    if (sheet === canvas) return;
    createImageBitmap(sheet).then(bitmap => {
      if (version === cardVisit) {
        const sink = canvas.getContext('bitmaprenderer');
        if (sink) sink.transferFromImageBitmap(bitmap);
        else canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
      }
      bitmap.close();
    }, () => {
      if (version === cardVisit) canvas.getContext('2d')?.drawImage(sheet, 0, 0);
    }).finally(() => { sheet.width = sheet.height = 0; });
  }

  // The front, line for line the trading card's: the twill spine, the shoulder with the mark, the tab (the level, where
  // a player's number goes), the window, the name at its foot, and the membership where the position goes
  function printFront({ ctx, foil, block, type, memberName, mark, scene, height }) {
    const windowPath = new Path2D('M32 110 H230 L311 29 H812 L834 51 V1029 L805 1058 H641 L610 1089 H53 L32 1068 Z');
    const spine = ctx.createLinearGradient(0, 0, 172, 0);
    spine.addColorStop(0, mix(body, '#000000', .3));
    spine.addColorStop(.1, body);
    spine.addColorStop(.22, mix(body, '#ffffff', .08));
    spine.addColorStop(1, body);
    block(0, 0, 154, height, spine);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 154, height);
    ctx.clip();
    ctx.beginPath();
    for (let y = 0; y < height + 154; y += 9) {
      ctx.moveTo(0, y);
      ctx.lineTo(154, y - 154);
    }
    ctx.strokeStyle = '#ffffff12';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = foil;
    ctx.fill(new Path2D('M169 0 H339 L229 110 H131 Z'));
    ctx.fill(new Path2D('M0 1190 H633 L641 1182 H864 V1200 H0 Z'));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = foil;
    ctx.lineWidth = 13;
    ctx.stroke(windowPath);
    ctx.save();
    ctx.clip(windowPath);
    scene(32, 29, 802, 1060, .25);
    const underlay = ctx.createLinearGradient(0, 729, 0, 1089);
    underlay.addColorStop(0, 'rgba(9,8,6,0)');
    underlay.addColorStop(.55, 'rgba(9,8,6,.54)');
    underlay.addColorStop(1, 'rgba(9,8,6,.96)');
    block(32, 729, 802, 360, underlay);
    ctx.restore();
    ctx.strokeStyle = mix(body, '#000000', .2);
    ctx.lineWidth = 3;
    ctx.stroke(windowPath);
    mark(26, 21, 106, 71);
    // The tab, where a player's number goes: a level ending in a number sets it like one, its word over it
    const numbered = levelLabel.match(/^(.*\D)\s+(\d{1,2})$/);
    if (numbered) {
      type(numbered[1].toUpperCase(), 234, 39, 25, 112, { color:body, weight:'800', align:'center', spacing:2.5 });
      type(numbered[2], 200, 104, 76, 84, { color:body, weight:'900', align:'center' });
    } else type(levelLabel.toUpperCase(), 201, 76, 50, 96, { color:body, weight:'900', align:'center' });
    memberName(56, 1042, 744, 130);
    type(frontLine.toUpperCase(), 53, 1157, 40, 758, { spacing:2.2 });
  }

  // The back, line for line the trading card's: the header, the picture beside the name, and the season's numbers
  function printBack({ ctx, foil, block, type, memberName, mark, scene, width }) {
    const edge = 44, right = width - edge, span = right - edge;
    ctx.fillStyle = foil;
    ctx.fill(new Path2D('M0 0 H320 L304 16 H0 Z'));
    mark(edge, 28, 103, 72);
    type(kicker.toUpperCase(), 171, 54, 25, right - 171, { color:pale, spacing:2 });
    type(title.toUpperCase(), 168, 101, 47, right - 168, { weight:'900' });
    block(edge, 123, span, 3, foil);
    const rowHeight = 80, statsBottom = 1024, statsTop = statsBottom - memberStats.length * rowHeight;
    const photoTop = 153, photoHeight = (memberStats.length ? statsTop - 90 : 1004) - photoTop;
    const photoWidth = Math.min(369, Math.round(photoHeight * .78));
    block(edge, photoTop, photoWidth, photoHeight, foil);
    ctx.save();
    ctx.beginPath();
    ctx.rect(edge + 3, photoTop + 3, photoWidth - 6, photoHeight - 6);
    ctx.clip();
    scene(edge + 3, photoTop + 3, photoWidth - 6, photoHeight - 6, .36);
    ctx.restore();
    const infoX = edge + photoWidth + 30, infoWidth = right - infoX, middle = photoTop + photoHeight / 2;
    memberName(infoX, middle + 24, infoWidth, 96);
    type(nameLines[0], infoX + 2, middle + 83, 39, infoWidth - 2, { weight:'600', color:pale });
    if (nameLines[1]) type(nameLines[1], infoX + 2, middle + 132, 39, infoWidth - 2, { weight:'600', color:pale });
    if (memberStats.length) {
      block(edge, statsTop - 62, 8, 38, foil);
      type('YOUR SEASON', edge + 23, statsTop - 28, 39, span - 23, { weight:'800', spacing:1.6 });
      block(edge, statsTop, span, 3, foil);
      memberStats.forEach(([label, value], index) => {
        const bottom = statsTop + rowHeight * (index + 1);
        type(label, edge + 4, bottom - 22, 44, span * .63, { weight:'600' });
        type(value, right - 4, bottom - 22, 55, span * .32, { align:'right', weight:'800' });
        block(edge, bottom, span, 2, mix(metal, '#000000', .55));
      });
    }
    block(edge, 1088, span, 4, foil);
    type(`${season.season}  /  FOOTBALL`, edge, 1153, 31, span * .6, { color:pale, spacing:2 });
    type(`${parent?.shortName || shortName}  /  ${levelLabel}`.toUpperCase(), right, 1153, 31, span * .38, { align:'right', color:pale, spacing:2 });
  }

  // A tap turns the card over, the same way each time, as the trading cards do. The press tilts it toward the finger.
  let cardTurn = 0;
  function showSide(back) {
    card.classList.toggle('is-showing-back', back);
    sides.front.setAttribute('aria-hidden', String(back));
    sides.back.setAttribute('aria-hidden', String(!back));
    labelCard();
  }
  function turnCard() {
    cardTurn += 180;
    card.style.setProperty('--card-turn', `${cardTurn}deg`);
    card.classList.add('has-turned');
    note.classList.add('has-turned-card');
    showSide(cardTurn % 360 !== 0);
    window.sound?.effect('card', cardTurner);
  }
  function resetCard() {
    cardTurn = 0;
    card.style.removeProperty('--card-turn');
    card.classList.remove('has-turned');
    note.classList.remove('has-turned-card');
    showSide(false);
  }

  // ---------- Where the card is (data-member-card on the frame, donor-club.css) ----------
  // "note": dealt on the thank-you. "peek": in the locker room, tucked down at the bottom of the window, just its top
  // showing, under the toolbar where they overlap. "open": brought up over the screen. None: gone below, as on the
  // closing screens, whose buttons sit where it would peek. The card is laid out at its open size, so it's sharp
  // there, and scaled down to its other places (--note, --peek, --away).
  const backdrop = frame.querySelector('.member-card-backdrop');
  const closer = card.querySelector('.member-card-close');
  const PEEK = 56;   // px of the card showing at the bottom of the window, the toolbar over it
  let cardOpen = false, notePlace = null;
  function measureCard() {
    const H = frame.clientHeight, W = frame.clientWidth;
    const w = card.offsetWidth, h = card.offsetHeight, center = card.offsetTop + h / 2;
    if (!w) return;
    const foot = Math.max(78, H * .106) + 40;   // clear of the toolbar, with "Tap the card for your stats" under it
    const noteWidth = Math.min(W * .8, (H * .65 - foot) * .72), noteScale = noteWidth / w, peekScale = noteScale * .88;
    const place = (middle, scale) => `translateY(${(middle - center).toFixed(1)}px) scale(${scale.toFixed(4)})`;
    notePlace = { y:H - foot - noteWidth / .72 / 2 - center, scale:noteScale, height:H };
    card.style.setProperty('--note', place(H - foot - noteWidth / .72 / 2, noteScale));
    card.style.setProperty('--peek', place(H - PEEK + peekScale * h / 2, peekScale));
    card.style.setProperty('--away', place(H + peekScale * h / 2 + 24, peekScale));
  }
  const cardSize = new ResizeObserver(measureCard);
  cardSize.observe(frame);
  cardSize.observe(card);   // The picker initially hides the card on phones that keep the same viewport size.
  function placeCard() {
    const active = frame.querySelector('.slide.active');
    let where = '';
    if (active === note) where = note.classList.contains('shows-card') ? 'note' : '';
    else if (active === locker) {
      where = frame.matches('.is-locker-sheet,.is-locker-intro') ? '' : cardOpen ? 'open' : 'peek';
    }
    if (where !== 'open') cardOpen = false;
    if ((frame.dataset.memberCard ?? '') === where) return;
    if (where) frame.dataset.memberCard = where;
    else delete frame.dataset.memberCard;
    labelCard();
  }
  // Back on a thank-you already seen through, the card comes back up from the bottom to its
  // place under the last line, the way the trading cards are dealt in again (transitions.css, pack-cards-arrive):
  // after a beat it rises, carries a little past and settles, growing back to size on the way.
  let cardReturn;
  function growCardBack() {
    const from = getComputedStyle(card).transform;
    card.classList.add('is-returning');   // in place of the first visit's deal (donor-club.css)
    placeCard();
    if (!motion.matches || !notePlace || from === 'none') return;
    const { y, scale, height } = notePlace;
    cardReturn = card.animate([
      { transform:from, easing:'cubic-bezier(.2,.6,.35,1)' },
      { transform:`translateY(${(y - height * .013).toFixed(1)}px) scale(${scale.toFixed(4)}) rotate(-.6deg)`, offset:.52,
        easing:'cubic-bezier(.45,0,.4,1)' },
      { transform:`translateY(${y.toFixed(1)}px) scale(${scale.toFixed(4)}) rotate(0deg)` },
    ], { duration:620, delay:300, fill:'backwards' });
  }
  function labelCard() {
    const where = frame.dataset.memberCard;
    const back = card.classList.contains('is-showing-back');
    cardTurner.setAttribute('aria-label', where === 'peek' ? 'Show your member card' :
      back ? 'Turn your member card back to the front' : 'Turn your member card over to see your stats');
  }
  function openCard(byKeyboard) {
    cardOpen = true;
    placeCard();
    if (byKeyboard) closer.focus({ preventScroll:true });
  }
  function closeCard() {
    const focused = card.contains(document.activeElement);
    cardOpen = false;
    placeCard();
    if (focused) cardTurner.focus({ preventScroll:true });
  }
  closer.addEventListener('click', closeCard);
  addEventListener('keydown', event => { if (event.key === 'Escape' && cardOpen) closeCard(); });

  // A tap on the tucked-away card brings it up; on the card itself, a tap turns it, and a tap outside it puts it away.
  // Brought up, it follows a drag down, from the card or the dimmed screen around it, and goes back down past
  // a short pull or a flick; a drag up on the tucked-away card brings it up. Each step is claimed (preventDefault) so
  // the story doesn't move as well (app.js).
  let cardDrag = null, cardDragged = false;
  function startCardDrag(event, where) {
    cardDragged = false;
    if (where !== 'open' && where !== 'peek') return;
    cardDrag = { id:event.pointerId, x:event.clientX, y:event.clientY, where, moved:false, last:[event.timeStamp, event.clientY] };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveCard(event) {
    if (cardDrag?.id !== event.pointerId) return;
    const dx = event.clientX - cardDrag.x, dy = event.clientY - cardDrag.y;
    if (!cardDrag.moved) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      // Tucked away, only a drag up is the card's: down (back a screen) and across are the story's
      if (cardDrag.where === 'peek' && (dy > 0 || Math.abs(dx) > Math.abs(dy))) { cardDrag = null; return; }
      cardDrag.moved = cardDragged = true;
      event.currentTarget.classList.remove('is-pressed');
      if (cardDrag.where === 'open') card.classList.add('is-dragging');
    }
    event.preventDefault();
    cardDrag.speed = (event.clientY - cardDrag.last[1]) / Math.max(1, event.timeStamp - cardDrag.last[0]);
    cardDrag.last = [event.timeStamp, event.clientY];
    if (cardDrag.where === 'open') card.style.setProperty('--drag', `${dy > 0 ? dy : dy * .2}px`);
  }
  function endCardDrag(event) {
    if (cardDrag?.id !== event.pointerId) return;
    const { where, moved, y, speed = 0 } = cardDrag;
    cardDrag = null;
    if (!moved) return;   // a tap: its click acts
    event.preventDefault();
    const dy = event.clientY - y;
    card.classList.remove('is-dragging');
    card.style.removeProperty('--drag');
    if (where === 'open' && event.type === 'pointerup' && (dy > 90 || (dy > 24 && speed > .45))) closeCard();
    if (where === 'peek' && event.type === 'pointerup' && dy < -24) openCard();
  }
  for (const surface of [cardTurner, backdrop]) {
    surface.addEventListener('pointermove', moveCard);
    surface.addEventListener('pointerup', endCardDrag);
    surface.addEventListener('pointercancel', endCardDrag);
  }
  cardTurner.addEventListener('pointerdown', event => {
    const box = cardTurner.getBoundingClientRect();
    const across = (value, start, size) => clamp((value - start) / size * 2 - 1, -1, 1).toFixed(3);
    card.style.setProperty('--press-x', across(event.clientX, box.left, box.width));
    card.style.setProperty('--press-y', across(event.clientY, box.top, box.height));
    startCardDrag(event, frame.dataset.memberCard);
  });
  backdrop.addEventListener('pointerdown', event => startCardDrag(event, frame.dataset.memberCard));
  cardTurner.addEventListener('click', event => {
    if (cardDragged) { cardDragged = false; return; }
    if (frame.dataset.memberCard === 'peek') openCard(event.detail === 0);
    else turnCard();
  });
  backdrop.addEventListener('click', () => {
    if (cardDragged) { cardDragged = false; return; }
    closeCard();
  });

  // ---------- The locker room ----------
  const room = club.locker ?? {};
  const roomName = room.name?.trim() || 'locker room';
  locker.querySelector('.locker-heading h2').textContent = `Welcome to the ${roomName}`;
  locker.setAttribute('aria-label', `The members-only ${roomName}`);
  const view = locker.querySelector('.locker-view');
  const pan = locker.querySelector('.locker-pan');
  const photo = locker.querySelector('.locker-photo');
  const gifts = [...locker.querySelectorAll('.locker-gift')];
  const edges = { left: locker.querySelector('.locker-edge-left'), right: locker.querySelector('.locker-edge-right') };
  const hint = locker.querySelector('.locker-hint');
  const hintText = hint.querySelector('span');
  const motionIntro = locker.querySelector('.locker-motion-intro');
  const motionButton = motionIntro.querySelector('button');
  const count = locker.querySelector('.locker-count');
  const sheet = locker.querySelector('.locker-sheet');
  const sheetTitle = sheet.querySelector('#locker-sheet-title');
  const closeButton = sheet.querySelector('.locker-sheet-close');
  const clubhouseGifts = { events:[12.5, 70], messages:[48, 69], footage:[88, 51.5] };
  let clubhouse = !room.image;
  let placement = clubhouse ? clubhouseGifts : { events:[14, 51], messages:[46.5, 46], footage:[84.5, 52], ...room.gifts };
  const titles = { messages:'From the team', events:`${shortName} events`, footage:'Game film' };

  // Any gift without content stays out of the room.
  const messages = buildMessages();
  const events = (club.events ?? []).filter(event => event.title && parseLocal(event.start));
  const footage = club.footage?.url || club.footage?.video ? club.footage : null;
  const available = { messages:messages.length > 0, events:events.length > 0, footage:Boolean(footage) };
  for (const gift of gifts) {
    const name = gift.dataset.gift;
    gift.hidden = !available[name];
  }
  let projectRoomY;
  function placeGifts() {
    for (const gift of gifts) {
      const [x, y] = placement[gift.dataset.gift];
      gift.style.setProperty('--x', x);
      gift.style.setProperty('--y', projectRoomY ? 100 * projectRoomY(x / 100, y / 100) : y);
    }
  }
  placeGifts();
  const shownGifts = gifts.filter(gift => !gift.hidden);
  // The messages gift shows the first few faces in the stack.
  const faces = messages.filter(message => message.photo || message.poster).slice(0, 3);
  locker.querySelector('.locker-gift-stack').append(...faces.map((message, index) => {
    const face = document.createElement('i');
    face.style.setProperty('--photo', `url("${asset(message.poster || message.photo)}")`);
    face.style.setProperty('--n', index - (faces.length - 1) / 2);
    face.style.zIndex = index === Math.floor(faces.length / 2) ? 2 : 1;
    return face;
  }));
  const opened = new Set();
  const countWords = ['No', 'One', 'Two', 'Three', 'Four'];
  count.hidden = !shownGifts.length;
  function updateCount() {
    const total = shownGifts.length;
    if (!opened.size) count.textContent = `${countWords[total] ?? total} ${total === 1 ? 'gift' : 'gifts'} inside`;
    else if (opened.size < total) count.textContent = `${opened.size} of ${total} opened`;
    else count.textContent = 'All opened';
  }
  updateCount();

  // Prepare the room during the thank-you, or on entry when the recap resumes at the room.
  let roomPreparation, setLightView, roomLayers = [], roomVisit = 0;
  function prepareRoom() {
    const version = roomVisit;
    roomPreparation ??= loadRoom(version).catch(() => {
      if (version === roomVisit) photo.removeAttribute('src');
    }).then(() => {
      if (version !== roomVisit) return;
      layout();
      look = shown = entryLook();
      paint();
      locker.classList.add('is-photo-ready');
    });
  }
  async function loadRoom(version) {
    if (!clubhouse) {
      photo.src = asset(room.image);
      const decoded = await photo.decode().then(() => true, () => false);
      if (version !== roomVisit) return;
      if (decoded) {
        aspect = photo.naturalWidth / photo.naturalHeight;
        return;
      }
      clubhouse = true;
      placement = clubhouseGifts;
      placeGifts();
    }
    photo.src = asset('art/donor/clubhouse.webp');
    const { paintClubhouse, lightClubhouse, firstImage, projectedY } = await import('./donor-room.js');
    if (version !== roomVisit) return;
    const images = new Map();
    const load = path => {
      if (!images.has(path)) images.set(path, loadImage(asset(path)));
      return images.get(path);
    };
    const [teamMark, clubMark, stadium, helmetMark] = await Promise.all([
      firstImage([season.artwork.openingEmblem, season.artwork.emblem], load), club.logo && load(club.logo),
      firstImage([club.footage?.poster, season.artwork.stadium, season.artwork.openingStadium], load),
      firstImage([season.helmet?.logo, season.artwork.emblem, season.artwork.openingEmblem], load),
      document.fonts.load('800 34px Barlow').catch(() => {}),
      document.fonts.load('700 13px Barlow').catch(() => {}),
      document.fonts.load('900 76px Barlow').catch(() => {}),
      photo.decode(),
    ]);
    if (version !== roomVisit) return;
    aspect = photo.naturalWidth / photo.naturalHeight;
    const painted = await paintClubhouse(photo, season, club, { crest:clubMark || teamMark, teamMark, helmetMark, stadium });
    if (!painted) { photo.removeAttribute('src'); return; }
    const {layers, still} = painted;
    if (version !== roomVisit) {
      for (const canvas of [...layers, still]) canvas.width = canvas.height = 0;
      return;
    }
    roomLayers = layers;
    for (const layer of layers) layer.setAttribute('aria-hidden', 'true');
    photo.replaceWith(...layers);
    photo.removeAttribute('src');
    pan.classList.add('is-clubhouse');
    projectRoomY = projectedY;
    placeGifts();
    setLightView = lightClubhouse(pan, panClock, still, asset(season.gamedayLoadout?.fanCaveVideo));
  }

  // `look` runs from 0, the photo's left edge at the screen's left edge, to 1, its right edge at the screen's right.
  // It follows a turn of the phone, a drag and the drag's glide, and the picture eases after it.
  const LOOK_RANGE = 70;   // degrees of turn from one end of the room to the other
  let aspect = clubhouse ? 1.5 : 2200 / 1534, viewW = 1, viewH = 1, panW = 1, panH = 1;
  let look = .5, lookY = .5, shown = .5, shownY = .5, velocity = 0, explored = 0;
  let drag = null, dragged = false, loop = 0, lastTime = 0;
  const mainGift = shownGifts.find(gift => gift.classList.contains('is-main')) ?? shownGifts[0];
  const centerOn = gift => gift ? clamp((placement[gift.dataset.gift][0] / 100 * panW - viewW / 2) / Math.max(1, panW - viewW)) : .5;
  const entryLook = () => clubhouse ? centerOn(gifts.find(gift => gift.dataset.gift === 'messages')) : centerOn(mainGift);

  // The room's size comes from its observer, which reads it once the page is laid out anyway: read as the room
  // opens, it had the browser work out the whole chapter change on the spot, and again for the frame.
  function layout() {
    panH = Math.max(viewH * 1.08, viewW * 1.4 / aspect);
    panW = panH * aspect;
    pan.style.width = `${panW}px`;
    pan.style.height = `${panH}px`;
    paint();
  }
  let sized = false;
  new ResizeObserver(([entry]) => {
    viewW = entry.contentRect.width || 1;
    viewH = entry.contentRect.height || 1;
    layout();
    // A link straight to the room opens it before it has a size: it starts on its main gift once it has one
    if (!sized && locker.classList.contains('active')) {
      look = shown = entryLook();
      paint();
    }
    sized = true;
  }).observe(view);

  function paint() {
    const x = -shown * (panW - viewW), y = -shownY * (panH - viewH);
    let camera = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    if (projectRoomY && motion.matches) {
      const turn = 2 * shown - 1;
      pan.style.transformOrigin = `${viewW / 2 - x}px ${viewH / 2 - y}px`;
      camera += ` perspective(${2.5 * viewW}px) rotateY(${turn * 3}deg) scale(${1 + .018 * Math.abs(turn)})`;
    }
    pan.style.transform = camera;
    setLightView?.(x, y, viewW, viewH, panW);
    let left = false, right = false;
    for (const gift of shownGifts) {
      const at = placement[gift.dataset.gift][0] / 100 * panW + x;
      if (at < viewW * .06) left = true;
      if (at > viewW * .94) right = true;
    }
    edges.left.classList.toggle('is-on', left);
    edges.right.classList.toggle('is-on', right);
  }

  const panClock = window.storyTheme.createChapterClock(locker);
  motion.addEventListener('change', () => {
    velocity = 0;
    paint();
  });
  function wake() {
    if (!loop && locker.classList.contains('active')) loop = panClock.frame(step);
  }
  function step(now) {
    loop = 0;
    const dt = Math.min(64, lastTime ? now - lastTime : 16);
    lastTime = now;
    if (!drag && velocity) {
      look += velocity * dt;
      velocity *= Math.exp(-dt / 260);
      if (look <= 0 || look >= 1 || Math.abs(velocity) < 2e-6) velocity = 0;
      look = clamp(look);
    }
    const ease = drag ? 1 : 1 - Math.exp(-dt / (motion.matches ? 90 : 40));
    shown += (look - shown) * ease;
    shownY += (lookY - shownY) * (1 - Math.exp(-dt / 140));
    paint();
    const settled = Math.abs(look - shown) < 1e-4 && Math.abs(lookY - shownY) < 1e-4 && !velocity;
    if (!settled || drag) loop = panClock.frame(step);
    else lastTime = 0;
  }
  function noteExplored(amount) {
    explored += amount;
    if (explored > .18) locker.classList.add('is-explored');
  }

  // A sideways drag anywhere in the room looks around. The story keeps the press (app.js), so the moves come
  // through the frame; an up or down swipe still changes the chapter.
  view.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !locker.classList.contains('active') || !sheet.hidden) return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, look, axis:null, lastX:event.clientX, lastT:event.timeStamp, v:0 };
    dragged = false;
    velocity = 0;
  });
  frame.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy)) drag.axis = 'x';
      else if (Math.abs(dy) >= 12) drag.axis = 'y';
    }
    if (drag.axis !== 'x') return;
    dragged = true;
    const travel = Math.max(1, panW - viewW);
    const before = look;
    look = clamp(drag.look - dx / travel);
    noteExplored(Math.abs(look - before));
    const dt = event.timeStamp - drag.lastT;
    if (dt > 0) drag.v = drag.v * .4 + (-(event.clientX - drag.lastX) / travel / dt) * .6;
    drag.lastX = event.clientX;
    drag.lastT = event.timeStamp;
    wake();
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    if (drag.axis === 'x' && event.type === 'pointerup' && event.timeStamp - drag.lastT < 80 && motion.matches) velocity = drag.v;
    drag = null;
    wake();
  }
  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);

  // Ask from the button's tap so iOS keeps the user gesture through the native permission prompt.
  const orientation = window.DeviceOrientationEvent;
  const asks = typeof orientation?.requestPermission === 'function';
  const coarse = matchMedia('(pointer: coarse)');
  let motionState = asks ? 'unasked' : 'listening', sensed = false, lastHeading = null;
  if (orientation && !asks) addEventListener('deviceorientation', turn);
  function setMotionIntro(show) {
    if (frame.classList.contains('is-locker-intro') === show) return;
    motionIntro.inert = !show;
    view.inert = show;
    frame.classList.toggle('is-locker-intro', show);
    placeCard();
  }
  function syncMotionIntro() {
    setMotionIntro(locker.classList.contains('active') && coarse.matches &&
      (motionState === 'unasked' || motionState === 'asking'));
  }
  motionButton.addEventListener('click', async () => {
    if (motionState !== 'unasked') return;
    motionState = 'asking';
    try {
      const answer = await orientation.requestPermission();
      motionState = answer === 'granted' ? 'listening' : 'declined';
      if (motionState === 'listening') addEventListener('deviceorientation', turn);
    } catch {
      motionState = 'declined';
    }
    const returnFocus = document.activeElement === motionButton && locker.classList.contains('active');
    updateHint();
    syncMotionIntro();
    if (returnFocus) hint.focus({ preventScroll:true });
  });
  // The compass direction the back of the phone faces (W3C Device Orientation, example 9), so a turn reads
  // the same however far the phone leans. Held flat it has no direction.
  function heading({ alpha, beta, gamma }) {
    const rad = Math.PI / 180;
    const cX = Math.cos(beta * rad), sX = Math.sin(beta * rad);
    const cY = Math.cos(gamma * rad), sY = Math.sin(gamma * rad);
    const cZ = Math.cos(alpha * rad), sZ = Math.sin(alpha * rad);
    const vx = -cZ * sY - sZ * sX * cY;
    const vy = -sZ * sY + cZ * sX * cY;
    if (Math.hypot(vx, vy) < .35) return null;
    return Math.atan2(vx, vy) / rad;
  }
  function turn(event) {
    if (event.alpha == null || event.beta == null || event.gamma == null) return;
    if (!sensed) {
      sensed = true;
      updateHint();
    }
    if (!locker.classList.contains('active') || !sheet.hidden) {
      lastHeading = null;
      return;
    }
    const now = heading(event);
    if (now == null) {
      lastHeading = null;
      return;
    }
    if (lastHeading != null && !drag) {
      const delta = ((now - lastHeading + 540) % 360) - 180;
      const before = look;
      look = clamp(look + delta / LOOK_RANGE);
      if (look !== before) velocity = 0;
      noteExplored(Math.abs(look - before));
    }
    lastHeading = now;
    // Tipping the top back looks up the walls; tipping it forward looks at the floor.
    lookY = clamp(.5 - (event.beta - 78) / 44);
    wake();
  }
  function updateHint() {
    hintText.textContent = sensed ? 'Move your phone or swipe to look around' :
      coarse.matches ? 'Swipe to look around' : 'Drag to look around';
    hint.classList.toggle('is-motion', sensed);
  }
  updateHint();
  coarse.addEventListener('change', () => { updateHint(); syncMotionIntro(); });
  hint.addEventListener('click', () => {
    // Without the sensor, the hint shows the way by gliding toward the nearest gift off screen.
    if (!sensed && motion.matches) {
      const next = shownGifts.map(centerOn).find(at => Math.abs(at - look) > .12);
      if (next != null) {
        velocity = 0;
        look = next;
        wake();
      }
    }
  });

  // ---------- The gifts ----------
  const bodies = Object.fromEntries([...sheet.querySelectorAll('[data-body]')].map(body => [body.dataset.body, body]));
  let returnFocus = null;
  for (const gift of gifts) gift.addEventListener('click', event => {
    if (dragged && event.detail) return;   // the end of a look around, not a tap
    openGift(gift.dataset.gift, gift, !event.detail);
  });
  function openGift(name, from, byKeyboard) {
    returnFocus = from;
    sheetTitle.textContent = titles[name];
    for (const [key, body] of Object.entries(bodies)) body.hidden = key !== name;
    sheet.hidden = false;
    sheet.dataset.gift = name;
    void sheet.offsetWidth;
    sheet.classList.add('is-open');
    frame.classList.add('is-locker-sheet');
    placeCard();
    if (!opened.has(name)) {
      opened.add(name);
      from.classList.add('is-opened');
      updateCount();
    }
    locker.classList.add('is-explored');
    if (name === 'messages') showMessage(0, false);
    // From the keyboard, focus moves into the gift. A tap leaves it where it is, so no focus ring appears.
    if (byKeyboard) closeButton.focus({ preventScroll:true });
  }
  function closeSheet(immediately = false) {
    if (sheet.hidden) return;
    stopFootage();
    stopMessageVideo();
    frame.classList.remove('is-locker-sheet');
    placeCard();
    sheet.classList.remove('is-open');
    const hide = () => { if (!sheet.classList.contains('is-open')) sheet.hidden = true; };
    if (immediately || !motion.matches) hide();
    else setTimeout(hide, 280);
    if (sheet.contains(document.activeElement)) returnFocus?.focus({ preventScroll:true });
    lastHeading = null;   // pick the turn up again from wherever the phone now faces
  }
  closeButton.addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', event => { if (event.target === sheet) closeSheet(); });
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeSheet();
    }
  });

  // Messages: a stack of cards, the top one read first.
  const stack = bodies.messages.querySelector('.locker-messages');
  const nextMessage = bodies.messages.querySelector('.locker-messages-next');
  const messageCount = bodies.messages.querySelector('.locker-messages-count');
  const cards = messages.map((message, index) => {
    const card = document.createElement('article');
    card.className = 'locker-message';
    card.setAttribute('aria-label', `Message ${index + 1} of ${messages.length}, from ${message.name}`);
    const media = document.createElement('div');
    media.className = 'locker-message-media';
    if (message.video) {
      const video = document.createElement('video');
      video.src = asset(message.video);
      video.poster = asset(message.poster || message.photo);
      video.playsInline = true;
      video.preload = 'none';
      video.dataset.entryClip = '';
      // Only the viewer plays it: under the stack's other cards, or before the messages are opened, it is out of
      // sight. The story leaves it alone (app.js); it is heard and paused with the story below.
      video.toggleAttribute('data-own-playback', true);
      // Its controls come as the messages are opened (showMessage). Given them here, Chrome's own controls put up
      // their loading spinner, unseen, as the clip set out to load and again as the opening tap readied it (sound.js),
      // and the spinner listens for the turns of animations: from then on the browser stopped on the page's main
      // thread at every turn of every endless animation in the recap.
      media.append(video);
      card.classList.add('has-video');
    } else if (message.photo) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.dataset.src = asset(message.photo);
      if (message.focus) image.style.objectPosition = `${message.focus[0] * 100}% ${message.focus[1] * 100}%`;
      media.append(image);
    }
    card.append(media);
    if (club.sample) {
      const sample = document.createElement('span');
      sample.className = 'locker-message-sample';
      sample.textContent = message.video ? 'Sample video' : 'Sample message';
      card.append(sample);
    }
    if (message.quote && !message.video) {
      const quote = document.createElement('blockquote');
      quote.textContent = `“${message.quote}”`;
      card.append(quote);
    }
    const from = document.createElement('footer');
    const name = document.createElement('strong');
    name.textContent = message.name;
    const role = document.createElement('span');
    role.textContent = message.role;
    from.append(name, role);
    card.append(from);
    stack.append(card);
    return card;
  });
  let topCard = 0;
  function showMessage(index, animate = true) {
    stopMessageVideo();
    for (const video of stack.querySelectorAll('video')) video.controls = true;
    const total = cards.length;
    const leaving = cards[topCard];
    topCard = (index + total) % total;
    cards.forEach((card, i) => {
      const depth = (i - topCard + total) % total;
      card.style.setProperty('--depth', depth);
      card.style.zIndex = total - depth;
      card.inert = depth !== 0;
      card.setAttribute('aria-hidden', String(depth !== 0));
      card.classList.toggle('is-back', depth > 2);
      if (depth <= 1) card.querySelector('img[data-src]')?.setAttribute('src', card.querySelector('img').dataset.src);
    });
    if (animate && leaving && motion.matches && total > 1) {
      leaving.classList.remove('is-tossed');
      void leaving.offsetWidth;
      leaving.classList.add('is-tossed');
    }
    messageCount.textContent = `${topCard + 1} of ${total}`;
    nextMessage.hidden = total < 2;
  }
  for (const card of cards) card.addEventListener('animationend', () => card.classList.remove('is-tossed'));
  nextMessage.addEventListener('click', () => showMessage(topCard + 1));
  // A sideways flick on the top card moves it to the back.
  let flick = null;
  stack.addEventListener('pointerdown', event => {
    if (event.isPrimary && !event.target.closest('video')) flick = { id:event.pointerId, x:event.clientX, y:event.clientY };
  });
  frame.addEventListener('pointermove', event => {
    if (flick?.id !== event.pointerId) return;
    const dx = event.clientX - flick.x;
    if (Math.abs(dx) <= Math.abs(event.clientY - flick.y)) return;
    const card = cards[topCard];
    card.classList.add('is-dragging');
    card.style.setProperty('--drag', `${dx}px`);
    card.style.setProperty('--drag-turn', `${dx / 22}deg`);
  });
  function endFlick(event) {
    if (flick?.id !== event.pointerId) return;
    const dx = event.clientX - flick.x, dy = event.clientY - flick.y;
    const card = cards[topCard];
    card.classList.remove('is-dragging');
    card.style.removeProperty('--drag-turn');
    flick = null;
    if (!(event.type === 'pointerup' && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy))) {
      card.style.removeProperty('--drag');
      return;
    }
    card.style.setProperty('--toss', Math.sign(dx));
    showMessage(topCard + 1);
    // The tossed card leaves from where the finger let it go.
    card.addEventListener('animationend', () => {
      card.style.removeProperty('--drag');
      card.style.removeProperty('--toss');
    }, { once:true });
    if (!card.classList.contains('is-tossed')) card.style.removeProperty('--drag');
  }
  frame.addEventListener('pointerup', endFlick);
  frame.addEventListener('pointercancel', endFlick);
  // A message playing fades the story's music out, and lets its own sound through the story's (sound.js takes in
  // every video's at the opening tap, silent until it is the one showing). Only the viewer's play counts: that tap
  // also starts and stops each video, to free its sound on iPhone, and the opening film would go quiet for it.
  const heldVideos = new Set();   // paused with the story, to play again as it goes on (below)
  for (const video of stack.querySelectorAll('video')) {
    video.addEventListener('play', () => {
      if (!locker.classList.contains('active') || video.paused) return;
      heldVideos.delete(video);   // played by the viewer while the story waits, it is theirs to stop again
      window.sound?.highlight(locker, true);
      window.sound?.showing(video);
    });
    video.addEventListener('pause', () => {
      // Held by the story's pause, it is still the message up and the music stays out. Brought back here, the music
      // rose for a moment as the story went on, until the message played again.
      if (!heldVideos.has(video)) messageStopped();
    });
  }
  function messageStopped() {
    window.sound?.highlight(locker, false);
    // The room's music comes back to its own level; gone from the room, the next chapter has set its own
    if (locker.classList.contains('active')) window.sound?.showing(null);
  }
  function stopMessageVideo() {
    for (const video of stack.querySelectorAll('video')) {
      if (!video.paused) video.pause();
      // Held by the story's pause, it counted as playing: the viewer turning to another card, closing the messages
      // or leaving lets it go, so the story going on doesn't play it under the stack
      else if (heldVideos.delete(video)) messageStopped();
    }
  }
  // The story pausing (its pause button, the share sheet, closing) pauses a message or game film that is playing,
  // and going on plays it again if it is still up, as the story does with its own films (app.js setPaused)
  new MutationObserver(() => {
    if (locker.hasAttribute('data-paused')) {
      for (const video of locker.querySelectorAll('video[data-own-playback]')) {
        if (video.paused) continue;
        video.pause();
        heldVideos.add(video);
      }
      return;
    }
    const held = [...heldVideos];
    heldVideos.clear();
    for (const video of held) {
      const up = video.isConnected && locker.classList.contains('active') && sheet.classList.contains('is-open') &&
        !video.closest('[hidden]');
      // A phone that won't play it again leaves it paused under its controls, with the room's music back
      if (up) video.play().catch(error => { if (error.name !== 'AbortError' && stack.contains(video)) messageStopped(); });
      else if (stack.contains(video)) messageStopped();
    }
  }).observe(locker, { attributeFilter:['data-paused'] });

  // Member events, as a calendar file holding all of them.
  const list = bodies.events.querySelector('.locker-events');
  const dayFormat = new Intl.DateTimeFormat('en-US', { weekday:'short' });
  const monthFormat = new Intl.DateTimeFormat('en-US', { month:'short' });
  const timeFormat = new Intl.DateTimeFormat('en-US', { hour:'numeric', minute:'2-digit' });
  function parseLocal(value) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value ?? '');
    if (!parts) return null;
    const [, y, m, d, h, min] = parts.map(Number);
    return new Date(y, m - 1, d, h || 0, min || 0);
  }
  for (const event of events) {
    const start = parseLocal(event.start);
    const timed = /T/.test(event.start);
    const item = document.createElement('li');
    const date = document.createElement('time');
    date.className = 'locker-event-date';
    date.dateTime = event.start;
    const month = document.createElement('span');
    month.textContent = monthFormat.format(start);
    const day = document.createElement('b');
    day.textContent = start.getDate();
    date.append(month, day);
    const about = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = event.title;
    const when = document.createElement('span');
    when.textContent = [dayFormat.format(start), timed && timeFormat.format(start), event.location].filter(Boolean).join(' · ');
    about.append(title, when);
    item.append(date, about);
    list.append(item);
  }
  if (club.sample && events.length) {
    const sample = document.createElement('p');
    sample.className = 'locker-sheet-note';
    sample.textContent = 'Sample schedule';
    list.after(sample);
  }
  const calendarButton = bodies.events.querySelector('.locker-calendar');
  calendarButton.addEventListener('click', () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const text = value => String(value ?? '').replace(/[\\;,]/g, mark => `\\${mark}`).replace(/\r?\n/g, '\\n');
    // Floating local times: each event keeps the clock time printed on the schedule.
    const when = value => value.length > 10 ? `${value.replace(/[-:]/g, '')}00` : value.replace(/-/g, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Season Wrapped//Member events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${text(`${shortName} member events`)}`];
    events.forEach((event, index) => {
      const allDay = event.start.length <= 10;
      lines.push('BEGIN:VEVENT', `UID:${season.slug}-${season.season}-member-${index}@season-wrapped`, `DTSTAMP:${stamp}`,
        allDay ? `DTSTART;VALUE=DATE:${when(event.start)}` : `DTSTART:${when(event.start)}`);
      if (event.end) lines.push(allDay ? `DTEND;VALUE=DATE:${when(event.end)}` : `DTEND:${when(event.end)}`);
      lines.push(`SUMMARY:${text(event.title)}`);
      if (event.location) lines.push(`LOCATION:${text(event.location)}`);
      lines.push(`DESCRIPTION:${text(event.detail || `For ${club.name} members.`)}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const file = URL.createObjectURL(new Blob([lines.join('\r\n')], { type:'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = file;
    link.download = `${season.slug}-member-events.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(file), 60000);
  });

  // Game film: the poster until it's played.
  const film = bodies.footage.querySelector('.locker-film');
  const filmPlay = film.querySelector('.locker-film-play');
  const filmPlayer = film.querySelector('.locker-film-player');
  let releaseFilm;
  const pausedClips = new Set();
  function syncLockerMedia() {
    if (!locker.matches('.active')) { pausedClips.clear(); return; }
    if (locker.hasAttribute('data-paused') || document.hidden) {
      for (const video of sheet.querySelectorAll('video')) {
        if (video.paused || video.ended) continue;
        pausedClips.add(video);
        video.pause();
      }
    } else {
      for (const video of pausedClips) {
        if (video.isConnected && !video.closest('[hidden],[inert]')) video.play().catch(() => {});
      }
      pausedClips.clear();
    }
  }
  new MutationObserver(syncLockerMedia).observe(locker, {attributeFilter:['class','data-paused']});
  document.addEventListener('visibilitychange', syncLockerMedia);
  if (footage) {
    bodies.footage.querySelector('.locker-film-title').textContent = footage.title ?? '';
    if (footage.poster) film.style.setProperty('--film-poster', `url("${asset(footage.poster)}")`);
    filmPlay.setAttribute('aria-label', `Play ${footage.title || 'game film'}`);
    filmPlay.addEventListener('click', () => {
      let player;
      const youtube = youtubeId(footage.url);
      if (footage.video) {
        player = document.createElement('video');
        player.src = asset(footage.video);
        player.playsInline = true;
        player.controls = true;
        player.dataset.entryClip = '';
        player.autoplay = true;
        // The viewer's, like the messages: taken for the locker's film (app.js), its end moved the locker on
        player.toggleAttribute('data-own-playback', true);
        // Its sound isn't the story's, so sound off reaches it only through this (app.js mutes it when toggled)
        player.muted = frame.classList.contains('muted');
        // Played by the viewer while the story waits, it is theirs to stop again, as a message is
        player.addEventListener('play', () => heldVideos.delete(player));
      } else if (youtube) {
        player = document.createElement('iframe');
        player.title = footage.title || 'Game film';
        player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        player.allowFullscreen = true;
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        const src = new URL(`https://www.youtube-nocookie.com/embed/${youtube}`);
        src.search = new URLSearchParams({ autoplay:'1', playsinline:'1', enablejsapi:'1', origin:location.origin });
        player.src = src.href;
      } else {
        open(footage.url, '_blank', 'noopener');
        return;
      }
      filmPlayer.replaceChildren(player);
      if (player.localName === 'iframe') releaseFilm = window.storyTheme.bindChapterYouTube(player, locker);
      filmPlayer.hidden = false;
      filmPlay.hidden = true;
      window.sound?.highlight(locker, true);
    });
  }
  function youtubeId(url) {
    try {
      const link = new URL(url);
      if (link.protocol !== 'https:') return '';
      const id = link.hostname === 'youtu.be' ? link.pathname.slice(1) :
        ['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(link.hostname) ?
          link.searchParams.get('v') ?? link.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1] : '';
      return /^[\w-]{11}$/.test(id ?? '') ? id : '';
    } catch {
      return '';
    }
  }
  function stopFootage() {
    if (filmPlayer.hidden) return;
    releaseFilm?.();
    releaseFilm = null;
    filmPlayer.replaceChildren();
    filmPlayer.hidden = true;
    filmPlay.hidden = false;
    if (locker.classList.contains('active')) window.sound?.highlight(locker, false);
  }

  // ---------- Entering and leaving ----------
  // A completed thank-you stays on the card for the rest of this recap, from either direction.
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail === note || detail === locker) {
      prepareMemberCard();
      prepareRoom();
    }
    queueMicrotask(placeCard);   // after the note below has started over
    if (detail === note) {
      note.classList.toggle('is-returning', noteComplete);
      if (noteComplete) {
        stopScrawls();   // its last line is simply there, written
        for (const item of beats) item.element.classList.remove('is-leaving');   // the line before it has gone
        growCardBack();
        note.dispatchEvent(new CustomEvent('chapterreveal', { bubbles:true, detail:1.3 }));   // the cue on (app.js)
      } else {
        card.classList.remove('is-returning');
        currentBeat?.element.classList.remove('is-showing');
        currentBeat = null;
        resetCard();
        // Its lines play again from the first, wherever they had got to
        stopScrawls();
        window.storyTheme.paintSupporterNote(0);
      }
    }
    if (detail === locker) {
      syncMotionIntro();
      look = shown = entryLook();
      lookY = shownY = .5;
      velocity = 0;
      lastHeading = null;
      lastTime = 0;
      paint();
      wake();
      // No message plays as the room comes up. Started from the cover at this chapter, the opening tap's readying
      // of every video (sound.js) leaves the ones in the chapter that is up playing, out of sight.
      stopMessageVideo();
    }
  });
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail === note) {
      // The last line holds as soon as it starts. Its last letter may still be writing when the fan scrolls.
      // With reduced motion the letters appear together and there is no animation to wait for.
      if (!noteComplete && currentBeat === finalBeat) {
        noteComplete = !finalLetter || finalLetter.getAnimations().every(animation => animation.playState === 'finished');
      }
      cardReturn?.cancel();
    }
    if (detail !== locker) return;
    setMotionIntro(false);
    filmPlayer.querySelector('video')?.pause();
    window.storyTheme.pauseYouTube(filmPlayer.querySelector('iframe'));
    if (!filmPlayer.hidden) window.sound?.highlight(locker, false);
    stopMessageVideo();
    heldVideos.clear();   // left while paused, the game film stays stopped when the story goes on
    frame.classList.remove('is-locker-sheet');
    drag = flick = null;
  });
  frame.addEventListener('slidehidden', ({detail}) => {
    if (detail !== locker && detail !== note) return;
    if (detail === locker) closeSheet(true);
    if (locker.classList.contains('active') || note.classList.contains('active')) return;
    if (roomPreparation) {
      roomVisit++;
      setLightView?.dispose();
      setLightView = null;
      if (roomLayers.length) roomLayers[0].before(photo);
      for (const canvas of roomLayers) {
        canvas.width = canvas.height = 0;
        canvas.remove();
      }
      roomLayers = [];
      projectRoomY = null;
      pan.style.removeProperty('transform-origin');
      pan.classList.remove('is-clubhouse');
      locker.classList.remove('is-photo-ready');
      photo.removeAttribute('src');
      roomPreparation = null;
    }
    cardVisit++;
    cardRequested = false;
    for (const canvas of memberCanvases) canvas.width = canvas.height = 0;
  });

  // The photo's credit joins the stadium's in the media credits.
  const credit = room.credit;
  const stadiumCredit = document.querySelector('#media-credits .photo-credit');
  if (credit?.author && stadiumCredit) {
    const line = stadiumCredit.cloneNode(true);
    line.querySelector('h3').textContent = `${roomName[0].toUpperCase()}${roomName.slice(1)} photo`;
    const author = line.querySelector('[data-credit="author"]');
    const license = line.querySelector('[data-credit="license"]');
    author.textContent = credit.author;
    if (credit.source) author.href = credit.source;
    license.textContent = credit.license || '';
    if (credit.licenseUrl) license.href = credit.licenseUrl;
    line.querySelector('[data-credit-license]').hidden = !credit.license;
    line.hidden = false;
    stadiumCredit.after(line);
  }

  function buildMessages() {
    const athletes = new Map((season.athletes ?? []).map(athlete => [athlete.id, athlete]));
    return (club.messages ?? []).map(item => {
      if (club.sample && item.from === 'demo') {
        return { name:season.shortTeam || season.team, role:'Example team message', ...item };
      }
      if (item.from === 'coach') {
        return { name:season.coachMessage?.name, role:'Head coach', photo:season.coachMessage?.headshot, ...item };
      }
      const athlete = athletes.get(item.athlete);
      return athlete && { name:athlete.name, role:`#${athlete.number} · ${athlete.position}`, photo:athlete.portrait, ...item };
    }).filter(message => message?.name && (message.quote || message.video));
  }
})();
