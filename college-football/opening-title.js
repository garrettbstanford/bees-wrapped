// The opening's first look. On a black screen "Year in Review" builds at the center a letter at a time, then
// shrinks up into its place while the fan's name, the team tag, the sky and the rest of the opening come up around it
// (football.css, "First look"). This script splits those words into letters and measures the move from the center;
// loading.css holds the motion until the loading screen has gone. It plays once per visit, as the page opens: not
// for reduced motion or a shared link, and not when the opening comes back after the story. The letters stay split
// afterwards (each line keeps its width to within a pixel). Runs after season.js has written the name in.
(() => {
  const root = document.documentElement;
  const frame = document.getElementById('frame');
  const title = frame?.querySelector('.opening-title');
  if (!title || !root.classList.contains('is-loading') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Screen readers get the title whole, as one sentence; the letters are for the eye.
  title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter() : null;   // keeps accents on their letters
  const letters = [];
  for (const line of title.children) {
    if (!line.matches('.opening-title-lead, strong')) continue;   // not the fan's name or the team tag
    const words = line.textContent.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    line.replaceChildren(...words.flatMap((word, n) => {
      const box = document.createElement('span');
      box.className = 'title-word';
      box.setAttribute('aria-hidden', 'true');
      for (const character of segmenter ? Array.from(segmenter.segment(word), part => part.segment) : word) {
        const letter = document.createElement('span');
        letter.className = 'title-letter';
        letter.dataset.letter = character;   // its accent tint as it lands (football.css)
        letter.textContent = character;
        letter.style.setProperty('--i', letters.length);
        letters.push(letter);
        box.append(letter);
      }
      return n ? [' ', box] : [box];
    }));
  }
  if (!letters.length) return;
  // A longer title builds a little faster, so the letters never take much more than half a second.
  frame.style.setProperty('--title-letters', letters.length);
  frame.style.setProperty('--title-step', `${Math.min(30, 500 / letters.length).toFixed(1)}ms`);

  // Where the words start: centered on the screen and a size up. Offsets ignore transforms (the title's own, and
  // any scaling of the whole frame), so this can measure while the title is already moved.
  const picker = title.closest('.picker');
  const offset = el => {
    let x = 0, y = 0;
    for (let node = el; node && node !== picker; node = node.offsetParent) { x += node.offsetLeft; y += node.offsetTop; }
    return [x, y];
  };
  const place = () => {
    const [ox, oy] = offset(title);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const letter of letters) {
      const [x, y] = offset(letter);
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + letter.offsetWidth); bottom = Math.max(bottom, y + letter.offsetHeight);
    }
    const width = picker.clientWidth, height = picker.clientHeight;
    if (!width || right <= left) return;
    const scale = Math.min(1.4, width * .84 / (right - left), height * .5 / (bottom - top));
    // The title scales from its top left corner, so the center of the letters lands on the center of the screen.
    const x = width / 2 - ox - ((left + right) / 2 - ox) * scale;
    const y = height / 2 - oy - ((top + bottom) / 2 - oy) * scale;
    title.style.setProperty('--title-from-x', `${x.toFixed(1)}px`);
    title.style.setProperty('--title-from-y', `${y.toFixed(1)}px`);
    title.style.setProperty('--title-from-scale', scale.toFixed(3));
  };

  // Measured once the title's typeface is in (the loading screen waits for it too) and the page's scripts have run,
  // so app.js has opened the opening (it doesn't on a shared link). If the loading screen has already gone, the
  // opening shows as it is.
  const typeface = document.fonts ? document.fonts.load('italic 900 16px Barlow').catch(() => {}) : null;
  const parsed = new Promise(done => document.readyState === 'loading'
    ? document.addEventListener('DOMContentLoaded', done, { once: true }) : done());
  Promise.all([typeface, parsed]).then(() => {
    if (!root.classList.contains('is-loading') || !frame.classList.contains('is-picking')) return;
    place();
    frame.classList.add('title-intro');
    const resize = new ResizeObserver(place);
    resize.observe(picker);
    // The start button is hidden until its entrance, which drops the focus app.js gave it, so it gets it back.
    const choices = frame.querySelector('.choices');
    const settled = event => {
      if (event.target !== choices) return;
      choices.removeEventListener('animationend', settled);
      resize.disconnect();
      if (document.activeElement === document.body) choices.querySelector('.choice')?.focus({ preventScroll: true });
    };
    choices?.addEventListener('animationend', settled);
    // Leaving for the story ends it for good, once the opening has faded out (.opening-leaving, below): back at the
    // opening, the plain entrance plays.
    const leave = new MutationObserver(() => {
      if (frame.matches('.is-picking, .opening-leaving')) return;
      leave.disconnect();
      resize.disconnect();
      frame.classList.remove('title-intro');
    });
    leave.observe(frame, { attributes: true, attributeFilter: ['class'] });
  });
})();

// Leaving. Start fades the opening out (football.css), and
// whatever was moving on it carries on as it fades, rather than stopping short: .opening-leaving keeps the opening's
// animations in football.css on from the moment the frame stops picking until the fade has finished. Its observer is
// set up here, ahead of the scripts after this one, so the class is on before anything they do can restyle the page.
// The exception is the team tag's swap of its words for the football (football.css, --strike): one already under way
// plays out, but one that hasn't begun doesn't start on the way out. Its parts are held on their clock instead,
// which between swaps shows the tag at rest, as it was.
(() => {
  const frame = document.getElementById('frame');
  const picker = frame?.querySelector('.picker');
  if (!picker) return;
  const tag = picker.querySelector('.opening-team');
  const SWAP = /^opening-team-(label|strike|ball|fill)$/, SWAP_ENDS = .14;   // the swap's keyframes are done by 14%
  let picking = frame.classList.contains('is-picking'), leaving = 0;
  new MutationObserver(() => {
    if (frame.classList.contains('is-picking') === picking) return;
    picking = !picking;
    const run = ++leaving;
    if (picking) return frame.classList.remove('opening-leaving');
    frame.classList.add('opening-leaving');
    // The picker's own transitions; reading them brings the styles up to date, with the class already on
    const fades = picker.getAnimations().filter(fade => 'transitionProperty' in fade).map(fade => fade.finished.catch(() => {}));
    const swap = tag ? tag.getAnimations({ subtree: true }).filter(part => SWAP.test(part.animationName)) : [];
    const into = swap[0]?.effect.getComputedTiming().progress;   // null before the first
    if (!(into > 0 && into < SWAP_ENDS)) swap.forEach(part => part.pause());
    Promise.all(fades).then(() => { if (run === leaving) frame.classList.remove('opening-leaving'); });
  }).observe(frame, { attributes: true, attributeFilter: ['class'] });
})();
