import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { COLUMNS, compileGameStats, compilePacket, FORM } from './packet.mjs';

const api = 'https://api.collegefootballdata.com';
const key = value => String(value).normalize('NFKC').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
const labels = {
  passing: { yds: 'passYds', td: 'passTd', int: 'intThrown' },
  rushing: { yds: 'rushYds', td: 'rushTd' },
  receiving: { yds: 'recYds', td: 'recTd' },
  defensive: { tot: 'totalTackles', solo: 'solo', tfl: 'tfl', sacks: 'sacks', qbhts: 'hurries', qbh: 'hurries', qbhur: 'hurries',
    pd: 'breakups', pbu: 'breakups', ff: 'ff' },
  interceptions: { int: 'interceptions' },
  kicking: { long: 'longFieldGoal' },
  punting: { in20: 'puntsInside20', tb: 'puntTouchbacks' },
  kickreturns: { yds: 'kickReturnYds', long: 'longKickReturn', td: 'returnTds' },
  puntreturns: { yds: 'puntReturnYds', long: 'longPuntReturn', td: 'returnTds' },
};

function parseStat(value) {
  const text = String(value).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return undefined;
  return Number(text);
}

function playerLines(team, playerIds) {
  const players = new Map();
  const types = new Set();
  for (const category of team.categories ?? []) {
    const group = key(category.name);
    for (const type of category.types ?? []) {
      const name = key(type.name);
      const field = labels[group]?.[name];
      const kicking = group === 'kicking' && ['fg', 'xp'].includes(name);
      if (!field && !kicking) continue;
      let usable = true;
      for (const athlete of type.athletes ?? []) {
        if (athlete.name?.trim().toLowerCase() === 'team') continue;
        if (!athlete.id || !athlete.name?.trim()) { usable = false; continue; }
        const id = Object.hasOwn(playerIds, athlete.id) ? playerIds[athlete.id] : `cfbd:${athlete.id}`;
        if (!players.has(id)) players.set(id, { playerId: id, name: athlete.name.trim() });
        const line = players.get(id);
        if (kicking) {
          const match = String(athlete.stat).trim().match(/^(\d+)\s*[-/]\s*(\d+)$/);
          if (!match || Number(match[2]) < Number(match[1])) { usable = false; continue; }
          const [, made, attempts] = match.map(Number);
          if (name === 'xp') line.extraPoints = made;
          else {
            line.fieldGoalsMade = made;
            line.fieldGoalsMissed = attempts - made;
          }
        } else {
          const value = parseStat(athlete.stat);
          if (value === undefined) { usable = false; continue; }
          if (field === 'returnTds') line[field] = (line[field] ?? 0) + value;
          else line[field] = value;
        }
      }
      if (usable) types.add(group + ':' + name);
    }
  }
  let tacklesReconcile = true;
  for (const line of players.values()) {
    if (line.totalTackles !== undefined || line.solo !== undefined) {
      if ((line.totalTackles ?? 0) < (line.solo ?? 0)) tacklesReconcile = false;
      line.assist = Math.max(0, (line.totalTackles ?? 0) - (line.solo ?? 0));
      delete line.totalTackles;
    }
    if ((line.sacks ?? 0) > (line.tfl ?? 0)) {
      tacklesReconcile = false;
      delete line.sacks;
    }
    if (!line.fieldGoalsMade) delete line.longFieldGoal;
  }
  const has = (...fields) => fields.every(field => types.has(field));
  return {
    players: [...players.values()],
    coverage: {
      offenseComplete: has('passing:yds', 'passing:td', 'passing:int', 'rushing:yds', 'rushing:td', 'receiving:yds', 'receiving:td'),
      defenseComplete: tacklesReconcile && has('defensive:tot', 'defensive:solo', 'defensive:tfl', 'defensive:sacks') &&
        (has('defensive:pbu') || has('defensive:pd')) && (has('defensive:qbh') || has('defensive:qbhts') || has('defensive:qbhur')) &&
        has('defensive:ff', 'interceptions:int'),
      // The player endpoint does not establish which kicks swung the score or all blocked-kick credits.
      specialTeamsComplete: false,
    },
  };
}

