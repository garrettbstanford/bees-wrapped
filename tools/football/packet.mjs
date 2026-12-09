import { coverageFields, heroStatFields, heroUnits } from './gameday-heroes.mjs';

// The Form titles and workbook headers are the intake contract. Keep the Form guide in sync.
export const FORM = {
  team: 'School display name',
  shortTeam: 'Short school name',
  mascot: 'Mascot or team nickname',
  slug: 'School slug',
  season: 'Football season year',
  venue: 'Home venue name',
  city: 'Home venue city and state',
  ticketsUrl: 'Ticket or renewal URL',
  primary: 'Primary color',
  accent: 'Accent color',
  deep: 'Deep color',
  background: 'Background color',
  paper: 'Light text color',
  workbook: 'Campaign workbook link',
  mediaFolder: 'Approved media folder link',
  approved: 'Approved to build a preview?',
};

const athleteStoryColumns = ['walkoutSong', 'walkoutReason', 'numberReason'];

export const COLUMNS = {
  Games: ['id', 'date', 'site', 'opponent', 'completed', 'points', 'allowed', 'rivalry', 'bowl', 'majorWin',
    'title', 'opponentLogo', 'opponentHelmetColor', 'opponentHelmetLogo', 'highlightsUrl', 'highlightsPoster', 'kickoffAt', 'endedAt'],
  Athletes: ['id', 'name', 'number', 'position', 'action', 'portrait', 'stat1Value', 'stat1Label', 'stat2Value',
    'stat2Label', 'stat3Value', 'stat3Label', 'focusX', 'focusY', 'cardZoom', 'profile', 'actionSource', ...athleteStoryColumns],
  Media: ['id', 'filename', 'approved', 'alt', 'credit', 'source', 'license', 'licenseUrl'],
  Settings: ['key', 'value'],
  Loadout: ['group', 'label', 'image', 'theme'],
  Merch: ['title', 'url', 'image'],
  Honors: ['type', 'name', 'title', 'detail', 'photo', 'source'],
  Partners: ['name', 'logo', 'url'],
  GameStatSources: ['gameId', 'source', 'date', 'opponent', 'points', 'allowed', ...coverageFields],
  GameStats: ['gameId', 'playerId', 'name', ...heroStatFields],
  HeroMedia: ['playerId', 'name', 'portrait', 'cutout'],
  DonorLevels: ['id', 'label', 'color'],
  DonorMessages: ['from', 'quote', 'video', 'poster'],
  DonorEvents: ['title', 'start', 'end', 'location', 'detail'],
  FanQuestion: ['id', 'label', 'url'],
};
export const donorTables = ['DonorLevels', 'DonorMessages', 'DonorEvents'];
export const optionalStatTables = new Set(['GameStatSources', 'GameStats']);

const IMAGE = ['png', 'jpg', 'jpeg', 'webp'];
const VIDEO = ['mp4', 'webm'];
export const assetFilename = /^[a-z0-9][a-z0-9_.-]*\.(?:png|jpe?g|webp|mp4|webm|mov|mp3|vtt|ico)$/i;
const cutMedia = { video: 'video', poster: 'image', frames: 'image' };
const transitionChapters = ['games', 'photos', 'championship', 'numbers', 'pack', 'jersey', 'loadout', 'moment', 'heroes', 'fan', 'question', 'social', 'coach', 'next', 'merch'];
const suggestedCutJoins = ['numbers-to-pack', 'jersey-to-loadout', 'loadout-to-moment', 'moment-to-fan', 'fan-to-social'];
const cutSettings = (group, slots) => slots.flatMap(slot =>
  Object.entries(cutMedia).map(([field, type]) => [`${group}.${slot}.${field}`, type]));
const introCallSlots = ['film', 'gamesClip', 'moments', 'resume'];

