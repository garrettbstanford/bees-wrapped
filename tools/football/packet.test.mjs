import assert from 'node:assert/strict';
import { cp, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildPreview, imageSize } from './build.mjs';
import { inspectPage } from './source-media.mjs';
import { COLUMNS, compilePacket, FORM } from './packet.mjs';

const data = (tab, entries) => [COLUMNS[tab], ...entries.map(row => COLUMNS[tab].map(key => row[key] ?? ''))];
const fixture = () => ({
  version: 1,
  answers: Object.fromEntries(Object.entries({
    team: 'North & Summit', shortTeam: 'NS', mascot: 'Foxes', slug: 'north-summit', season: '2028',
    venue: 'Summit Field', city: 'Summit City', ticketsUrl: 'https://example.com/tickets',
    primary: '#153C88', accent: '#87BAFF', deep: '#162847', background: '#090F19', paper: '#F7F9FF',
    approved: 'Yes', workbook: 'https://docs.google.com/spreadsheets/d/workbook-id/edit',
    mediaFolder: 'https://drive.google.com/drive/folders/assets-id',
  }).map(([key, value]) => [FORM[key], value])),
  tables: {
    Games: data('Games', [
      { id: 'Game:901', date: '2028-09-02', site: 'Home', opponent: 'South College', completed: 'Yes', points: '31', allowed: '10' },
      { id: 'game-902', date: '2028-09-08', site: 'Neutral', opponent: 'North College', completed: 'Yes', points: '23', allowed: '20', rivalry: 'Yes' },
      { id: 'game-903', date: '2028-10-14', site: 'Home', opponent: 'East College', completed: 'No' },
    ]),
    Media: data('Media', [
      { id: 'logo', filename: 'logo.webp', approved: 'Yes' },
      { id: 'venue', filename: 'venue.webp', approved: 'Yes', alt: 'Summit Field at night', credit: 'School Photography', source: 'https://example.com/media' },
    ]),
    Settings: data('Settings', [
      { key: 'artwork.emblem', value: 'logo' },
      { key: 'artwork.openingStadium', value: 'venue' },
      { key: 'finale.nextYear', value: '2030' },
      { key: 'highlight.id', value: 'game-902' },
      { key: 'chapters.jersey', value: 'No' },
    ]),
  },
});

test('the athlete pack can draw every three-card order without duplicates', async () => {
  const player = await readFile(new URL('../../public/college-football/athlete-pack.js', import.meta.url), 'utf8');
  const entry = "  const frame = slide.closest('.frame');";
  assert.ok(player.includes(entry), 'Intercept the draw before setting up the card UI');
  const render = runInNewContext(`(window, document, localStorage, Math) => ${player.replace(entry,
    '  return cards.map(card => card.id);')}`);
  const athletes = Array.from({ length: 8 }, (_, index) => ({ id: `athlete-${index}` }));
  let removed = false;
  const document = { querySelector: () => ({ remove() { removed = true; } }) };
  function draw(fan, pool = athletes, storage, random = .25) {
    const window = { footballSeason: { slug: 'north-summit', season: 2028, athletes: pool }, footballFan: fan };
    return Array.from(render(window, document, storage, Object.assign(Object.create(Math), { random: () => random })) ?? []);
  }
  const orders = new Set();
  for (let index = 0; index < 4096; index++) {
    const cards = draw({ id: `fan-${index}` });
    assert.equal(cards.length, 3);
    assert.equal(new Set(cards).size, 3);
    orders.add(cards.join(','));
  }
  assert.equal(orders.size, 8 * 7 * 6);

  const fan = { id: 'fan-1' };
  const first = draw(fan);
  const other = athletes.find(athlete => !first.includes(athlete.id));
  assert.deepEqual(draw({ ...fan, cardId: other.id }, athletes.toReversed()), first);
  assert.equal(new Set(draw(fan, athletes.slice(0, 2))).size, 2);
  assert.equal(draw(fan, athletes.slice(0, 1)).length, 1);
  assert.deepEqual(draw(fan, []), []);
  assert.ok(removed);

  const browser = new Map();
  const storage = { getItem: key => browser.get(key), setItem: (key, value) => browser.set(key, value) };
  assert.deepEqual(draw({}, athletes, storage), draw({}, athletes, storage, .75));
  assert.equal(browser.get('wrapped-pack-visitor'), (.25).toString(36));
});

