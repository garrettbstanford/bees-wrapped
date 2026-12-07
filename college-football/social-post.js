(() => {
  const slide = document.querySelector('.s-social');
  const season = window.footballSeason;
  const post = season.socialPost;
  if (!post) {
    slide.remove();
    return;
  }

  const asset = path => new URL(path, document.currentScript.src).href;
  const find = selector => slide.querySelector(selector);
  const number = new Intl.NumberFormat('en-US');
  const avatar = find('.social-avatar');
  const emblem = season.artwork.emblem || season.artwork.openingEmblem;
  if (emblem) {
    avatar.src = asset(emblem);
    avatar.hidden = false;
  }
  find('.social-handle').textContent = '@' + post.handle;
  const image = find('.social-image');
  image.src = asset(post.image);
  image.alt = post.imageAlt;
  const caption = find('.social-caption');
  caption.textContent = post.caption || '';
  caption.hidden = !post.caption;
  for (const [selector, count] of [['.social-likes', post.likes], ['.social-comment-count', post.comments]]) {
    const wheel = find(selector);
    wheel.dataset.value = count;
    wheel.textContent = number.format(count);
    wheel.parentElement.style.setProperty('--metric-digits', Math.max(5, wheel.textContent.length));
    wheel.style.setProperty('--count-digits', String(count).length);
  }
  const original = find('.social-original');
  original.href = post.url;
  original.setAttribute('aria-label', 'See original post on ' + post.platform);

  let letterIndex = 0;
  const title = find('h2');
  for (const line of title.children) {
    line.replaceChildren(...Array.from(line.textContent, character => {
      if (character === ' ') return character;
      const letter = document.createElement('span');
      letter.className = 'opening-letter';
      letter.style.setProperty('--i', letterIndex++);
      letter.textContent = character;
      return letter;
    }));
  }

  const titleLayout = new ResizeObserver(centerTitle);
  function centerTitle() {
    const centerOffset = (slide.clientHeight - title.offsetHeight) / 2 - title.offsetTop;
    title.style.setProperty('--title-from-y', `${centerOffset}px`);
  }
  for (const target of [slide, title, find('.social-card')]) titleLayout.observe(target);
  centerTitle();

  const glow = find('.social-reveal-glow');
  glow.addEventListener('animationstart', event => {
    if (event.animationName === 'social-reveal-hit') window.sound?.effect('stadiumHit', glow);
  });

  const hearts = find('.social-hearts');
  const streams = ['left', 'right'].map(side => {
    const stream = document.createElement('div');
    stream.className = 'social-heart-stream social-hearts-' + side;
    for (let i = 0; i < 17; i++) {
      const heart = find('.social-toolbar-heart').cloneNode(true);
      heart.removeAttribute('class');
      heart.style.setProperty('--heart-x', (i * 37 % 67) + '%');
      heart.style.setProperty('--heart-delay', (i * .115 + (side === 'right' ? .06 : 0)) + 's');
      heart.style.setProperty('--heart-size', (13 + (i * 7 % 19)) + 'px');
      heart.style.setProperty('--heart-life', (1.85 + (i % 5) * .18) + 's');
      heart.style.setProperty('--heart-height', (46 + (i * 7 % 22)) + 'cqh');
      heart.style.setProperty('--drift', (-15 + (i * 13 % 29)) + 'px');
      stream.append(heart);
    }
    return stream;
  });
  hearts.append(...streams);

  // Let the shared reel clock see the reveal start after the loading curtain clears.
  const root = document.documentElement;
  const loading = new MutationObserver(ready);
  function ready() {
    if (root.classList.contains('is-loading')) return;
    slide.classList.add('is-social-ready');
    loading.disconnect();
  }
  loading.observe(root, { attributes:true, attributeFilter:['class'] });
  ready();
})();
