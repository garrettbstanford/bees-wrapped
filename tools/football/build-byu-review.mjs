// Local-only review of the BYU clips and photo cutouts while clearances are pending.
import { copyFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCampaign } from './build.mjs';
import { FORM } from './packet.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const packetFolder = join(root, 'examples/byu-football');
const references = join(root, 'docs/launch/byu-football-2026-references');
const videos = join(root, '.intro-media/byu-2026/preview');
const packet = JSON.parse(await readFile(join(packetFolder, 'packet.json'), 'utf8'));
packet.answers[FORM.slug] = 'byu-review';
packet.tables.Settings = packet.tables.Settings.filter(([key]) => key !== 'introTextOnly');
const extra = new Map();

function addMedia(filename, folder, label, credit, source) {
  const id = filename.replace('.', '-');
  extra.set(filename, join(folder, filename));
  packet.tables.Media.push([id, filename, 'Yes', label, credit, source, 'Local review only']);
  return id;
}

const snacks = [
  ['cougar-tail-cutout.webp', 'Michelle Baughan, Y Magazine', 'https://magazine.byu.edu/article/cougar-eats-a-byu-dining-history/'],
  ['cougar-crunch-cutout.webp', 'BYU Store', 'https://www.byustore.com/Cougar-Crunch-Blue-White-Popcorn-Bag'],
  ['cougar-paw-chocolate-cutout.png', 'Krysyan Edler, Deseret News', 'https://www.deseret.com/sports/2025/12/19/how-byu-created-its-latest-gameday-treat-the-cougar-paw/'],
];
for (const [index, row] of packet.tables.Loadout.filter(row => row[0] === 'snacks').entries()) {
  const [filename, credit, source] = snacks[index];
  row[2] = addMedia(filename, references, row[1] + ' photo cutout', credit, source);
}

const settings = new Map(packet.tables.Settings.slice(1));
const videoSettings = JSON.parse(await readFile(join(videos, 'video-settings.json'), 'utf8'));
const gameSource = 'https://www.espn.com/college-football/game/_/gameId/401856809';
const crowdSource = 'https://www.deseret.com/sports/2026/10/18/watch-byu-fans-storm-field-after-win-over-notre-dame/';
for (const [key, value] of Object.entries({
  introVideo: videoSettings.introVideo,
  introMotionImage: videoSettings.introMotionImage,
  'introFrames.image': videoSettings.introFrames.image,
  'introFrames.count': videoSettings.introFrames.count,
  introTitleCue: videoSettings.introTitleCue,
  ...Object.fromEntries(['highlightTransition', 'highlightExitTransition'].flatMap(group =>
    Object.entries(videoSettings[group]).map(([slot, filename]) => [group + '.' + slot, filename]))),
})) {
  const exit = key.startsWith('highlightExitTransition');
  const source = exit ? crowdSource : gameSource;
  const credit = exit ? 'Deseret News' : key.startsWith('intro') ? 'ESPN and Deseret News' : 'ESPN';
  settings.set(key, typeof value === 'string' ? addMedia(value, videos, key, credit, source) : value);
}
packet.tables.Settings = [packet.tables.Settings[0], ...settings];
const featured = packet.tables.Games.find(row => row[0] === 'byu-2026-notre-dame');
featured[15] = 'highlight-entry-webp';

const { destination } = await buildCampaign(packet, (filename, path) =>
  copyFile(extra.get(filename) ?? join(packetFolder, 'media', filename), path), join(root, '.deploy/football'),
  { demoName: 'John Doe' });
console.log(`Local review: ${destination}\nPreview with npm run dev -- --site=football:byu-review-2026`);