function matchesDate(game, timestamp) {
  if (game.kickoffAt) return Date.parse(game.kickoffAt) === Date.parse(timestamp);
  if (typeof timestamp !== 'string') return false;
  if (timestamp.slice(0, 10) === game.date) return true;
  const nextMorning = Date.parse(timestamp) - Date.parse(game.date);
  return nextMorning >= 86400000 && nextMorning < 36 * 3600000;
}

function sideOf(game, remote, team, opponent, season) {
  if (!remote.completed || remote.season !== season || !matchesDate(game, remote.startDate)) return undefined;
  for (const [side, other] of [['home', 'away'], ['away', 'home']]) {
    if (key(remote[side + 'Team']) === key(team) && key(remote[other + 'Team']) === key(opponent) &&
        remote[side + 'Points'] === game.points && remote[other + 'Points'] === game.allowed &&
        (game.site === 'neutral' ? remote.neutralSite === true : game.site === side && remote.neutralSite !== true)) return side;
  }
}

const rowFor = (table, values) => COLUMNS[table].map(field => {
  const value = values[field];
  return typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value ?? '');
});

function prepareImport(input) {
  const packet = structuredClone(input);
  // An operator can source stats before the team has formally approved the build.
  const { season, heroStats } = compilePacket({ ...packet, answers: { ...packet.answers, [FORM.approved]: 'Yes' } });
  const gamesTab = packet.tables.Games;
  const siteColumns = [gamesTab[0].indexOf('id'), gamesTab[0].indexOf('site')];
  const sites = new Map(gamesTab.slice(1).map(row => [String(row[siteColumns[0]]).trim(), String(row[siteColumns[1]]).trim().toLowerCase()]));
  const games = [...season.homeGames, ...season.otherGames].filter(game => game.completed).map(game => ({
    ...game, site: sites.get(game.id),
  }));
  return { packet, season, games, heroStats };
}

function installBoxes(packet, games, changed) {
  for (const [tab, field] of [['GameStatSources', 'source'], ['GameStats', 'rows']]) {
    const [header, ...prior] = packet.tables[tab] ?? [COLUMNS[tab]];
    const keep = prior.filter(row => !changed.has(String(row[header.indexOf('gameId')]).trim()));
    const imported = [...changed.values()].flatMap(game => field === 'source' ? [game.source] : game.rows);
    packet.tables[tab] = [COLUMNS[tab], ...keep.map(row => COLUMNS[tab].map(key => row[header.indexOf(key)] ?? '')), ...imported];
  }
  compileGameStats(packet, games);
}

function boxRows(game, source, { players, coverage }) {
  return {
    source: rowFor('GameStatSources', { ...game, gameId: game.id, source, ...coverage }),
    rows: players.map(player => rowFor('GameStats', { gameId: game.id, ...player })),
  };
}

export async function importOfficial(input, options, loadHtml) {
  const { parseOfficialBoxScore } = await import('./official-gameday-stats.mjs');
  const { packet, games } = prepareImport(input);
  if (!options.team?.trim()) throw new Error('Supply the school name exactly as it appears in the official box scores.');
  const changed = new Map();
  const report = [];
  for (const [id, value] of Object.entries(options.officialBoxes ?? {})) {
    const game = games.find(candidate => candidate.id === id);
    if (!game) throw new Error(`Official box score mapping must reference a completed game: ${id}`);
    const source = typeof value === 'string' ? { url: value } : value;
    try {
      const url = new URL(source.url);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use a public HTTPS box score link.');
      const box = parseOfficialBoxScore(await loadHtml(source), game, { ...options, ...source });
      if (!box.players.length) throw new Error('No supported player tables.');
      changed.set(id, boxRows(game, url.href, box));
      report.push({ gameId: id, status: 'imported', coverage: box.coverage });
    } catch (error) {
      report.push({ gameId: id, status: 'needs-review', issue: error.message });
    }
  }
  installBoxes(packet, games, changed);
  return { packet, report };
}

