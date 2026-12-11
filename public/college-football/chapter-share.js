(() => {
  const sheet = document.querySelector('#chapter-share');
  const theme = window.storyTheme;
  if (!sheet || !theme) return;
  const find = selector => sheet.querySelector(selector);
  const title = find('[data-share-title]');
  const linkShare = find('[data-share-link]');
  const copyLink = find('[data-copy-link]');
  const imageShare = find('[data-share-image]');
  const saveImage = find('[data-save-image]');
  const story = find('[data-story-options]');
  const preview = find('.chapter-share-preview');
  const notice = find('.chapter-share-notice');
  const manual = find('.chapter-share-manual');
  let selected;
  const blocked = new Set(['opening', 'heroes', 'question', 'thanks', 'locker']);
  theme.isShareableChapter = key => /^[a-z0-9-]{1,24}$/.test(key) && !blocked.has(key);
  theme.chapterShareLink = (key, href) => {
    if (!theme.isShareableChapter(key)) return '';
    const url = new URL(href);
    url.hash = '';
    url.search = '';
    url.searchParams.set('s', key);
    return url.href;
  };

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function contain(ctx, image, left, top, width, height) {
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    ctx.drawImage(image, left + (width - w) / 2, top + (height - h) / 2, w, h);
  }

  // Print only the chosen chapter. Keep existing chapter artwork uncropped and inside the Story safe area.
  async function makeStory(entry, source) {
    const file = await source.file;
    const rows = source.rows;
    if (!file && !rows?.length) return null;
    const imageURL = file && URL.createObjectURL(file);
    let canvas;
    try {
      const image = imageURL && await loadImage(imageURL);
      const W = 1080, H = 1920;
      if (image?.naturalWidth === W && image?.naturalHeight === H) return file;
      const emblem = theme.shareEmblem ? loadImage(theme.shareEmblem).catch(() => null) : null;
      const [logo] = await Promise.all([emblem, document.fonts.ready]);
      if (selected !== entry) return null;
      canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d', { alpha:false });
      if (!ctx) return null;
      const accent = theme.accent || '#ed5d61';
      const paper = theme.paper || '#fff';
      ctx.fillStyle = theme.background || '#16151b';
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W / 2, H * .54, 55, W / 2, H * .54, 790);
      glow.addColorStop(0, accent);
      glow.addColorStop(1, 'transparent');
      ctx.globalAlpha = .22;
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      function ink(text, y, size, color = paper, weight = '800') {
        ctx.fillStyle = color;
        ctx.font = `${weight} ${size}px Barlow, sans-serif`;
        ctx.fillText(String(text), W / 2, y, 880);
      }
      if (logo) contain(ctx, logo, 360, 225, 360, 132);
      else ink(theme.team, 329, 65);
      ink(entry.title.toUpperCase(), 437, 72, paper, 'italic 900');
      if (image) contain(ctx, image, 88, 488, W - 176, 1055);
      else {
        rows.forEach(([value, label], i) => {
          const y = 900 + (i - (rows.length - 1) / 2) * 285;
          ink(value, y, 152, accent, 'italic 900');
          ink(label, y + 72, 49);
        });
      }
      ink(theme.subtitle.toUpperCase(), 1660, 41);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      return blob && new File([blob], `${entry.key}-instagram-story.png`, { type:'image/png' });
    } finally {
      if (imageURL) URL.revokeObjectURL(imageURL);
      if (canvas) canvas.width = canvas.height = 0;
    }
  }

  function updateImageActions() {
    const file = selected?.file;
    saveImage.disabled = !file;
    imageShare.disabled = !file;
    imageShare.hidden = !navigator.share || (file && !navigator.canShare?.({ files:[file] }));
  }

  theme.openChapterShare = ({ key, label, url, source }) => {
    if (!theme.isShareableChapter(key) || sheet.open) return false;
    const entry = selected = { key, title:label, url };
    title.textContent = label;
    notice.textContent = source ? 'Preparing your Story image…' : 'This chapter can be shared as a link.';
    manual.hidden = true;
    manual.value = url;
    preview.hidden = true;
    linkShare.hidden = !navigator.share;
    story.hidden = !source;
    updateImageActions();
    sheet.showModal();
    if (source) makeStory(entry, source).catch(() => null).then(file => {
      if (selected !== entry) return;
      entry.file = file;
      if (file) {
        entry.preview = URL.createObjectURL(file);
        preview.src = entry.preview;
        preview.hidden = false;
      }
      notice.textContent = file ? '' : 'This image isn’t ready. You can still share the chapter link.';
      updateImageActions();
    });
    return true;
  };

  sheet.addEventListener('close', () => {
    if (sheet.open) return;
    if (selected?.preview) URL.revokeObjectURL(selected.preview);
    preview.removeAttribute('src');
    preview.hidden = true;
    selected = null;
  });
  async function nativeShare(payload, image = false) {
    const entry = selected;
    if (!entry || entry.sharing) return;
    entry.sharing = true;
    try { await navigator.share(payload); }
    catch (error) {
      if (selected === entry && error.name !== 'AbortError') {
        notice.textContent = image ? 'Couldn’t open the share menu. You can save the Story image instead.' : 'Couldn’t open the share menu. Try Copy link.';
      }
    } finally { entry.sharing = false; }
  }
  linkShare.addEventListener('click', () => {
    if (selected) return nativeShare({ title:selected.title, url:selected.url });
  });
  copyLink.addEventListener('click', async () => {
    const entry = selected;
    if (!entry) return;
    try {
      await navigator.clipboard.writeText(entry.url);
      if (selected === entry) notice.textContent = 'Chapter link copied.';
    } catch {
      if (selected !== entry) return;
      manual.hidden = false;
      manual.focus();
      manual.select();
      notice.textContent = 'Copy the selected link.';
    }
  });
  imageShare.addEventListener('click', () => {
    if (selected?.file) return nativeShare({ files:[selected.file] }, true);
  });
  saveImage.addEventListener('click', () => {
    const file = selected?.file;
    if (!file) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(file);
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notice.textContent = 'Download started. If it’s in Files, open it and choose Save Image, then add it in Instagram Stories.';
  });
})();
