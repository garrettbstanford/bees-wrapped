(() => {
  const button = document.querySelector('.coach-accept');
  if (!button) return;

  const slide = button.closest('.s-coach');
  const thumb = button.querySelector('.coach-accept-thumb');
  let drag = null;

  function reset() {
    drag = null;
    button.classList.remove('is-dragging');
    button.style.removeProperty('--coach-thumb-x');
    button.style.removeProperty('--coach-slide-progress');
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
  slide.closest('.frame').addEventListener('slideleave', event => {
    if (event.detail === slide) reset();
  });
})();
