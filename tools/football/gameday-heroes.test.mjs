import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { gamedayHeroes } from './gameday-heroes.mjs';
import { importCfbd, importOfficial } from './import-gameday-stats.mjs';
import { COLUMNS, compilePacket } from './packet.mjs';

const byuPacket = () => JSON.parse(readFileSync(new URL('../../examples/byu-football/packet.json', import.meta.url), 'utf8'));

test('the SUU preview picks different heroes and totals for different attended games', () => {
  const read = name => readFileSync(new URL('../../public/college-football/' + name, import.meta.url), 'utf8');
  const window = {};
  runInNewContext(read('southern-utah.js'), { window });
  const lookup = read('suu-demo-heroes.js');
  const score = attended => {
    window.footballFan.attended = attended;
    runInNewContext(lookup, { window });
    return window.footballFan.gamedayHeroes;
  };
  const sample = score(window.footballFan.attended);
  assert.equal(sample.gamesAttended, 4);
  assert.equal(sample.units.offense.name, 'Will Burns');
  assert.equal(sample.units.offense.totals.passingYards, 671);
  const opener = score(['2026-09-05']);
  assert.equal(opener.units.specialTeams.status, 'no-qualifier');
  const idahoState = score(['2026-09-26', '2026-09-26']);
  assert.equal(idahoState.gamesAttended, 1);
  assert.equal(idahoState.units.offense.name, 'Floyd Chalk');
  assert.equal(idahoState.units.defense.name, 'Mason Stromstad');
  assert.equal(idahoState.units.specialTeams.name, 'Jayden Rogers');
  assert.equal(score(['2026-09-26', '2026-09-05']).gamesAttended, 2);
  assert.equal(score(['2026-09-05', 'unknown']), undefined);
  assert.equal(score([]), undefined);
});

test('the five-game BYU fan gets accurate totals, while changing attendance changes awards', () => {
  const { heroStats, fan } = compilePacket(byuPacket());
  const full = gamedayHeroes(heroStats, fan.attended);
  assert.equal(full.gamesAttended, 5);
  assert.deepEqual(full.units.offense.totals, {
    passingYards: 1187, rushingYards: 299, receivingYards: 15, touchdownsAccountedFor: 18,
  });
  assert.equal(full.units.defense.name, 'Cade Uluave');
  assert.equal(full.units.defense.totals.tackles, 25);
  assert.equal(full.units.specialTeams.name, 'Cannon DeVries');
  assert.equal(full.units.specialTeams.totals.returnYards, 351);
  assert.equal(full.units.specialTeams.highlight.yards, 100);
  const two = gamedayHeroes(heroStats, ['byu-2026-iowa-state', 'byu-2026-notre-dame', 'byu-2026-notre-dame']);
  assert.equal(two.gamesAttended, 2);
  assert.equal(two.units.specialTeams.status, 'no-qualifier');
  const away = gamedayHeroes(heroStats, ['byu-2026-tcu', 'byu-2026-notre-dame']);
  assert.deepEqual(away.units.offense, { status: 'incomplete', gamesCovered: 1 });
  assert.equal(gamedayHeroes(heroStats, []).units.offense.status, 'no-attendance');
});

test('packet validation rejects duplicate player lines and stale box scores', () => {
  const packet = byuPacket();
  packet.tables.GameStats.push(packet.tables.GameStats[1]);
  assert.throws(() => compilePacket(packet), /unique stable player ID/);
  packet.tables.GameStats.pop();
  packet.tables.GameStatSources[1][COLUMNS.GameStatSources.indexOf('points')] = '99';
  assert.throws(() => compilePacket(packet), /must match the final/);
});