export const SETTINGS = {
  'artwork.emblem': 'image',
  'artwork.openingStadium': 'image',
  'artwork.openingEmblem': 'image',
  'artwork.wordmark': 'image',
  'artwork.favicon': 'icon',
  'artwork.loadingMark': 'image',
  'artwork.recapField': 'image',
  'artwork.stadium': 'image',
  'artwork.stadiumForeground': 'image',
  'artwork.football': 'image',
  'artwork.cardPack': 'image',
  'artwork.openingSkyline.at': 'percent',
  'artwork.openingSkyline.tilt': 'number',
  'colors.redOnDark': 'hex',
  'colors.fireworks': 'rgb-list',
  'chapters.jersey': 'boolean',
  'chapters.featuredWin': 'boolean',
  'chapters.fanType': 'boolean',
  'chapters.eventPhotos': 'boolean',
  'chapters.gamedayHeroes': 'boolean',
  'gamedayHeroes.fog': 'image',
  'socialPost.platform': 'social-platform',
  'socialPost.handle': 'text',
  'socialPost.url': 'url',
  'socialPost.caption': 'text',
  'socialPost.image': 'image',
  'socialPost.video': 'video',
  'socialPost.likes': 'whole-number',
  'socialPost.comments': 'whole-number',
  'fanQuestion.prompt': 'text',
  'championship.record': 'text',
  'championship.background': 'image',
  'championship.photo': 'cutout',
  'gamedayLoadout.enabled': 'boolean',
  'gamedayLoadout.tailgatePlateText': 'text',
  'gamedayLoadout.stadiumLightMap': 'cutout',
  'gamedayLoadout.replaceStadium': 'boolean',
  'gamedayLoadout.fanCaveScreen': 'image',
  'gamedayLoadout.fanCaveVideo': 'video',
  'gamedayLoadout.fanCaveMascotPlush': 'cutout',
  'introTeamVideo': 'video',
  'introVideo': 'video',
  'introStartsWithFilm': 'boolean',
  'introTextOnly': 'boolean',
  'introMotionImage': 'image',
  'introFrames.image': 'image',
  'introFrames.resumeImage': 'image',
  'introFrames.count': 'positive-integer',
  'introTitleCue': 'seconds',
  'introMusicCue': 'seconds',
  ...Object.fromEntries(cutSettings('introCuts', ['games', 'moments', 'memories'])),
  ...Object.fromEntries(introCallSlots.flatMap(slot => [
    [`introCalls.${slot}.audio`, 'audio'], [`introCalls.${slot}.at`, 'seconds'],
  ])),
  'introCalls.moments.titleSeconds': 'seconds',
  ...Object.fromEntries(cutSettings('chapterTransitions', suggestedCutJoins)),
  'music.track': 'audio',
  'music.start': 'seconds',
  'music.loopStart': 'seconds',
  'music.loopEnd': 'seconds',
  'music.fadeIn': 'seconds',
  'highlight.id': 'text',
  'highlight.title': 'text',
  'highlight.detail': 'text',
  'highlightTransition.video': 'video',
  'highlightTransition.poster': 'image',
  'highlightTransition.frames': 'image',
  'highlightExitTransition.video': 'video',
  'highlightExitTransition.poster': 'image',
  'highlightExitTransition.frames': 'image',
  'helmet.color': 'hex',
  'helmet.logo': 'image',
  'jersey.artwork': 'image',
  'jersey.color': 'hex',
  'jersey.lettering': 'hex',
  'jersey.outline': 'hex',
  'jersey.sleeveStripes': 'hex-list',
  'jersey.backNeckMark': 'boolean',
  'jersey.defaultNumber': 'jersey-number',
  'jersey.nameY': 'fraction',
  'jersey.numberY': 'fraction',
  'jersey.preserveArtworkColors': 'boolean',
  'jersey.verified': 'boolean',
  'coachMessage.name': 'text',
  'coachMessage.preview': 'coach-preview',
  'coachMessage.headshot': 'image',
  'coachMessage.headshotFocus': 'position',
  'coachMessage.video': 'video',
  'coachMessage.poster': 'image',
  'coachMessage.captions': 'captions',
  'donorClub.name': 'text',
  'donorClub.shortName': 'text',
  'donorClub.foundation.name': 'text',
  'donorClub.foundation.shortName': 'text',
  'donorClub.logo': 'cutout',
  'donorClub.thanksLine': 'text',
  'donorClub.nextLine': 'text',
  'donorClub.locker.name': 'text',
  'donorClub.locker.image': 'image',
  'donorClub.locker.gifts.events': 'point',
  'donorClub.locker.gifts.messages': 'point',
  'donorClub.locker.gifts.footage': 'point',
  'donorClub.footage.title': 'text',
  'donorClub.footage.url': 'url',
  'donorClub.footage.video': 'video',
  'donorClub.footage.poster': 'image',
  'finale.style': 'finale-style',
  'finale.nextYear': 'year',
  'finale.ticketLabel': 'text',
  'finale.availability': 'text',
  'finale.stadium': 'image',
  'finale.stadiumPosition': 'position',
  'finale.flagStill': 'image',
  'finale.flagWebm': 'webm',
  'finale.flagApple': 'apple-video',
  'finale.flagMotion': 'image',
  'merch.storeUrl': 'url',
};

const TYPES = {
  image: IMAGE, cutout: ['png', 'webp'], icon: [...IMAGE, 'ico'], video: VIDEO, audio: ['mp3'],
  captions: ['vtt'], webm: ['webm'], 'apple-video': ['mov', 'mp4'],
};
const identifier = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const gameId = /^[a-z0-9][a-z0-9._:-]{0,127}$/i;
const socialDomains = {
  Instagram: ['instagram.com'], Facebook: ['facebook.com', 'fb.watch'],
  X: ['x.com', 'twitter.com'], TikTok: ['tiktok.com'],
};

