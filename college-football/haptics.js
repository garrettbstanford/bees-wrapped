// Capture real activations, including keyboard presses and taps on a button's icon.
document.addEventListener('click', event => {
  if (!event.isTrusted || event.button !== 0) return;
  const control = event.target.closest('button, a[href], input[type="radio"], [role="button"]');
  if (control && !control.matches(':disabled, [aria-disabled="true"]')) {
    navigator.vibrate?.(12);
  }
}, { capture: true });

function bindPressFeedback(control) {
  let releaseTimer;
  control.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    clearTimeout(releaseTimer);
    control.classList.add('is-pressed');
  });
  control.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') {
      releaseTimer = setTimeout(() => control.classList.remove('is-pressed'), 100);
    }
  });
  control.addEventListener('pointercancel', () => {
    clearTimeout(releaseTimer);
    control.classList.remove('is-pressed');
  });
}

const headerBackLink = document.querySelector('.site-header .back');
if (headerBackLink) bindPressFeedback(headerBackLink);
