import { createHash } from 'node:crypto';
import { parse } from 'parse5';

const key = value => String(value).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = value => value.replace(/\s+/g, ' ').trim();
const content = node => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(content).join(' ');
function* elements(node, tag) {
  if (node.tagName === tag) yield node;
  for (const child of node.childNodes ?? []) yield* elements(child, tag);
}
const attr = (node, name) => node.attrs?.find(field => field.name === name)?.value;

function getTable(node) {
  const caption = [...elements(node, 'caption')][0];
  const label = clean(attr(node, 'aria-label') || (caption ? content(caption) : ''));
  const rows = [...elements(node, 'tr')].map(row => row.childNodes
    .filter(cell => ['th', 'td'].includes(cell.tagName)).map(cell => clean(content(cell))));
  return { label, rows };
}

function number(value) {
  if (/^[-–—](?:\s*\/\s*[-–—])?$/.test(value)) return 0;
  const match = /^(-?\d+(?:\.\d+)?)(?:\s*[/\-]\s*(?:-?\d+|[-–—]))?$/.exec(value);
  if (!match) throw new Error(`Unsupported box score value: ${value ?? '(missing)'}`);
  return Number(match[1]);
}

function nameParts(value) {
  const [last, first] = value.split(',').map(part => part.trim());
  return first ? `${first} ${last}` : last;
}

