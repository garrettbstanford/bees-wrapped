import { constants } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { COLUMNS, FORM } from './packet.mjs';

const [packetPath, manifestPath = '.football-intake/d1-logo-library/manifest.json'] = process.argv.slice(2);
if (!packetPath) throw new Error('Usage: node tools/football/fill-demo-logos.mjs <draft-packet.json> [manifest.json]');

const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const [packet, manifest] = await Promise.all([readJson(packetPath), readJson(manifestPath)]);
const { Games, Settings, Media } = packet.tables ?? {};
if (manifest.schemaVersion !== 1 || !manifest.schools || !Games?.[0] || !Settings?.[0] || !Media?.[0]) {
  throw new Error('Use the version 1 logo manifest and a football packet with Games, Settings, and Media.');
}

const idFor = name => String(name ?? '').normalize('NFKD').replace(/\p{M}|[ʻ’']/gu, '')
  .replace(/^\s*(?:#\d+|\(\d+\))\s+/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const aliases = {
  'brigham-young': 'byu', 'southern-california': 'usc', 'southern-cal': 'usc',
  'miami-florida': 'miami-fl', 'miami-ohio': 'miami-oh',
  connecticut: 'uconn', massachusetts: 'umass', 'california-berkeley': 'california',
  'appalachian-st': 'appalachian-state', 'app-state': 'appalachian-state',
  'central-florida': 'ucf', 'florida-international': 'fiu',
  'louisiana-lafayette': 'louisiana', 'ul-lafayette': 'louisiana', 'ul-monroe': 'louisiana-monroe',
  'sam-houston-state': 'sam-houston', 'albany-ny': 'ualbany',
  'southern-methodist': 'smu', 'louisiana-state': 'lsu',
};
const schools = new Map(Object.entries(manifest.schools));
for (const school of Object.values(manifest.schools)) schools.set(idFor(school.school), school);
const findSchool = name => schools.get(idFor(name)) || schools.get(aliases[idFor(name)]);

function table(name, rows) {
  const [headers, ...data] = rows;
  if (!COLUMNS[name].every(key => headers.includes(key) || ['kickoffAt', 'endedAt'].includes(key))) {
    throw new Error(`${name} must use the football packet headers.`);
  }
  const column = key => headers.indexOf(key);
  return {
    rows: data,
    value: (row, key) => String(row[column(key)] ?? '').trim(),
    set(row, key, value) {
      while (row.length < headers.length) row.push('');
      row[column(key)] = value;
    },
    add(values) {
      const row = headers.map(key => values[key] ?? '');
      rows.push(row);
    },
  };
}

const games = table('Games', Games);
const settings = table('Settings', Settings);
const media = table('Media', Media);
const usedIds = new Set(media.rows.map(row => media.value(row, 'id')));
const usedFiles = new Set(media.rows.map(row => media.value(row, 'filename').toLowerCase()));
const mediaDir = join(dirname(resolve(packetPath)), 'media');
const pending = new Map();
const missing = new Set();
function mark(name, school, dark = false) {
  const variant = dark && school?.dark ? 'dark' : 'primary';
  const logo = school?.[variant];
  if (school?.status !== 'ready' || logo?.status !== 'private-review') {
    missing.add(name);
    return '';
  }
  const key = `demo-logo-${school.school_id}${variant === 'dark' ? '-dark' : ''}`;
  if (pending.has(key)) return pending.get(key).id;
  if (!/^marks\/[a-z0-9][a-z0-9-]*\.(?:png|webp)$/.test(logo.file) || !/^https:\/\//.test(logo.sourceUrl)) {
    throw new Error(`Invalid cached mark for ${school.school}.`);
  }
  const extension = logo.file.split('.').at(-1);
  let id = key;
  for (let suffix = 2; usedIds.has(id) || usedFiles.has(`${id}.${extension}`); suffix++) id = `${key}-${suffix}`;
  const filename = `${id}.${extension}`;
  usedIds.add(id);
  usedFiles.add(filename);
  pending.set(key, { id, filename, logo });
  media.add({
    id, filename, approved: 'Yes', alt: `${school.school} athletics mark`,
    credit: logo.provider === 'ESPN' ? `${school.school} athletics via ESPN` : `${school.school} athletics`,
    source: logo.sourceUrl,
    license: 'Private demo only. Confirm mark and usage approval for fan release.',
  });
  return id;
}

const setting = key => settings.rows.find(row => settings.value(row, 'key') === key);
const featuredId = settings.value(setting('highlight.id') ?? [], 'value');
let filled = 0;
for (const row of games.rows) {
  const name = games.value(row, 'opponent');
  if (!name) continue;
  let id = games.value(row, 'opponentLogo');
  if (!id) {
    id = mark(name, findSchool(name));
    if (!id) continue;
    games.set(row, 'opponentLogo', id);
    filled++;
  }
  if (featuredId === games.value(row, 'id') && !games.value(row, 'opponentHelmetLogo')) {
    games.set(row, 'opponentHelmetLogo', id);
    filled++;
  }
}

const emblem = setting('artwork.emblem');
if (!settings.value(emblem ?? [], 'value')) {
  const name = packet.answers?.[FORM.team];
  const school = findSchool(packet.answers?.[FORM.slug]) || findSchool(name);
  if (name || school) {
    const id = mark(name || school.school, school, true);
    if (id) {
      if (emblem) settings.set(emblem, 'value', id);
      else settings.add({ key: 'artwork.emblem', value: id });
      filled++;
    }
  }
}

if (filled) {
  await mkdir(mediaDir, { recursive: true });
  const copied = [];
  const staging = `${packetPath}.${randomUUID()}.tmp`;
  try {
    for (const { filename, logo } of pending.values()) {
      const source = resolve(dirname(manifestPath), logo.file);
      const target = join(mediaDir, filename);
      try {
        await copyFile(source, target, constants.COPYFILE_EXCL);
        copied.push(target);
      } catch (error) {
        if (error.code !== 'EEXIST' || !(await readFile(source)).equals(await readFile(target))) throw error;
      }
    }
    await writeFile(staging, `${JSON.stringify(packet, null, 2)}\n`, { flag: 'wx' });
    await rename(staging, packetPath);
  } catch (error) {
    await Promise.all([staging, ...copied].map(file => rm(file, { force: true })));
    throw error;
  }
}
console.log(`Filled ${filled} slots with ${pending.size} cached marks. Existing selections preserved.`);
if (missing.size) console.log(`Review unmatched schools: ${[...missing].sort().join(', ')}`);
