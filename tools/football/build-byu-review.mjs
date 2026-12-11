// Local-only review of the BYU clips and photo cutouts while clearances are pending.
import { constants } from 'node:fs';
import { copyFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildCampaign } from './build.mjs';
import { FORM } from './packet.mjs';

const { values: { overview: overviewPath } } = parseArgs({ options: { overview: { type: 'string' } } });
const root = fileURLToPath(new URL('../../', import.meta.url));
const packetFolder = join(root, 'examples/byu-football');
const references = join(root, 'docs/launch/byu-football-2026-references');
const photos = join(root, '.intro-media/byu-2026/photos');
const announcer = join(root, '.intro-media/byu-2026/announcer-audio');
const videos = join(root, '.intro-media/byu-2026/preview-team-camera');
const featuredVideos = join(root, '.intro-media/byu-2026/preview');
const editPath = 'tools/football-intros/byu-2026-opening.json';
const packet = JSON.parse(await readFile(join(packetFolder, 'packet.json'), 'utf8'));
packet.answers[FORM.slug] = 'byu-review';
packet.tables.Settings = packet.tables.Settings.filter(([key]) => key !== 'introTextOnly');
const extra = new Map();

function addMedia(filename, folder, label, credit, source, review = 'Local review only') {
  const id = filename.replace('.', '-');
  extra.set(filename, join(folder, filename));
  packet.tables.Media.push([id, filename, 'Yes', label, credit, source, review]);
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

const kasper = packet.tables.Athletes.find(row => row[0] === 'kyler-kasper');
const kasperSource = 'https://www.deseret.com/sports/2026/10/22/kyler-kasper-byu-football-gadget-play-trick-bear-bachmeier-thrower-catcher-roderick/';
kasper[5] = kasper[4];
kasper[4] = addMedia('kyler-kasper-notre-dame.jpg', photos, 'Kyler Kasper catches a pass against Notre Dame',
  'Tess Crowley, Deseret News', kasperSource);
kasper[12] = 0.60;
kasper[16] = kasperSource;

const settings = new Map(packet.tables.Settings.slice(1));
settings.set('chapters.gamedayHeroes', 'No');
const videoSettings = JSON.parse(await readFile(join(videos, 'video-settings.json'), 'utf8'));
const edit = JSON.parse(await readFile(join(root, editPath), 'utf8'));

function attachClip(key, filename, shots, label) {
  const credit = [...new Set(shots.map(shot => shot.original.credit))].join(' / ');
  settings.set(key, addMedia(filename, videos, label, credit, shots[0].original.url,
    `Local review only. Source timecodes in ${editPath}.`));
}

attachClip('introVideo', videoSettings.introVideo, edit.shots, 'LaVell Edwards Stadium and catches by Legend Glasker and Walker Lyons');
attachClip('introMotionImage', videoSettings.introMotionImage, edit.shots, 'Animated fallback for the BYU opening film');
attachClip('introFrames.image', videoSettings.introFrames.image, edit.shots, 'Seekable frames for the BYU opening film');
if (videoSettings.introFrames.resumeImage) {
  attachClip('introFrames.resumeImage', videoSettings.introFrames.resumeImage, edit.shots.slice(edit.titleAfter), 'Post-title frames for the BYU opening film');
}
settings.set('introFrames.count', videoSettings.introFrames.count);
settings.set('introTitleCue', videoSettings.introTitleCue);
settings.set('introMusicCue', videoSettings.introMusicCue);
for (const group of ['introCuts', 'chapterTransitions']) {
  for (const [cue, cut] of Object.entries(videoSettings[group])) {
    for (const [slot, filename] of Object.entries(cut)) {
      const shots = edit[group][cue];
      attachClip(`${group}.${cue}.${slot}`, filename, shots, shots[0].direction);
    }
  }
}
const callSources = JSON.parse(await readFile(join(announcer, 'selects.json'), 'utf8'));
for (const [slot, { file, at, titleSeconds }] of Object.entries(edit.introCalls)) {
  const source = callSources.find(clip => clip.file === file);
  if (!source) throw new Error(`Add the source and credit for ${file} to the BYU announcer selects.`);
  settings.set(`introCalls.${slot}.audio`, addMedia(file, join(announcer, 'mix'), source.moment, source.credit, source.url,
    'Local review only. Mixed from the credited broadcast excerpt.'));
  settings.set(`introCalls.${slot}.at`, at);
  if (titleSeconds !== undefined) settings.set(`introCalls.${slot}.titleSeconds`, titleSeconds);
}
attachClip('gamedayLoadout.fanCaveVideo', videoSettings.gamedayLoadout.fanCaveVideo, edit.fanCaveShots,
  'Six BYU field-level plays in a silent loop for the Fan Cave television');

const featuredSettings = JSON.parse(await readFile(join(featuredVideos, 'video-settings.json'), 'utf8'));
for (const [group, credit, source] of [
  ['highlightTransition', 'ESPN', 'https://www.espn.com/college-football/game/_/gameId/401856809'],
  ['highlightExitTransition', 'Deseret News', 'https://www.deseret.com/sports/2026/10/18/watch-byu-fans-storm-field-after-win-over-notre-dame/'],
]) {
  for (const [slot, filename] of Object.entries(featuredSettings[group])) {
    const key = `${group}.${slot}`;
    settings.set(key, addMedia(filename, featuredVideos, key, credit, source));
  }
}
packet.tables.Settings = [packet.tables.Settings[0], ...settings];
const featured = packet.tables.Games.find(row => row[0] === 'byu-2026-notre-dame');
featured[15] = 'highlight-entry-webp';

const { destination } = await buildCampaign(packet, (filename, path) =>
  copyFile(extra.get(filename) ?? join(packetFolder, 'media', filename), path, constants.COPYFILE_FICLONE), join(root, '.deploy/football'),
  { demoName: 'John Doe', overviewPath: overviewPath ?? join(packetFolder, 'overview/overview.json') });
console.log(`Local review: ${destination}\nPreview with npm run dev -- --site=football:byu-review-2026`);
