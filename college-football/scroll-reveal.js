(() => {
  const revealed = new WeakSet();
  let stopObserving = () => {};

  function observeTimelineBackground(signal) {
    const section = document.querySelector('.page .how');
    if (!section) return;
    const page = section.closest('.page');
    let frame = 0;

    function update() {
      frame = 0;
      const { top, bottom } = section.getBoundingClientRect();
      const focusLine = window.innerHeight * .55;
      const fadeDistance = Math.min(window.innerHeight * .32, 260);
      const distance = Math.min(focusLine - top, bottom - focusLine);
      const progress = Math.max(0, Math.min(1, 1 + distance / fadeDistance));
      const fade = progress * progress * (3 - 2 * progress);
      page.style.setProperty('--stadium-opacity', (1 - fade).toFixed(3));
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null;
    resizeObserver?.observe(section.parentElement);
    window.addEventListener('scroll', schedule, { passive: true, signal });
    window.addEventListener('resize', schedule, { signal });
    window.addEventListener('pageshow', schedule, { signal });
    signal.addEventListener('abort', () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      page.style.removeProperty('--stadium-opacity');
    }, { once: true });
    update();
  }

  function observePage() {
    stopObserving();
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const listeners = new AbortController();
    observeTimelineBackground(listeners.signal);
    const dividerSections = [...document.querySelectorAll('.hero ~ .section')];
    const visibleDividers = new Set();
    const updateDividers = () => {
      for (const section of dividerSections) {
        section.classList.toggle('divider-visible', ready && scrolled && visibleDividers.has(section));
      }
    };
    const dividerObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const section = entry.target.parentElement;
        if (entry.isIntersecting) visibleDividers.add(section);
        else visibleDividers.delete(section);
      }
      updateDividers();
    }, { rootMargin: '0px 0px -7% 0px' });
    const dividerMarkers = dividerSections.map(section => {
      const marker = document.createElement('span');
      marker.className = 'divider-marker';
      marker.setAttribute('aria-hidden', 'true');
      section.append(marker);
      section.classList.add('divider-observed');
      dividerObserver.observe(marker);
      return marker;
    });
    let loadingObserver;
    let loadingTimer;
    let timelineObserver;
    let ready = !document.documentElement.classList.contains('is-loading');
    let lastScrollY = window.scrollY;
    let scrolled = lastScrollY > 0;
    let scrollingUp = false;
    const hint = document.querySelector('.scroll-hint');
    const hintSection = document.querySelector('.experience-options');
    const priceDetails = document.querySelector('.price-details');
    let hintSectionVisible = false;
    let hintTimer;
    const canShowHint = () => ready && !scrolled && (!hintSection || (
      hintSectionVisible && !priceDetails.inert && revealed.has(hintSection)
      && !revealed.has(hintSection.nextElementSibling)
    ));
    const updateHint = () => {
      if (!hint) return;
      if (!canShowHint()) {
        clearTimeout(hintTimer);
        hintTimer = undefined;
        hint.classList.remove('is-visible');
      } else if (hintTimer === undefined && !hint.classList.contains('is-visible')) {
        hintTimer = setTimeout(() => {
          hintTimer = undefined;
          if (canShowHint()) hint.classList.add('is-visible');
        }, 4000);
      }
    };
    const hintObserver = hintSection && new IntersectionObserver(([entry]) => {
      hintSectionVisible = entry.intersectionRatio >= .1;
      updateHint();
    }, { threshold: .1 });
    hintObserver?.observe(hintSection);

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
      if (block.hidden || block.closest('.price-details[inert]')) return;
      if (!scrolled && block.closest('.benefits, [data-reveal-on-scroll]')) return;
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
      if (hintSection && (block === hintSection || block === hintSection.nextElementSibling)) updateHint();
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
      '.hero-content > h1', '.hero-content > .intro', '.hero-content > .hero-photo',
      '.section-heading', '.benefit-grid > article',
      '.section > h2', '.research-card', '.research-context', '.timeline > li',
      '.team-section > *', '.pricing-link', '.pricing-section > h1', '.price-calculator > fieldset', '.price-details > *',
    ].join(', '))].filter(block => !block.classList.contains('divider-marker'));

    for (const block of blocks) {
      if (revealed.has(block)) continue;
      const isLocked = block.parentElement === priceDetails && priceDetails.inert;
      if (!isLocked && !block.hidden && scrolled && block.getBoundingClientRect().bottom <= 0) {
        reveal(block, false);
        continue;
      }
      block.classList.add('reveal-pending');
      const siblings = [...block.parentElement.children].filter(sibling => blocks.includes(sibling));
      const index = siblings.indexOf(block);
      const isTitle = block.matches('h1, h2, h3, .section-heading');
      const staggerIndex = block.parentElement === priceDetails ? index : Math.min(index, 3);
      block.style.setProperty('--reveal-delay', isTitle ? '0ms' : `${140 + staggerIndex * 80}ms`);
      if (!isLocked) observer.observe(block);
    }

    const priceObserver = priceDetails && new MutationObserver(() => {
      for (const section of priceDetails.children) {
        if (revealed.has(section)) continue;
        if (priceDetails.inert) {
          observer.unobserve(section);
          visible.delete(section);
        } else {
          observer.observe(section);
        }
      }
      updateHint();
    });
    priceObserver?.observe(priceDetails, { attributes: true, attributeFilter: ['inert'] });

    window.addEventListener('scroll', () => {
      const scrollY = Math.max(0, window.scrollY);
      if (scrollY !== lastScrollY) scrollingUp = scrollY < lastScrollY;
      lastScrollY = scrollY;
      if (!scrolled && scrollY > 0) {
        scrolled = true;
        updateDividers();
        updateHint();
        if (ready) for (const block of visible) reveal(block);
      }
    }, { passive: true, signal: listeners.signal });

    if (!ready) {
      loadingObserver = new MutationObserver(() => {
        if (document.documentElement.classList.contains('is-loading')) return;
        loadingObserver.disconnect();
        loadingTimer = setTimeout(() => {
          ready = true;
          updateDividers();
          for (const block of visible) reveal(block);
          updateHint();
        }, 250);
      });
      loadingObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    }
    if (ready) updateHint();
    stopObserving = () => {
      observer.disconnect();
      priceObserver?.disconnect();
      hintObserver?.disconnect();
      timelineObserver?.disconnect();
      dividerObserver.disconnect();
      dividerMarkers.forEach(marker => marker.remove());
      dividerSections.forEach(section => section.classList.remove('divider-observed', 'divider-visible'));
      loadingObserver?.disconnect();
      listeners.abort();
      clearTimeout(hintTimer);
      hint?.classList.remove('is-visible');
      clearTimeout(loadingTimer);
    };
  }

  document.addEventListener('school-content-changed', observePage);
  observePage();
})();