export async function importCfbd(input, options, fetchJson) {
  const { packet, season, games, heroStats } = prepareImport(input);
  const team = options.team?.trim();
  if (!team) throw new Error('Supply the CFBD team name in the import mapping.');
  if (options.classification && !['fbs', 'fcs', 'ii', 'ii/iii', 'iii'].includes(options.classification)) throw new Error('Invalid CFBD classification.');
  const query = { year: String(season.season), team, seasonType: 'both' };
  if (options.classification) query.classification = options.classification;
  const [schedule, boxes] = await Promise.all([fetchJson('/games', query), fetchJson('/games/players', query)]);
  if (!Array.isArray(schedule) || !Array.isArray(boxes)) throw new Error('CFBD returned an unexpected response.');
  const stored = new Map(heroStats.map(game => [game.id, game.source]));
  const report = [];
  const changed = new Map();
  for (const game of games) {
    if (stored.has(game.id) && !stored.get(game.id).startsWith(api + '/')) {
      report.push({ gameId: game.id, status: 'existing-source' });
      continue;
    }
    const opponent = Object.hasOwn(options.opponents ?? {}, game.opponent) ? options.opponents[game.opponent] : game.opponent;
    const explicitId = Object.hasOwn(options.gameIds ?? {}, game.id) ? String(options.gameIds[game.id]) : undefined;
    const matches = schedule.flatMap(remote => {
      if (explicitId && String(remote.id) !== explicitId) return [];
      const side = sideOf(game, remote, team, opponent, season.season);
      return side ? [{ remote, side }] : [];
    });
    const match = matches[0];
    const gameBoxes = boxes.filter(box => box.id === match?.remote.id);
    const box = gameBoxes[0]?.teams?.find(candidate => candidate.homeAway === match?.side && key(candidate.team) === key(team));
    if (matches.length !== 1 || gameBoxes.length !== 1 || !box || box.points !== game.points) {
      report.push({ gameId: game.id, status: matches.length > 1 ? 'ambiguous-game' : 'missing-or-mismatched' });
      continue;
    }
    const { players, coverage } = playerLines(box, options.playerIds ?? {});
    if (!players.length) {
      report.push({ gameId: game.id, status: 'empty-box-score' });
      continue;
    }
    changed.set(game.id, boxRows(game, api + '/games/players?id=' + match.remote.id, { players, coverage }));
    report.push({ gameId: game.id, providerGameId: match.remote.id, status: 'imported', coverage });
  }
  installBoxes(packet, games, changed);
  return { packet, report };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [inputPath, mappingPath, outputPath] = process.argv.slice(2);
  try {
    if (!inputPath || !mappingPath || !outputPath) throw new Error('Usage: node tools/football/import-gameday-stats.mjs <packet.json> <mapping.json> <enriched-packet.json>');
    const [input, mapping] = await Promise.all([inputPath, mappingPath].map(async path => JSON.parse(await readFile(path, 'utf8'))));
    const { packet, report } = mapping.officialBoxes
      ? await importOfficial(input, mapping, async source => {
        if (source.file) return readFile(resolve(dirname(mappingPath), source.file), 'utf8');
        const response = await fetch(source.url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`Box score site returned HTTP ${response.status}`);
        return response.text();
      })
      : await importCfbd(input, mapping, async (path, query) => {
        const token = process.env.CFBD_API_KEY;
        if (!token) throw new Error('Set CFBD_API_KEY in the operator environment.');
        const response = await fetch(api + path + '?' + new URLSearchParams(query), {
          headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error(`CFBD ${path} returned HTTP ${response.status}`);
        return response.json();
      });
    await writeFile(outputPath, JSON.stringify(packet, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
