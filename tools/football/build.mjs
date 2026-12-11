import { constants, createWriteStream, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { assetFilename, COLUMNS, compilePacket, SETTINGS } from './packet.mjs';
import { writeDemoGate } from './demo-gate.mjs';
import { writeProspectOverview } from './prospect-overview.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const publicRoot = join(repo, 'public');
const footballRoot = join(publicRoot, 'college-football');
const outputRoot = join(repo, '.deploy', 'football');
const marker = '.football-preview';
const sharedRoot = ['app.js', 'styles.css', 'slides.js', 'slides.css', 'sound.js', 'music.mp3'];
const salesFiles = /^(for-schools|pricing|hero-phones|school-entry|school-navigation|scroll-reveal)\./;
const previewAssets = /^(?:suu-|eccles-opener|beehive-bowl|weber-state|idaho-state|uc-davis|northern-arizona|northern-colorado|chicago-state|finale-flag|school-stadium|hero-|wrapped-fans-phone)/;
const teamAssetDirectories = new Set(['aether', 'cards', 'championship', 'merch', 'sponsors', 'finale']);

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const htmlAsset = path => path.startsWith('/') ? path : '/college-football/' + path;
const iconPath = season => htmlAsset(season.artwork.favicon || season.artwork.openingEmblem || season.artwork.emblem);

function rewrite(html, target, replacement) {
  if (!target.test(html)) throw new Error(`Recap template is missing ${target}`);
  return html.replace(target, () => replacement);
}

function campaignHtml(html, season, mountPath, finale = false, overview = false) {
  const config = `<script data-season-config src="${mountPath}/college-football/campaign.js"></script>`;
  const icon = `<link rel="icon" data-season-icon href="${escapeHtml(iconPath(season))}">`;
  const title = finale ? `Back in ${season.finale.nextYear ?? season.season + 1} | ${season.team} Football` :
    `${season.team} Football Wrapped`;
  html = rewrite(html, /<script data-season-config src="[^"]+"><\/script>/, config);
  html = rewrite(html, /<link rel="icon" data-season-icon href="[^"]+">/, icon);
  html = rewrite(html, /<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>\n<meta name="robots" content="noindex, nofollow">`);
  if (finale) {
    html = rewrite(html, /<script data-demo-finale src="[^"]+"><\/script>\n/, '');
    html = rewrite(html, /(<a class="tickets recap-action" id="explore-tickets" href=")[^"]+"/,
      `<a class="tickets recap-action" id="explore-tickets" href="${escapeHtml(season.finale.ticketsUrl ?? season.ticketsUrl)}"`);
    const year = season.finale.nextYear ?? season.season + 1;
    return rewrite(html, /<span class="year"><span class="year-label">[^<]+<\/span><span class="title-shine" aria-hidden="true">[^<]+<\/span><\/span>/,
      `<span class="year"><span class="year-label">${year}</span><span class="title-shine" aria-hidden="true">${year}</span></span>`);
  }

  const mark = htmlAsset(season.artwork.loadingMark || season.artwork.openingEmblem || season.artwork.emblem);
  html = rewrite(html, /<script data-demo-review src="[^"]+"><\/script>\n/, '');
  html = rewrite(html, /<script data-honors-preview src="[^"]+"><\/script>\n/, '');
  html = rewrite(html, /(<span class="site-loading-spinner"><\/span>)<img src="[^"]+" alt="">/,
    `<span class="site-loading-spinner"></span><img src="${escapeHtml(mark)}" alt="">`);
  html = rewrite(html, /<body data-load-recap="true">/,
    `<body data-load-recap="true" style="--loading-accent:${season.colors.accent};--loading-highlight:color-mix(in srgb,${season.colors.accent} 34%,white)">`);
  html = html.replace('Private concept preview. Fan attendance is illustrative.', 'Concept preview. Fan attendance is illustrative.');
  return overview ? html : rewrite(html, /class="header-bubble decision-link" href="[^"]+"/,
    'class="header-bubble decision-link" href="https://suu.builtbyaether.com/season-wrapped/" referrerpolicy="no-referrer"');
}

function driveId(input) {
  let url;
  try { url = new URL(input); } catch { return ''; }
  if (url.origin !== 'https://drive.google.com') throw new Error('Use an approved Google Drive file link or a local packet.json path');
  const id = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)?.[1] ??
    (url.pathname === '/open' ? url.searchParams.get('id') : null);
  if (!id || !/^[\w-]+$/.test(id)) throw new Error('Use the exported packet file link from the response sheet, not a folder link');
  return id;
}

function driveAccess(input, token, fetchFile) {
  const id = driveId(input);
  if (!id) return null;
  if (!token) throw new Error('Set GOOGLE_DRIVE_ACCESS_TOKEN for the private packet, or download it and its media locally');
  const packetKey = new URL(input).searchParams.get('resourcekey');
  return {
    packet: async () => (await fetchFile(id, token, packetKey)).json(),
    async copy(filename, packet, destination) {
      const entry = Object.hasOwn(packet.files ?? {}, filename) && packet.files[filename];
      if (!entry || !/^[\w-]+$/.test(entry.id)) throw new Error(`Packet is missing the Drive file for ${filename}`);
      const response = await fetchFile(entry.id, token, entry.resourceKey);
      await pipeline(Readable.fromWeb(response.body), createWriteStream(destination, { flags: 'wx' }));
    },
  };
}

async function fetchDriveFile(id, token, resourceKey) {
  const headers = { Authorization: `Bearer ${token}` };
  if (resourceKey && /^[\w-]+$/.test(resourceKey)) headers['X-Goog-Drive-Resource-Keys'] = `${id}/${resourceKey}`;
  const url = `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`;
  const response = await fetch(url, { headers, redirect: 'error' });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Drive could not read a packet file (HTTP ${response.status}). Check the file access and Drive read scope.`);
  }
  return response;
}

