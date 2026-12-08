(() => {
  const slide = document.querySelector('.s-photos');
  const season = window.footballSeason;
  const attended = new Set((window.footballFan.attended ?? []).map(String));
  const games = season.homeGames.filter(game => attended.has(String(game.id ?? game.date)) && game.completed !== false);
  const moment = document.querySelector('.s-moment');
  const memory = moment?.querySelector('.event-photos-memory');
  const memoryDialog = moment?.querySelector('.event-photos-memory-dialog');
  if (!season.chapters?.eventPhotos || !games.length) {
    slide.remove();
    memory?.remove();
    memoryDialog?.remove();
    return;
  }

  const base = new URL(document.currentScript.src);
  const frame = slide.closest('.frame');
  const node = selector => slide.querySelector(selector);
  const control = name => node(`[data-photos="${name}"]`);
  const input = node('.event-photos-file');
  const dialog = node('.event-photos-dialog');
  const list = node('.event-photos-list');
  const shot = node('.event-photos-shot');
  const hero = node('.event-photos-image');
  const photoStatus = node('.event-photos-status');
  const importStatus = node('.event-photos-import-status');
  const formatDate = new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', timeZone:'UTC' });
  const dateOf = game => formatDate.format(new Date(game.date));
  const gameId = game => String(game.id ?? game.date);
  const gameById = new Map(games.map(game => [gameId(game), game]));
  const maxPhotos = 16;
  const photos = [];
  let visible = [], current = 0, importing = false;

  const picture = (url, alt = '') => {
    const image = new Image();
    image.alt = alt;
    image.src = url;
    return image;
  };

  const backdrop = node('.event-photos-backdrop');
  const backdropModule = new URL('event-photo-art.js', base);
  backdropModule.search = base.search;
  const schoolEmblem = season.artwork.emblem || season.artwork.openingEmblem;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let backdropLoad, backdropTimer;
  function advanceBackdrop() {
    if (document.hidden || reducedMotion.matches || frame.classList.contains('paused') || dialog.open ||
        document.documentElement.classList.contains('is-loading')) return;
    const current = backdrop.querySelector('.is-current');
    const next = current?.nextElementSibling ?? backdrop.firstElementChild;
    if (!next || next === current) return;
    backdrop.querySelector('.is-previous')?.classList.remove('is-previous');
    current?.classList.remove('is-sliding');
    current?.classList.replace('is-current', 'is-previous');
    next.classList.add('is-current', 'is-sliding');
  }
  const mountBackdrop = () => {
    backdropLoad ??= import(backdropModule)
      .then(({ mountGamedayBackdrops }) => mountGamedayBackdrops(backdrop, season.colors,
        schoolEmblem ? new URL(schoolEmblem, base) : null))
      .catch(() => {});
  };
  frame.addEventListener('slideenter', ({ detail }) => {
    // The photos are painted during the chapter before, once its own entrance has played, so they are ready
    // behind this chapter as it slides in rather than painted as it does.
    if (detail === slide.previousElementSibling && !backdropLoad) setTimeout(mountBackdrop, 1500);
    if (detail !== slide) return;
    mountBackdrop();
    clearInterval(backdropTimer);
    backdropTimer = setInterval(advanceBackdrop, 4500);
  });
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail === slide) clearInterval(backdropTimer);
  });

  function renderPhoto() {
    const photo = visible[current];
    if (!photo) {
      hero.removeAttribute('src');
      return;
    }
    const game = gameById.get(photo.game);
    hero.src = photo.url;
    hero.alt = `Your selected photo from the ${game.opponent} game`;
    node('.event-photo-game-date').textContent = dateOf(game);
    node('.event-photo-opponent').textContent = `vs. ${game.opponent}`;
    node('.event-photos-count').textContent = `${current + 1} / ${visible.length}`;
    control('previous').disabled = current === 0;
    control('next').disabled = current === visible.length - 1;
  }

  function render() {
    const previous = visible[current];
    visible = photos.filter(photo => photo.game).sort((a, b) =>
      gameById.get(a.game).date.localeCompare(gameById.get(b.game).date));
    current = Math.max(0, visible.indexOf(previous));
    const hasPhotos = visible.length > 0;
    shot.hidden = !hasPhotos;
    node('.event-photos-controls').hidden = visible.length < 2;
    node('.event-photos-note').hidden = hasPhotos;
    control('pick').hidden = photos.length > 0;
    control('edit').hidden = !photos.length;
    control('save').hidden = !hasPhotos;
    control('continue').textContent = hasPhotos ? 'Continue recap' : 'Skip for now';
    const unassigned = photos.length - visible.length;
    photoStatus.textContent = unassigned ? `${unassigned} ${unassigned === 1 ? 'photo needs a game' : 'photos need a game'} to appear.` : '';
    renderPhoto();

    const featured = visible.find(photo => photo.game === moment?.dataset.gameId);
    if (!memory) return;
    memory.hidden = !featured;
    for (const [image, size] of [[memory.querySelector('img'), 'thumb'], [memoryDialog.querySelector('img'), 'url']]) {
      if (featured) image.src = featured[size];
      else image.removeAttribute('src');
    }
  }

  function photoRow(photo) {
    const number = photos.indexOf(photo) + 1;
    const row = document.createElement('div');
    row.className = 'event-photos-row';
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Game for photo ${number}`);
    select.append(new Option('Choose a game', ''), ...games.map(game =>
      new Option(`${dateOf(game)} · vs. ${game.opponent}`, gameId(game))));
    select.value = photo.game ?? '';
    select.addEventListener('change', () => { photo.game = select.value || null; });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove photo ${number}`);
    remove.addEventListener('click', () => {
      const index = photos.indexOf(photo);
      photos.splice(index, 1);
      URL.revokeObjectURL(photo.url);
      URL.revokeObjectURL(photo.thumb);
      renderEditor();
      (list.children[index]?.querySelector('select') ?? control('more')).focus();
    });
    row.append(picture(photo.thumb, `Selected photo ${number}`), select, remove);
    return row;
  }

  function renderEditor() {
    list.replaceChildren(...photos.map(photoRow));
    control('more').disabled = importing || photos.length >= maxPhotos;
    control('done').disabled = importing;
    if (!photos.length && !importing) importStatus.textContent = 'Add photos to see them here.';
  }

  function openEditor() {
    importStatus.textContent = '';
    renderEditor();
    if (!dialog.open) dialog.showModal();
  }

  function pickPhotos() {
    if (importing || photos.length >= maxPhotos) return;
    openEditor();
    input.click();
  }

  // Copies of a decoded photo no larger than they are shown: one for the photo card and the full-screen view, and a
  // thumbnail that fills the editor's 48px squares. A 12-megapixel camera photo is then decoded once, here, rather
  // than decoded and scaled down again whenever it comes on screen.
  function scaled(source, width, height, scale) {
    if (scale >= 1) return null;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  // A copy's address, or the photo's own where it needs no copy or the copy fails. PNG keeps any see-through parts.
  const keep = (canvas, file) => canvas ? new Promise(resolve => canvas.toBlob(blob => {
    canvas.width = canvas.height = 0;
    resolve(URL.createObjectURL(blob ?? file));
  }, /png|gif|webp|avif/.test(file.type) ? 'image/png' : 'image/jpeg', .9)) : URL.createObjectURL(file);

  async function readPhoto(file, key, matchEventPhoto, parse) {
    const original = URL.createObjectURL(file);
    try {
      const image = picture(original);
      const [, metadata] = await Promise.all([
        image.decode(),
        parse?.(file, {
          exif: { pick:['DateTimeOriginal', 'OffsetTimeOriginal'] },
          ifd0:false, gps:false, xmp:false, reviveValues:false,
        }).catch(() => null),
      ]);
      const { naturalWidth:width, naturalHeight:height } = image;
      const shown = scaled(image, width, height, 1600 / Math.max(width, height));
      const thumb = scaled(shown ?? image, width, height, 144 / Math.min(width, height));
      return { key, url:await keep(shown, file), thumb:await keep(thumb, file),
        game:matchEventPhoto?.(metadata, games) ?? null };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(original);
    }
  }

  input.addEventListener('change', async () => {
    const incoming = [...input.files];
    input.value = '';
    if (!incoming.length || importing) return;
    importing = true;
    importStatus.textContent = 'Reading selected photos…';
    renderEditor();

    const [{ matchEventPhoto }, { parse }] = await Promise.all([
      import(new URL('event-photo-match.js', base)).catch(() => ({})),
      import(new URL('vendor/exifr-7.1.3.js', base)).catch(() => ({})),
    ]);
    const seen = new Set(photos.map(photo => photo.key));
    let skipped = 0, unreadable = 0, overflow = false;
    for (const file of incoming) {
      const key = JSON.stringify([file.name, file.size, file.lastModified]);
      if (seen.has(key)) { skipped++; continue; }
      if (photos.length >= maxPhotos) { overflow = true; break; }
      seen.add(key);
      const photo = await readPhoto(file, key, matchEventPhoto, parse);
      if (photo) photos.push(photo);
      else unreadable++;
    }
    importing = false;
    renderEditor();
    importStatus.textContent = [
      unreadable ? 'Some photos could not open. Try saving them as JPEG and choosing them again.' : '',
      overflow ? `Up to ${maxPhotos} photos fit in this recap.` : '',
      skipped && !unreadable && !overflow ? 'Photos already in the recap were skipped.' : '',
    ].filter(Boolean).join(' ');
  });

  control('pick').addEventListener('click', pickPhotos);
  control('more').addEventListener('click', pickPhotos);
  control('edit').addEventListener('click', openEditor);
  control('done').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (importing) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    render();
    (photos.length ? control('edit') : control('pick')).focus({ preventScroll:true });
  });
  control('continue').addEventListener('click', () => frame.querySelector('.chapter-next').click());
  control('continue').hidden = new URLSearchParams(location.search).get('s')?.split('.')[0] === 'photos';
  control('previous').addEventListener('click', () => { current--; renderPhoto(); });
  control('next').addEventListener('click', () => { current++; renderPhoto(); });
  memory?.addEventListener('click', () => memoryDialog.showModal());

  control('save').addEventListener('click', async () => {
    const photo = visible[current];
    if (!photo) return;
    const game = gameById.get(photo.game);
    const image = picture(photo.url);
    const button = control('save');
    button.disabled = true;
    try {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      const { background, red, paper, accent } = season.colors;
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 1080, 1350);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, 1080, 15);
      ctx.fillStyle = paper;
      ctx.font = 'italic 900 60px Barlow, sans-serif';
      ctx.fillText('MY GAMEDAY PHOTO', 64, 110, 952);
      const scale = Math.min(952 / image.naturalWidth, 940 / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      ctx.drawImage(image, (1080 - width) / 2, 150 + (940 - height) / 2, width, height);
      ctx.fillStyle = accent;
      ctx.font = '700 32px Barlow, sans-serif';
      ctx.fillText(`${season.shortTeam.toUpperCase()} FOOTBALL · ${dateOf(game).toUpperCase()}`, 64, 1175, 952);
      ctx.fillStyle = paper;
      ctx.font = 'italic 900 65px Barlow, sans-serif';
      ctx.fillText(`VS. ${game.opponent.toUpperCase()}`, 64, 1260, 952);
      const link = document.createElement('a');
      link.download = `${season.slug}-gameday-${game.date}.jpg`;
      link.href = canvas.toDataURL('image/jpeg', .92);
      canvas.width = canvas.height = 0;   // lets the browser free the card's pixels now rather than later
      link.click();
    } catch {
      photoStatus.textContent = 'Could not save this photo card. Try again.';
    } finally {
      button.disabled = false;
    }
  });

  render();
})();
