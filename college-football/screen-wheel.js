// The quote page's wheel of recap screens. The screens tilt away from the one in the middle (by a scroll-driven
// animation in for-schools.css, or here where the browser has none), the middle screen's description shows under
// the wheel, and a tap on a screen beside the middle brings it to the middle. A tap on the middle screen, or a key
// press on any screen, adds or removes it; pricing.js counts the selection. The last card adds custom screens, each
// a copy of the wheel's template with the school's description in its notes field.
(() => {
  // [progress across the wheel, drop in px, tilt in degrees, scale, opacity], as in @keyframes screen-wheel.
  const keyframes = [[0, 30, 9, .8, .5], [.25, 7, 4.5, .9, .8], [.5, 0, 0, 1, 1], [.75, 7, -4.5, .9, .8], [1, 30, -9, .8, .5]];
  // Keeps the quote under the API's 100 screen requests, with the standard screens.
  const maxCustomScreens = 80;
  const fitsContent = window.CSS?.supports?.('field-sizing', 'content');
  let stop = () => {};
  let serial = 0;

  function pose(progress) {
    const p = Math.max(0, Math.min(1, progress));
    const next = keyframes.findIndex(([at]) => at >= p);
    const [from, to] = next < 1 ? [keyframes[0], keyframes[0]] : [keyframes[next - 1], keyframes[next]];
    const t = to[0] === from[0] ? 0 : (p - from[0]) / (to[0] - from[0]);
    return from.map((value, index) => value + (to[index] - value) * t);
  }

  function mount() {
    stop();
    const wheel = document.querySelector('.screen-wheel');
    if (!wheel) return;
    let cards = [...wheel.querySelectorAll('.screen-card')];
    const addCard = wheel.querySelector('.add-screen-card');
    const addNote = addCard?.querySelector('.add-screen-note');
    const addButton = addCard?.querySelector('.add-screen-button');
    const template = wheel.querySelector('.custom-screen-template');
    const caption = wheel.parentElement.querySelector('.screen-wheel-caption');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const scrollDriven = window.CSS?.supports?.('animation-timeline: view()');
    const listeners = new AbortController();
    const { signal } = listeners;
    let centers = [];
    let centered;
    let frame = 0;

    function measure() {
      centers = cards.map(card => card.offsetLeft + card.offsetWidth / 2);
      schedule();
    }

    function tilt(middle) {
      const span = wheel.clientWidth + (cards[0]?.offsetWidth || 0);
      cards.forEach((card, index) => {
        if (scrollDriven || motion.matches) {
          card.style.removeProperty('transform');
          card.style.removeProperty('opacity');
          return;
        }
        const [, drop, angle, scale, opacity] = pose(.5 - (centers[index] - middle) / span);
        card.style.transform = `translateY(${drop.toFixed(1)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        card.style.opacity = opacity.toFixed(3);
      });
    }

    function update() {
      frame = 0;
      const middle = wheel.scrollLeft + wheel.clientWidth / 2;
      tilt(middle);
      let nearest = 0;
      centers.forEach((center, index) => {
        if (Math.abs(center - middle) < Math.abs(centers[nearest] - middle)) nearest = index;
      });
      if (cards[nearest] === centered) return;
      centered?.classList.remove('is-centered');
      centered = cards[nearest];
      centered.classList.add('is-centered');
      caption.textContent = centered.querySelector('.screen-description').textContent;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function bringToMiddle(card, instant) {
      wheel.scrollTo({
        left: card.offsetLeft + card.offsetWidth / 2 - wheel.clientWidth / 2,
        behavior: instant || motion.matches ? 'auto' : 'smooth',
      });
    }

    function fit(note) {
      if (fitsContent) return;
      note.style.height = 'auto';
      note.style.height = `${note.scrollHeight + note.offsetHeight - note.clientHeight}px`;
    }

    function customCards() {
      return [...wheel.querySelectorAll('.custom-screen-card')];
    }

    function updateAddButton() {
      if (addButton) addButton.disabled = !addNote.value.trim() || customCards().length >= maxCustomScreens;
    }

    // Custom screens are numbered in wheel order, and renumbered when one is removed.
    function nameCustomScreens() {
      customCards().forEach((card, index) => {
        const name = `Custom screen ${index + 1}`;
        card.querySelector('input').value = name;
        card.querySelector('.screen-name').textContent = name;
        card.querySelector('.screen-note').setAttribute('aria-label', `Description of ${name}`);
        card.querySelector('.remove-custom-screen').setAttribute('aria-label', `Remove ${name}`);
      });
    }

    function screensChanged() {
      cards = [...wheel.querySelectorAll('.screen-card')];
      measure();
      updateAddButton();
      wheel.dispatchEvent(new Event('screens-changed', { bubbles: true }));
    }

    function addCustomScreen() {
      const description = addNote.value.trim();
      if (!description || !template || customCards().length >= maxCustomScreens) return;
      const card = template.content.firstElementChild.cloneNode(true);
      const id = `custom-screen-${++serial}`;
      card.querySelector('.screen-name').id = `${id}-name`;
      card.querySelector('.screen-description').id = `${id}-description`;
      card.querySelector('input').setAttribute('aria-labelledby', `${id}-name`);
      card.querySelector('input').setAttribute('aria-describedby', `${id}-description`);
      const note = card.querySelector('.screen-note');
      note.value = description;
      card.classList.add('is-new');
      card.addEventListener('animationend', () => card.classList.remove('is-new'), { once: true });
      const hadFocus = addCard.contains(document.activeElement);
      addCard.before(card);
      addNote.value = '';
      fit(addNote);
      nameCustomScreens();
      fit(note);
      // The new screen takes the add card's place in the middle; the add card waits beside it for the next one.
      bringToMiddle(card, true);
      screensChanged();
      if (hadFocus) card.querySelector('input').focus({ preventScroll: true });
    }

    function removeCustomScreen(card) {
      const next = card.nextElementSibling;
      const hadFocus = card.contains(document.activeElement);
      card.remove();
      nameCustomScreens();
      bringToMiddle(next, true);
      screensChanged();
      if (hadFocus) next.querySelector('input, .screen-note')?.focus({ preventScroll: true });
    }

    wheel.addEventListener('scroll', schedule, { passive: true, signal });
    wheel.addEventListener('click', event => {
      const card = event.target.closest('.screen-card');
      if (!card) return;
      // Keyboard activation (detail 0) always toggles; the focused screen is already on its way to the middle.
      if (card !== centered && event.detail !== 0) {
        event.preventDefault();
        bringToMiddle(card);
        return;
      }
      if (event.target.closest('.remove-custom-screen')) removeCustomScreen(card);
      else if (event.target.closest('.add-screen-button')) addCustomScreen();
      else if (card === addCard && !event.target.closest('textarea')) addNote.focus({ preventScroll: true });
    }, { signal });
    wheel.addEventListener('input', event => {
      if (!event.target.matches('.screen-note')) return;
      fit(event.target);
      if (event.target === addNote) updateAddButton();
    }, { signal });
    wheel.addEventListener('focusin', event => {
      const card = event.target.closest('.screen-card');
      if (card && card !== centered) bringToMiddle(card);
    }, { signal });
    wheel.addEventListener('change', event => {
      event.target.closest('.screen-card')?.classList.add('is-changed');
    }, { signal });
    motion.addEventListener('change', schedule, { signal });
    const resize = 'ResizeObserver' in window ? new ResizeObserver(measure) : null;
    resize?.observe(wheel);
    if (!resize) window.addEventListener('resize', measure, { signal });
    measure();
    updateAddButton();
    wheel.querySelectorAll('.screen-note').forEach(fit);

    stop = () => {
      listeners.abort();
      resize?.disconnect();
      cancelAnimationFrame(frame);
    };
  }

  document.addEventListener('school-content-changed', mount);
  mount();
})();
