// Bring the reviewed SUU demo's data and media into the same compiled format as the workbook previews.
// The original files still drive the local authoring preview, but the legacy SUU scripts are not deployed.
import { cp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const publicRoot = fileURLToPath(new URL('../../public/', import.meta.url));
const footballRoot = join(publicRoot, 'college-football');

export async function suuDemoContent() {
  const [source, finaleSource, catalog] = await Promise.all([
    readFile(join(footballRoot, 'southern-utah.js'), 'utf8'),
    readFile(join(footballRoot, 'finale/suu-finale-art.js'), 'utf8'),
    readFile(join(footballRoot, 'art/merch/southern-utah.json'), 'utf8'),
  ]);
  const context = { window: { location: { hash: '#demo=donor' } }, URLSearchParams };
  runInNewContext(source, context);
  runInNewContext(finaleSource, context);
  const { footballSeason:season, footballFan:fan, suuFinale:finale } = structuredClone(context.window);
  const demoMember = fan.donorClub;
  delete fan.donorClub;

  season.artwork.favicon = 'art/suu-favicon.png';
  season.merch.items = JSON.parse(catalog).items;
  delete season.merch.catalog;
  season.finalePage = 'finale/index.html';
  season.finale = {
    style: 'cinematic', nextYear: finale.nextYear, availability: 'Available now!', ticketsUrl: finale.ticketsUrl,
    colors: { red: finale.primary, accent: finale.accent, paper: '#fff6e7' },
    stadiumAlt: finale.stadium.alt, stadiumPosition: finale.stadium.position,
    stadium: 'team-media/suu-finale-stadium.webp', flagStill: 'team-media/suu-finale-still.webp',
    flagWebm: 'art/finale-flag.webm', flagApple: 'art/finale-flag-apple.mov',
    flagMotion: 'art/finale-flag-motion.webp',
    flagFrameSheets: [1, 2, 3].map(i => `art/finale-flag-frames-${i}.webp`),
  };
  // Detach existing embedded stills from the old SUU-only script. Use exactly the same image bytes.
  const webp = value => {
    const prefix = 'data:image/webp;base64,';
    if (!value.startsWith(prefix)) throw new Error('SUU finale requires its reviewed WebP stills.');
    return Buffer.from(value.slice(prefix.length), 'base64');
  };
  const media = new Map([
    ['suu-finale-stadium.webp', { bytes: webp(finale.stadium.src) }],
    ['suu-finale-still.webp', { bytes: webp(finale.flagStill) }],
  ]);
  function stage(value) {
    if (typeof value === 'string' && value.startsWith('art/')) {
      const [path, version] = value.split('?');
      if (!/^art\/(?:[\w-]+\/)*[\w.-]+$/.test(path) || path.split('/').includes('..')) throw new Error(`Invalid SUU media path: ${path}`);
      const name = path.slice(4).replaceAll('/', '--');
      if (media.has(name) && media.get(name).path !== path) throw new Error(`Duplicate SUU media filename: ${name}`);
      media.set(name, { path });
      return `team-media/${name}${version ? '?' + version : ''}`;
    }
    if (Array.isArray(value)) return value.map(stage);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, stage(child)]));
    return value;
  }
  const compiled = { season: stage(season), fan, demoMember, files: [...media.keys()].sort() };
  return {
    compiled,
    copyMedia: (name, path) => {
      const input = media.get(name);
      if (!input) throw new Error(`Unknown SUU media file: ${name}`);
      return input.bytes ? writeFile(path, input.bytes) : cp(join(footballRoot, input.path), path);
    },
  };
}

// SUU still hosts the public Aether pitch and quote pages. Keep that attachment separate from the private recap.
export async function addSuuSalesSite({ output, football }) {
  const files = ['for-schools.html', 'for-schools.css', 'pricing.html', 'pricing.js', 'school-entry.js',
    'school-navigation.js', 'hero-phones.js', 'scroll-reveal.js'];
  const salesArt = /^(?:aether|screens|suu-(?:acronym\.jpg|favicon\.png|thunderbird\.png)|(?:hero-[a-z-]+|school-stadium-lower-bowl|wrapped-fans-phone)\.(?:webp|mp4))$/;
  const paths = (await readdir(join(footballRoot, 'art'))).filter(name => salesArt.test(name));
  await Promise.all([
    ...files.map(file => cp(join(footballRoot, file), join(football, file))),
    ...paths.map(name => cp(join(footballRoot, 'art', name), join(football, 'art', name), { recursive:true })),
    cp(join(publicRoot, 'season-wrapped'), join(output, 'season-wrapped'), { recursive:true }),
    cp(join(football, 'finale/index.html'), join(football, 'finale/Back_In_2027.html')),
  ]);
}
