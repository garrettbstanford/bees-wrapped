import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const landing = join(repo, 'public/season-wrapped');
const football = join(repo, 'public/college-football');
const defaultOutput = join(repo, '.deploy/season-wrapped');
const marker = '.season-wrapped-build';
const oldQuote = 'https://suu.builtbyaether.com/college-football/pricing.html';
const mark = './assets/redridge-mark.webp';
const field = './assets/redridge-field.webp';
const screenshots = {
  kickoff: 'hero-kickoff.webp',
  'games-attended': 'attendance.webp',
  scoreboard: 'scoreboard.webp',
  'personalized-jersey': 'jersey.webp',
  'gameday-loadout': 'loadout.webp',
  'next-season': 'tickets.webp',
};

function pricingPage(html) {
  return html
    .replace(/^<script src="\/college-football\/(?:school-navigation|scroll-reveal|hero-phones)\.js" defer><\/script>\n/gm, '')
    .replace(/<!-- Screenshots of the Southern Utah demo recap[^\n]*-->\s*/, '')
    .replace('<title>Season Wrapped Pricing</title>', '<title>Get a quote | Season Wrapped</title>')
    .replace('type="image/png" href="/college-football/art/suu-favicon.png"', `type="image/webp" href="${mark}"`)
    .replaceAll('/college-football/art/suu-thunderbird.png', mark)
    .replaceAll('Southern Utah Season Wrapped', 'Redridge State Season Wrapped')
    .replace('/college-football/for-schools.html#pricing', './#pricing')
    .replace('<body data-loading-art="/college-football/art/school-stadium-lower-bowl.webp">',
      `<body data-loading-art="${field}" style="--loading-accent:#e64d4f">`)
    .replace(/<span class="screen-shot"><img src="\/college-football\/art\/screens\/([a-z-]+)\.webp"([^>]+)><\/span>/g,
      (_, screen, attributes) => Object.hasOwn(screenshots, screen)
        ? `<span class="screen-shot"><img src="./assets/${screenshots[screen]}"${attributes}></span>`
        : `<span class="screen-shot screen-shot-example" aria-hidden="true"><img src="${mark}" alt="" loading="lazy"></span>`)
    .replaceAll('/college-football/art/', './assets/')
    .replaceAll('/college-football/', './assets/quote/');
}

function quoteNavigation(script) {
  return script
    .replaceAll("'/college-football/for-schools.html'", "new URL('../../', document.currentScript.src).pathname")
    .replaceAll("'/college-football/pricing.html'", "new URL('../../pricing.html', document.currentScript.src).pathname");
}

async function publish(staging, output) {
  const lock = output + '.lock';
  const previous = join(staging, 'previous');
  await mkdir(lock);
  try {
    const entries = await readdir(output).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (entries?.length && !entries.includes(marker)) throw new Error(`Refusing to replace a non-generated folder: ${output}`);
    if (entries) await rename(output, previous);
    try { await rename(join(staging, 'site'), output); }
    catch (error) {
      if (entries) await rename(previous, output);
      throw error;
    }
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

export async function buildSeasonWrapped(output = defaultOutput) {
  output = resolve(output);
  await mkdir(dirname(output), { recursive: true });
  const staging = await mkdtemp(join(dirname(output), '.building-season-wrapped-'));
  const site = join(staging, 'site');
  const quote = join(site, 'assets/quote');
  try {
    await cp(landing, site, { recursive: true, filter: path => !basename(path).startsWith('.') });
    await mkdir(quote);
    const [index, pricing, styles, fonts, loading, entry] = await Promise.all([
      readFile(join(landing, 'index.html'), 'utf8'),
      ...['pricing.html', 'for-schools.css', 'fonts.css', 'loading.js', 'school-entry.js'].map(file => readFile(join(football, file), 'utf8')),
    ]);
    const quoteStyles = styles.replace('/college-football/art/school-stadium-lower-bowl.webp', '../redridge-field.webp')
      .replace('--school-color:#b3172e', '--school-color:#a51e37') + `
.screen-shot-example {
  display:grid;
  place-items:center;
  background:radial-gradient(ellipse at 50% 40%,#a51e3755,transparent 65%),linear-gradient(#150d18,#440e23);
}
.screen-shot-example img {width:64%;height:auto;object-fit:contain}
`;
    await Promise.all([
      writeFile(join(site, 'index.html'), index.replaceAll(oldQuote, './pricing.html')),
      writeFile(join(site, 'pricing.html'), pricingPage(pricing)),
      writeFile(join(site, marker), 'Generated Season Wrapped site\n'),
      writeFile(join(quote, 'for-schools.css'), quoteStyles),
      writeFile(join(quote, 'fonts.css'), fonts.replaceAll('url("art/', 'url("../')),
      writeFile(join(quote, 'loading.js'), quoteNavigation(loading)),
      writeFile(join(quote, 'school-entry.js'), quoteNavigation(entry)),
      ...['loading.css', 'recipient-wheel.css', 'haptics.js', 'recipient-wheel.js', 'screen-wheel.js', 'pricing.js'].map(file =>
        copyFile(join(football, file), join(quote, file))),
      ...['Barlow-Medium.woff2', 'BarlowCondensed-Bold.woff2'].map(file =>
        copyFile(join(football, 'art', file), join(site, 'assets', file))),
    ]);
    await publish(staging, output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return output;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Built Season Wrapped at ${await buildSeasonWrapped(process.argv[2])}`);
}