export function parseOfficialBoxScore(html, game, options) {
  const document = parse(html);
  const title = [...elements(document, 'title')][0];
  const dateLabel = [...elements(document, 'dt')].find(node => key(content(node)) === 'date');
  const publishedDate = dateLabel?.parentNode?.childNodes.slice(dateLabel.parentNode.childNodes.indexOf(dateLabel) + 1)
    .find(node => node.tagName === 'dd');
  const date = [title, publishedDate].filter(Boolean).map(content).join(' ').match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (!date || [date[3], date[1].padStart(2, '0'), date[2].padStart(2, '0')].join('-') !== game.date) {
    throw new Error('The official box score date does not match the completed game.');
  }
  const names = [options.team, options.abbreviation].filter(Boolean).map(key);
  const opponent = key(options.opponent || game.opponent);
  const tables = [...elements(document, 'table')].map(getTable);
  const score = tables.find(table => ['gamescoreboard', 'teamscorebyquarter'].includes(key(table.label)));
  const [, ...scoredTeams] = score?.rows ?? [];
  const teamRows = scoredTeams.filter(row => names.some(name => key(row[0]).endsWith(name) &&
    (!key(row[0]).endsWith(opponent) || name.length > opponent.length)));
  const opponentRows = scoredTeams.filter(row => key(row[0]).endsWith(opponent) && !teamRows.includes(row));
  if (teamRows.length !== 1 || opponentRows.length !== 1 ||
      Number(teamRows[0].at(-1)) !== game.points || Number(opponentRows[0].at(-1)) !== game.allowed) {
    throw new Error('The official box score teams or final score do not match the schedule.');
  }

  const roster = new Map();
  function player(publishedName) {
    const name = nameParts(publishedName);
    const spelling = clean(name).toLowerCase();
    const explicitId = Object.hasOwn(options.playerIds ?? {}, name) ? options.playerIds[name] : undefined;
    const playerId = explicitId ?? 'official:' + createHash('sha256').update(spelling).digest('hex').slice(0, 24);
    if (!roster.has(playerId)) roster.set(playerId, { playerId, name });
    return roster.get(playerId);
  }
  function read(suffixes, columns, consume, repeated = false) {
    const labels = names.flatMap(prefix => suffixes.map(suffix => prefix + suffix));
    const matches = tables.filter(table => labels.includes(key(table.label)));
    if (matches.length !== 1) return false;
    const { rows } = matches[0];
    const headers = rows.slice(0, 2).find(row => row.length >= 3 && row.slice(1).filter(cell => columns.includes(key(cell))).length >=
      (columns.length === 1 ? 2 : columns.length));
    if (!headers) return false;
    const ids = new Set();
    for (const row of rows.slice(rows.indexOf(headers) + 1)) {
      if (/^(?:team|totals?|no .*statistics for this game\.?|player)$/i.test(row[0] ?? '') || !row[0]) continue;
      if (row.length < headers.length) throw new Error(`Incomplete ${matches[0].label} player row`);
      const athlete = player(row[0]);
      if (!repeated && ids.has(athlete.playerId)) throw new Error(`Duplicate player in ${matches[0].label}: ${athlete.name}`);
      ids.add(athlete.playerId);
      consume(athlete, column => number(row[headers.findIndex(value => key(value) === column)]), row);
    }
    return true;
  }
  const passing = read(['passing', 'offensivepassingstatistics'], ['yds', 'td', 'int'], (p, n) => Object.assign(p, {
    passYds: n('yds'), passTd: n('td'), intThrown: n('int'),
  }));
  const rushing = read(['rushing', 'offensiverushingstatistics'], ['net', 'td'], (p, n) => Object.assign(p, {
    rushYds: n('net'), rushTd: n('td'),
  }));
  const receiving = read(['receiving', 'offensivereceivingstatistics'], ['yds', 'td'], (p, n) => Object.assign(p, {
    recYds: n('yds'), recTd: n('td'),
  }));
  const defense = read(['defensivestatistics', 'individualdefensivestatistics'], ['solo', 'ast', 'tflyds', 'sackyds', 'ff', 'int', 'brup', 'qh', 'blkd'], (p, n) =>
    Object.assign(p, { solo: n('solo'), assist: n('ast'), tfl: n('tflyds'), sacks: n('sackyds'), ff: n('ff'),
      interceptions: n('int'), breakups: n('brup'), hurries: n('qh'), blocks: n('blkd') }));
  const punting = read(['punting', 'puntingstatistics'], ['in20', 'tb'], (p, n) =>
    Object.assign(p, { puntsInside20: n('in20'), puntTouchbacks: n('tb') }));
  const returns = read(['allreturns', 'allreturnsstatistics'], ['ret'], (p, _n, row) =>
    Object.assign(p, { puntReturnYds: number(row[2]), longPuntReturn: number(row[3]),
      kickReturnYds: number(row[5]), longKickReturn: number(row[6]) }));
  const fieldGoals = read(['fieldgoals', 'fieldgoalsstatistics'], ['yds', 'result'], (p, n, row) => {
    if (key(row.at(-1)) === 'good') {
      p.fieldGoalsMade = (p.fieldGoalsMade ?? 0) + 1;
      p.longFieldGoal = Math.max(p.longFieldGoal ?? 0, n('yds'));
    } else p.fieldGoalsMissed = (p.fieldGoalsMissed ?? 0) + 1;
  }, true);
  const extraPoints = read(['pats', 'pointaftertouchdownstatistics'], ['made'], (p, _n, row) => {
    p.extraPoints = number(row[2]);
  });

  const scoring = tables.find(table => table.rows[0]?.some(cell => key(cell) === 'scoringplay'));
  const scores = scoring?.rows[0].slice(-2).map(key) ?? [];
  const position = scores.findIndex(score => names.includes(score));
  const quarter = scoring?.rows[0].findIndex(cell => ['qtr', 'quarter'].includes(key(cell))) ?? -1;
  let scoringMatchesFinal = false;
  if (position >= 0 && quarter >= 0) {
    let wasAhead = false;
    for (const row of scoring.rows.slice(1)) {
      const play = row.at(-3) ?? '';
      const [ours, theirs] = [row.at(position - 2), row.at(1 - position - 2)].map(Number);
      if (!Number.isFinite(ours) || !Number.isFinite(theirs) || !play) continue;
      const ahead = ours > theirs;
      scoringMatchesFinal = ours === game.points && theirs === game.allowed;
      const action = play.match(/^(.+?)\s*-\s*(.+?)\s+(\d+)\s+yd(?:s)?\s+(field goal|(?:punt|kickoff|blocked punt|blocked field goal) return)\b/i);
      if (action && names.includes(key(action[1]))) {
        const [, , name, distance, type] = action;
        const p = player(name);
        if (/return/i.test(type)) {
          p.returnTds = (p.returnTds ?? 0) + 1;
          p.longReturnTd = Math.max(p.longReturnTd ?? 0, Number(distance));
        }
        else if (!wasAhead && ahead && /^(?:4(?:th)?|\d*ot)$/i.test(row[quarter] ?? '')) {
          p.goAheadFieldGoal = Math.max(p.goAheadFieldGoal ?? 0, Number(distance));
        }
      }
      wasAhead = ahead;
    }
  }
  return {
    players: [...roster.values()],
    coverage: { offenseComplete: passing && rushing && receiving, defenseComplete: defense,
      specialTeamsComplete: defense && punting && returns && fieldGoals && extraPoints && scoringMatchesFinal },
  };
}
