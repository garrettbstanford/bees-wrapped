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

  // The recap tour: one phone that moves sideways through the screens and advances on its own.
  // Each progress pill fills over the slide's time (CSS), and its animationend moves to the next screen.
  const tour = document.querySelector('.tour');
  if (tour) {
    const viewport = tour.querySelector('.tour-viewport');
    const slides = [...tour.querySelectorAll('.tour-slide')];
    const segs = [...tour.querySelectorAll('.tour-seg')];
    const chapters = [...document.querySelectorAll('.tour-chapter')];
    const pauseButton = tour.querySelector('.tour-pause');
    const n = slides.length;
    const half = Math.floor(n / 2);
    let current = 0;
    let settleTimer;
    const hold = { stopped: reducedMotion.matches, hover: false, focus: false, press: false, offscreen: true };

    const offsetOf = i => ((i - current) % n + n + half) % n - half;
    const render = (previous, direction) => {
      slides.forEach((slide, i) => {
        let offset = offsetOf(i);
        if (i === previous && previous !== current) offset = -direction;
        slide.style.setProperty('--offset', offset);
        slide.classList.toggle('is-far', Math.abs(offset) > 1);
        slide.toggleAttribute('aria-hidden', i !== current);
      });
      segs.forEach((seg, i) => {
        seg.classList.toggle('is-done', i < current);
        seg.classList.toggle('is-current', i === current);
        seg.toggleAttribute('aria-current', i === current);
      });
      chapters.forEach((chapter, i) => chapter.setAttribute('aria-current', String(i === current)));
    };
    const goTo = (target, direction = target > current ? 1 : -1) => {
      target = (target + n) % n;
      if (target === current) return;
      const previous = current;
      // A screen that isn't already beside the current one starts there, on the side it comes from.
      // Screens that are already beside it (every swipe) move as they are, so nothing is reset mid-gesture.
      if (offsetOf(target) !== direction) {
        const incoming = slides[target];
        incoming.style.transition = 'none';
        incoming.style.setProperty('--offset', direction);
        incoming.classList.remove('is-far');
        incoming.offsetWidth;
        incoming.style.transition = '';
      }
      current = target;
      render(previous, direction);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => render(), 650);
    };
    const next = () => goTo(current + 1, 1);
    const previous = () => goTo(current - 1, -1);

    const syncHold = () => {
      const held = Object.values(hold).some(Boolean) || document.hidden;
      tour.classList.toggle('is-held', held);
      tour.classList.toggle('is-stopped', hold.stopped);
      pauseButton.setAttribute('aria-label', hold.stopped ? 'Play the slideshow' : 'Pause the slideshow');
      viewport.setAttribute('aria-live', hold.stopped ? 'polite' : 'off');
    };

    tour.querySelector('.tour-progress').addEventListener('animationend', event => {
      if (event.animationName === 'tour-fill') next();
    });
    segs.forEach((seg, i) => seg.addEventListener('click', () => goTo(i)));
    chapters.forEach((chapter, i) => chapter.addEventListener('click', () => goTo(i)));
    pauseButton.addEventListener('click', () => { hold.stopped = !hold.stopped; syncHold(); });
    viewport.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); previous(); }
    });

    // Hover and keyboard focus hold the slideshow; a click on a chapter doesn't.
    tour.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { hold.hover = true; syncHold(); } });
    tour.addEventListener('pointerleave', () => { hold.hover = false; syncHold(); });
    for (const area of [tour, ...chapters]) {
      area.addEventListener('focusin', event => { hold.focus = event.target.matches(':focus-visible'); syncHold(); });
      area.addEventListener('focusout', () => { hold.focus = false; syncHold(); });
    }

    // Swipe sideways, as in the recap. A tap on the left third goes back; anywhere else goes forward.
    // Only the first finger or button counts: a second finger or a palm is ignored, so a gesture always ends
    // with the pointer that started it. The pointer is captured at once, so its release is seen even off the
    // phone, and any way a gesture can end (up, cancel, lost capture) clears the drag.
    let press = null;
    let releaseTimer;
    const setDrag = px => slides.forEach(slide => slide.style.setProperty('--drag', `${px}px`));
    viewport.addEventListener('pointerdown', event => {
      if (press || event.button !== 0) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, time: performance.now(), dragging: false };
      try { viewport.setPointerCapture(event.pointerId); } catch {}
      hold.press = true;
      syncHold();
    });
    viewport.addEventListener('pointermove', event => {
      if (press?.id !== event.pointerId) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      press.lastX = event.clientX;
      if (!press.dragging) {
        // A mostly vertical move is a page scroll, not a swipe.
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { end(event, false); return; }
        if (Math.abs(dx) < 8) return;
        press.dragging = true;
        tour.classList.add('is-dragging');
      }
      setDrag(dx);
    });
    function end(event, completed) {
      if (press?.id !== event.pointerId) return;
      const { dragging, time, x: startX } = press;
      const dx = (completed ? event.clientX : press.lastX) - startX;
      press = null;
      hold.press = false;
      if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
      if (dragging) {
        // Hand the screens from the finger to the transition in a single style change: the drag offset,
        // the new positions and the release easing all apply together, with no layout read in between.
        const width = viewport.clientWidth;
        const fast = Math.abs(dx) / (performance.now() - time) > .45;
        const advance = completed && (Math.abs(dx) > width * .2 || (fast && Math.abs(dx) > 24));
        clearTimeout(releaseTimer);
        tour.classList.add('is-released');
        tour.classList.remove('is-dragging');
        setDrag(0);
        if (advance) dx < 0 ? next() : previous();
        releaseTimer = setTimeout(() => tour.classList.remove('is-released'), 500);
      } else if (completed && Math.abs(dx) < 8) {
        const x = event.clientX - viewport.getBoundingClientRect().left;
        x < viewport.clientWidth / 3 ? previous() : next();
      }
      syncHold();
    }
    viewport.addEventListener('pointerup', event => end(event, true));
    viewport.addEventListener('pointercancel', event => end(event, false));
    viewport.addEventListener('lostpointercapture', event => end(event, false));

    // A sideways two-finger swipe on a trackpad moves one screen per gesture. The momentum that follows a
    // swipe is ignored until the wheel goes quiet, and the browser's back and forward swipe is held off.
    let wheelTravel = 0, wheelLocked = false, wheelQuiet;
    viewport.addEventListener('wheel', event => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      clearTimeout(wheelQuiet);
      wheelQuiet = setTimeout(() => { wheelTravel = 0; wheelLocked = false; }, 180);
      if (wheelLocked) return;
      wheelTravel += event.deltaX;
      if (Math.abs(wheelTravel) > 40) {
        wheelLocked = true;
        clearTimeout(releaseTimer);
        tour.classList.add('is-released');
        wheelTravel > 0 ? next() : previous();
        releaseTimer = setTimeout(() => tour.classList.remove('is-released'), 500);
      }
    }, { passive: false });

    if (canObserve) {
      new IntersectionObserver(([entry]) => { hold.offscreen = !entry.isIntersecting; syncHold(); }, { threshold: .35 }).observe(viewport);
    } else {
      hold.offscreen = false;
    }
    document.addEventListener('visibilitychange', syncHold);
    render();
    syncHold();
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
