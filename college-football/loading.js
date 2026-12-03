(() => {
  let finished = false;
  const entranceReady = new Promise(resolve => {
    let started = false;
    const begin = () => {
      if (started) return;
      started = true;
      document.documentElement.classList.add('loading-started');
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => document.documentElement.classList.add('ring-started'), reduced ? 0 : 200);
      setTimeout(resolve, reduced ? 0 : 400);
    };
    requestAnimationFrame(() => requestAnimationFrame(begin));
    setTimeout(begin, 250);
  });
  const reveal = async () => {
    if (finished) return;
    finished = true;
    await entranceReady;
    const spinner = document.querySelector('.site-loading-spinner');
    if (spinner) {
      spinner.classList.add('is-progress', 'is-drawing');
      spinner.style.setProperty('--ring-fill', '360deg');
    }
    const fillTime = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 800;
    setTimeout(() => {
      document.documentElement.classList.add('loading-complete');
      setTimeout(() => {
        document.documentElement.classList.remove('is-loading', 'loading-complete', 'loading-started', 'ring-started');
      }, 460);
    }, fillTime);
  };
  const timeout = setTimeout(reveal, document.body?.dataset.loadRecap ? 60000 : 8000);
  const retainedImages = [];
  const imageReady = src => new Promise(resolve => {
    const image = new Image();
    retainedImages.push(image);
    image.onload = () => { if (image.decode) image.decode().catch(() => {}).finally(resolve); else resolve(); };
    image.onerror = resolve;
    image.src = src;
  });
  const start = async () => {
    const fonts = document.fonts ? Promise.allSettled([
      document.fonts.load('400 16px Barlow'),
      document.fonts.load('700 16px Barlow'),
      document.fonts.load('800 16px Barlow'),
      document.fonts.load('900 16px Barlow'),
      ...(document.body.dataset.loadingArt ? [document.fonts.load('italic 900 16px Barlow')] : [])
    ]) : Promise.resolve();
    const isRecap = document.body.dataset.loadRecap === 'true';
    const imagePaths = isRecap ? (window.wrappedLoadingImages || []) : (document.body.dataset.loadingArt || '').split(',').filter(Boolean);
    const videoPaths = isRecap ? ['suu-opening-film.mp4', 'pack-opening.mp4', 'suu-rivalry-handoff.mp4', 'suu-rivalry-exit.mp4', 'finale-flag.webm', 'finale-flag-apple.mov'].map(name => '/college-football/art/' + name) : [];
    const spinner = document.querySelector('.site-loading-spinner');
    const total = imagePaths.length + videoPaths.length + 1;
    let done = 0;
    const track = promise => Promise.resolve(promise).catch(() => {}).finally(() => {
      done++;
      if (isRecap && spinner && !finished) {
        spinner.classList.add('is-drawing');
        spinner.style.setProperty('--ring-fill', `${Math.min(350, done / total * 350)}deg`);
      }
    });
    if (spinner) spinner.classList.add('is-progress');
    const videos = videoPaths.map(path => track(fetch(path).then(response => {
      if (!response.ok) throw new Error('Could not load video');
      return response.blob();
    }).then(blob => {
      const url = URL.createObjectURL(blob);
      document.querySelectorAll('video').forEach(video => {
        if (new URL(video.currentSrc || video.src, location.href).pathname === path) video.src = url;
      });
    })));
    await Promise.all([track(fonts), ...imagePaths.map(path => track(imageReady(path))), ...videos]);
    clearTimeout(timeout);
    reveal();
  };
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin || !['/college-football/', '/college-football/for-schools.html'].includes(destination.pathname) || destination.pathname === location.pathname) return;
    event.preventDefault();
    document.documentElement.classList.add('page-exiting');
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350;
    setTimeout(() => { location.href = destination.href; }, delay);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) document.documentElement.classList.remove('page-exiting');
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
