(() => {
  const revealed = new WeakSet();
  let stopObserving = () => {};

  function observePage() {
    stopObserving();
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const listeners = new AbortController();
    let loadingObserver;
    let loadingTimer;
    let timelineObserver;
    let ready = !document.documentElement.classList.contains('is-loading');
    let lastScrollY = window.scrollY;
    let scrolled = lastScrollY > 0;
    let scrollingUp = false;
    const hint = document.querySelector('.scroll-hint');
    let hintTimer;
    const scheduleHint = () => {
      if (hint && !scrolled) hintTimer = setTimeout(() => {
        if (!scrolled) hint.classList.add('is-visible');
      }, 4000);
    };
    const visible = new Set();
    const timeline = document.querySelector('.timeline');
    const timelineSteps = timeline ? [...timeline.children] : [];
    let lastTimelineStep = timelineSteps.findLastIndex(step => revealed.has(step));
    const updateTimeline = () => {
      if (lastTimelineStep < 0) return;
      const step = timelineSteps[lastTimelineStep];
      timeline.style.setProperty('--timeline-height', `${Math.max(0, step.offsetTop + 12 - 12)}px`);
    };
    if (timeline) {
      timeline.classList.add('timeline-progressive');
      updateTimeline();
      if ('ResizeObserver' in window) {
        timelineObserver = new ResizeObserver(updateTimeline);
        timelineObserver.observe(timeline);
      }
      window.addEventListener('resize', updateTimeline, { signal: listeners.signal });
    }
    const reveal = (block, animate = !scrollingUp) => {
      if (!scrolled && block.closest('.benefits')) return;
      revealed.add(block);
      if (!animate || document.documentElement.dataset.schoolEnter) {
        block.classList.remove('reveal-pending');
      } else {
        block.classList.replace('reveal-pending', 'reveal-entered');
      }
      const stepIndex = timelineSteps.indexOf(block);
      if (stepIndex > lastTimelineStep) {
        lastTimelineStep = stepIndex;
        updateTimeline();
      }
      observer.unobserve(block);
      visible.delete(block);
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          visible.add(entry.target);
          if (ready) reveal(entry.target);
        } else {
          visible.delete(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -7% 0px' });

    const blocks = [...document.querySelectorAll([
      ...(location.hash || document.documentElement.dataset.schoolEnter ? [] : ['.page:has(.hero) > .site-header']),
      '.hero-content > h1', '.hero-content > .intro', '.hero-content > .image-placeholder',
      '.section-heading', '.benefit-grid > article',
      '.section > h2', '.research-card', '.research-context', '.timeline > li',
      '.team-section > *', '.pricing-link', '.pricing-section > h1', '.price-calculator > fieldset', '.price-details > *',
    ].join(', '))];

    for (const block of blocks) {
      if (revealed.has(block)) continue;
      if (scrolled && block.getBoundingClientRect().bottom <= 0) {
        reveal(block, false);
        continue;
      }
      block.classList.add('reveal-pending');
      const siblings = [...block.parentElement.children].filter(sibling => blocks.includes(sibling));
      const isTitle = block.matches('h1, h2, h3, .section-heading');
      block.style.setProperty('--reveal-delay', isTitle ? '0ms' : `${140 + Math.min(siblings.indexOf(block), 3) * 80}ms`);
      observer.observe(block);
    }

    window.addEventListener('scroll', () => {
      const scrollY = Math.max(0, window.scrollY);
      if (scrollY !== lastScrollY) scrollingUp = scrollY < lastScrollY;
      lastScrollY = scrollY;
      if (!scrolled && scrollY > 0) {
        scrolled = true;
        clearTimeout(hintTimer);
        hint?.classList.remove('is-visible');
        if (ready) for (const block of visible) reveal(block);
      }
    }, { passive: true, signal: listeners.signal });

    if (!ready) {
      loadingObserver = new MutationObserver(() => {
        if (document.documentElement.classList.contains('is-loading')) return;
        loadingObserver.disconnect();
        loadingTimer = setTimeout(() => {
          ready = true;
          for (const block of visible) reveal(block);
          scheduleHint();
        }, 250);
      });
      loadingObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    if (ready) scheduleHint();
    stopObserving = () => {
      observer.disconnect();
      timelineObserver?.disconnect();
      loadingObserver?.disconnect();
      listeners.abort();
      clearTimeout(hintTimer);
      clearTimeout(loadingTimer);
    };
  }

  document.addEventListener('school-content-changed', observePage);
  observePage();
})();
