import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { assetFilename } from './packet.mjs';

const quoteUrl = 'https://suu.builtbyaether.com/college-football/pricing.html';
const demoUrl = '/college-football/';
const escapeHtml = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const assetUrl = path => escapeHtml(path.startsWith('/') ? path : '/college-football/' + path);

export async function writeProspectOverview(templateRoot, football, season, overviewPath) {
  const { intro, scenes } = JSON.parse(await readFile(overviewPath, 'utf8'));
  const hasText = value => typeof value === 'string' && value.trim().length > 0;
  if (!hasText(intro) || !Array.isArray(scenes) || scenes.length < 2 || scenes.length > 3 ||
      scenes.some(scene => !scene || !hasText(scene.label) || !hasText(scene.alt) ||
        !hasText(scene.image) || !assetFilename.test(scene.image) || !scene.image.endsWith('.webp'))) {
    throw new Error('Overview needs intro text and two or three scenes with a label, alt text, and a WebP filename.');
  }

  const team = escapeHtml(season.team);
  const mark = assetUrl(season.artwork.openingEmblem || season.artwork.emblem);
  const loadingMark = assetUrl(season.artwork.loadingMark || season.artwork.openingEmblem || season.artwork.emblem);
  const icon = assetUrl(season.artwork.favicon || season.artwork.openingEmblem || season.artwork.emblem);
  const stadium = assetUrl(season.artwork.openingStadium);
  const sceneUrls = scenes.map((_, index) => `/college-football/prospect/scene-${index + 1}.webp`);
  const phone = (url, extraClass = '') => `<div class="phone-preview prospect-mini ${extraClass}" aria-hidden="true"><div class="phone-screen"><img src="${url}" alt="" loading="lazy"></div></div>`;
  const swatches = [season.colors.red, season.colors.accent, season.colors.paper]
    .map(color => `<span style="--swatch:${color}"></span>`).join('');
  const hero = `<section class="hero">
    <div class="hero-content">
      <h1>Give ${team} fans their own Season Wrapped</h1>
      <p class="intro">${escapeHtml(intro)}</p>
      <a class="primary-link" href="${demoUrl}">View the ${team} demo <span aria-hidden="true">→</span></a>
      <div class="prospect-scenes">
        ${scenes.map((scene, index) => `<figure>
          <img src="${sceneUrls[index]}" alt="${escapeHtml(scene.alt)}">
          <figcaption>${escapeHtml(scene.label)}</figcaption>
        </figure>`).join('\n        ')}
      </div>
    </div>
  </section>`;
  const replacements = [
    [/<title>[^<]*<\/title>/, `<title>${team} Season Wrapped for Athletics Departments</title>\n<meta name="robots" content="noindex, nofollow">\n<meta name="referrer" content="no-referrer">`],
    [/<link rel="icon"[^>]*>/, `<link rel="icon" href="${icon}">`],
    [/<body data-loading-art="[^"]*">/, `<body data-loading-art="${[stadium, ...sceneUrls].join(',')}" style="--loading-accent:${season.colors.accent}">`],
    [/<div class="page">/, `<div class="page prospect-page" style="--school-color:${season.colors.red};--school-on-dark:color-mix(in srgb,${season.colors.accent} 55%,white);--prospect-stadium:url('${stadium}')">`],
    [/(<span class="site-loading-spinner"><\/span>)<img src="[^"]*" alt="">/, `<span class="site-loading-spinner"></span><img src="${loadingMark}" alt="">`],
    [/(<span class="header-lockup"[^>]*><img src=")[^"]+"/, `<span class="header-lockup" aria-label="${team} Season Wrapped"><img src="${mark}"`],
    [/<section class="hero">[\s\S]*?<\/section>/, hero],
    [/<li><h3>Share your branding<\/h3>[^\n]*<\/li>/,
      `<li><h3>Share your branding</h3><p>Choose your marks, colors, recap chapters, and ticket destination.</p><div class="brand-preview"><div class="brand-logo"><img src="${mark}" alt="${team} mark"></div><div class="brand-colors" aria-label="Example brand colors">${swatches}</div></div></li>`],
    [/<li><h3>Review<\/h3>[^\n]*<\/li>/,
      `<li><h3>Review your demo</h3><p>We prepare the first draft. Preview it and request changes before launch.</p>${phone(sceneUrls[0])}</li>`],
    [/Each fan gets a private link they can share\./, 'Fans receive individual recap links and can share selected moments.'],
    [/<div class="send-screens"[^\n]*<\/li>/, `<div class="send-screens" aria-hidden="true">${sceneUrls.map(url => phone(url, 'send-phone')).join('')}${[...sceneUrls].reverse().map(url => phone(url, 'send-phone')).join('')}</div></li>`],
  ];
  let html = await readFile(join(templateRoot, 'for-schools.html'), 'utf8');
  for (const [target, replacement] of replacements) {
    if (!target.test(html)) throw new Error(`Prospect overview template is missing ${target}`);
    html = html.replace(target, () => replacement);
  }
  html = html
    .replaceAll('href="/college-football/pricing.html"', `href="${quoteUrl}"`)
    .replace(/^<script src="\/college-football\/(?:pricing|screen-wheel|school-navigation|hero-phones)\.js" defer><\/script>\n/gm, '');

  const images = join(football, 'prospect');
  await mkdir(images);
  await Promise.all([
    writeFile(join(football, 'for-schools.html'), html),
    ...['for-schools.css', 'school-entry.js', 'scroll-reveal.js', 'art/aether'].map(path =>
      cp(join(templateRoot, path), join(football, path), { recursive: true })),
    ...scenes.map((scene, index) =>
      copyFile(resolve(dirname(overviewPath), scene.image), join(images, `scene-${index + 1}.webp`))),
  ]);
}
