// The donor story engine (byu/public/select.js): the demo must prove that switching profiles changes the
// opening, the selection and the emphasis, and that every page keeps to the accuracy and privacy rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DONORS, DONOR_ORDER } from '../byu/public/data/donors.js';
import { FUNDS, PARTNERSHIPS, SPORTS } from '../byu/public/data/funds.js';
import { CONTENT, EVENTS, PEOPLE } from '../byu/public/data/content.js';
import { ARCHETYPES } from '../byu/public/data/archetypes.js';
import { SECTIONS } from '../byu/public/sections.js';
import { selectSections, buildStory } from '../byu/public/select.js';

import { MEDIA } from '../byu/public/data/media.js';
const db = { FUNDS, PARTNERSHIPS, SPORTS, CONTENT, EVENTS, PEOPLE, MEDIA };
const ids = plan => plan.sections.map(s => s.id);
const stories = Object.fromEntries(DONOR_ORDER.map(id => [id, buildStory(DONORS[id], db)]));
const text = story => story.pages.map(p => p.html).join('\n');

test('each demo profile opens with a different section, matched to its archetypes', () => {
  const opens = DONOR_ORDER.map(id => ids(stories[id])[0]);
  assert.deepEqual(opens, ['progress-project', 'events', 'results', 'legacy']);   // Mission & Success, Connection, Benefits, Influence
  assert.equal(new Set(opens).size, 4);
});

test('the selections differ, not just the names', () => {
  const sets = DONOR_ORDER.map(id => ids(stories[id]).join(' > '));
  assert.equal(new Set(sets).size, 4);
  assert.ok(ids(stories.sorensen).includes('thennow'), 'the former runner gets then-and-now');
  assert.ok(!ids(stories.hatch).includes('thennow') && !ids(stories.hatch).includes('athlete'), 'the competitive donor gets the coach and the project instead');
  assert.deepEqual(ids(stories.hatch).slice(0, 2), ['progress-project', 'coach']);
  assert.deepEqual(ids(stories.sorensen).slice(0, 2), ['events', 'relationship']);
  assert.ok(ids(stories.sorensen).includes('athlete'), 'she still meets a runner');
  for (const id of DONOR_ORDER) assert.ok(DONORS[id].motivation?.quote, `${id} has a motivation`);
  assert.deepEqual(ids(stories.hale).slice(0, 2), ['legacy', 'progress-fund']);
  assert.deepEqual(ids(stories['wasatch-peak']).slice(0, 2), ['results', 'activations']);
});

test('every story closes with a thank-you before any next step, then the end page', () => {
  for (const id of DONOR_ORDER) {
    const s = ids(stories[id]);
    const t = s.indexOf('thanks'), n = s.indexOf('next');
    assert.ok(t >= 0, `${id} thanks`);
    if (n >= 0) assert.ok(t < n, `${id}: thanks before next`);
    assert.equal(s.at(-1), 'end');
  }
});

test('no page is built without data, and nothing is padded', () => {
  for (const id of DONOR_ORDER) {
    for (const p of stories[id].pages) {
      assert.ok(p.html.length > 120, `${id}/${p.id} has content`);
      assert.ok(!/undefined|NaN|\[object/.test(p.html), `${id}/${p.id} has no holes`);
    }
    assert.ok(stories[id].pages.length <= 10, `${id} stays under ten pages`);
  }
  // a donor with no events, no legacy and private recognition never sees those pages
  const bare = { ...DONORS.hatch, events: [], recognition: { public: false } };
  const s = ids(selectSections(bare, db));
  assert.ok(!s.includes('events') && !s.includes('recognition') && !s.includes('legacy'));
});

test('a sponsor story reports a paid partnership, never a gift', () => {
  const s = stories['wasatch-peak'];
  assert.ok(ids(s).includes('results') && ids(s).includes('activations'));
  assert.ok(!ids(s).includes('progress-fund') && !ids(s).includes('progress-project'));
  assert.doesNotMatch(text(s), /\b(gift|donat|charit)/i);
  assert.match(text(s), /as a BYU Athletics partner/);
});

test('scholarship stories credit the fund, and projects separate funding from delivery', () => {
  const t = text(stories.sorensen);
  assert.match(t, /This year your fund covered/);
  assert.match(t, /A runner your fund supports/);
  assert.doesNotMatch(t, /your scholarship|you paid for|because of your gift|thanks to your gift/i);
  const h = text(stories.hatch);
  assert.match(h, /% funded/);
  assert.match(h, /Groundbreaking in March 2027/);
  assert.doesNotMatch(h, /Open and in use|is complete|is finished/);
});

test('a shared copy leaves out the personal thank-you, and personal pages when the donor keeps them private', () => {
  for (const id of DONOR_ORDER) {
    const shared = ids(selectSections(DONORS[id], db, { shared: true }));
    assert.ok(!shared.includes('thanks'), `${id}: thank-you is private`);
    if (!DONORS[id].sharing.personalDetails) {
      for (const personal of SECTIONS.filter(x => x.personal).map(x => x.id)) assert.ok(!shared.includes(personal), `${id}: ${personal} stays private`);
    }
  }
  assert.ok(!ids(selectSections(DONORS.sorensen, db, { shared: true })).includes('thennow'));
  assert.ok(ids(selectSections(DONORS.hale, db, { shared: true })).includes('legacy'), 'the keepsake may be shared');
});

test('the share image only carries approved facts, never gift amounts', () => {
  for (const id of DONOR_ORDER) {
    for (const [n, label] of stories[id].pages.flatMap(p => p.share || [])) {
      assert.equal(typeof n, 'number');
      assert.doesNotMatch(label, /\$|gift|donat/i);
    }
  }
});

test('every archetype in the table is defined, and every profile weight refers to one', () => {
  assert.equal(Object.keys(ARCHETYPES).length, 10);
  for (const d of Object.values(DONORS)) for (const k of Object.keys(d.profile)) assert.ok(ARCHETYPES[k], `${d.id}: ${k}`);
});
