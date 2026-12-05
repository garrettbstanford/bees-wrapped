// Capture real activations, including keyboard presses and taps on a button's icon.
document.addEventListener('click', event => {
  if (!event.isTrusted || event.button !== 0) return;
  const control = event.target.closest('button, a[href], input[type="radio"], [role="button"]');
  if (control && !control.matches(':disabled, [aria-disabled="true"]')) {
    navigator.vibrate?.(12);
  }
}, { capture: true });

// Press feedback, on the schools pages and in the recap: a control shows its press (.is-pressed) the moment a finger
// or the mouse comes down on it, since touch browsers can hold :active back until the tap ends and then flash it. A
// quick tap is held down until the squeeze has played out (--press-in, styles.css and for-schools.css), so it always
// animates in, then the control springs back. A drag that turns into a scroll lets go at once. A control whose own
// script stops the press (preventDefault) is left alone.
const pressRoots = document.querySelectorAll('.page, .football, main.finale');
if (pressRoots.length) {
  const pressable = 'button, a[href], [role="button"], label:has(input:is([type="checkbox"], [type="radio"]))';
  const pressedControls = new Map();
  const pressedAt = new WeakMap();
  const releaseTimers = new WeakMap();
  const pressTime = () => {
    const value = getComputedStyle(document.documentElement).getPropertyValue('--press-in').trim();
    const time = parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
    return Number.isFinite(time) ? time : 200;
  };

  for (const root of pressRoots) {
    root.addEventListener('pointerdown', event => {
      if (event.defaultPrevented || event.button !== 0 || !event.isPrimary) return;
      const control = event.target.closest(pressable);
      const activator = control?.control ?? control;
      if (!activator || activator.matches(':disabled, [aria-disabled="true"]')) return;

      clearTimeout(releaseTimers.get(control));
      pressedControls.set(event.pointerId, control);
      pressedAt.set(control, performance.now());
      control.classList.add('is-pressed');
    });
  }

  window.addEventListener('pointerup', event => {
    const control = pressedControls.get(event.pointerId);
    if (!control) return;
    pressedControls.delete(event.pointerId);
    const held = performance.now() - (pressedAt.get(control) ?? 0);
    releaseTimers.set(control, setTimeout(() => control.classList.remove('is-pressed'), Math.max(0, pressTime() - held) + 40));
  });

  window.addEventListener('pointercancel', event => {
    pressedControls.get(event.pointerId)?.classList.remove('is-pressed');
    pressedControls.delete(event.pointerId);
  });
}
