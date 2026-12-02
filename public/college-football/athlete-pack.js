(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const slide = document.querySelector('.s-pack');
  const pool = [...(season.athletes ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  if (!pool.length) { slide.remove(); return; }

  const seed = `${season.slug}|${season.season}|${fan.id ?? fan.name ?? 'guest'}`;
  let hash = 2166136261;
  for (const character of seed) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  const athlete = pool.find(player => player.id === fan.cardId) ?? pool[(hash >>> 0) % pool.length];
  const frame = slide.closest('.frame');
  const wrapper = slide.querySelector('.pack-wrapper');
  const stage = slide.querySelector('.pack-stage');
  const flight = slide.querySelector('.pack-card-flight');
  const canvas = slide.querySelector('.pack-card-front');
  const back = slide.querySelector('.pack-card-back');
  const turn = slide.querySelector('.pack-card-turn');
  const heading = slide.querySelector('.pack-heading');
  const instruction = slide.querySelector('.pack-instruction');
  const actions = slide.querySelector('.pack-actions');
  const save = slide.querySelector('.pack-save');
  const share = slide.querySelector('.pack-share');
  const announcement = slide.querySelector('.pack-announcement');
  const film = slide.querySelector('.pack-film-video');
  const filmPrint = slide.querySelector('.pack-film-print');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  const scriptUrl = document.currentScript.src;
  const { red, deep, paper } = season.colors;
  const stats = athlete.stats.slice(0, 3);
  const summary = `${athlete.name}, number ${athlete.number}, ${athlete.position}. ${stats.map(([value, label]) => `${value} ${label}`).join(', ')}.`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', summary);

  function loadImage(source) {
    if (!source) return Promise.resolve(null);
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      const url = new URL(source, scriptUrl);
      if (url.origin !== location.origin) image.crossOrigin = 'anonymous';
      image.src = url.href;
    });
  }

  function renderCard(action, portrait, logo) {
    const width = canvas.width, height = canvas.height;
    function rounded(x, y, w, h, radius) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
    }
    function cover(image, x, y, w, h, focus = [.5, .43], zoom = 1) {
      const scale = Math.max(w/image.naturalWidth, h/image.naturalHeight) * zoom;
      const sw = w/scale, sh = h/scale;
      const sx = Math.max(0, Math.min(image.naturalWidth - sw, image.naturalWidth*focus[0] - sw/2));
      const sy = Math.max(0, Math.min(image.naturalHeight - sh, image.naturalHeight*focus[1] - sh/2));
      ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    }
    function type(text, x, y, size, color, maxWidth, display = false) {
      ctx.font = display ? `italic 900 ${size}px Barlow, sans-serif` : `800 ${size}px Barlow, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(String(text), x, y, maxWidth);
    }

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    rounded(0, 0, width, height, 31);
    ctx.clip();
    const metal = ctx.createLinearGradient(0, 0, width, height);
    for (const [offset, stop] of [[0,'#fcf1d6'], [.17,'#787789'], [.34,'#e8d8de'], [.54,red], [.71,'#3e3247'], [.88,'#d9dbe3'],[1,'#fcebd4']]) {
      metal.addColorStop(offset, stop);
    }
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, width, height);
    const base = ctx.createLinearGradient(0, 60, 810, 1130);
    base.addColorStop(0, '#101521');
    base.addColorStop(.57, deep);
    base.addColorStop(1, '#100b16');
    rounded(19, 19, width-38, height-38, 18);
    ctx.fillStyle = base;
    ctx.fill();
    ctx.save();
    rounded(36, 112, 792, 708, 10);
    ctx.clip();
    if (action || portrait) cover(action ?? portrait, 36, 112, 792, 708,
      action ? athlete.focus : [.5,.38], action ? athlete.cardZoom ?? 1.25 : 1);
    const shade = ctx.createLinearGradient(0, 114, 0, 820);
    shade.addColorStop(0, '#120c15ae');
    shade.addColorStop(.19, '#0a07181c');
    shade.addColorStop(.62, '#0a071800');
    shade.addColorStop(1, '#100b18f5');
    ctx.fillStyle = shade;
    ctx.fillRect(36, 112, 792, 708);
    ctx.restore();

    ctx.strokeStyle = '#fff4e359';
    ctx.lineWidth = 1.5;
    rounded(29, 29, width-58, height-58, 13);
    ctx.stroke();
    rounded(48, 126, 216, 113, 12);
    ctx.fillStyle = '#0b0d17e9';
    ctx.fill();
    ctx.fillStyle = red;
    ctx.fillRect(49, 138, 6, 90);
    type('#', 65, 202, 48, '#f3c7ba', 38, true);
    type(athlete.number, 101, 218, 104, paper, 147, true);
    type(`${season.season}   /   ${season.team.toUpperCase()}`, 55, 80, 32, paper, 610);
    if (logo) {
      const logoWidth = 99, logoHeight = logoWidth*logo.naturalHeight/logo.naturalWidth;
      ctx.drawImage(logo, 699, 64-logoHeight/2, logoWidth, logoHeight);
    } else {
      ctx.textAlign = 'right';
      type(season.shortTeam, 803, 80, 31, paper, 100, true);
      ctx.textAlign = 'left';
    }

    const split = athlete.name.lastIndexOf(' ');
    const hasInset = action && portrait;
    type(athlete.position.toUpperCase(), 57, 729, 44, '#ffe1cf', hasInset ? 482 : 740);
    type((split < 0 ? '' : athlete.name.slice(0,split)).toUpperCase(), 54, 808, 82, paper, hasInset ? 486 : 740, true);
    type(athlete.name.slice(split+1).toUpperCase(), 49, 920, 140, paper, 752, true);
    if (hasInset) {
      const x = 689, y = 672, radius = 129;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI*2);
      ctx.fillStyle = '#171520';
      ctx.fill();
      ctx.clip();
      cover(portrait, x-radius, y-radius, radius*2, radius*2, [.5,.35]);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI*2);
      ctx.strokeStyle = '#eddfc3';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    ctx.fillStyle = red;
    ctx.fillRect(53, 934, 758, 4);
    const statWidth = 758 / Math.max(stats.length,1);
    stats.forEach(([value, label], i) => {
      const x = 53 + i*statWidth;
      ctx.fillStyle = '#07080e55';
      ctx.fillRect(x+2, 952, statWidth-4, 140);
      ctx.textAlign = 'center';
      type(value, x + statWidth/2, 1019, 70, paper, statWidth - 19, true);
      const words = label.toUpperCase().split(' ');
      const lines = [''];
      ctx.font = '800 30px Barlow, sans-serif';
      for (const word of words) {
        const candidate = `${lines.at(-1)} ${word}`.trim();
        if (lines.length === 1 && lines[0] && ctx.measureText(candidate).width > statWidth-22) lines.push(word);
        else lines[lines.length - 1] = candidate;
      }
      lines.forEach((line, j) => type(line, x + statWidth/2, 1054 + j*28, 30, '#fff3e8', statWidth - 16));
    });
    ctx.textAlign = 'right';
    type(season.mascot.toUpperCase(), 810, 1129, 22, '#efdfd9', 385);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  let cardFile = null;
  Promise.all([
    loadImage(athlete.action),
    loadImage(athlete.portrait),
    loadImage(season.artwork?.openingEmblem || season.artwork?.emblem),
    document.fonts.load('italic 900 90px Barlow').catch(() => []),
    document.fonts.load('800 30px Barlow').catch(() => []),
  ]).then(([action, portrait, logo]) => {
    renderCard(action, portrait, logo);
    canvas.toBlob(blob => {
      if (!blob) { announcement.textContent = 'The card image is unavailable.'; return; }
      cardFile = new File([blob], `${season.slug}-${athlete.id}-${season.season}.png`, { type:'image/png' });
      save.disabled = share.disabled = false;
    }, 'image/png');
  });

  let phase = 'sealed', focusReveal = false, filmRaf = 0, filmGuard = 0;
  let lastFilmFrame = -1;

  // Reference coordinates use a 140 × 210 proxy of the edited 24 fps clip.
  // Each row tracks the card bounds and the foil edge from right to left.
  const cardTrack = [
    [9, 27, 37, 119, 190, 54, 96, 78, 64, 115, 49, 145, 38, 136, 38, 56],
    [12, 26, 37, 116, 189, 49, 106, 66, 72, 116, 45, 144, 41, 145, 41, 56],
    [19, 26, 35, 115, 188, 46, 111, 55, 75, 111, 45, 140, 41, 141, 40, 55],
    [23, 22, 31, 115, 184, 45, 112, 57, 73, 111, 45, 141, 39, 139, 39, 53],
    [28, 22, 28, 115, 183, 57, 110, 63, 78, 106, 45, 145, 38, 139, 33, 85],
    [30, 21, 29, 116, 185, 71, 112, 81, 78, 112, 45, 156, 37, 159, 23, 127],
    [33, 20, 29, 117, 184, 123, 114, 118, 79, 141, 46, 163, 35, 165, 22, 149],
    [35, 20, 29, 117, 184, 126, 115, 117, 80, 141, 46, 166, 35, 167, 22, 150],
    [36, 20, 37, 118, 193, 161, 115, 150, 81, 169, 49, 187, 34, 192, 22, 185],
    [37, 20, 35, 118, 191, 176, 115, 170, 96, 181, 69, 193, 43, 194, 21, 193],
    [39, 20, 26, 118, 183, 185, 118, 185, 96, 185, 69, 185, 43, 185, 19, 185],
    [45, 20, 25, 118, 181, 183, 118, 183, 96, 183, 69, 183, 43, 183, 19, 183],
  ];
  const percent = (value, length) => `${value / length * 100}%`;
  function paintFilm(index) {
    if (index === lastFilmFrame) return;
    if (lastFilmFrame < 6 && index >= 6) window.sound?.packFoil(wrapper, false);
    if (lastFilmFrame < 36 && index >= 36) window.sound?.packFoil(wrapper, true);
    lastFilmFrame = index;
    // The upper print leaves with the first flap. The lower print rides the
    // front panel until it folds under and passes behind the card.
    const peel = limit((index - 4) / 6, 1);
    const buckle = limit((index - 25) / 11, 1);
    filmPrint.style.setProperty('--print-peel', Math.max(0, peel));
    filmPrint.style.setProperty('--print-bend', Math.max(0, buckle));
    if (index < cardTrack[0][0]) return;
    const head = cardTrack.findIndex(row => row[0] >= index);
    const next = cardTrack[head < 0 ? cardTrack.length - 1 : head];
    const prev = cardTrack[Math.max(0, (head < 0 ? cardTrack.length : head) - 1)];
    const fraction = next === prev ? 0 : Math.min(1, (index - prev[0]) / (next[0] - prev[0]));
    const [, l, t, r, b, edge, ...points] = next.map((value, k) => prev[k] + (value - prev[k]) * fraction);
    const width = r - l, height = b - t;
    const path = [[l, t], [r, t], [r, edge]];
    for (let i = 0; i < points.length; i += 2) path.push([points[i], points[i + 1]]);
    stage.style.setProperty('--film-card-x', (l + r) / 280 - .5);
    stage.style.setProperty('--film-card-y', (t + b) / 420 - .5);
    stage.style.setProperty('--film-card-w', width / 140);
    stage.style.setProperty('--film-card-h', height / 210);
    flight.style.clipPath = `polygon(${path.map(([x, y]) => `${percent(x - l, width)} ${percent(y - t, height)}`).join(',')})`;
    slide.classList.add('has-film-card');
  }

  function tickFilm() {
    paintFilm(Math.min(45, Math.floor(film.currentTime * 24 + .08)));
    filmRaf = requestAnimationFrame(tickFilm);
  }

  function stopFilm() {
    cancelAnimationFrame(filmRaf);
    film.pause();
    clearTimeout(filmGuard);
  }

  function startFilmFlip() {
    if (!slide.classList.contains('is-filming')) return;
    stopFilm();
    paintFilm(45);
    flight.style.clipPath = '';
    slide.classList.add('has-film-plate');
    void flight.offsetWidth;
    slide.classList.replace('is-filming', 'is-film-flipping');
  }

  function filmFailed() {
    stopFilm();
    slide.classList.remove('has-pack-film', 'has-film-card', 'is-filming');
    flight.style.clipPath = '';
  }

  film.addEventListener('error', filmFailed);
  film.addEventListener('ended', startFilmFlip);
  film.addEventListener('playing', () => clearTimeout(filmGuard));
  const syncFilmPlayback = () => {
    if (!slide.classList.contains('is-filming')) return;
    if (document.hidden || frame.classList.contains('paused')) film.pause();
    else if (film.paused && !film.ended) film.play().catch(filmFailed);
  };
  new MutationObserver(syncFilmPlayback).observe(frame, { attributeFilter:['class'] });
  document.addEventListener('visibilitychange', syncFilmPlayback);
  if (!film.error) slide.classList.add('has-pack-film');

  let cardDrag = null, skipTurnClick = false, turnAngle = 180;

  const limit = (amount, maximum) => Math.max(-maximum, Math.min(maximum, amount));
  function tiltCard(x, y) {
    const tiltX = limit(x, 23), tiltY = limit(y, 27);
    flight.style.setProperty('--card-tilt-x', `${tiltX}deg`);
    flight.style.setProperty('--card-tilt-y', `${tiltY}deg`);
    flight.style.setProperty('--card-glint-x', `${50 + tiltY * 1.55}%`);
    flight.style.setProperty('--card-glint-y', `${40 - tiltX * 1.38}%`);
    flight.style.setProperty('--card-glint', `${.22 + Math.min(.35,(Math.abs(tiltX)+Math.abs(tiltY)) * .013)}`);
  }

  function flipCard(direction) {
    flight.classList.add('is-card-turning');
    clearTimeout(glowTimer);
    glowTimer = setTimeout(() => {
      glowTimer = 0;
      if (!cardDrag) flight.classList.remove('is-card-turning');
    }, reduce.matches ? 0 : 640);
    turnAngle += direction * 180;
    flight.style.setProperty('--card-turn', `${turnAngle}deg`);
    const front = Math.abs(turnAngle / 180) % 2 === 1;
    turn.setAttribute('aria-label', front ? 'Turn card to the back' : 'Turn card to the front');
    canvas.setAttribute('aria-hidden', String(!front));
    back.setAttribute('aria-hidden', String(front));
    tiltCard(0,0);
  }

  function finish(focus = focusReveal) {
    if (phase !== 'opening') return;
    phase = 'revealed';
    stopFilm();
    flight.style.clipPath = '';
    slide.classList.remove('is-filming', 'is-film-flipping');
    if (slide.classList.contains('has-pack-film')) slide.classList.add('has-film-plate');
    slide.classList.replace('is-opening', 'is-revealed');
    wrapper.hidden = true;
    instruction.hidden = true;
    actions.hidden = false;
    turn.hidden = false;
    flight.removeAttribute('aria-hidden');
    heading.textContent = 'Legendary Pull!';
    frame.dispatchEvent(new CustomEvent('packrevealed', { detail:slide }));
    announcement.textContent = `You pulled ${summary}`;
    if (focus && slide.classList.contains('active')) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll:true });
    }
  }

  function open(fromKeyboard = false) {
    if (phase !== 'sealed' || !slide.classList.contains('active')) return;
    phase = 'opening';
    focusReveal = fromKeyboard;
    stage.style.setProperty('--tear', 1);
    wrapper.setAttribute('aria-disabled','true');
    if (!reduce.matches && slide.classList.contains('has-pack-film')) {
      const filmLayer = film.parentElement;
      const { translate, rotate } = getComputedStyle(filmLayer);
      slide.classList.add('is-filming');
      filmLayer.animate([{ translate, rotate }, { translate:'none', rotate:'none' }], { duration:150, easing:'ease-out' });
    }
    slide.classList.add('is-opening');
    if (reduce.matches) { finish(); return; }
    if (slide.classList.contains('is-filming')) {
      film.play().catch(filmFailed);
      filmGuard = setTimeout(() => {
        if (slide.classList.contains('is-filming')) filmFailed();
      }, 4500);
      tickFilm();
    }
  }

  wrapper.addEventListener('click', event => open(event.detail === 0));
  flight.addEventListener('animationend', event => { if (event.animationName === 'pack-card-flip') finish(); });
  let glowTimer = 0;
  turn.addEventListener('pointerdown', event => {
    if (phase !== 'revealed' || event.button !== 0 || !event.isPrimary) return;
    skipTurnClick = false;
    cardDrag = { id:event.pointerId, x:event.clientX, y:event.clientY, dx:0 };
    turn.setPointerCapture(event.pointerId);
  });
  turn.addEventListener('pointermove', event => {
    if (cardDrag?.id !== event.pointerId) return;
    cardDrag.dx = event.clientX - cardDrag.x;
    const dy = event.clientY - cardDrag.y;
    if (Math.hypot(cardDrag.dx, dy) > 8) {
      skipTurnClick = true;
      flight.classList.add('is-card-turning');
    }
    if (!reduce.matches) tiltCard(-dy*.25,cardDrag.dx*.35);
  });
  turn.addEventListener('pointerup', event => {
    if (cardDrag?.id !== event.pointerId) return;
    if (Math.abs(cardDrag.dx) > flight.clientWidth*.19) flipCard(cardDrag.dx > 0 ? 1 : -1);
  });
  turn.addEventListener('lostpointercapture', () => {
    cardDrag = null;
    if (!glowTimer) flight.classList.remove('is-card-turning');
    tiltCard(0,0);
  });
  turn.addEventListener('click', event => { if (!skipTurnClick || event.detail === 0) flipCard(1); });

  reduce.addEventListener('change', () => {
    if (reduce.matches) { tiltCard(0,0); finish(); }
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    tiltCard(0,0);
    finish(false);
  });

  function downloadCard() {
    if (!cardFile) return;
    const url = URL.createObjectURL(cardFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = cardFile.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announcement.textContent = 'Card download started.';
  }
  save.addEventListener('click', downloadCard);
  share.addEventListener('click', async () => {
    if (!cardFile) return;
    const payload = { title:`${athlete.name} · ${season.team} Wrapped`, files:[cardFile] };
    if (!navigator.canShare?.(payload)) { downloadCard(); return; }
    try { await navigator.share(payload); }
    catch (error) { if (error.name !== 'AbortError') downloadCard(); }
  });
})();