test('packages approved opening beats and exact chapter joins with optional fallbacks', () => {
  const packet = fixture();
  const settings = packet.tables.Settings;
  packet.tables.Media.push(data('Media', [{ id: 'clip', filename: 'play.mp4', approved: 'Yes' }])[1]);
  settings.push(['introVideo', 'clip'], ['introCuts.games.video', 'clip'], ['introCuts.games.frames', 'venue'],
    ['chapterTransitions.numbers-to-pack.video', 'clip'], ['chapterTransitions.numbers-to-pack.poster', 'logo']);
  const { season, files } = compilePacket(packet);
  assert.deepEqual(season.introCuts.games, { video: 'team-media/play.mp4', frames: 'team-media/venue.webp' });
  assert.deepEqual(season.chapterTransitions['numbers-to-pack'], { video: 'team-media/play.mp4', poster: 'team-media/logo.webp' });
  assert.ok(files.includes('play.mp4'));
  settings.push(['chapterTransitions.games-to-pack.video', 'clip']);
  assert.throws(() => compilePacket(packet), /one incoming cut per chapter/);
  settings.pop();
  settings.push(['chapterTransitions.pack-to-numbers.video', 'clip']);
  assert.throws(() => compilePacket(packet), /unknown key/);
  settings.pop();
  settings.push(['chapterTransitions.fan-to-social.frames', 'logo']);
  assert.throws(() => compilePacket(packet), /chapterTransitions\.fan-to-social\.video/);
});

test('uses an approved team hype video without losing the prepared intro choice', () => {
  const packet = fixture();
  const [, prepared, upload] = data('Media', [
    { id: 'prepared', filename: 'prepared.mp4', approved: 'Yes' },
    { id: 'team-cut', filename: 'team-cut.webm', approved: 'No' },
  ]);
  packet.tables.Media.push(prepared, upload);
  packet.tables.Settings.push(['introVideo', 'prepared'], ['introTitleCue', '2'], ['introMusicCue', '2.25'],
    ['introFrames.image', 'venue'], ['introFrames.count', '100'], ['introFrames.resumeImage', 'venue'], ['introCuts.games.video', 'prepared'],
    ['chapterTransitions.numbers-to-pack.video', 'prepared'], ['introTeamVideo', 'team-cut']);
  assert.throws(() => compilePacket(packet), /Hype Intro video: media "team-cut" needs approval/);
  upload[2] = 'Yes';
  const { season } = compilePacket(packet);
  assert.equal(season.introVideo, 'team-media/team-cut.webm');
  assert.equal(season.introUsesTeamFilm, true);
  for (const key of ['introTitleCue', 'introMusicCue', 'introFrames', 'introCuts']) assert.equal(season[key], undefined);
  assert.equal(season.chapterTransitions['numbers-to-pack'].video, 'team-media/prepared.mp4');
  packet.tables.Settings.pop();
  const restored = compilePacket(packet);
  assert.equal(restored.season.introVideo, 'team-media/prepared.mp4');
  assert.equal(restored.season.introTitleCue, 2);
  assert.equal(restored.season.introFrames.count, 100);
  assert.equal(restored.season.introFrames.resumeImage, restored.season.introFrames.image);
  assert.ok(!restored.files.includes('team-cut.webm'));
});

test('only packages approved play calls for the prepared opening and its matching beats', () => {
  const packet = fixture();
  packet.tables.Media.push(...data('Media', [
    { id: 'opening', filename: 'opening.mp4', approved: 'Yes' },
    { id: 'call', filename: 'radio-call.mp3', approved: 'Yes' },
  ]).slice(1));
  const settings = packet.tables.Settings;
  settings.push(['introVideo', 'opening'], ['introTitleCue', '3'], ['introCalls.resume.audio', 'call']);
  assert.throws(() => compilePacket(packet), /start time in seconds/);
  settings.push(['introCalls.resume.at', '2.95']);
  assert.throws(() => compilePacket(packet), /after the opening film’s title cue/);
  settings.at(-1)[1] = '3.29';
  settings.push(['introCalls.gamesClip.audio', 'call'], ['introCalls.gamesClip.at', '0.29']);
  assert.throws(() => compilePacket(packet), /matching Games insert/);
  settings.push(['introCuts.games.video', 'opening']);
  settings.push(['introCalls.moments.audio', 'call'], ['introCalls.moments.at', '2.25']);
  assert.throws(() => compilePacket(packet), /before the Moments title ends/);
  settings.push(['introCalls.moments.titleSeconds', '3.30']);
  assert.deepEqual(compilePacket(packet).season.introCalls, {
    resume: { audio: 'team-media/radio-call.mp3', at: 3.29 },
    gamesClip: { audio: 'team-media/radio-call.mp3', at: 0.29 },
    moments: { audio: 'team-media/radio-call.mp3', at: 2.25, titleSeconds: 3.30 },
  });
  settings.push(['introTeamVideo', 'opening']);
  const teamEdit = compilePacket(packet);
  assert.equal(teamEdit.season.introCalls, undefined);
  assert.ok(!teamEdit.files.includes('radio-call.mp3'));
});

