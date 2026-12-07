export const heroUnits = ['offense', 'defense', 'specialTeams'];
const weights = {
  offense: { passYds: .04, rushYds: .1, recYds: .1, passTd: 4, rushTd: 6, recTd: 6, intThrown: -2 },
  // A sack already appears as a tackle for loss, so the additional sack credit is two.
  defense: { solo: 1, assist: .5, tfl: 2, sacks: 2, interceptions: 5, ff: 3, breakups: 1, hurries: .5 },
  specialTeams: { fieldGoalsMade: 3, fieldGoalsMissed: -1, extraPoints: .25, puntReturnYds: .08,
    kickReturnYds: .05, returnTds: 6, blocks: 5, puntsInside20: 1, puntTouchbacks: -1 },
};
export const heroStatFields = [
  ...Object.values(weights).flatMap(Object.keys), 'longFieldGoal', 'goAheadFieldGoal', 'longPuntReturn', 'longKickReturn', 'longReturnTd',
];
export const coverageFields = heroUnits.map(unit => unit + 'Complete');

function score(unit, line) {
  const base = Object.entries(weights[unit]).reduce((sum, [stat, weight]) => sum + (line[stat] ?? 0) * weight, 0);
  if (unit !== 'specialTeams') return base;
  return base + Number(line.longFieldGoal >= 40) + 3 * Number(line.goAheadFieldGoal > 0);
}

function specialMoment(line) {
  return line.fieldGoalsMade >= 3 || line.longFieldGoal >= 50 || line.goAheadFieldGoal > 0 ||
    line.returnTds > 0 || line.blocks > 0 || line.longPuntReturn >= 40 || line.longKickReturn >= 50 ||
    (line.puntsInside20 >= 3 && !line.puntTouchbacks);
}

// The stat package carries team data. The fan's confirmed attendance is supplied only when creating a recap.
export function gamedayHeroes(stats, attended) {
  if (!stats?.length) return undefined;
  const ids = new Set(attended.map(String));
  const games = new Map(stats.map(game => [game.id, game]));
  const selected = [...ids].map(id => games.get(id));
  const result = { gamesAttended: ids.size, units: {} };
  for (const unit of heroUnits) {
    const covered = selected.filter(game => game?.coverage[unit]).length;
    if (!ids.size || covered !== ids.size) {
      result.units[unit] = { status: ids.size ? 'incomplete' : 'no-attendance', gamesCovered: covered };
      continue;
    }
    const roster = new Map();
    for (const game of selected) {
      for (const player of game.players) {
        if (!roster.has(player.id)) roster.set(player.id, { id: player.id, name: player.name, appearances: [] });
        roster.get(player.id).appearances.push({ game, player, points: score(unit, player) });
      }
    }
    const ranked = [...roster.values()].flatMap(athlete => {
      if (unit === 'specialTeams' && !athlete.appearances.some(({ player }) => specialMoment(player))) return [];
      const total = Math.round(100 * athlete.appearances.reduce((sum, appearance) => sum + appearance.points, 0));
      return total > 0 ? [{ ...athlete, total, best: Math.round(100 * Math.max(...athlete.appearances.map(game => game.points))) }] : [];
    });
    ranked.sort((a, b) => b.total - a.total || b.best - a.best || a.id.localeCompare(b.id, 'en'));
    const winner = ranked[0];
    if (!winner) {
      result.units[unit] = { status: 'no-qualifier', gamesCovered: covered };
      continue;
    }
    const sum = field => winner.appearances.reduce((total, { player }) => total + (player[field] ?? 0), 0);
    let totals;
    if (unit === 'offense') totals = {
      passingYards: sum('passYds'), rushingYards: sum('rushYds'), receivingYards: sum('recYds'),
      touchdownsAccountedFor: sum('passTd') + sum('rushTd') + sum('recTd'),
    };
    if (unit === 'defense') totals = {
      tackles: sum('solo') + sum('assist'), tacklesForLoss: sum('tfl'), sacks: sum('sacks'),
      quarterbackHurries: sum('hurries'), interceptions: sum('interceptions'), forcedFumbles: sum('ff'), passBreakups: sum('breakups'),
    };
    if (unit === 'specialTeams') totals = {
      fieldGoalsMade: sum('fieldGoalsMade'), extraPoints: sum('extraPoints'),
      returnYards: sum('puntReturnYds') + sum('kickReturnYds'), returnTouchdowns: sum('returnTds'),
      blocks: sum('blocks'), puntsInside20: sum('puntsInside20'),
    };
    let highlight;
    if (unit === 'specialTeams') {
      for (const [field, type] of [['longReturnTd', 'return-touchdown'], ['goAheadFieldGoal', 'go-ahead-field-goal']]) {
        const play = winner.appearances.filter(({ player }) => player[field])
          .sort((a, b) => b.player[field] - a.player[field] || a.game.date.localeCompare(b.game.date))[0];
        if (play) {
          highlight = { gameId: play.game.id, opponent: play.game.opponent, type, yards: play.player[field] };
          break;
        }
      }
    }
    result.units[unit] = {
      status: 'ready', gamesCovered: covered, playerId: winner.id, name: winner.name, totals,
      ...(highlight && { highlight }),
    };
  }
  return result;
}
