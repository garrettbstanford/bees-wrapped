// Scroll reveals, the timeline line, the stadium fade and the hero clips.
// Adapted from the SUU page's scroll-reveal.js and hero-phones.js.
(() => {
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canObserve = 'IntersectionObserver' in window;

  // Blur-in reveals. Hero blocks run in sequence on load; the rest stagger within their group.
  const timeline = document.querySelector('.timeline');
  const steps = timeline ? [...timeline.children] : [];
  let lastStep = -1;
  const updateTimeline = () => {
    if (lastStep >= 0) timeline.style.setProperty('--timeline-height', `${steps[lastStep].offsetTop}px`);
  };
  const blocks = [...document.querySelectorAll('[data-reveal], .timeline > li')];
  if (canObserve && !reducedMotion.matches) {
    timeline?.classList.add('timeline-progressive');
    const heroDelays = [0, 350, 500, 650, 800];
    const reveal = block => {
      block.classList.replace('reveal-pending', 'reveal-entered');
      const step = steps.indexOf(block);
      if (step > lastStep) { lastStep = step; updateTimeline(); }
      observer.unobserve(block);
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) reveal(entry.target);
    }, { rootMargin: '0px 0px -7% 0px' });
    const hero = document.querySelector('.hero');
    let heroIndex = 0;
    for (const block of blocks) {
      block.classList.add('reveal-pending');
      let delay;
      if (hero?.contains(block)) {
        delay = heroDelays[Math.min(heroIndex++, heroDelays.length - 1)];
      } else {
        const group = [...block.parentElement.children].filter(sibling => blocks.includes(sibling));
        const isTitle = block.matches('h2, h3, .section-heading, .how-intro');
        delay = isTitle || steps.includes(block) ? 0 : 80 * Math.min(group.indexOf(block), 4);
      }
      block.style.setProperty('--reveal-delay', `${delay}ms`);
      observer.observe(block);
    }
    if ('ResizeObserver' in window && timeline) new ResizeObserver(updateTimeline).observe(timeline);
  }

  // Fade the stadium as the timeline reaches the middle of the screen, so its red glow reads on black.
  const how = document.querySelector('.how');
  if (how && !reducedMotion.matches) {
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, bottom } = how.getBoundingClientRect();
      const focus = innerHeight * .55;
      const fadeDistance = Math.min(innerHeight * .32, 260);
      const distance = Math.min(focus - top, bottom - focus);
      const progress = Math.max(0, Math.min(1, 1 + distance / fadeDistance));
      root.style.setProperty('--stadium-opacity', (1 - progress * progress * (3 - 2 * progress)).toFixed(3));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    update();
  }

  // Play the hand-held recap clips only while the photo is on screen and the page is visible.
  const photo = document.querySelector('.hero-photo');
  if (photo) {
    const clips = [...photo.querySelectorAll('video')];
    let inView = false;
    const sync = () => {
      const play = inView && !reducedMotion.matches && !document.hidden && !photo.classList.contains('reveal-pending');
      photo.toggleAttribute('data-hands-playing', play);
      for (const clip of clips) {
        if (play) { if (clip.paused) clip.play().catch(() => {}); } else clip.pause();
      }
    };
    if (canObserve) {
      new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }, { threshold: .15 }).observe(photo);
      new MutationObserver(sync).observe(photo, { attributes: true, attributeFilter: ['class'] });
    } else {
      inView = true;
    }
    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  }
})();
