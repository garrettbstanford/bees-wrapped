(() => {
  const portraitPrompt = document.querySelector('.portrait-prompt');
  const touchScreen = matchMedia('(pointer: coarse)');
  function syncOrientation() {
    // The keyboard can make a portrait phone's viewport wider than it is tall.
    const landscape = screen.orientation?.type?.startsWith('landscape') ?? (screen.width > screen.height);
    const sidewaysPhone = touchScreen.matches && landscape && Math.min(screen.width, screen.height) <= 540;
    if (!portraitPrompt || sidewaysPhone === portraitPrompt.open) return;
    if (sidewaysPhone) {
      portraitPrompt.showModal();
      screen.orientation?.lock?.('portrait').catch(() => {});
    } else {
      portraitPrompt.close();
    }
    portraitPrompt.dispatchEvent(new Event('orientationchange'));
  }
  if (portraitPrompt) {
    portraitPrompt.addEventListener('cancel', event => event.preventDefault());
    touchScreen.addEventListener('change', syncOrientation);
    screen.orientation?.addEventListener('change', syncOrientation);
    window.addEventListener('resize', syncOrientation);
    syncOrientation();
  }

  const root = document.documentElement;
  const schoolsPath = '/college-football/for-schools.html';
  const pricingPath = '/college-football/pricing.html';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin || destination.pathname === location.pathname) return;

    const forward = location.pathname === schoolsPath && destination.pathname === pricingPath;
    const back = location.pathname === pricingPath && destination.pathname === schoolsPath;
    if (forward || back) {
      if (reducedMotion.matches) return;
      event.preventDefault();
      if (root.dataset.schoolExit) return;
      root.dataset.schoolExit = forward ? 'forward' : 'back';
      setTimeout(() => { location.href = destination.href; }, 220);
      return;
    }

    if (!['/college-football/', schoolsPath].includes(destination.pathname)) return;
    event.preventDefault();
    if (root.classList.contains('page-exiting')) return;
    if (destination.pathname === schoolsPath && link.closest('.football:not(.is-picking)')?.querySelector(':is(.s-next,.s-merch).active')) {
      destination.hash = 'recap-end';
    }
    root.classList.add('page-exiting');
    setTimeout(() => { location.href = destination.href; }, reducedMotion.matches ? 0 : 350);
  });
  document.addEventListener('animationend', event => {
    if (event.animationName === 'school-page-enter' && event.target.matches('main')) delete root.dataset.schoolEnter;
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    root.classList.remove('page-exiting');
    const direction = root.dataset.schoolExit;
    delete root.dataset.schoolExit;
    if (direction && !reducedMotion.matches) root.dataset.schoolEnter = direction === 'forward' ? 'back' : 'forward';
  });
  if (!root.classList.contains('is-loading')) return;

  let finished = false;
  const percent = document.querySelector('.loading-percent');
  const percentWheel = percent && createRecipientWheel(percent);
  const spinner = document.querySelector('.site-loading-spinner');
  const percentPauseMs = 500;
  let shownPercent;
  let shownSince;
  let percentTimer = 0;
  function updatePercent(value) {
    if (!percentWheel || value === shownPercent) return false;
    const now = performance.now();
    const roll = shownPercent !== undefined && now - shownSince >= percentPauseMs && !reducedMotion.matches;
    percentWheel.update(`${value}%`, roll);
    shownPercent = value;
    shownSince = now;
    return roll;
  }

  
  const showPercent = () => {
    if (!percentWheel || !spinner) return;
    const degrees = parseFloat(getComputedStyle(spinner).getPropertyValue('--ring-fill'));
    const rolling = updatePercent(Math.round(degrees / 3.6) || 0);
    // Give a roll time to land before sampling the ring again.
    percentTimer = setTimeout(showPercent, rolling ? 300 : 100);
  };
  // Start the entrance only once it can play in full: the logo is decoded, the tab is
  // visible, and the page's own start-up work has stopped stalling frames. Otherwise the
  // short entrance animations can finish during a stall and the content just pops in.
  const entranceReady = new Promise(resolve => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const logo = document.querySelector('.site-loading-mark img');
    const logoReady = logo?.decode ? logo.decode().catch(() => {}) : Promise.resolve();
    // Watching for smooth frames asks for every frame, so it ends once the entrance has started, however the frames
    // have gone: a phone that never managed three quick ones in a row kept it running behind the story.
    let begun = false;
    const smoothFrames = new Promise(done => {
      let last = 0, smooth = 0;
      const step = now => {
        smooth = last && now - last < 50 ? smooth + 1 : 0;
        last = now;
        if (smooth >= 3 || begun) done(); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const visible = () => new Promise(done => {
      if (!document.hidden) return done();
      const check = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', check); done(); } };
      document.addEventListener('visibilitychange', check);
    });
    const cap = new Promise(done => setTimeout(done, 1500));
    Promise.race([Promise.all([logoReady, smoothFrames]), cap]).then(() => { begun = true; }).then(visible).then(() => requestAnimationFrame(() => {
      root.classList.add('loading-started');
      showPercent();
      setTimeout(() => root.classList.add('ring-started'), reduced ? 0 : 200);
      setTimeout(resolve, reduced ? 0 : 400);
    }));
  });
  const reveal = async () => {
    if (finished) return;
    finished = true;
    await entranceReady;
    if (spinner) {
      spinner.classList.add('is-progress', 'is-drawing');
      spinner.style.setProperty('--ring-fill', '360deg');
    }
    const fillTime = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 800;
    setTimeout(() => {
      clearTimeout(percentTimer);
      updatePercent(100);
      document.documentElement.classList.add('loading-complete');
      if (!document.hidden && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(28);
      setTimeout(() => {
        document.documentElement.classList.remove('is-loading', 'loading-complete', 'loading-started', 'ring-started');
      }, 460);
    }, fillTime);
  };
  // The recap opens after about 20 s even if the opening film is still downloading. A download that is
  // nearly there gets up to 10 s more; otherwise it is dropped and the film streams with the whole
  // connection to itself. The limit counts from when the visit began, not from when this script arrived.
  const giveUp = new AbortController();
  let clipShare = () => 0, extended = false;
  const atLimit = () => {
    const share = clipShare();
    const left = share > 0 ? performance.now() * (1 - share) / share : Infinity;
    if (!extended && left <= 10000) {
      extended = true;
      timeout = setTimeout(atLimit, left + 500);
      return;
    }
    giveUp.abort();
    dispatchEvent(new Event('wrappedopeningloaded'));
    reveal();
  };
  let timeout = setTimeout(atLimit, Math.max(0, (document.body?.dataset.loadRecap ? 20000 : 8000) - performance.now()));
  const retainedImages = [];
  const imageReady = (src, decode = true) => new Promise(resolve => {
    const image = new Image();
    retainedImages.push(image);
    image.onload = () => { if (decode && image.decode) image.decode().catch(() => {}).finally(resolve); else resolve(); };
    image.onerror = resolve;
    image.src = src;
  });
  // Download a clip in full and point the page's matching videos at the local copy, so phones play it
  // without buffering. A video that has already started keeps its own stream instead of restarting.
  const videoReady = (path, onProgress, signal) => fetch(path, { signal }).then(async response => {
    if (!response.ok) throw new Error('Could not load video');
    const size = Number(response.headers.get('content-length'));
    if (!onProgress || !size || !response.body) return response.blob();
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (let part; !(part = await reader.read()).done;) {
      chunks.push(part.value);
      received += part.value.length;
      onProgress(Math.min(1, received / size));
    }
    return new Blob(chunks, { type: response.headers.get('content-type') || '' });
  }).then(blob => {
    const url = URL.createObjectURL(blob);
    document.querySelectorAll('video').forEach(video => {
      if (video.currentTime > 0 || !video.paused) return;
      // season.js leaves the opening film without an address (only data-src) so it isn't fetched twice.
      if (new URL(video.currentSrc || video.src || video.dataset.src || '', location.href).href !== new URL(path, location.href).href) return;
      video.preload = 'auto';   // the copy is local, so have its first frame ready
      video.src = url;
    });
  }, error => {
    // No local copy is coming, so a video that was waiting for one streams from the site instead.
    document.querySelectorAll('video[data-src]:not([src])').forEach(video => {
      if (new URL(video.dataset.src, location.href).href === new URL(path, location.href).href) video.src = video.dataset.src;
    });
    // A clip that was left for this download (preload "none") goes back to fetching its opening itself.
    document.querySelectorAll('video[src][preload="none"]').forEach(video => {
      if (video.src === new URL(path, location.href).href) video.preload = 'metadata';
    });
    throw error;
  });
  // Same choice as finale/Back_In_2027.html: HEVC-with-alpha on Apple browsers that play it, else WebM.
  const appleFlag = /iPhone|iPad|iPod|Version\/[\d.]+.*Safari/.test(navigator.userAgent) &&
    !!document.createElement('video').canPlayType('video/mp4; codecs="hvc1"');
  const videoPath = video => typeof video === 'string' ? video : appleFlag ? video.apple : video.other;
  // Once the recap is open, fetch the rest of the story one slide at a time, in story order.
  const loadLater = async groups => {
    for (const group of groups) {
      await Promise.allSettled([
        ...(group.images || []).map(src => imageReady(src, false)),
        ...(group.videos || []).map(video => videoReady(videoPath(video))),
        ...(group.pages || []).map(page => fetch(page).then(response => response.blob())),
      ]);
    }
  };
  const start = async () => {
    const isRecap = document.body.dataset.loadRecap === 'true';
    const fonts = document.fonts ? Promise.allSettled([
      document.fonts.load('400 16px Barlow'),
      document.fonts.load('700 16px Barlow'),
      document.fonts.load('800 16px Barlow'),
      document.fonts.load('900 16px Barlow'),
      ...(isRecap || document.body.dataset.loadingArt ? [document.fonts.load('italic 900 16px Barlow')] : [])
    ]) : Promise.resolve();
    const assets = isRecap ? window.wrappedLoadingAssets : null;
    const imagePaths = [...new Set([...(document.body.dataset.loadingArt || '').split(',').filter(Boolean), ...(assets?.start.images || [])])];
    const videoPaths = (assets?.start.videos || []).map(videoPath);
    // The clips are most of the bytes, so their download progress drives most of the ring.
    const items = imagePaths.length + 1;
    const clipWeight = videoPaths.length ? .85 : 0;
    const clipProgress = videoPaths.map(() => 0);
    let itemsDone = 0, shownFill = 0;
    clipShare = () => clipProgress.length ? clipProgress.reduce((sum, share) => sum + share, 0) / clipProgress.length : 0;
    const showProgress = () => {
      if (!isRecap || !spinner || finished) return;
      const clips = clipShare();
      const fill = Math.min(350, (itemsDone / items * (1 - clipWeight) + clips * clipWeight) * 350);
      if (fill - shownFill < 1 && fill < 350) return;
      shownFill = fill;
      spinner.classList.add('is-drawing');
      spinner.style.setProperty('--ring-fill', `${fill}deg`);
    };
    const track = promise => Promise.resolve(promise).catch(() => {}).finally(() => { itemsDone++; showProgress(); });
    if (spinner) spinner.classList.add('is-progress');
    const videos = videoPaths.map((path, i) => videoReady(path, share => { clipProgress[i] = share; showProgress(); }, giveUp.signal)
      .catch(() => {}).finally(() => { clipProgress[i] = 1; showProgress(); }));
    await Promise.all([track(fonts), ...imagePaths.map(path => track(imageReady(path))), ...videos]);
    clearTimeout(timeout);
    dispatchEvent(new Event('wrappedopeningloaded'));   // sound.js fetches the music from here
    reveal();
    if (assets?.later) loadLater(assets.later);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