test('a school can use the shared donor room and add approved gifts without a room photograph', () => {
  const packet = fixture();
  packet.tables.Settings.push(['donorClub.name', 'Summit Club'], ['donorClub.logo', 'logo'],
    ['donorClub.footage.url', 'https://example.com/film'], ['donorClub.footage.poster', 'venue']);
  packet.tables.DonorLevels = data('DonorLevels', [{id:'alumni', label:'Alumni', color:'#ad9872'}]);
  packet.tables.DonorEvents = data('DonorEvents', [{title:'Club evening', start:'2028-10-14T17:30'}]);
  packet.tables.Athletes = data('Athletes', [{id:'qb', name:'Jordan', number:'7', position:'QB', action:'venue'}]);
  packet.tables.DonorMessages = data('DonorMessages', [{from:'qb', quote:'Thank you.'}]);
  const {season, fan} = compilePacket(packet, {campaignBase:'/summit/college-football/'});
  assert.equal(season.donorClub.locker, undefined);
  assert.equal(fan.donorClub, undefined);
  assert.equal(season.donorClub.logo, '/summit/college-football/team-media/logo.webp');
  assert.deepEqual(season.donorClub.messages, [{athlete:'qb', quote:'Thank you.'}]);
  assert.equal(season.donorClub.events[0].start, '2028-10-14T17:30');
  packet.tables.Settings.push(['donorClub.locker.image','venue'], ['donorClub.locker.gifts.events','19, 72']);
  assert.deepEqual(compilePacket(packet).season.donorClub.locker, {image:'team-media/venue.webp',gifts:{events:[19,72]}});
  packet.tables.DonorMessages[1][0] = 'another-player';
  assert.throws(() => compilePacket(packet), /Athletes ID/);
});

test('compiles a separate school game schedule, branded finale and approved media', () => {
  const packet = fixture();
  packet.tables.Athletes = data('Athletes', [
    { id: 's-qb', name: 'Quinn Fox', number: '00', position: 'Quarterback', action: 'venue', stat1Value: '1,500', stat1Label: 'Pass yards', focusX: '0', focusY: '0.5' },
  ]);
  packet.tables.Settings.push(['merch.storeUrl', 'https://example.com/shop']);
  packet.tables.Loadout = data('Loadout', [{ group: 'snacks', label: 'Maple Bar' }]);
  packet.tables.Settings.push(['gamedayLoadout.replaceStadium', 'Yes']);
  packet.tables.Merch = data('Merch', [{ title: 'Cap', url: 'https://example.com/cap', image: 'https://example.com/cap.png' }]);
  packet.tables.Settings.push(['championship.record', '11–2']);
  packet.tables.Honors = data('Honors', [{ type: 'conference', name: 'Summit', title: 'Runners-up', photo: 'venue', source: 'https://example.com/results' }]);
  packet.tables.Partners = data('Partners', [{ name: 'Summit Partner', logo: 'logo', url: 'https://example.com/partner' }]);
  packet.tables.Settings.push(['music.track', 'track'], ['music.loopEnd', '20']);
  packet.tables.Media.push(data('Media', [{ id: 'track', filename: 'soundtrack.mp3', approved: 'Yes' }])[1]);
  const { season, fan, files } = compilePacket(packet);
  assert.equal(season.colors.red, '#153C88');
  assert.deepEqual(season.homeGames.map(game => game.id), ['Game:901', 'game-903']);
  assert.equal(season.otherGames[0].id, 'game-902');
  assert.deepEqual(fan.attended, ['Game:901']);
  assert.equal(season.athletes[0].number, '00');
  assert.deepEqual(season.athletes[0].focus, [0, .5]);
  assert.equal(season.merch.items[0].name, 'Cap');
  assert.deepEqual(season.gamedayLoadout.snacks, [{ label: 'Maple Bar' }]);
  assert.equal(season.gamedayLoadout.replaceStadium, true);
  assert.deepEqual(season.championship, {
    record: '11–2',
    honors: [{ type: 'conference', name: 'Summit', title: 'Runners-up', photo: 'team-media/venue.webp', photoAlt: 'Summit Field at night' }],
  });
  assert.equal(season.finalePage, 'finale/index.html');
  assert.equal(season.finale.stadium, 'team-media/venue.webp');
  assert.equal(season.finale.stadiumAlt, 'Summit Field at night');
  assert.equal(season.mediaCredits[0].author, 'School Photography');
  assert.equal(season.chapters.jersey, false);
  assert.equal(season.finale.partners[0].logo, 'team-media/logo.webp');
  assert.deepEqual(season.music, { track: 'team-media/soundtrack.mp3', loopEnd: 20 });
  assert.deepEqual(files, ['logo.webp', 'soundtrack.mp3', 'venue.webp']);
});

