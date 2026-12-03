// Picks and orders a donor's story. Pure: no DOM, so tools/story.test.mjs can run it in Node.
import { SECTIONS, makeCtx, welcome } from './sections.js';

const MAX_MIDDLE = 6;   // sections between the welcome and the closing three, so a story stays under about ten pages

export function selectSections(donor, db, { shared = false } = {}) {
  const ctx = makeCtx(donor, db, shared);
  const rels = donor.relationship === 'both' ? ['donor', 'sponsor'] : [donor.relationship];
  const scored = SECTIONS
    .filter(s => s.for.some(r => rels.includes(r)))
    .filter(s => !shared || !(s.private || (s.personal && !donor.sharing.personalDetails)))   // a shared copy keeps personal pages out
    .filter(s => s.available(ctx))
    .map(s => ({ section: s, score: s.relevance(ctx) }))
    .filter(x => x.score >= (x.section.min ?? .35));

  const middle = scored.filter(x => x.section.slot !== 'close').sort((a, b) => b.score - a.score).slice(0, MAX_MIDDLE);
  const close = scored.filter(x => x.section.slot === 'close').sort((a, b) => a.section.order - b.section.order);

  // The best-matched section opens the story, its natural companion follows it (an athlete, then her era and
  // today's; a project, then the coach who'll use it), and the rest keep the story's usual order.
  const ordered = [];
  if (middle.length) {
    const lead = middle[0];
    ordered.push(lead);
    const follow = lead.section.follow && middle.find(x => x.section.id === lead.section.follow);
    if (follow) ordered.push(follow);
    ordered.push(...middle.filter(x => !ordered.includes(x)).sort((a, b) => a.section.order - b.section.order));
  }
  return { ctx, welcome: welcome(ctx), sections: [...ordered, ...close].map(x => ({ ...x, id: x.section.id })) };
}

// The selection rendered: one entry per page, with the markup the section built.
export function buildStory(donor, db, options) {
  const plan = selectSections(donor, db, options);
  return { ...plan, pages: plan.sections.map(({ section, score }) => ({ id: section.id, title: section.title, score, ...section.build(plan.ctx) })) };
}

export function describeStory(donor, db, options) {
  return selectSections(donor, db, options).sections.map(x => x.section.title);
}