function localAccess(input) {
  const packetFile = resolve(input);
  return {
    packet: async () => JSON.parse(await readFile(packetFile, 'utf8')),
    async copy(filename, packet, destination) {
      const source = join(dirname(packetFile), 'media', filename);
      const info = await lstat(source).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error));
      if (!info?.isFile()) throw new Error(`Missing local media/${filename}`);
      await cp(source, destination);
    },
  };
}

// A picture's width and height from its header, or null: PNG, JPEG (its first frame header, after any metadata), and
// WebP in each of its three forms.
export function imageSize(bytes) {
  const ascii = (start, end) => bytes.toString('ascii', start, end);
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && ascii(12, 16) === 'IHDR') {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    const chunk = ascii(12, 16);
    if (chunk === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = bytes.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
    return null;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 9 < bytes.length;) {
      if (bytes[at] !== 0xff) return null;
      const marker = bytes[at + 1];
      if (marker === 0xff) { at++; continue; }   // fill byte
      // Start of frame: every SOF marker but DHT (C4), JPG (C8) and DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
      }
      at += 2 + bytes.readUInt16BE(at + 2);
    }
  }
  return null;
}

// A phone holds a shown picture at four bytes a pixel, whatever its file size. Past about 6 megapixels (24 MB) one
// picture is a real share of what a tab may use before the browser reloads it.
const DECODED_PICTURE_LIMIT = 6e6;

export async function validateMedia(path, warnings = []) {
  const filename = basename(path);
  const file = await open(path);
  let bytes, size;
  try {
    ({ size } = await file.stat());
    // Enough for the format check and for a picture's size, which a JPEG may put after its metadata.
    bytes = Buffer.alloc(Math.max(32, Math.min(size, 512 * 1024)));
    await file.read(bytes, 0, bytes.length, 0);
  } finally {
    await file.close();
  }
  const extension = extname(path).toLowerCase();
  const first = (start, end) => bytes.toString('ascii', start, end);
  const signatures = {
    '.png': () => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    '.jpg': () => bytes[0] === 255 && bytes[1] === 216,
    '.webp': () => first(0, 4) === 'RIFF' && first(8, 12) === 'WEBP',
    '.ico': () => bytes.readUInt32LE(0) === 0x10000,
    '.mp4': () => first(4, 8) === 'ftyp',
    '.mp3': () => first(0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0),
    '.mov': () => ['ftyp', 'moov', 'mdat', 'wide'].includes(first(4, 8)),
    '.webm': () => bytes.readUInt32BE(0) === 0x1a45dfa3,
    '.vtt': () => first(0, 6) === 'WEBVTT' || bytes.toString('utf8').startsWith('\uFEFFWEBVTT'),
  };
  const type = extension === '.jpeg' ? '.jpg' : extension;
  if (!signatures[type]?.()) throw new Error(`media/${filename} does not match its declared file format`);
  const isVideo = ['.mp4', '.webm', '.mov'].includes(type);
  const limit = (isVideo ? 20 : type === '.mp3' ? 8 : 3) * 1024 * 1024;
  if (size > limit) warnings.push(`${filename} is ${(size / 1024 / 1024).toFixed(1)} MB. Check loading on a phone and prepare a web export if needed.`);
  const picture = ['.png', '.jpg', '.webp'].includes(type) && imageSize(bytes);
  if (picture && picture.width * picture.height > DECODED_PICTURE_LIMIT) {
    const decoded = Math.round(picture.width * picture.height * 4 / 1024 / 1024);
    warnings.push(`${filename} is ${picture.width} × ${picture.height} px, about ${decoded} MB in a phone's memory once shown. ` +
      'Phones reload a recap that outgrows its memory. Export it at the size its slot needs (team intake checklist, Workbook and media formats).');
  }
}

