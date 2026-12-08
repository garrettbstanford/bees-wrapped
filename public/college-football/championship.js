(() => {
  const slide = document.querySelector('.s-championship');
  if (!slide) return;
  const season = window.footballSeason;
  const frame = slide.closest('.frame');
  const demo = window.footballHonorsPreview;
  const chapter = demo || season.championship;

  const types = ['rank', 'national', 'conference', 'bowl'];
  const validText = value => typeof value === 'string' && value.trim();
  const honors = (Array.isArray(chapter?.honors) ? chapter.honors : [])
    .filter(honor => types.includes(honor?.type) && validText(honor.name) && validText(honor.title))
    .sort((first, second) => types.indexOf(first.type) - types.indexOf(second.type));
  if (!honors.length) {
    slide.remove();
    return;
  }

  const base = document.currentScript.src;
  const asset = path => new URL(path, base).href;
  if (demo) {
    frame.classList.add('indiana-honors-preview');
    frame.querySelector('.shared-pill').textContent = 'Championship preview';
    document.title = 'Indiana Football · Season Honors';
    const school = document.createElement('p');
    school.className = 'honors-demo-school';
    school.textContent = 'Indiana Football';
    frame.querySelector('.top').prepend(school);
  }
  if (chapter.background) {
    slide.style.setProperty('--honors-background', `url("${asset(chapter.background)}")`);
  }

  const record = slide.querySelector('.honors-record');
  if (validText(chapter.record)) {
    const result = document.createElement('strong');
    result.textContent = chapter.record;
    record.append(result, 'Season record');
    record.hidden = false;
  }
  function addCredit(text, source, suffix) {
    const paragraph = document.createElement('p');
    const link = document.createElement('a');
    link.textContent = text;
    link.href = asset(source);
    link.target = '_blank';
    link.rel = 'noopener';
    paragraph.append(link);
    if (suffix) paragraph.append(' · ', suffix);
    return paragraph;
  }

  const stage = slide.querySelector('.honors-stage');
  const pages = honors.map(honor => {
    const page = document.createElement('div');
    page.className = 'honors-panel';
    page.hidden = true;
    const heading = document.createElement('h2');
    heading.className = 'honors-heading';
    heading.setAttribute('aria-label', `${honor.type === 'rank' ? '' : 'Your '}${honor.name} ${honor.title}`);
    const label = document.createElement('span');
    label.className = 'honors-label';
    label.textContent = `${honor.type === 'rank' ? '' : 'Your '}${honor.name}`;
    label.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong');
    title.setAttribute('aria-hidden', 'true');
    heading.style.setProperty('--honors-title-size', `${Math.min(16.7, 160 / honor.title.length)}cqw`);
    Array.from(honor.title).forEach((character, index) => {
      const letter = document.createElement('span');
      letter.textContent = character === ' ' ? '\u00a0' : character;
      letter.style.setProperty('--letter-index', index);
      title.append(letter);
    });
    heading.append(label, title);
    page.append(heading);

    const photo = honor.photo || chapter.photo;
    if (photo) {
      const image = document.createElement('img');
      image.className = 'honors-photo';
      image.src = asset(photo);
      image.alt = honor.photo ? honor.photoAlt || '' : chapter.photoAlt || '';
      image.decoding = 'async';
      image.loading = honor === honors[0] ? 'eager' : 'lazy';
      image.addEventListener('error', () => image.remove(), { once:true });
      page.append(image);
    }
    if (validText(honor.detail)) {
      const detail = document.createElement('p');
      detail.className = 'honors-detail';
      detail.textContent = honor.detail;
      page.append(detail);
    }
    if (honor === honors[0]) page.hidden = false;
    return page;
  });
  stage.append(...pages);

  const credits = new Map();
  for (const {photo, photoCredit, photoSource} of [chapter, ...honors]) {
    if (photo && photoCredit && photoSource) credits.set(photoSource, photoCredit);
  }
  if (credits.size) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Season honors photos';
    details.append(summary);
    for (const [source, credit] of credits) details.append(addCredit(credit, source));
    if (demo) details.append(addCredit('Photo license', demo.photoLicense));
    document.querySelector('#media-credits .credits-panel').append(details);
  }

  if (demo) {
    const credit = addCredit(demo.photoCredit, demo.photoSource);
    credit.className = 'honors-demo-credit';
    const license = document.createElement('a');
    license.href = demo.photoLicense;
    license.textContent = 'License';
    license.target = '_blank';
    license.rel = 'noopener';
    credit.append(' · ', license);
    slide.append(credit);
  }

  if (honors.length > 1) {
    const nav = slide.querySelector('.honors-nav');
    const [previous, next] = nav.querySelectorAll('button');
    const dots = honors.map(({name, title}) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', `${name} ${title}`);
      return dot;
    });
    nav.querySelector('.honors-dots').append(...dots);
    nav.hidden = false;
    let current = 0;
    function show(index) {
      current = (index + pages.length) % pages.length;
      pages.forEach((page, i) => { page.hidden = i !== current; });
      dots.forEach((dot, i) => dot.setAttribute('aria-current', String(i === current)));
    }

    previous.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    dots.forEach((dot, index) => dot.addEventListener('click', () => show(index)));
    show(0);

    let start;
    frame.addEventListener('pointerdown', event => {
      if (slide.classList.contains('active') && event.isPrimary && event.button === 0 && slide.contains(event.target)) {
        start = { id:event.pointerId, x:event.clientX, y:event.clientY };
      }
    });
    frame.addEventListener('pointercancel', event => { if (start?.id === event.pointerId) start = null; });
    frame.addEventListener('pointerup', event => {
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (!slide.classList.contains('active') || Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      event.preventDefault();
      show(current + (dx < 0 ? 1 : -1));
    });
    document.addEventListener('keydown', event => {
      if (!slide.classList.contains('active') || event.altKey || event.metaKey || event.ctrlKey ||
          document.querySelector('dialog[open]') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    });
  }

  const confetti = slide.querySelector('.honors-confetti');
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement('i');
    piece.style.cssText = `--x:${(i * 37) % 100}%;--drift:${(i * 17) % 44 - 22}cqw;--spin:${i % 2 ? 420 : -425}deg;--delay:${(i * 37) % 1900}ms;--fall:${3300 + (i * 59) % 1850}ms`;
    confetti.append(piece);
  }
  const canvas = slide.querySelector('.honors-fireworks');
  const scene = window.createStadiumFireworks(canvas, [
    { time:.95, x:.21, y:.25, size:.29, kind:'chrysanthemum', color:0 },
    { time:1.5, x:.79, y:.28, size:.31, kind:'peony', color:1, pistil:2 },
    { time:2.7, x:.49, y:.20, size:.34, kind:'willow', color:2 },
    { time:3.75, x:.80, y:.38, size:.22, kind:'peony', color:0 },
  ], { colors:demo ? ['255,221,159','255,241,198','255,104,122'] : season.colors.fireworks, distant:true });
  if (scene) {
    const repaint = window.storyTheme.animateScene(slide, (clock, before) => scene.paint(clock, before, () => {}), scene.end);
    new ResizeObserver(() => { scene.resize(); repaint(); }).observe(canvas);
    scene.ready.then(repaint);
  }
})();