test('athlete card stories are optional in both new and existing workbooks', () => {
  const packet = fixture();
  const player = { id: 's-qb', name: 'Quinn Fox', number: '00', position: 'Quarterback', action: 'venue' };
  const stories = {
    walkoutSong: 'Title — Artist', walkoutReason: 'I love the drum intro.', numberReason: 'I wore it in my first game.',
  };
  packet.tables.Athletes = data('Athletes', [
    { ...player, ...stories }, { ...player, id: 's-wr', numberReason: 'My dad wore it.' },
  ]);
  const [first, second] = compilePacket(packet).season.athletes;
  for (const [key, value] of Object.entries(stories)) assert.equal(first[key], value);
  assert.equal(second.numberReason, 'My dad wore it.');
  assert.equal(second.walkoutSong, undefined);
  assert.equal(second.walkoutReason, undefined);

  const oldHeaders = COLUMNS.Athletes.filter(key => !Object.hasOwn(stories, key));
  packet.tables.Athletes = [oldHeaders, oldHeaders.map(key => player[key] ?? '')];
  const [legacy] = compilePacket(packet).season.athletes;
  assert.equal(legacy.number, '00');
  for (const key of Object.keys(stories)) assert.equal(legacy[key], undefined);
});

test('Fan Cave rows use the shared room with a school TV still and optional video', () => {
  const packet = fixture();
  packet.tables.Settings.push(['gamedayLoadout.fanCaveScreen', 'venue']);
  for (const image of ['', 'retired-room-photo']) {
    packet.tables.Loadout = data('Loadout', [
      { group: 'locations', label: 'Fan Cave', image },
      { group: 'locations', label: 'Stadium', image: 'venue' },
    ]);
    assert.deepEqual(compilePacket(packet).season.gamedayLoadout, {
      fanCaveScreen: 'team-media/venue.webp',
      locations: [{ label: 'Fan Cave' }, { label: 'Stadium', image: 'team-media/venue.webp' }],
    });
  }
  packet.tables.Media.push(data('Media', [{ id:'game-clip', filename:'replay.mp4', approved:'Yes' }])[1]);
  packet.tables.Settings.push(['gamedayLoadout.fanCaveVideo', 'game-clip']);
  const {gamedayLoadout} = compilePacket(packet).season;
  assert.equal(gamedayLoadout.fanCaveVideo, 'team-media/replay.mp4');
  assert.equal(gamedayLoadout.fanCaveScreen, 'team-media/venue.webp');
  packet.tables.Settings.at(-1)[1] = 'venue';
  assert.throws(() => compilePacket(packet), /extensions/);
});

test('Stadium lighting can use an approved photo-specific map or the automatic turf response', () => {
  const packet = fixture();
  assert.equal(compilePacket(packet).season.gamedayLoadout?.stadiumLightMap, undefined);
  packet.tables.Settings.push(['gamedayLoadout.stadiumLightMap', 'night-map']);
  const row = data('Media', [{id:'night-map', filename:'night-map.png', approved:'Yes'}])[1];
  packet.tables.Media.push(row);
  const {season, files} = compilePacket(packet);
  assert.equal(season.gamedayLoadout.stadiumLightMap, 'team-media/night-map.png');
  assert.ok(files.includes('night-map.png'));
  row[COLUMNS.Media.indexOf('filename')] = 'night-map.jpg';
  assert.throws(() => compilePacket(packet), /extensions/);
});

test('Fan Cave accepts an optional school mascot cutout from the approved media', () => {
  const packet = fixture();
  const key = 'gamedayLoadout.fanCaveMascotPlush';
  packet.tables.Settings.push([key, '']);
  assert.equal(compilePacket(packet).season.gamedayLoadout?.fanCaveMascotPlush, undefined);
  packet.tables.Settings.at(-1)[1] = 'mascot-plush';
  const plush = data('Media', [{ id: 'mascot-plush', filename: 'fox.webp', approved: 'Yes' }])[1];
  packet.tables.Media.push(plush);
  const { season, files } = compilePacket(packet);
  assert.equal(season.gamedayLoadout.fanCaveMascotPlush, 'team-media/fox.webp');
  assert.ok(files.includes('fox.webp'));
  plush[COLUMNS.Media.indexOf('filename')] = 'fox.jpg';
  assert.throws(() => compilePacket(packet), /extensions/);
});

