(() => {
  const button = document.querySelector('.coach-accept');
  if (!button) return;

  const slide = button.closest('.s-coach');
  const thumb = button.querySelector('.coach-accept-thumb');
  const hint = button.querySelector('.coach-answer-hint');
  const frame = slide.closest('.frame');
  let drag = null, idleTimer, dragged = false;

  const sample = slide.querySelector('.coach-sample:not([hidden])');
  if (sample) {
    const video = slide.querySelector('.coach-video');
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let animations = [];

    // The sample's animations keep the video's time. They run by themselves while it plays (.is-playing), and are set
    // to its time at each of its events and whenever they drift from it: set on every frame, they had the page draw
    // every frame of the sample itself.
    function syncSample() {
      const time = video.currentTime * 1000;
      for (const { animation, end } of animations) {
        // A word that has finished coming in stays where it is, and one the styles have since taken away stays away
        if (animation.playState === 'idle') continue;
        if (!(Math.abs(Math.min(animation.currentTime, end) - Math.min(time, end)) < 50)) animation.currentTime = time;
      }
      sample.classList.toggle('is-playing', animations.length > 0 && !video.paused && !video.ended && video.readyState > 2);
    }

    function updateMotion() {
      animations = motion.matches ? sample.getAnimations({ subtree:true })
        .map(animation => ({ animation, end: animation.effect.getComputedTiming().endTime })) : [];
      syncSample();
    }

    for (const event of ['play', 'playing', 'pause', 'waiting', 'seeked', 'ended', 'timeupdate']) video.addEventListener(event, syncSample);
    motion.addEventListener('change', updateMotion);
    updateMotion();
  }

  // The hint is hidden whenever the chapter isn't up: left showing as the story moved on, its five endless animations
  // ran on under the chapters after it.
  function waitForIdle() {
    clearTimeout(idleTimer);
    hint.hidden = true;
    if (!slide.classList.contains('active')) return;
    if (drag || !slide.matches('.active.is-call-ready') || frame.matches('.paused,.is-picking') || document.hidden) return;
    idleTimer = setTimeout(() => { hint.hidden = false; }, 3000);
  }

  const state = new MutationObserver(waitForIdle);
  for (const el of [frame, slide]) state.observe(el, { attributes:true, attributeFilter:['class'] });
  for (const event of ['pointerdown','keydown','wheel']) slide.addEventListener(event, waitForIdle, { passive:true });
  document.addEventListener('visibilitychange', waitForIdle);
  waitForIdle();

  function reset() {
    drag = null;
    button.classList.remove('is-dragging');
    button.style.removeProperty('--coach-thumb-x');
    button.style.removeProperty('--coach-slide-progress');
    waitForIdle();
  }

  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !slide.classList.contains('is-call-ready')) return;
    dragged = false;
    const inset = thumb.offsetLeft;
    drag = { id:event.pointerId, start:event.clientX, travel:button.clientWidth - thumb.offsetWidth - inset * 2 };
    button.setPointerCapture(event.pointerId);
    button.classList.add('is-dragging');
  });
  button.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.start) > 10) dragged = true;
    const distance = Math.max(0, Math.min(drag.travel, event.clientX - drag.start));
    button.style.setProperty('--coach-thumb-x', `${distance}px`);
    button.style.setProperty('--coach-slide-progress', distance / drag.travel);
    if (distance >= drag.travel - 2) answer(event.pointerId);
  });
  // Reaching the end of the track answers at once, finger still down, as a phone does; the thumb stays there. Let go
  // short of the end and it slides back.
  function answer(pointerId) {
    drag = null;
    button.classList.remove('is-dragging');
    if (button.hasPointerCapture(pointerId)) button.releasePointerCapture(pointerId);
    button.click();
  }
  button.addEventListener('pointerup', event => {
    if (drag?.id === event.pointerId) reset();
  });
  button.addEventListener('lostpointercapture', () => {
    if (drag) reset();
  });
  button.addEventListener('click', event => {
    // A tap can answer the call. A drag that stopped short still resets the track.
    if (event.detail && dragged) event.stopPropagation();
  });
  button.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) button.click();
  });
  frame.addEventListener('slidehidden', event => {
    if (event.detail === slide) reset();
  });
})();
