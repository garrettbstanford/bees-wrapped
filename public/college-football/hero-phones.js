(() => {
  let stop = () => {};
  function mount() {
    stop();
    const photo = document.querySelector('.hero-photo');
    if (!photo) return;
    const clips = [...photo.querySelectorAll('video')];
    const root = document.documentElement;
    const main = photo.closest('main');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let inView = false;
    const syncPlayback = () => {
      const canPlay = inView && !motion.matches && !document.hidden
        && !root.classList.contains('is-loading') && !photo.classList.contains('reveal-pending');
      photo.toggleAttribute('data-hands-playing', canPlay);
      for (const clip of clips) {
        if (canPlay) {
          if (clip.paused) clip.play().catch(() => {});
        } else {
          clip.pause();
        }
      }
    };
    const afterReveal = event => {
      if (event.target === photo || event.target === main) syncPlayback();
    };
    const reveal = new MutationObserver(syncPlayback);
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncPlayback();
    }, { threshold: .15 });
    visibility.observe(photo);
    reveal.observe(root, { attributes: true, attributeFilter: ['class'] });
    reveal.observe(photo, { attributes: true, attributeFilter: ['class'] });
    main.addEventListener('animationend', afterReveal);
    motion.addEventListener('change', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);
    stop = () => {
      visibility.disconnect();
      reveal.disconnect();
      main.removeEventListener('animationend', afterReveal);
      motion.removeEventListener('change', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
      photo.removeAttribute('data-hands-playing');
      for (const clip of clips) clip.pause();
    };
  }

  document.addEventListener('school-content-changed', mount);
  mount();
})();