test('uses a coach sample for review and selects a recording when supplied', () => {
  const packet = fixture();
  packet.tables.Settings.push(['coachMessage.preview', 'animated'], ['coachMessage.name','Coach Example'], ['coachMessage.headshot','venue']);
  packet.tables.Settings.push(['coachMessage.headshotFocus', '51% 37%']);
  assert.deepEqual(compilePacket(packet).season.coachMessage, {
    preview:'animated', name:'Coach Example', headshot:'team-media/venue.webp', headshotFocus:'51% 37%', video:'art/coach-sample.mp4',
  });
  packet.tables.Media.push(data('Media', [{ id:'coach-film', filename:'coach.mp4', approved:'Yes' }])[1]);
  packet.tables.Settings.push(['coachMessage.video','coach-film']);
  assert.deepEqual(compilePacket(packet).season.coachMessage, {
    name:'Coach Example', headshot:'team-media/venue.webp', headshotFocus:'51% 37%', video:'team-media/coach.mp4',
  });
});

test('sources athlete photos and official shop metadata without accepting an identity mismatch', () => {
  const page = 'https://school.example/roster/student';
  const html = `<meta content="Rowan Hale - Football" property="og:title">
    <meta property="og:image" content="/hall.jpg?w=900&amp;h=1100">
    <img alt="Rowan Hale" url="/rowan.jpg" title="Roster portrait" caption="Photo by School Photo">
  `;
  const record = inspectPage(html, page, { id:'rowan', kind:'athlete', name:'Rowan Hale' });
  assert.equal(record.portrait, 'https://school.example/rowan.jpg');
  assert.equal(record.image, 'https://school.example/hall.jpg?w=900&h=1100');
  assert.equal(record.portraitCredit, 'School Photo');
  assert.throws(() => inspectPage(html, page, { kind:'athlete', name:'Carter Hale' }), /does not match/);
  assert.throws(() => inspectPage(html + '<meta property="product:availability" content="out of stock">',
    page, { kind:'merch' }), /no longer available/);
});

test('preserves older Games workbooks and accepts offset-bearing photo match times', () => {
  const packet = fixture();
  const rows = packet.tables.Games;
  packet.tables.Games = rows.map(row => row.slice(0, -2));
  assert.equal(compilePacket(packet).season.homeGames[0].kickoffAt, undefined);

  packet.tables.Games = rows;
  const start = COLUMNS.Games.indexOf('kickoffAt');
  const end = COLUMNS.Games.indexOf('endedAt');
  rows[1][start] = '2028-09-02T21:00-06:00';
  rows[1][end] = '2028-09-03T00:21-06:00';
  packet.tables.Settings.push(['chapters.eventPhotos', 'Yes']);
  const { season } = compilePacket(packet);
  assert.equal(season.chapters.eventPhotos, true);
  assert.equal(season.homeGames[0].endedAt, '2028-09-03T00:21-06:00');
  rows[1][end] = '2028-09-02T20:59-06:00';
  assert.throws(() => compilePacket(packet), /timestamp after kickoff/);
  rows[1][start] = '2028-09-02T21:00';
  assert.throws(() => compilePacket(packet), /with its UTC offset/);
});

test('packages one optional social post and validates its platform and engagement counts', () => {
  const packet = fixture();
  assert.equal(compilePacket(packet).season.socialPost, undefined);
  const post = {
    platform:'X', handle:'@NorthSummit', url:'https://x.com/NorthSummit/status/123',
    image:'venue', likes:'6827', comments:'0', caption:'What a finish.',
  };
  const settings = Object.entries(post).map(([key, value]) => [`socialPost.${key}`, value]);
  packet.tables.Settings.push(...settings);
  assert.deepEqual(compilePacket(packet).season.socialPost, {
    ...post, handle:'NorthSummit', image:'team-media/venue.webp', likes:6827, comments:0, imageAlt:'Summit Field at night',
  });
  packet.tables.Media.push(data('Media', [{ id:'social-clip', filename:'touchdown.mp4', approved:'Yes' }])[1]);
  packet.tables.Settings.push(['socialPost.video', 'social-clip']);
  assert.equal(compilePacket(packet).season.socialPost.video, 'team-media/touchdown.mp4');
  settings.find(([key]) => key === 'socialPost.url')[1] = 'https://example.com/status/123';
  assert.throws(() => compilePacket(packet), /direct link on the selected platform/);
  settings.find(([key]) => key === 'socialPost.comments')[1] = '';
  assert.throws(() => compilePacket(packet), /supply socialPost.comments/);
});

