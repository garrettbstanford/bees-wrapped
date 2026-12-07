// With no arguments, score the same attendance as the BYU demo fan.
import { readFileSync } from 'node:fs';
import { compilePacket } from './packet.mjs';
import { gamedayHeroes } from './gameday-heroes.mjs';

const packet = JSON.parse(readFileSync(new URL('../../examples/byu-football/packet.json', import.meta.url), 'utf8'));
const { season, fan, heroStats } = compilePacket(packet);
const games = new Map([...season.homeGames, ...season.otherGames].filter(game => game.completed).map(game => [game.id, game.opponent]));
const ids = [...new Set(process.argv.slice(2))];
const attended = ids.length ? ids : fan.attended;
if (attended.some(id => !games.has(id))) {
  console.error('Available game IDs: ' + [...games.keys()].join(', '));
  process.exit(1);
}
console.log(JSON.stringify({
  games: attended.map(id => games.get(id)), ...gamedayHeroes(heroStats, attended),
}, null, 2));
