import { parse } from 'parse5';

// Default sales-review story. The template supplies this order; a school supplies content, not another order.
export const schoolChapterOrder = ['opening', 'kickoff', 'games', 'photos', 'championship', 'numbers', 'pack',
  'jersey', 'loadout', 'moment', 'heroes', 'fan', 'question', 'social', 'coach', 'thanks', 'locker', 'next', 'merch'];
const optional = new Set(['photos', 'championship', 'heroes', 'question', 'social', 'thanks', 'locker']);
const commonOmissions = {
  photos: 'Gameday Photos is on hold for these reviews.',
  championship: 'Season Honors is on hold for these reviews.',
  thanks: 'The thank-you requires an opted-in fictional member review.',
  locker: 'The clubhouse requires an opted-in fictional member review.',
};
const heroesOnHold = 'Game Day Heroes is on hold for this prospect review.';
export const schoolChapterOmissions = {
  suu: { ...commonOmissions, heroes: heroesOnHold },
  byu: { ...commonOmissions, question: 'The BYU review does not have a school-specific question configured.' },
  usuSample: { ...commonOmissions, heroes: heroesOnHold, question: 'The stadium sample has no question.', social: 'The stadium sample has no social post.' },
  usuFull: { ...commonOmissions, heroes: heroesOnHold, question: 'The Utah State review does not have a school-specific question configured.' },
};

const attrs = node => Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.childNodes ?? []) {
    const match = find(child, predicate);
    if (match) return match;
  }
}

export function templateChapterOrder(html) {
  const frame = find(parse(html), node => attrs(node).id === 'frame');
  if (!frame) throw new Error('The football template is missing its story frame.');
  return frame.childNodes.flatMap(node => {
    const classes = (attrs(node).class ?? '').split(/\s+/);
    return classes.includes('slide') ? [classes.find(name => name.startsWith('s-'))?.slice(2) ?? '(unkeyed slide)'] : [];
  });
}

// The release contract is for the normal first visit, not a deep link, a donor opt-in, or reduced-motion mode.
export function configuredSchoolChapters(season, fan) {
  const attended = new Set((fan.attended ?? []).map(String));
  const hasScore = game => Number.isFinite(game.points) && Number.isFinite(game.allowed);
  const isAttended = game => game.completed !== false && attended.has(String(game.id ?? game.date));
  const hasAttendedHome = Array.isArray(season.homeGames) && season.homeGames.some(game => isAttended(game) && (game.completed || hasScore(game)));
  const allGames = [...(season.homeGames ?? []), ...(season.otherGames ?? [])];
  const highlight = season.highlight;
  const member = season.donorClub?.name && fan.donorClub;
  const enabled = {
    opening: season.introVideo || season.introTextOnly,
    photos: season.chapters?.eventPhotos && allGames.some(isAttended),
    championship: season.championship?.honors?.length,
    pack: season.athletes?.length,
    jersey: season.chapters?.jersey !== false,
    loadout: season.gamedayLoadout !== false,
    moment: season.chapters?.featuredWin !== false && allGames.some(game => game.completed !== false && hasScore(game) &&
      game.points > game.allowed && (game.rivalry || game.bowl || game.majorWin || (highlight?.id != null
        ? String(game.id) === String(highlight.id) : highlight?.date === game.date))),
    heroes: season.chapters?.gamedayHeroes !== false && allGames.some(isAttended) &&
      Object.values(fan.gamedayHeroes?.units ?? {}).some(unit => unit.status === 'ready'),
    fan: season.chapters?.fanType !== false && hasAttendedHome,
    question: season.fanQuestion?.choices?.length,
    social: season.socialPost?.url && season.socialPost?.image,
    coach: season.coachMessage?.video,
    thanks: member,
    locker: member,
    merch: season.merch?.storeUrl,
  };
  return schoolChapterOrder.filter(key => !Object.hasOwn(enabled, key) || enabled[key]);
}

export function verifySchoolChapters(profile, { document, season, fan }) {
  const omissions = schoolChapterOmissions[profile];
  if (!omissions) throw new Error(`No chapter policy for ${profile}.`);
  const template = templateChapterOrder(document);
  if (template.join(',') !== schoolChapterOrder.slice(1).join(',')) {
    throw new Error(`Shared football template chapter order changed: ${template.join(', ')}.`);
  }
  const actual = configuredSchoolChapters(season, fan);
  const expected = schoolChapterOrder.filter(key => !Object.hasOwn(omissions, key));
  for (const [key, reason] of Object.entries(omissions)) {
    if (!optional.has(key) || !reason) throw new Error(`${profile}: every omitted chapter must be optional and have a reason (${key}).`);
  }
  if (actual.join(',') !== expected.join(',')) {
    const missing = expected.filter(key => !actual.includes(key));
    const unexpected = actual.filter(key => !expected.includes(key));
    throw new Error(`${profile} chapter parity check failed. Missing: ${missing.join(', ') || 'none'}. ` +
      `Unexpected: ${unexpected.join(', ') || 'none'}. Correct the content or explicitly update the optional chapter policy.`);
  }
  return { chapters: actual, omissions };
}