const fail = (label, message) => { throw new Error(`${label}: ${message}`); };
const text = value => String(value ?? '').trim();
const hex = (value, label) => /^#[0-9a-f]{6}$/i.test(value) ? value : fail(label, 'use a six-digit hex color such as #2160AB');
const boolean = (value, label) => {
  if (/^(yes|true)$/i.test(value)) return true;
  if (/^(no|false)$/i.test(value)) return false;
  return fail(label, 'use Yes or No');
};
const number = (value, label, min = -Infinity, max = Infinity, integer = false) => {
  const result = Number(value);
  if (!value || !Number.isFinite(result) || result < min || result > max || (integer && !Number.isInteger(result))) {
    return fail(label, `use ${integer ? 'a whole number' : 'a number'}${Number.isFinite(min) ? ` between ${min} and ${max}` : ''}`);
  }
  return result;
};
const https = (value, label) => {
  let url;
  try { url = new URL(value); } catch {}
  if (url?.protocol !== 'https:' || url.username || url.password) return fail(label, 'use a public HTTPS URL');
  return url.href;
};

function table(packet, name, required = false) {
  const [headers, ...rows] = packet.tables?.[name] ?? [];
  if (!headers) {
    if (required) fail(name, 'add this tab to the campaign workbook');
    return [];
  }
  if (!Array.isArray(headers) || !rows.every(Array.isArray)) fail(name, 'expected header and data rows');
  const columns = headers.map(text);
  const expected = COLUMNS[name];
  const optionalHeaders = { Honors: ['source'], Athletes: athleteStoryColumns, Games: ['kickoffAt', 'endedAt'] };
  const requiredColumns = expected.filter(key => !optionalHeaders[name]?.includes(key));
  if (requiredColumns.some(key => !columns.includes(key)) || new Set(columns.filter(Boolean)).size !== columns.filter(Boolean).length) {
    fail(name, `use the template headers: ${expected.join(', ')}`);
  }
  return rows.flatMap((row, index) => row.some(value => text(value))
    ? [{ row: index + 2, ...Object.fromEntries(expected.map(key => [key, text(row[columns.indexOf(key)])])) }]
    : []);
}

function unique(rows, key, name) {
  const entries = new Map();
  for (const row of rows) {
    const value = row[key];
    if (!value || entries.has(value)) fail(`${name} row ${row.row}`, `supply a unique ${key}`);
    entries.set(value, row);
  }
  return entries;
}

export function compileGameStats(packet, games) {
  const schedule = new Map(games.map(game => [game.id, game]));
  const sources = unique(table(packet, 'GameStatSources'), 'gameId', 'GameStatSources');
  const stats = new Map();
  for (const [id, row] of sources) {
    const label = `GameStatSources row ${row.row}`;
    const game = schedule.get(id);
    if (!game?.completed || row.date !== game.date || row.opponent !== game.opponent) {
      fail(label, 'use the ID, date and opponent of a completed game from Games');
    }
    if (number(row.points, label, 0, 999, true) !== game.points ||
        number(row.allowed, label, 0, 999, true) !== game.allowed) fail(label, 'the box score must match the final in Games');
    const coverage = Object.fromEntries(heroUnits.map(unit => [
      unit, boolean(row[unit + 'Complete'], `${label} ${unit}`),
    ]));
    stats.set(id, { id, date: game.date, opponent: game.opponent, source: https(row.source, label), coverage, players: [] });
  }
  const names = new Map();
  const seen = new Set();
  for (const row of table(packet, 'GameStats')) {
    const label = `GameStats row ${row.row}`;
    const box = stats.get(row.gameId);
    if (!box) fail(label, 'supply a verified GameStatSources row for this game');
    const key = row.gameId + '/' + row.playerId;
    if (!/^[\w.:-]{1,128}$/.test(row.playerId) || !row.name || row.name.length > 120 || seen.has(key)) {
      fail(label, 'supply a name and one unique stable player ID per game');
    }
    if (names.has(row.playerId) && names.get(row.playerId) !== row.name) fail(label, 'use a consistent name for each player ID');
    seen.add(key);
    names.set(row.playerId, row.name);
    const player = { id: row.playerId, name: row.name };
    for (const field of heroStatFields) {
      if (!row[field]) continue;
      const yards = ['passYds', 'rushYds', 'recYds', 'puntReturnYds', 'kickReturnYds'].includes(field);
      const half = ['tfl', 'sacks'].includes(field);
      const value = number(row[field], `${label} ${field}`, yards ? -999 : 0, yards ? 1999 : 999, !half);
      if (half && (value * 2) % 1 !== 0) fail(label, `${field} must be in half-tackle increments`);
      player[field] = value;
    }
    if ((player.sacks ?? 0) > (player.tfl ?? 0)) fail(label, 'tackles for loss must include credited sacks');
    if ((player.goAheadFieldGoal ?? 0) > (player.longFieldGoal ?? 0) ||
        (player.longFieldGoal && !player.fieldGoalsMade)) fail(label, 'field-goal distances require a matching make');
    if (player.longReturnTd && !player.returnTds) fail(label, 'a return touchdown distance requires a return touchdown');
    box.players.push(player);
  }
  for (const game of stats.values()) {
    if (!game.players.length && Object.values(game.coverage).some(Boolean)) fail('GameStats', `no player lines for ${game.id}`);
  }
  return [...stats.values()];
}

