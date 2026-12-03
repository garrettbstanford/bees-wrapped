// Capture real activations, including keyboard presses and taps on a button's icon.
document.addEventListener('click', event => {
  if (!event.isTrusted || event.button !== 0) return;
  const control = event.target.closest('button, a[href], input[type="radio"], [role="button"]');
  if (control && !control.matches(':disabled, [aria-disabled="true"]')) {
    navigator.vibrate?.(12);
  }
}, { capture: true });

const pressFeedbackPage = document.querySelector('.page');
if (pressFeedbackPage) {
  const pressable = 'button, a[href], label:has(input:is([type="checkbox"], [type="radio"]))';
  const pressedControls = new Map();
  const releaseTimers = new WeakMap();

  pressFeedbackPage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || event.button !== 0 || !event.isPrimary) return;
    const control = event.target.closest(pressable);
    const activator = control?.control ?? control;
    if (!activator || activator.matches(':disabled, [aria-disabled="true"]')) return;

    clearTimeout(releaseTimers.get(control));
    pressedControls.set(event.pointerId, control);
    control.classList.add('is-pressed');
  });

  window.addEventListener('pointerup', event => {
    const control = pressedControls.get(event.pointerId);
    if (!control) return;
    pressedControls.delete(event.pointerId);
    releaseTimers.set(control, setTimeout(() => control.classList.remove('is-pressed'), 100));
  });

  window.addEventListener('pointercancel', event => {
    pressedControls.get(event.pointerId)?.classList.remove('is-pressed');
    pressedControls.delete(event.pointerId);
  });
}
