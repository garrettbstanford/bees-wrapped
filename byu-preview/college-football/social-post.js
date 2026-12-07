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
  find('.social-platform').textContent = post.platform;
  const image = find('.social-image');
  image.src = asset(post.image);
  image.alt = post.imageAlt;
  const caption = find('.social-caption');
  caption.textContent = post.caption || '';
  caption.hidden = !post.caption;
  find('.social-likes').textContent = number.format(post.likes);
  find('.social-comment-count').textContent = number.format(post.comments);
  if (post.platform === 'X') find('.social-comment-label').textContent = 'Replies';
  const original = find('.social-original');
  original.href = post.url;
  original.setAttribute('aria-label', 'View original post on ' + post.platform);

  const hearts = find('.social-hearts');
  const streams = ['left', 'right'].map(side => {
    const stream = document.createElement('div');
    stream.className = 'social-heart-stream social-hearts-' + side;
    for (let i = 0; i < 17; i++) {
      const heart = document.createElement('span');
      heart.textContent = '♥︎';
      heart.style.setProperty('--heart-x', (i * 37 % 67) + '%');
      heart.style.setProperty('--heart-delay', (1.13 + i * .14 + (side === 'right' ? .09 : 0)) + 's');
      heart.style.setProperty('--heart-size', (10 + (i * 7 % 17)) + 'px');
      heart.style.setProperty('--heart-life', (2.65 + (i % 5) * .16) + 's');
      heart.style.setProperty('--heart-drift', (-18 + (i * 13 % 39)) + 'px');
      stream.append(heart);
    }
    return stream;
  });
  hearts.append(...streams);
})();