test('the BYU opening packages motion for each title insert when autoplay is blocked', async () => {
  const folder = new URL('../../examples/byu-football/', import.meta.url);
  const packet = JSON.parse(await readFile(new URL('packet.json', folder), 'utf8'));
  const { season } = compilePacket(packet);
  assert.ok(season.introVideo);
  assert.ok(season.introTitleCue > 0);
  for (const slot of ['games', 'moments', 'memories']) {
    const cut = season.introCuts[slot];
    assert.ok(cut.video);
    const sheet = new URL(cut.frames.replace(/^team-media\//, 'media/'), folder);
    const { width, height } = imageSize(await readFile(sheet));
    assert.ok(Math.floor(width / 320) * Math.floor(height / 568) >= 31, slot);
  }
});

test('the BYU demo hides Game Day Heroes and offers the three sample survey choices', async () => {
  const packet = JSON.parse(await readFile(new URL('../../examples/byu-football/packet.json', import.meta.url), 'utf8'));
  const { season } = compilePacket(packet);
  assert.equal(season.chapters.gamedayHeroes, false);
  assert.deepEqual(season.fanQuestion.choices.map(choice => choice.label), [
    'Men’s basketball', 'Women’s basketball', 'Women’s volleyball',
  ]);
});

test('packages an optional fan question with up to three team choices', () => {
  const packet = fixture();
  assert.equal(compilePacket(packet).season.fanQuestion, undefined);
  packet.tables.FanQuestion = data('FanQuestion', [
    { id:'mens-basketball', label:'Men’s basketball', url:'https://example.com/tickets/mbb' },
    { id:'gymnastics', label:'Gymnastics' },
  ]);
  assert.deepEqual(compilePacket(packet).season.fanQuestion, { choices:[
    { id:'mens-basketball', label:'Men’s basketball', url:'https://example.com/tickets/mbb' },
    { id:'gymnastics', label:'Gymnastics' },
  ] });
  packet.tables.Settings.push(['fanQuestion.prompt', 'Which NS team would you like to see next?']);
  assert.equal(compilePacket(packet).season.fanQuestion.prompt, 'Which NS team would you like to see next?');

  const cases = [
    [p => p.tables.FanQuestion[2][0] = 'none', /other than none/],
    [p => p.tables.FanQuestion[2][0] = 'skipped', /other than none or skipped/],
    [p => p.tables.FanQuestion[2][0] = 'Gymnastics', /stable lowercase ID/],
    [p => p.tables.FanQuestion[2][0] = 'mens-basketball', /unique id/],
    [p => p.tables.FanQuestion[2][1] = '', /display label/],
    [p => p.tables.FanQuestion[1][2] = 'http://example.com/tickets', /public HTTPS/],
    [p => p.tables.FanQuestion.push(...data('FanQuestion', [{ id:'a', label:'A' }, { id:'b', label:'B' }]).slice(1)), /up to three/],
    [p => p.tables.FanQuestion.splice(1), /add a choice/],
  ];
  for (const [change, expected] of cases) {
    const copy = structuredClone(packet);
    change(copy);
    assert.throws(() => compilePacket(copy), expected);
  }
});

test('blocks invalid selections, unapproved files and unsafe inputs', () => {
  const cases = [
    [p => p.tables.Games[1][1] = '2028-02-30', /date/i],
    [p => p.tables.Games[2][0] = p.tables.Games[1][0], /unique id/],
    [p => p.tables.Games[1][5] = '', /points/],
    [p => p.tables.Settings[4][1] = 'game-903', /completed win/],
    [p => p.tables.Media[1][2] = 'No', /needs approval/],
    [p => p.tables.Media[1][1] = '../logo.webp', /plain filename/],
    [p => p.tables.Settings.push(['__proto__.polluted', 'Yes']), /unknown key/],
    [p => p.tables.Settings.push(['introStartsWithFilm', 'Yes']), /introVideo/],
    [p => p.tables.Settings.push(['finale.flagWebm', 'venue']), /extensions/],
    [p => p.tables.Settings.push(['music.fadeIn', '2']), /music.track/],
    [p => p.answers[FORM.ticketsUrl] = 'javascript:alert(1)', /public HTTPS/],
    [p => p.tables.Honors = data('Honors', [{ type: 'regional', name: 'Summit', title: 'Champions' }]), /Honors row 2/],
  ];
  for (const [change, expected] of cases) {
    const packet = fixture();
    change(packet);
    assert.throws(() => compilePacket(packet), expected);
  }
});

test('builds a separate local or linked preview and leaves the previous build intact on an invalid update', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'wrapped-football-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const local = join(temp, 'packet.json');
  const media = join(temp, 'media');
  const targetRoot = join(temp, 'previews');
  await mkdir(media);
  for (const [name, asset] of [['logo', 'fan-icons/bolt.webp'], ['venue', 'kickoff-night-stadium.webp']]) {
    await cp(new URL(`../../public/college-football/art/${asset}`, import.meta.url), join(media, name + '.webp'));
  }
  const packet = fixture();
  packet.answers['Approval contact email'] = 'private@example.com';
  packet.recipient = { name: 'do not publish' };
  await writeFile(local, JSON.stringify(packet));
  const { destination } = await buildPreview(local, { targetRoot });
  const compiled = join(destination, 'college-football');
  const recap = await readFile(join(compiled, 'index.html'), 'utf8');
  const finale = await readFile(join(compiled, 'finale', 'index.html'), 'utf8');
  assert.match(recap, /North &amp; Summit Football Wrapped/);
  assert.match(recap, /class="header-bubble decision-link" href="https:\/\/suu\.builtbyaether\.com\/season-wrapped\/"/);
  assert.match(recap, /team-media\/logo\.webp/);
  assert.match(recap, /--loading-accent:#87BAFF/);
  assert.match(finale, /Back in 2030 \| North &amp; Summit Football/);
  assert.doesNotMatch(recap + finale, /suu-|southern-utah|tbirdtickets|for-schools|championship-preview/);
  assert.equal(await readFile(join(destination, 'index.html'), 'utf8'), recap);
  for (const path of ['southern-utah.js', 'suu-demo-heroes.js', 'for-schools.html', 'art/suu-opening-film.mp4', 'finale/suu-finale-art.js', 'championship-preview.js', 'art/championship']) {
    await assert.rejects(lstat(join(compiled, path)), { code: 'ENOENT' });
  }
  const configPath = join(compiled, 'campaign.js');
  const config = await readFile(configPath, 'utf8');
  const window = {};
  runInNewContext(config, { window });
  assert.equal(window.footballFan.name, 'Alex Taylor');
  assert.equal(window.footballSeason.donorClub.name, 'Demo Supporters Club');
  assert.equal(window.footballFan.donorClub.level, 'Member');
  assert.doesNotMatch(config, /private@example|do not publish|drive\.google/);

  const mounted = await buildPreview(local, { targetRoot: join(temp, 'mounted'), mountPath: '/summit' });
  const school = join(mounted.destination, 'college-football');
  const home = await readFile(join(mounted.destination, 'index.html'), 'utf8');
  const end = await readFile(join(school, 'finale/index.html'), 'utf8');
  assert.match(home, /src="\/app\.js"/);
  assert.match(home, /src="\/college-football\/gameday-loadout\.js"/);
  for (const page of [home, end]) {
    assert.match(page, /src="\/summit\/college-football\/campaign\.js"/);
    assert.match(page, /href="\/college-football\/fonts\.css"/);
    assert.match(page, /href="\/summit\/college-football\/team-media\/logo\.webp"/);
  }
  runInNewContext(await readFile(join(school, 'campaign.js'), 'utf8'), { window });
  assert.equal(window.footballSeason.finalePage, '/summit/college-football/finale/index.html');
  assert.equal(window.footballSeason.finale.stadium, '/summit/college-football/team-media/venue.webp');
  for (const file of ['app.js', 'college-football/gameday-loadout.js', 'college-football/art']) {
    await assert.rejects(lstat(join(mounted.destination, file)), { code: 'ENOENT' });
  }

  const overviewPath = join(media, 'overview.json');
  await writeFile(overviewPath, JSON.stringify({
    intro: 'A sample <fan> story',
    scenes: [
      { image: 'venue.webp', label: 'The venue', alt: 'The home stadium' },
      { image: 'logo.webp', label: 'The mark', alt: 'The school mark' },
    ],
  }));
  await buildPreview(local, { targetRoot, overviewPath });
  const overview = await readFile(join(compiled, 'for-schools.html'), 'utf8');
  assert.match(overview, /Give North &amp; Summit fans their own Season Wrapped/);
  assert.match(overview, /A sample &lt;fan&gt; story/);
  assert.match(overview, /href="\/college-football\/">View the North &amp; Summit demo/);
  assert.match(overview, /href="https:\/\/suu\.builtbyaether\.com\/college-football\/pricing\.html"/);
  assert.doesNotMatch(overview, /Southern Utah|art\/suu-|private@example/);
  assert.match(await readFile(join(compiled, 'index.html'), 'utf8'), /href="\/college-football\/for-schools\.html"/);
  assert.deepEqual(await readFile(join(compiled, 'prospect/scene-1.webp')), await readFile(join(media, 'venue.webp')));

  await writeFile(join(media, 'logo.webp'), 'HTML posing as media');
  await assert.rejects(buildPreview(local, { targetRoot }), /declared file format/);
  assert.equal(await readFile(configPath, 'utf8'), config);

  packet.tables.Settings.push(['finale.style', 'standard']);
  packet.files = { 'logo.webp': { id: 'logo-id' }, 'venue.webp': { id: 'venue-id' } };
  const drive = {
    'packet-id': JSON.stringify(packet),
    'logo-id': await readFile(join(compiled, 'team-media', 'logo.webp')),
    'venue-id': await readFile(join(compiled, 'team-media', 'venue.webp')),
  };
  const ids = [];
  await buildPreview('https://drive.google.com/file/d/packet-id/view', {
    targetRoot, token: 'test-token', fetchFile: async (id, token) => {
      assert.equal(token, 'test-token');
      ids.push(id);
      return new Response(drive[id]);
    },
  });
  assert.deepEqual(ids, ['packet-id', 'logo-id', 'venue-id']);
  const standard = {};
  runInNewContext(await readFile(configPath, 'utf8'), { window: standard });
  assert.equal(standard.footballSeason.finalePage, undefined);
  assert.equal(standard.footballSeason.artwork.stadium, 'team-media/venue.webp');
  await assert.rejects(lstat(join(compiled, 'finale')), { code: 'ENOENT' });
});

test('the Google Sheets exporter uses the same Form questions and produces a buildable packet', async () => {
  const { answers, tables } = fixture();
  tables.Honors = data('Honors', [{ type: 'rank', name: 'Final poll', title: 'No. 7' }]);
  const headers = ['Timestamp', ...Object.keys(answers), 'Approval email'];
  const cells = ['today', ...Object.values(answers), 'operator@example.com'];
  const writes = [];
  const sheet = {
    getActiveRange: () => ({ getNumRows: () => 1, getRow: () => 2 }),
    getLastColumn: () => headers.length,
    getMaxColumns: () => headers.length,
    insertColumnAfter: column => writes.push(column),
    getRange: (row, column) => ({
      getDisplayValues: () => [row === 1 ? headers : cells],
      setValue: value => writes.push([row, column, value]),
    }),
  };
  let emitted;
  const output = { createFile: (_name, data) => {
    emitted = JSON.parse(data);
    return { getUrl: () => 'https://drive.google.com/file/d/packet-id/view' };
  } };
  const assets = { getFilesByName: name => {
    let available = true;
    return { hasNext: () => available, next: () => {
      available = false;
      return { getId: () => name + '-id', getResourceKey: () => '' };
    } };
  } };
  const script = await readFile(new URL('google-sheets.gs', import.meta.url), 'utf8');
  const context = {
    SpreadsheetApp: {
      getActiveSheet: () => sheet,
      flush: () => {},
      openById: id => {
        assert.equal(id, 'workbook-id');
        return { getSheetByName: name => tables[name] && { getDataRange: () => ({ getDisplayValues: () => tables[name] }) } };
      },
    },
    DriveApp: { getFolderById: id => id === 'assets-id' ? assets : output },
    LockService: { getDocumentLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'restricted-output-id' }) },
  };
  const exporter = runInNewContext(script + '\n({ fields: WRAPPED_FORM_FIELDS, tabs: WRAPPED_TABS, exportFootballResponse, exportFootballOnSubmit })', context);
  assert.deepEqual([...exporter.fields], Object.values(FORM));
  assert.deepEqual([...exporter.tabs].sort(), Object.keys(COLUMNS).sort());
  exporter.exportFootballResponse();
  assert.equal(compilePacket(emitted).season.team, 'North & Summit');
  assert.equal(compilePacket(emitted).season.championship.honors[0].title, 'No. 7');
  assert.equal(emitted.answers['Approval email'], undefined);
  assert.equal(emitted.files['logo.webp'].id, 'logo.webp-id');
  assert.deepEqual(writes.at(-1), [2, headers.length + 1, 'https://drive.google.com/file/d/packet-id/view']);
  cells[headers.indexOf(FORM.approved)] = 'No';
  emitted = undefined;
  exporter.exportFootballOnSubmit({ range: { getSheet: () => sheet, getRow: () => 2 } });
  assert.equal(emitted, undefined);
});
