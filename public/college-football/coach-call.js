(() => {
  const button = document.querySelector('.coach-accept');
  if (!button) return;

  const slide = button.closest('.s-coach');
  const thumb = button.querySelector('.coach-accept-thumb');
  const hint = button.querySelector('.coach-answer-hint');
  const frame = slide.closest('.frame');
  let drag = null, idleTimer;

  function waitForIdle() {
    clearTimeout(idleTimer);
    hint.hidden = true;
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
    const inset = thumb.offsetLeft;
    drag = { id:event.pointerId, start:event.clientX, travel:button.clientWidth - thumb.offsetWidth - inset * 2 };
    button.setPointerCapture(event.pointerId);
    button.classList.add('is-dragging');
  });
  button.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = Math.max(0, Math.min(drag.travel, event.clientX - drag.start));
    button.style.setProperty('--coach-thumb-x', `${distance}px`);
    button.style.setProperty('--coach-slide-progress', distance / drag.travel);
  });
  button.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const accepted = event.clientX - drag.start >= drag.travel * .76;
    reset();
    if (accepted) button.click();
  });
  button.addEventListener('lostpointercapture', reset);
  button.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) button.click();
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail === slide) reset();
  });
})();
