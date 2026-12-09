import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { COLUMNS, FORM } from '../football/packet.mjs';
import { openStore } from './store.mjs';
import { renderCampaign } from './campaign.mjs';

test('saves an older athlete table with blank player story fields', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'wrapped-athlete-draft-'));
  const store = openStore(directory);
  t.after(async () => { store.close(); await rm(directory, { recursive:true, force:true }); });
  const id = store.create('summit-state', 2028, 'Summit State');
  const draft = store.get(id);
  const packet = JSON.parse(draft.packet);
  const header = COLUMNS.Athletes.slice(0, COLUMNS.Athletes.indexOf('walkoutSong'));
  const athlete = header.map(key => key === 'name' ? 'Rowan Hale' : '');
  packet.tables.Athletes = [header, athlete];
  const saved = store.save(draft, draft.revision, packet, false);
  assert.deepEqual(JSON.parse(saved.packet).tables.Athletes, [COLUMNS.Athletes, [...athlete, '', '', '']]);
});

test('campaigns keep private, revocable links and publish a stable season separately from drafts', async t => {
  const directory = await mkdtemp(join(tmpdir(),'wrapped-workspace-'));
  const store = openStore(directory);
  t.after(async () => { store.close(); await rm(directory,{recursive:true,force:true}); });
  const campaign = store.create('summit-state',2028,'Summit State');
  const firstLink = store.invite(campaign);
  assert.ok(store.editor(campaign,firstLink));
  const teamLink = store.invite(campaign);
  assert.equal(store.editor(campaign,firstLink),undefined);
  const initial = store.editor(campaign,teamLink);
  const packet = JSON.parse(initial.packet);
  for (const [key,value] of Object.entries({ shortTeam:'SSU', mascot:'Foxes', venue:'Summit Field', city:'Summit City',
    primary:'#2057B1',accent:'#8BBBFF',deep:'#152A4C',background:'#0A1020',paper:'#F5F8FF',ticketsUrl:'https://example.com/tickets',approved:'Yes' })) {
    packet.answers[FORM[key]] = value;
  }
  const files = ['a'.repeat(32)+'.webp','b'.repeat(32)+'.webp'];
  const values = { id:'game-01',date:'2028-09-02',opponent:'Canyon Tech',site:'Home',completed:'Yes',points:'31',allowed:'17' };
  packet.tables.Games.push(COLUMNS.Games.map(key => values[key] ?? ''));
  packet.tables.Settings.push(['artwork.emblem','mark'],['artwork.openingStadium','stadium'], ['coachMessage.preview','animated']);
  packet.tables.Media.push(['mark',files[0],'Yes','','','','',''],['stadium',files[1],'Yes','','','','','']);
  assert.throws(() => store.save(initial,0,packet,false),/uploaded to this campaign/);
  for (const filename of files) store.addFile(campaign,filename,filename);
  const submitted = store.save(initial,0,packet,true);
  assert.equal(submitted.status,'submitted');
  assert.throws(() => store.save(initial,0,packet,false),/changed/);
  const media = { copy(filename,path) {
    return cp(new URL(`../../public/college-football/art/${filename === files[0] ? 'fan-icons/bolt.webp' : 'kickoff-night-stadium.webp'}`,import.meta.url),path);
  }};
  assert.throws(() => store.save(submitted, submitted.revision, packet, false), /in review/);
  const source = { gameId: values.id, date: values.date, opponent: values.opponent, points: values.points,
    allowed: values.allowed, source: 'https://example.com/box-score', offenseComplete: 'Yes',
    defenseComplete: 'No', specialTeamsComplete: 'No' };
  const athlete = { gameId: values.id, playerId: 'player-1', name: 'Demo Quarterback', passYds: '275' };
  packet.tables.GameStatSources.push(COLUMNS.GameStatSources.map(key => source[key] ?? ''));
  packet.tables.GameStats.push(COLUMNS.GameStats.map(key => athlete[key] ?? ''));
  const enriched = store.save(submitted, submitted.revision, packet, false, { operator:true });
  assert.equal(enriched.status,'submitted');
  assert.throws(() => store.save(submitted, submitted.revision, packet, false, { operator:true }), /changed/);
  await renderCampaign(store,media,directory,enriched,'preview');
  const preview = store.get(campaign).preview;
  const draftConfig = JSON.parse(await readFile(join(directory,'builds',preview,'.season.json'),'utf8'));
  assert.equal(draftConfig.coachMessage.preview,'animated');
  assert.equal(draftConfig.chapters.eventPhotos,false);
  assert.equal(draftConfig.chapters.gamedayHeroes,false);
  assert.equal(draftConfig.championship,undefined);
  await renderCampaign(store,media,directory,enriched,'release');
  const published = store.get(campaign);
  assert.equal(published.status,'published');
  const config = JSON.parse(await readFile(join(directory,'builds',published.release,'.season.json'),'utf8'));
  assert.equal(config.team,'Summit State');
  assert.equal(config.coachMessage,undefined);
  assert.equal(config.heroStats,undefined);
  const releaseStats = JSON.parse(await readFile(join(directory,'builds',published.release,'.hero-stats.json'),'utf8'));
  assert.equal(releaseStats[0].players[0].id,'player-1');
  const publicDemo = await readFile(join(directory,'builds',published.release,'college-football/campaign.js'),'utf8');
  assert.doesNotMatch(publicDemo, /passYds|box-score/);
  const validate = new Set(['game-01']);
  assert.throws(() => store.issue(campaign,[{id:'acct-01',name:'Parker',attended:['foreign-game']}],validate),/invalid/);
  const [fan] = store.issue(campaign,[{id:'acct-01',name:'Parker',attended:['game-01','game-01']}],validate);
  assert.equal(store.editor(campaign,fan.token),undefined);
  assert.equal(store.recipient(campaign,teamLink),undefined);
  assert.deepEqual(JSON.parse(store.recipient(campaign,fan.token).payload).attended,['game-01']);
  assert.doesNotMatch(published.packet,/Parker|acct-01/);
  store.reopen(campaign);
  assert.equal(store.get(campaign).release,published.release);
  const draft = store.get(campaign);
  const teamEdited = JSON.parse(draft.packet);
  delete teamEdited.tables.GameStatSources;
  delete teamEdited.tables.GameStats;
  const saved = store.save(draft,draft.revision,teamEdited,false);
  assert.equal(JSON.parse(saved.packet).tables.GameStats.length,2);
  const next = store.create('summit-state',2029,'Summit State',campaign);
  const rollover = JSON.parse(store.get(next).packet);
  assert.equal(rollover.tables.Games.length,1);
  assert.equal(rollover.answers[FORM.ticketsUrl],undefined);
  assert.equal(rollover.answers[FORM.primary],'#2057B1');
  assert.ok(store.owns(next,files[0]));
  assert.equal(store.recipient(next,fan.token),undefined);
  store.revoke(campaign,fan.id);
  assert.equal(store.recipient(campaign,fan.token),undefined);
});