test('CFBD season ingestion reconciles the local game and never credits the opponent', async () => {
  const packet = byuPacket();
  const category = (name, fields) => ({
    name, types: Object.entries(fields).map(([type, stat]) => ({
      name: type, athletes: [{ id: '1', name: 'Demo Quarterback', stat: String(stat) }],
    })),
  });
  const requests = [];
  const api = async (path, query) => {
    requests.push({ path, query });
    if (path === '/games') return [{
      id: 42, completed: true, season: 2026, startDate: '2026-10-04T00:00:00Z',
      neutralSite: false, homeTeam: 'TCU', awayTeam: 'BYU', homePoints: 10, awayPoints: 17,
    }];
    return [{ id: 42, teams: [
      { team: 'TCU', homeAway: 'home', points: 10, categories: [category('passing', { YDS: 900 })] },
      { team: 'BYU', homeAway: 'away', points: 17, categories: [
        category('passing', { YDS: 275, TD: 2, INT: 0 }),
        category('rushing', { YDS: 35, TD: 1 }),
        category('receiving', { YDS: 0, TD: 0 }),
      ] },
    ] }];
  };
  const { packet: enriched, report } = await importCfbd(packet, { team: 'BYU' }, api);
  assert.equal(requests.length, 2);
  assert.equal(report.find(row => row.gameId === 'byu-2026-tcu').status, 'imported');
  assert.equal(report.find(row => row.gameId === 'byu-2026-utah-tech').status, 'existing-source');
  const result = gamedayHeroes(compilePacket(enriched).heroStats, ['byu-2026-tcu']);
  assert.equal(result.units.offense.totals.passingYards, 275);
  assert.equal(result.units.specialTeams.status, 'incomplete');
  const repeated = await importCfbd(enriched, { team: 'BYU' }, api);
  assert.deepEqual(repeated.packet, enriched);
  assert.deepEqual((await importCfbd(packet, { team: 'BYU', gameIds: { 'byu-2026-tcu': 43 } }, api)).packet, packet);
});

test('official box score importer validates score/date and finds the go-ahead kicker', async () => {
  const packet = byuPacket();
  const table = (caption, rows) => `<table aria-label="${caption}">${rows.map(row =>
    '<tr>' + row.map(cell => `<td>${cell}</td>`).join('') + '</tr>').join('')}</table>`;
  const html = '<title>Football vs Arizona State on 10/31/2026 - Box Score</title>' +
    table('Game scoreboard', [['Team', 'Total'], ['BYU', '27'], ['Arizona State', '20']]) +
    table('BYU Offensive Passing Statistics', [['Player', 'Yds.', 'TD', 'Int.'], ['Bachmeier, Bear', '236', '1', '1']]) +
    table('BYU Offensive Rushing Statistics', [['Player', 'Net', 'TD'], ['Moa, Sione', '20', '2']]) +
    table('BYU Offensive Receiving Statistics', [['Player', 'Yds.', 'TD'], ['Kasper, Kyler', '13', '1']]) +
    table('BYU Defensive Statistics', [['Player', 'Solo', 'Ast', 'TFL/Yds', 'Sack/Yds', 'FF', 'INT', 'BrUp', 'QH', 'Blkd'],
      ['Uluave, Cade', '2', '5', '1/2', '1/2', '-', '-', '-', '2', '-']]) +
    table('BYU Punting Statistics', [['Player', 'Punts', 'In. 20', 'TB'], ['Shurtz, Fuller', '3', '1', '0']]) +
    table('BYU All Returns Statistics', [['Player', 'Ret.', 'Yds.', 'Lg.', 'Ret.', 'Yds.', 'Lg.'],
      ['DeVries, Cannon', '2', '39', '33', '2', '43', '23']]) +
    table('BYU Field Goals Statistics', [['Player', 'Qtr.', 'Clock', 'Yds.', 'Result'], ['Dunn, Matthias', '4', '12:08', '45', 'GOOD']]) +
    table('BYU Point After Touchdown Statistics', [['Player', 'Att', 'Made', 'Att', 'Made'], ['Dunn, Matthias', '3', '3', '0', '0']]) +
    table('Scoring Summary', [['Team', 'Quarter', 'Team abbreviation', 'Time', 'Scoring Play', 'BYU', 'ASU'],
      ['', '3', 'ASU', '01:15', 'ASU - game tying touchdown', '17', '17'],
      ['', '4', 'BYU', '12:08', 'BYU - Dunn,Matthias 45 yd field goal', '20', '17'],
      ['', '4', 'ASU', '00:57', 'ASU - final field goal', '27', '20']]);
  const options = { team: 'BYU', officialBoxes: { 'byu-2026-arizona-state': 'https://example.com/box-score' } };
  const { packet: enriched, report } = await importOfficial(packet, options, async () => html);
  assert.equal(report[0].status, 'imported');
  const winners = gamedayHeroes(compilePacket(enriched).heroStats, ['byu-2026-arizona-state']).units;
  assert.equal(winners.specialTeams.name, 'Matthias Dunn');
  assert.equal(winners.specialTeams.highlight.yards, 45);
  const rejected = await importOfficial(packet, options, async () => html.replace('10/31/2026', '10/30/2026'));
  assert.equal(rejected.report[0].status, 'needs-review');
  assert.deepEqual(rejected.packet, packet);
});
