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
  const frame = slide.closest('.frame');
  const card = find('.social-card');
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
  const metrics = find('.social-metrics');
  for (const [selector, count, minimum] of [['.social-likes', post.likes, 100], ['.social-comment-count', post.comments, 1]]) {
    const wheel = find(selector);
    if (count < minimum) {
      wheel.closest('div').remove();
      continue;
    }
    wheel.dataset.value = count;
    wheel.textContent = number.format(count);
    wheel.parentElement.style.setProperty('--metric-digits', Math.max(5, wheel.textContent.length));
    wheel.style.setProperty('--count-digits', String(count).length);
  }
  if (!metrics.children.length) metrics.remove();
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
  for (const target of [slide, title, card]) titleLayout.observe(target);
  centerTitle();

  for (const event of ['pointerdown', 'click', 'wheel']) {
    caption.addEventListener(event, e => {
      if (caption.scrollHeight > caption.clientHeight) e.stopPropagation();
    });
  }

  if (post.video) {
    const video = document.createElement('video');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const defaultDuration = Number(slide.dataset.duration);
    let resumeOnUnpause = false;
    // The card starts its own media after the reveal. Keep it out of the chapter video clock.
    video.setAttribute('data-entry-clip', '');
    video.setAttribute('aria-label', post.imageAlt);
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.poster = image.src;
    video.src = asset(post.video);
    for (const event of ['pointerdown', 'click']) video.addEventListener(event, e => e.stopPropagation());
    video.addEventListener('error', () => { video.hidden = true; });
    // The clip takes its controls once it knows its length, long before it shows, or as it shows if that comes first.
    // Given them as it set out to load, Chrome's own controls put up their loading spinner, unseen, and the spinner
    // listens for the turns of animations: from then on the browser stopped on the page's main thread at every turn of
    // every endless animation in every chapter, for the rest of the visit.
    video.addEventListener('loadedmetadata', () => {
      video.controls = true;
      // Leave time for the 3.13-second reveal and a beat after the clip.
      if (Number.isFinite(video.duration)) slide.dataset.duration = Math.max(defaultDuration, Math.ceil(video.duration * 1000) + 4500);
    });
    // The clip waits unseen over the picture (social-post.css) rather than out of the page, so the page sets out its
    // player once, as it loads, and not in the middle of the reveal, where that held up the hearts and the counts.
    image.after(video);

    function showVideo() {
      if (video.error || !slide.classList.contains('active')) return;
      video.controls = true;
      video.classList.add('is-shown');
      if (!reducedMotion.matches) {
        if (frame.classList.contains('paused')) resumeOnUnpause = true;
        else video.play().catch(() => {});
      }
    }
    card.addEventListener('animationend', event => {
      if (event.animationName === 'social-shine') showVideo();
    });
    frame.addEventListener('slideenter', event => {
      if (event.detail === slide && reducedMotion.matches) showVideo();
    });
    frame.addEventListener('slideleave', event => {
      if (event.detail !== slide) return;
      resumeOnUnpause = false;
      video.pause();
      video.currentTime = 0;
      video.classList.remove('is-shown');
    });
    new MutationObserver(() => {
      if (video.hidden || !video.classList.contains('is-shown') || !slide.classList.contains('active')) return;
      if (frame.classList.contains('paused')) {
        if (!video.paused) {
          resumeOnUnpause = true;
          video.pause();
        }
      } else if (resumeOnUnpause) {
        resumeOnUnpause = false;
        video.play().catch(() => {});
      }
    }).observe(frame, { attributes:true, attributeFilter:['class'] });
  }

  const glow = find('.social-reveal-glow');
  glow.addEventListener('animationstart', event => {
    if (event.animationName === 'social-reveal-hit') window.sound?.effect('stadiumHit', glow);
  });

  // The hearts that float up both sides are pictures, each red's heart drawn here once with its shadow, which the
  // phone moves and fades as they are. SVG hearts with a shadow filter were moved on its main thread and redrawn,
  // shadow and all, on every frame.
  const hearts = find('.social-hearts');
  const heartShape = new Path2D(document.querySelector('#recap-reaction-heart path').getAttribute('d'));
  // The heart's 24 units and its shadow's reach around them: 4.5 units each side, 1.25 above and 3.5 below. Every
  // unit more is picture the phone blends on every frame for nothing. At the largest heart's size the picture is a
  // whole number of pixels across, so the heart lands exactly where the page places it (social-post.css); rounding
  // its height up only adds room above.
  const heartScale = Math.ceil(33 * 31 * Math.min(3, window.devicePixelRatio || 1) / 24) / 33;   // pixels a unit
  const heartArt = ['#ff708f', '#f42c54', '#ff365b'].map(color => {
    // The shadow is the drop-shadow(0 1px 2px) the hearts had, at the size it has on a middling heart. A canvas
    // shadow of the same blur comes out half as soft as a drop-shadow in Chrome and Firefox, so its blur is doubled.
    const art = document.createElement('canvas');
    art.width = Math.round(33 * heartScale);
    art.height = Math.ceil(28.75 * heartScale);
    const ctx = art.getContext('2d');
    ctx.shadowColor = '#31081385';
    ctx.shadowOffsetY = 1.1 * heartScale;
    ctx.shadowBlur = 4.4 * heartScale;
    ctx.fillStyle = color;
    ctx.scale(heartScale, heartScale);
    ctx.translate(4.5, art.height / heartScale - 27.5);
    ctx.fill(heartShape);
    return art.toDataURL();
  });
  const streams = ['left', 'right'].map(side => {
    const stream = document.createElement('div');
    stream.className = 'social-heart-stream social-hearts-' + side;
    for (let i = 0; i < 17; i++) {
      const heart = new Image();
      heart.alt = '';
      heart.src = heartArt[i % 3];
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