function setPath(record, path, value) {
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce((object, key) => object[key] ??= {}, record);
  parent[keys.at(-1)] = value;
}

function settingType(key) {
  if (Object.hasOwn(SETTINGS, key)) return SETTINGS[key];
  const match = /^chapterTransitions\.([a-z]+)-to-([a-z]+)\.(video|poster|frames)$/.exec(key);
  if (!match) return;
  const [, from, to, field] = match;
  const start = transitionChapters.indexOf(from);
  if (start >= 0 && transitionChapters.indexOf(to) > start) return cutMedia[field];
}

export function compilePacket(packet, { campaignBase = '' } = {}) {
  if (packet?.version !== 1) fail('Packet', 'expected football intake version 1');
  const requiredAnswer = key => text(packet.answers?.[FORM[key]]) || fail(FORM[key], 'required');
  if (!boolean(requiredAnswer('approved'), FORM.approved)) fail(FORM.approved, 'review the packet before exporting a preview');
  const slug = requiredAnswer('slug');
  if (!identifier.test(slug) || slug.length > 60) fail(FORM.slug, 'use up to 60 lowercase letters, digits, and hyphens');
  const season = {
    slug,
    team: requiredAnswer('team'),
    shortTeam: requiredAnswer('shortTeam'),
    mascot: requiredAnswer('mascot'),
    season: number(requiredAnswer('season'), FORM.season, 2000, 2099, true),
    venue: requiredAnswer('venue'),
    city: requiredAnswer('city'),
    ticketsUrl: https(requiredAnswer('ticketsUrl'), FORM.ticketsUrl),
    colors: Object.fromEntries(['primary', 'accent', 'deep', 'background', 'paper']
      .map(key => [key === 'primary' ? 'red' : key, hex(requiredAnswer(key), FORM[key])])),
    artwork: {},
  };
  const media = unique(table(packet, 'Media', true), 'id', 'Media');
  const files = new Set();
  function asset(id, extensions, label) {
    const item = media.get(id);
    if (!item) return fail(label, `Media has no ID "${id}"`);
    if (!boolean(item.approved, `Media row ${item.row} approved`)) fail(label, `media "${id}" needs approval`);
    if (!assetFilename.test(item.filename) || !extensions.includes(item.filename.split('.').at(-1).toLowerCase())) {
      fail(label, `use a plain filename with one of these extensions: ${extensions.join(', ')}`);
    }
    files.add(item.filename);
    return `${campaignBase}team-media/${item.filename}`;
  }

  function parse(value, type, label) {
    if (TYPES[type]) return asset(value, TYPES[type], label);
    switch (type) {
      case 'text': return value;
      case 'url': return https(value, label);
      case 'hex': return hex(value, label);
      case 'hex-list': return value.split(',').map(color => hex(color.trim(), label));
      case 'rgb-list': return value.split(';').map(color => {
        const channels = color.trim().split(',');
        if (channels.length !== 3) fail(label, 'use R,G,B triplets separated by semicolons');
        return channels.map(part => number(part.trim(), label, 0, 255, true)).join(',');
      });
      case 'boolean': return boolean(value, label);
      case 'fraction': return number(value, label, 0, 1);
      case 'percent': return number(value, label, 0, 100);
      case 'point': {
        const parts = value.split(',');
        if (parts.length !== 2 || parts.some(part => !part.trim())) fail(label, 'supply x,y as percentages');
        return parts.map(part => number(part.trim(), label, 0, 100));
      }
      case 'seconds': return number(value, label, 0, 3600);
      case 'number': return number(value, label, -90, 90);
      case 'whole-number': return number(value, label, 0, Number.MAX_SAFE_INTEGER, true);
      case 'social-platform': return Object.hasOwn(socialDomains, value)
        ? value : fail(label, 'choose Instagram, Facebook, X, or TikTok');
      case 'positive-integer': return number(value, label, 1, 1000, true);
      case 'year': return number(value, label, 2000, 2100, true);
      case 'jersey-number': return /^\d{1,2}$/.test(value) ? value : fail(label, 'use one or two digits');
      case 'coach-preview': return value === 'animated' ? value : fail(label, 'use animated for a sample coach call');
      case 'finale-style': return /^(cinematic|standard)$/.test(value) ? value : fail(label, 'use cinematic or standard');
      case 'position': return /^\d{1,3}% \d{1,3}%$/.test(value) && value.split(' ').every(p => parseInt(p, 10) <= 100)
        ? value : fail(label, 'use two percentages between 0% and 100%, for example 50% 75%');
      default: throw new Error(`Unsupported intake field type: ${type}`);
    }
  }

  const settings = unique(table(packet, 'Settings', true), 'key', 'Settings');
  const honors = table(packet, 'Honors');
  const teamIntro = settings.get('introTeamVideo')?.value;
  for (const [key, row] of settings) {
    const type = settingType(key);
    if (!type) fail(`Settings row ${row.row}`, `unknown key "${key}"`);
    if (!honors.length && key.startsWith('championship.')) continue;
    if (teamIntro && key.startsWith('intro')) continue;
    if (row.value) setPath(season, key, parse(row.value, type, key));
  }
  if (teamIntro) {
    season.introVideo = asset(teamIntro, TYPES.video, 'Hype Intro video');
    season.introUsesTeamFilm = true;
  }
  if (season.socialPost) {
    const post = season.socialPost;
    for (const field of ['platform', 'handle', 'url', 'image', 'likes', 'comments']) {
      if (post[field] === undefined) fail('Post of the Season', `supply socialPost.${field}`);
    }
    const handle = post.handle.replace(/^@/, '');
    if (!/^[\w.-]{1,80}$/.test(handle)) fail('socialPost.handle', 'use the official account handle');
    post.handle = handle;
    const link = new URL(post.url);
    if (link.pathname === '/' || !socialDomains[post.platform].some(domain =>
      link.hostname === domain || link.hostname.endsWith('.' + domain))) {
      fail('socialPost.url', 'use a direct link on the selected platform');
    }
    post.imageAlt = media.get(settings.get('socialPost.image').value).alt || season.team + ' social post artwork';
  }
  // One quick question: up to three of the school's teams with home games to offer, after Your Fan Type.
  // The template supplies its own answer IDs for "None right now" and Skip.
  const questionRows = table(packet, 'FanQuestion');
  if (season.fanQuestion && !questionRows.length) fail('FanQuestion', 'add a choice to ask the question');
  if (questionRows.length) {
    if (questionRows.length > 3) fail('FanQuestion', 'use up to three choices');
    const prompt = season.fanQuestion?.prompt;
    if (prompt && prompt.length > 80) fail('fanQuestion.prompt', 'keep the question to 80 characters');
    season.fanQuestion = { ...(prompt && { prompt }), choices: [...unique(questionRows, 'id', 'FanQuestion').values()].map(row => {
      const label = `FanQuestion row ${row.row}`;
      if (!identifier.test(row.id) || row.id.length > 40 || ['none', 'skipped'].includes(row.id)) {
        fail(label, 'use a stable lowercase ID such as mens-basketball, other than none or skipped');
      }
      if (!row.label || row.label.length > 24) fail(label, 'supply a display label of up to 24 characters');
      return { id: row.id, label: row.label, ...(row.url && { url: https(row.url, `${label} url`) }) };
    }) };
  }
  if (honors.length) {
    season.championship ??= {};
    const chapterPhoto = settings.get('championship.photo')?.value;
    if (chapterPhoto) season.championship.photoAlt = media.get(chapterPhoto).alt;
    season.championship.honors = honors.map(row => {
      const label = `Honors row ${row.row}`;
      if (!['rank', 'national', 'conference', 'bowl'].includes(row.type)) {
        fail(label, 'use rank, national, conference, or bowl');
      }
      if (!row.name || !row.title) fail(label, 'supply an honor name and title');
      if (row.source) https(row.source, `${label} source`);
      return {
        type: row.type, name: row.name, title: row.title,
        ...(row.detail && { detail: row.detail }),
        ...(row.photo && { photo: asset(row.photo, TYPES.cutout, label), photoAlt: media.get(row.photo).alt }),
      };
    });
  }
  for (const key of ['artwork.emblem', 'artwork.openingStadium']) {
    if (!settings.get(key)?.value) fail(key, 'add the approved Media ID in Settings');
  }
  if (season.artwork.openingSkyline && season.artwork.openingSkyline.at === undefined) fail('artwork.openingSkyline.at', 'height is required when supplying a tilt');
  if (season.introFrames && (!season.introFrames.image || !season.introFrames.count)) fail('introFrames', 'supply both image and count');
  if (season.introFrames?.resumeImage && (!(season.introTitleCue > 0) || season.introTitleCue * 24 >= season.introFrames.count)) {
    fail('introFrames.resumeImage', 'set the title cue inside the film for its post-title frames');
  }
  if (!season.introVideo && (season.introFrames || season.introCuts || season.introCalls || season.introMotionImage || season.introTitleCue !== undefined || season.introMusicCue !== undefined || season.introStartsWithFilm)) {
    fail('introVideo', 'required when supplying a film fallback or cue');
  }
  for (const [slot, call] of Object.entries(season.introCalls ?? {})) {
    if (!call.audio || call.at === undefined) fail(`introCalls.${slot}`, 'supply an approved MP3 and a start time in seconds');
    if (slot === 'gamesClip' && !season.introCuts?.games?.video) {
      fail(`introCalls.${slot}`, 'supply the matching Games insert');
    }
    if (slot === 'resume' && (!(season.introTitleCue > 0) || call.at < season.introTitleCue)) {
      fail(`introCalls.${slot}`, 'place the call after the opening film’s title cue');
    }
    if (slot === 'moments' && call.at >= (call.titleSeconds ?? 1.25)) {
      fail(`introCalls.${slot}`, 'place the call before the Moments title ends');
    }
  }
  const chapterDestinations = new Set();
  const chapterCuts = Object.entries(season.chapterTransitions ?? {});
  for (const [join] of chapterCuts) {
    const destination = join.split('-to-')[1];
    if (chapterDestinations.has(destination)) fail(`chapterTransitions.${join}`, 'supply one incoming cut per chapter');
    chapterDestinations.add(destination);
  }
  for (const [key, cut] of [
    ['highlightTransition', season.highlightTransition], ['highlightExitTransition', season.highlightExitTransition],
    ...Object.entries(season.introCuts ?? {}).map(([cue, cut]) => [`introCuts.${cue}`, cut]),
    ...chapterCuts.map(([join, cut]) => [`chapterTransitions.${join}`, cut]),
  ]) {
    if (cut && !cut.video) fail(`${key}.video`, 'required when supplying a transition poster or frame sheet');
  }
  if (season.coachMessage?.video) {
    if (!season.coachMessage.name) fail('Coach message', 'supply the speaker name with the recording');
    delete season.coachMessage.preview;
  } else if (season.coachMessage?.preview === 'animated') {
    season.coachMessage = { ...season.coachMessage, preview: 'animated', video: 'art/coach-sample.mp4' };
  } else if (season.coachMessage && (season.coachMessage.poster || season.coachMessage.captions)) {
    fail('Coach message', 'supply the recording with the poster or captions');
  } else {
    delete season.coachMessage;
  }
  if (season.music) {
    if (!season.music.track) fail('music.track', 'supply the approved MP3 when setting music cues');
    const { start = 0, loopStart = 0, loopEnd } = season.music;
    if (loopEnd !== undefined && loopEnd <= Math.max(start, loopStart)) fail('music.loopEnd', 'use a time after start and loopStart');
  }

  const gameRows = unique(table(packet, 'Games', true), 'id', 'Games');
  const games = [...gameRows.values()].map(row => {
    const label = `Games row ${row.row}`;
    if (!gameId.test(row.id)) fail(label, 'use a stable game ID with letters, numbers, periods, underscores, colons, or hyphens');
    const date = new Date(row.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== row.date) {
      fail(label, 'format dates as YYYY-MM-DD');
    }
    if (!['home', 'away', 'neutral'].includes(row.site.toLowerCase())) fail(label, 'site must be home, away, or neutral');
    if (!row.opponent) fail(label, 'supply the opponent');
    const completed = boolean(row.completed, `${label} completed`);
    const game = { id: row.id, date: row.date, opponent: row.opponent, completed };
    for (const key of ['kickoffAt', 'endedAt']) {
      if (!row[key]) continue;
      const timestamp = row[key];
      if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?[+-]\d{2}:[0-5]\d$/.test(timestamp) ||
          !Number.isFinite(Date.parse(timestamp)) || new Date(timestamp.slice(0, 10)).toISOString().slice(0, 10) !== timestamp.slice(0, 10)) {
        fail(`${label} ${key}`, 'use a local timestamp with its UTC offset, such as 2026-10-17T17:30-06:00');
      }
      game[key] = timestamp;
    }
    if (game.kickoffAt && !game.kickoffAt.startsWith(row.date)) fail(`${label} kickoffAt`, 'use the local game date');
    if (game.endedAt && (!game.kickoffAt || Date.parse(game.endedAt) <= Date.parse(game.kickoffAt))) {
      fail(`${label} endedAt`, 'supply a timestamp after kickoff');
    }
    if (completed) {
      game.points = number(row.points, `${label} points`, 0, 999, true);
      game.allowed = number(row.allowed, `${label} allowed`, 0, 999, true);
    } else if (row.points || row.allowed) fail(label, 'leave scores blank for games without a final result');
    for (const key of ['rivalry', 'bowl', 'majorWin']) if (row[key]) game[key] = boolean(row[key], `${label} ${key}`);
    for (const key of ['opponentLogo', 'highlightsPoster']) if (row[key]) game[key] = asset(row[key], IMAGE, `${label} ${key}`);
    if (row.title) game.title = row.title;
    if (row.highlightsUrl) {
      game.highlightsUrl = https(row.highlightsUrl, `${label} highlightsUrl`);
      const url = new URL(game.highlightsUrl);
      const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) :
        ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
          ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1] : '';
      if (!/^[\w-]{11}$/.test(id ?? '')) fail(`${label} highlightsUrl`, 'use an embeddable YouTube video link');
    }
    if (row.opponentHelmetColor || row.opponentHelmetLogo) {
      game.opponentHelmet = {};
      if (row.opponentHelmetColor) game.opponentHelmet.color = hex(row.opponentHelmetColor, `${label} helmet color`);
      if (row.opponentHelmetLogo) game.opponentHelmet.logo = asset(row.opponentHelmetLogo, IMAGE, `${label} helmet logo`);
    }
    return game;
  });
  season.homeGames = games.filter(game => gameRows.get(game.id).site.toLowerCase() === 'home');
  season.otherGames = games.filter(game => !season.homeGames.includes(game));
  if (!season.homeGames.some(game => game.completed)) fail('Games', 'supply at least one completed home game');
  if (season.highlight) {
    const selected = games.find(game => game.id === season.highlight.id);
    if (!selected?.completed || selected.points <= selected.allowed) fail('highlight.id', 'use the ID of a completed win in Games');
  }

  season.athletes = [...unique(table(packet, 'Athletes'), 'id', 'Athletes').values()].map(row => {
    const label = `Athletes row ${row.row}`;
    for (const name of ['name', 'number', 'position', 'action']) if (!row[name]) fail(label, `supply ${name}`);
    const athlete = {
      id: row.id, name: row.name, number: parse(row.number, 'jersey-number', label), position: row.position,
      action: asset(row.action, IMAGE, `${label} action`),
      stats: [1, 2, 3].flatMap(i => {
        const value = row[`stat${i}Value`], name = row[`stat${i}Label`];
        if (!value && !name) return [];
        if (!value || !name) fail(label, `supply both value and label for stat ${i}`);
        return [[value, name]];
      }),
    };
    if (row.portrait) athlete.portrait = asset(row.portrait, IMAGE, `${label} portrait`);
    if (row.focusX || row.focusY) athlete.focus = [row.focusX, row.focusY].map(value => number(value, `${label} focus`, 0, 1));
    if (row.cardZoom) athlete.cardZoom = number(row.cardZoom, `${label} cardZoom`, 1, 4);
    for (const key of ['profile', 'actionSource']) if (row[key]) athlete[key] = https(row[key], `${label} ${key}`);
    for (const key of athleteStoryColumns) if (row[key]) athlete[key] = row[key];
    return athlete;
  });

  const [levels, messages, events] = donorTables.map(tab => table(packet, tab));
  const club = season.donorClub;
  if ((club || levels.length || messages.length || events.length) && !club?.name) {
    fail('donorClub.name', 'supply the club name to include the donor screens');
  }
  if (club) {
    if (levels.length) club.levels = [...unique(levels, 'id', 'DonorLevels').values()].map(({id, label, color}) => ({
      id, label:label || id, ...(color && { color:hex(color, 'DonorLevels color') }),
    }));
    if (messages.length) club.messages = messages.map(({from, quote, video, poster, row}) => {
      const label = `DonorMessages row ${row}`;
      if (from === 'coach' ? !season.coachMessage?.name : !season.athletes.some(athlete => athlete.id === from)) {
        fail(label, 'use coach with a configured coach, or an Athletes ID');
      }
      if (!quote && !video) fail(label, 'supply an approved quote or video');
      return { ...(from === 'coach' ? {from} : {athlete:from}), ...(quote && {quote}),
        ...(video && { video:asset(video, VIDEO, label) }), ...(poster && { poster:asset(poster, IMAGE, label) }) };
    });
    if (events.length) club.events = events.map(({title, start, end, location, detail, row}) => {
      const validDate = value => {
        if (!/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d)?$/.test(value)) return false;
        const date = new Date(value.slice(0, 10));
        return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value.slice(0, 10);
      };
      if (!title || !validDate(start) || (end && (!validDate(end) || end.length !== start.length || end < start))) {
        fail(`DonorEvents row ${row}`, 'use a title and ordered local dates in YYYY-MM-DD or YYYY-MM-DDTHH:MM format');
      }
      return { title, start, ...(end && {end}), ...(location && {location}), ...(detail && {detail}) };
    });
    if (club.footage && !(club.footage.url || club.footage.video)) fail('Donor game film', 'supply a URL or video');
  }

  const heroMedia = [...unique(table(packet, 'HeroMedia'), 'playerId', 'HeroMedia').values()].map(row => {
    const label = `HeroMedia row ${row.row}`;
    if (!gameId.test(row.playerId) || !row.name || (!row.portrait && !row.cutout)) {
      fail(label, 'supply a stable player ID, name, and at least one approved image');
    }
    return [row.playerId, {
      name: row.name,
      ...(row.portrait && { portrait: asset(row.portrait, IMAGE, `${label} portrait`) }),
      ...(row.cutout && { cutout: asset(row.cutout, TYPES.cutout, `${label} studio cutout`) }),
    }];
  });
  if (heroMedia.length) season.gamedayHeroes = { ...season.gamedayHeroes, media: Object.fromEntries(heroMedia) };

  const loadoutRows = table(packet, 'Loadout');
  const loadoutEnabled = season.gamedayLoadout?.enabled !== false;
  const loadout = season.gamedayLoadout ?? {};
  delete loadout.enabled;
  for (const row of loadoutRows) {
    const label = `Loadout row ${row.row}`;
    if (!['locations', 'snacks', 'gear'].includes(row.group)) fail(label, 'group must be locations, snacks, or gear');
    const sharedRoom = row.group === 'locations' && row.label.toLowerCase() === 'fan cave';
    if (!row.label || (!row.image && row.group === 'locations' && !sharedRoom)) fail(label, 'supply a label and a Media ID for locations');
    if (row.theme && (row.group !== 'gear' || !['foam', 'blanket'].includes(row.theme))) fail(label, 'theme may be foam or blanket for gear only');
    const entries = loadout[row.group] ??= [];
    if (entries.length >= 3 || entries.some(option => option.label.toLowerCase() === row.label.toLowerCase())) fail(label, 'use up to three distinct options per group');
    const option = { label: row.label };
    if (row.image && !sharedRoom) option.image = asset(row.image, IMAGE, label);
    if (row.theme) option.theme = row.theme;
    entries.push(option);
  }
  season.gamedayLoadout = loadoutEnabled ? loadout : false;
  season.jersey = { defaultNumber: String(season.season).slice(-2), verified: false, ...season.jersey };

  const merch = table(packet, 'Merch');
  if (merch.length && !season.merch?.storeUrl) fail('merch.storeUrl', 'required when adding products');
  if (merch.length > 3) fail('Merch', 'use up to three products');
  if (merch.length) season.merch.items = merch.map(row => ({
    name: row.title || fail(`Merch row ${row.row}`, 'supply a product title'),
    url: https(row.url, `Merch row ${row.row} url`),
    image: https(row.image, `Merch row ${row.row} image`),
  }));

  season.finale ??= {};
  season.finale.style ??= 'cinematic';
  const partners = table(packet, 'Partners');
  if (partners.length) {
    if (season.finale.style !== 'cinematic') fail('Partners', 'choose the cinematic finale to display partner logos');
    season.finale.partners = [...unique(partners, 'name', 'Partners').values()].map(row => ({
      name: row.name,
      logo: asset(row.logo, TYPES.cutout, `Partners row ${row.row} logo`),
      ...(row.url && { url: https(row.url, `Partners row ${row.row} url`) }),
    }));
  }
  if (season.finale.style === 'cinematic') {
    season.finalePage = campaignBase + 'finale/index.html';
    const finalePhoto = settings.get('finale.stadium')?.value || settings.get('artwork.stadium')?.value
      || settings.get('artwork.openingStadium').value;
    const record = media.get(finalePhoto);
    season.finale.stadium ??= season.artwork.stadium || season.artwork.openingStadium;
    season.finale.stadiumAlt = record.alt || `${season.venue} football stadium`;
    if ((season.finale.flagWebm || season.finale.flagApple || season.finale.flagMotion) &&
        !(season.finale.flagStill && season.finale.flagWebm && season.finale.flagApple)) {
      fail('Finale flag', 'supply a still, WebM, and Apple variant together for motion');
    }
  } else {
    if (season.finale.flagStill || season.finale.flagWebm || season.finale.flagApple || season.finale.flagMotion) {
      fail('Finale flag', 'choose the cinematic finale to use flag artwork');
    }
    season.artwork.stadium ||= season.finale.stadium || season.artwork.openingStadium;
  }
  season.mediaCredits = [...media.values()].filter(record => files.has(record.filename) && record.credit)
    .map(record => ({
      label: record.alt || record.filename,
      author: record.credit,
      source: record.source ? https(record.source, `Media row ${record.row} source`) : '',
      license: record.license,
      licenseUrl: record.licenseUrl ? https(record.licenseUrl, `Media row ${record.row} licenseUrl`) : '',
    }));

  const completed = season.homeGames.filter(game => game.completed).sort((a, b) => a.date.localeCompare(b.date));
  const attended = completed.filter((_, index) => index % 3 !== 1).map(game => game.id);
  const fan = { name: 'Alex Taylor', attended };
  return { season, fan, files: [...files].sort(), heroStats: compileGameStats(packet, games) };
}