async function copyRuntime(output) {
  await mkdir(output);
  await Promise.all([
    ...sharedRoot.map(file => cp(join(publicRoot, file), join(output, file), { mode: constants.COPYFILE_FICLONE })),
    cp(footballRoot, join(output, 'college-football'), { recursive: true, mode: constants.COPYFILE_FICLONE, filter: source => {
      const file = basename(source);
      if (source === footballRoot) return true;
      return !file.startsWith('.') && !salesFiles.test(file) && !previewAssets.test(file) &&
        !teamAssetDirectories.has(file) && !['southern-utah.js', 'demo-review.js', 'championship-preview.js'].includes(file) && !/implementation/i.test(file) &&
        !relative(footballRoot, source).split(/[\\/]/).includes('team-media');
    } }),
  ]);
}

async function replacePreview(next, destination, staging) {
  const lock = destination + '.lock';
  await mkdir(lock);
  try {
    const info = await lstat(destination).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    const previous = join(staging, 'previous');
    if (info) {
      if (!info.isDirectory() || await readFile(join(destination, marker), 'utf8').catch(() => '') !== 'Generated football preview\n') {
        throw new Error(`Refusing to replace a non-generated folder: ${destination}`);
      }
      await rename(destination, previous);
    }
    try { await rename(next, destination); }
    catch (error) {
      if (info) await rename(previous, destination);
      throw error;
    }
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

export async function buildPreview(input, {
  targetRoot = outputRoot, token = process.env.GOOGLE_DRIVE_ACCESS_TOKEN, fetchFile = fetchDriveFile, demoName, mountPath, demoGate, overviewPath, verifyRecap,
} = {}) {
  const drive = driveAccess(input, token, fetchFile);
  const source = drive || localAccess(input);
  if (!drive && !mountPath && overviewPath === undefined) {
    const sibling = join(dirname(input), 'overview', 'overview.json');
    if (existsSync(sibling)) overviewPath = sibling;
  }
  const packet = await source.packet();
  return buildCampaign(packet, (filename, path) => source.copy(filename, packet, path), targetRoot, { demoName, mountPath, demoGate, overviewPath, verifyRecap });
}

// Mounted schools use the host's football runtime. Standalone previews carry that runtime with them.
export async function buildCampaign(packet, copyMedia, targetRoot, { demoName, mountPath = '', demoGate = false, overviewPath, verifyRecap } = {}) {
  const campaignBase = mountPath ? mountPath + '/college-football/' : '';
  return buildCompiledCampaign(compilePacket(packet, { campaignBase }), copyMedia, targetRoot,
    { demoName, mountPath, demoGate, overviewPath, verifyRecap });
}

// Intake packets and existing reviewed content share one release from this point on.
export async function buildCompiledCampaign({ season, fan, files }, copyMedia, targetRoot, {
  demoName, mountPath = '', demoGate = false, overviewPath, keepDecisionLink = false, addFiles, verifyRecap,
} = {}) {
  if ((overviewPath || keepDecisionLink || addFiles) && mountPath) throw new Error('Build the prospect overview with a standalone preview.');
  // Only the static demonstration uses this member. The workspace releases its approved packet and private records.
  const featured = [...season.homeGames, ...(season.otherGames ?? [])].find(game => game.id && game.id === season.highlight?.id);
  const club = season.donorClub ?? {
    name: 'Demo Supporters Club',
    ...(featured?.highlightsUrl && { footage: { title: featured.title || 'Game highlights', url: featured.highlightsUrl, poster: featured.highlightsPoster } }),
  };
  const reviewSeason = { ...season, donorClub: {
    ...club,
    sample: true,
    events: club.events?.length ? club.events : [
      { title: 'Members’ tailgate', start: `${season.season + 1}-09-04T14:00`,
        location: season.venue || 'Stadium', detail: 'Example event for the demo.' },
      { title: 'Meet the team', start: `${season.season + 1}-10-02T11:00`,
        location: season.venue || 'Stadium', detail: 'Example event for the demo.' },
    ],
    messages: club.messages?.length ? club.messages : [
      { from: 'demo', quote: 'Thank you for supporting our team. We’re grateful to have you with us!' },
      { from: 'demo', quote: 'Your support helps make moments like these possible. Thank you!' },
    ],
  } };
  const reviewFan = { ...fan, name: demoName?.trim() || fan.name, donorClub: fan.donorClub ?? { level: club.levels?.[0]?.id || 'Member' } };
  const name = `${season.slug}-${season.season}`;
  await mkdir(targetRoot, { recursive: true });
  const staging = await mkdtemp(join(targetRoot, '.building-'));
  const output = join(staging, 'site');
  const destination = join(targetRoot, name);
  const warnings = [];
  let runtimeId;
  try {
    const football = join(output, 'college-football');
    if (mountPath) await mkdir(football, { recursive: true });
    else await copyRuntime(output);
    const mediaDir = join(football, 'team-media');
    await mkdir(mediaDir);
    for (const filename of files) {
      if (!assetFilename.test(filename)) throw new Error(`Invalid asset name: ${filename}`);
      const path = join(mediaDir, filename);
      await copyMedia(filename, path);
      await validateMedia(path, warnings);
    }
    const config = `// Generated from an approved team intake packet. The recipient below is fictional.\nwindow.footballSeason = ${JSON.stringify(reviewSeason, null, 2)};\nwindow.footballFan = ${JSON.stringify(reviewFan, null, 2)};\n`;
    if (demoGate) await writeDemoGate(output, season);
    const reviewOptions = await readFile(join(footballRoot, 'demo-review.js'), 'utf8');
    await writeFile(join(football, 'campaign.js'), config + reviewOptions);
    const recapTemplate = await readFile(join(footballRoot, 'index.html'), 'utf8');
    const finaleTemplate = await readFile(join(footballRoot, 'finale', 'Back_In_2027.html'), 'utf8');
    const document = campaignHtml(recapTemplate, season, mountPath, false, Boolean(overviewPath || keepDecisionLink));
    await Promise.all([
      writeFile(join(output, 'index.html'), document),
      writeFile(join(football, 'index.html'), document),
      writeFile(join(output, marker), 'Generated football preview\n'),
    ]);
    if (season.finalePage) {
      await mkdir(join(football, 'finale'));
      await writeFile(join(football, 'finale', 'index.html'), campaignHtml(finaleTemplate, season, mountPath, true));
    }
    if (verifyRecap) {
      // Fingerprint shared source, not school data, colors, selected chapters or the sales attachment.
      const files = [...sharedRoot, '_demo/gate.js', '_demo/gate.css',
        ...(await readdir(football)).filter(name => /\.(?:js|css)$/.test(name) && name !== 'campaign.js')
          .map(name => 'college-football/' + name)].sort();
      const hash = createHash('sha256').update(recapTemplate).update(finaleTemplate).update(reviewOptions);
      for (const file of files) hash.update(file).update(createHash('sha256').update(await readFile(join(output, file))).digest());
      runtimeId = hash.digest('hex');
      await writeFile(join(output, 'shared-football-runtime.txt'), runtimeId + '\n');
    }
    if (overviewPath) await writeProspectOverview(footballRoot, football, season, overviewPath);
    if (addFiles) await addFiles({ output, football });
    if (verifyRecap) await verifyRecap({ document, season: reviewSeason, fan: reviewFan, output });
    await replacePreview(output, destination, staging);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return { destination, name, warnings, ...(runtimeId && { runtimeId }) };
}

async function writeWorkbookTemplate(target) {
  await mkdir(target, { recursive: true });
  for (const [tab, columns] of Object.entries(COLUMNS)) {
    const rows = [columns.join(',')];
    if (tab === 'Settings') rows.push(...Object.keys(SETTINGS).map(key => `${key},`));
    await writeFile(join(target, `${tab}.csv`), rows.join('\n') + '\n', { flag: 'wx' });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args[0] === '--template' && args.length === 2) {
      await writeWorkbookTemplate(resolve(args[1]));
      console.log(`Workbook tab templates written to ${args[1]}`);
    } else {
      const { positionals, values } = parseArgs({
        args,
        allowPositionals: true,
        options: { 'demo-name': { type: 'string' }, overview: { type: 'string' } },
      });
      if (positionals.length !== 1 || Object.values(values).some(value => !value.trim())) {
        throw new Error('Usage: npm run football:build -- <packet.json or Google Drive file link> [--demo-name "Fictional Name"] [--overview <overview.json>]\n       npm run football:build -- --template <new directory>');
      }
      const { destination, name, warnings } = await buildPreview(positionals[0], { demoName: values['demo-name'], overviewPath: values.overview });
      console.log(`Built ${destination}\nPreview with npm run dev -- --site=football:${name}`);
      for (const warning of warnings) console.warn(warning);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
