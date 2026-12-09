// Measure the two title lines for their move from the center of the cover.
(() => {
  const root = document.documentElement;
  const frame = document.getElementById('frame');
  const title = frame?.querySelector('.opening-title');
  if (!title || !root.classList.contains('is-loading') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Screen readers get the title whole, as one sentence; the letters are for the eye.
  title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
  const segmenter = window.Intl?.Segmenter ? new Intl.Segmenter() : null;   // keeps accents on their letters
  const lines = [...title.querySelectorAll('.opening-title-lead, strong')];
  let count = 0;
  for (const line of lines) {
    const value = line.textContent.trim();
    const characters = segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);
    const text = document.createDocumentFragment();
    for (const character of characters) {
      if (/\s/.test(character)) { text.append(character); continue; }
      const letter = document.createElement('span');
      letter.className = 'title-letter';
      letter.textContent = character;
      letter.style.setProperty('--i', count++);
      text.append(letter);
    }
    line.setAttribute('aria-hidden', 'true');
    line.replaceChildren(text);
  }
  if (!count) return;
  frame.style.setProperty('--title-letters', count);
  frame.style.setProperty('--title-step', `${Math.min(30, 500 / count).toFixed(1)}ms`);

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
    for (const line of lines) {
      const [x, y] = offset(line);
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + line.offsetWidth); bottom = Math.max(bottom, y + line.offsetHeight);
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
    const choices = frame.querySelector('.choices');
    const settled = event => {
      if (event.target !== choices) return;
      choices.removeEventListener('animationend', settled);
      resize.disconnect();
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
// animations in football.css on from the moment startStory swaps the two classes until the fade has finished.
// The exception is the team tag's swap of its words for the football (football.css, --strike): one already under way
// plays out, but one that hasn't begun doesn't start on the way out. Its parts are held on their clock instead,
// which between swaps shows the tag at rest, as it was.
(() => {
  const frame = document.getElementById('frame');
  const picker = frame?.querySelector('.picker');
  if (!picker) return;
  const tag = picker.querySelector('.opening-team');
  const glintClock = window.storyTheme.createChapterClock();
  const syncGlint = () => glintClock.play(frame.classList.contains('is-picking') && !document.hidden);
  document.addEventListener('visibilitychange', syncGlint);
  syncGlint();
  const SWAP = /^opening-team-(label|strike|ball|fill)$/, SWAP_ENDS = .14;   // the swap's keyframes are done by 14%
  let picking = frame.classList.contains('is-picking'), leaving = 0;
  new MutationObserver(() => {
    syncGlint();
    if (frame.classList.contains('is-picking') === picking) return;
    picking = !picking;
    const run = ++leaving;
    if (picking) return frame.classList.remove('opening-leaving');
    const fade = picker.getAnimations().find(animation => animation.animationName === 'opening-cover-out');
    const swap = tag ? tag.getAnimations({ subtree: true }).filter(part => SWAP.test(part.animationName)) : [];
    const into = swap[0]?.effect.getComputedTiming().progress;   // null before the first
    if (!(into > 0 && into < SWAP_ENDS)) swap.forEach(part => part.pause());
    const finish = () => { if (run === leaving) frame.classList.remove('opening-leaving'); };
    if (fade) fade.finished.then(finish, finish);
    else finish();
  }).observe(frame, { attributes: true, attributeFilter: ['class'] });

  // The name's glint (football.css, opening-name-glint) is one crossing, played again here every 9 s while the
  // opening stays up. As an animation looping through its own long rest, it kept the page working out a frame
  // sixty times a second for a glint that moves for a second and a half.
  const GLINT_EVERY = 9000;
  let glint = 0;
  picker.addEventListener('animationend', event => {
    if (event.animationName !== 'opening-name-glint') return;
    // The crossing that ended is the one played again. Once the opening has gone it is cancelled (idle), and an
    // opening shown again has a crossing of its own, still to come after its delay, that this timer leaves alone.
    const crossing = event.target.getAnimations().find(animation => animation.animationName === 'opening-name-glint');
    glintClock.cancel(glint);
    glint = glintClock.after(() => {
      if (!crossing || crossing.playState === 'idle' || !frame.classList.contains('is-picking')) return;
      crossing.play();
      crossing.currentTime = crossing.effect.getComputedTiming().delay;   // straight in: its delay was for the first
    }, GLINT_EVERY - event.elapsedTime * 1000);
  });
})();
