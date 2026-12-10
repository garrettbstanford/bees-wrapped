import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildSeasonWrapped } from './build-season-wrapped.mjs';
import { calculateQuote } from './quote-pricing.mjs';

const standard = {
  teams: ['Football'],
  totalExperiences: 1,
  audienceRange: '10,000–24,999',
  numberOfDataSources: 1,
  dataConnection: 'Flat files',
  dataPrep: 'Ready in one file',
  openingMethod: 'A standalone recap site',
  addOns: [],
};

test('audience is priced at marginal rates and rounded after all additions', () => {
  for (const [cap, subtotal] of [
    [2500, 5000], [2501, 5000.40], [10000, 8000], [10001, 8000.20],
    [25000, 11000], [25001, 11000.12], [50000, 14000],
  ]) {
    assert.equal(calculateQuote(standard, cap).subtotal, subtotal);
  }
  const quote = calculateQuote({
    ...standard,
    numberOfDataSources: 2,
    dataPrep: 'Combine several files',
    openingMethod: 'On your own domain',
    addOns: ['Gameday Loadout', 'Post of the Season', 'Post of the Season'],
  }, 15000);
  assert.equal(quote.subtotal, 14750);
  assert.equal(quote.estimate, 15000);
});

const pricingPage = readFileSync(new URL('../public/college-football/pricing.html', import.meta.url), 'utf8');
const screenWheel = pricingPage.split('<div class="screen-wheel"')[1].split('</fieldset>')[0];
const [standardScreens, addScreen] = screenWheel.split('<div class="screen-card add-screen-card">');
const screenCards = standardScreens.split('<div class="screen-card">').slice(1);

test('the product site packages a Redridge quote form with the shared screen choices', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'season-wrapped-site-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const output = await buildSeasonWrapped(join(temp, 'site'));
  const landing = readFileSync(join(output, 'index.html'), 'utf8');
  const quote = readFileSync(join(output, 'pricing.html'), 'utf8');
  assert.equal([...landing.matchAll(/href="\.\/pricing\.html"/g)].length, 3);
  assert.match(quote, /href="\.\/#pricing"/);
  assert.match(quote, /Redridge State Season Wrapped/);
  assert.doesNotMatch(landing + quote, /suu\.builtbyaether|Southern Utah|suu-(?:favicon|thunderbird)|\/art\/screens\//);
  const options = html => [...html.matchAll(/name="screen" value="([^"]+)"/g)].map(([, value]) => value);
  assert.deepEqual(options(quote), options(pricingPage));
  for (const [, asset] of quote.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)) {
    assert.ok(existsSync(join(output, asset)), `${asset} exists`);
  }
});

test('every new chapter is selectable and has a starting fee', () => {
  const addOns = [...new Set(Array.from(screenWheel.matchAll(/data-add-on="([^"]+)"/g), match => match[1]))];
  assert.equal(addOns.length, 7);
  const quote = calculateQuote({ ...standard, addOns }, 2500);
  assert.equal(quote.subtotal, 19500);
  assert.equal(quote.estimate, null);
  assert.match(quote.review.join(' '), /private donor eligibility/);
});

test('each recap screen has a screenshot, and only the standard screens start selected', () => {
  assert.equal(screenCards.length, 17);
  assert.match(screenCards[0], /value="Intro video"/);
  for (const card of screenCards) {
    const [, src] = card.match(/<img src="([^"]+)"/);
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), `${src} exists`);
    assert.equal(/ checked[ >]/.test(card), !card.includes('data-add-on'));
  }
  for (const card of screenCards) {
    // The notes field sits outside the label, so typing in it never toggles the screen.
    assert.match(card.split('</label>')[1], /<textarea class="screen-note"[^>]*placeholder="Custom instructions or requests"/);
  }
  assert.match(addScreen, /<textarea class="screen-note add-screen-note"/);
  assert.match(addScreen, /<template class="custom-screen-template">[\s\S]*name="screen" checked data-custom/);
  const total = pricingPage.match(/class="price-panel-count screen-total"[^>]*>\s*<span class="number-reel" aria-hidden="true">(\d+)</)[1];
  assert.equal(Number(total), screenCards.filter(card => !card.includes('data-add-on')).length);
});

test('a standard screen left out is listed at no charge and keeps the estimate', () => {
  const quote = calculateQuote({ ...standard, addOns: ['Gameday Loadout', 'Without Kickoff', 'Without Fan type'] }, 2500);
  assert.deepEqual(quote.lines.filter(entry => entry.scope.startsWith('Without ')), [
    { scope: 'Without Kickoff', amount: 0 }, { scope: 'Without Fan type', amount: 0 },
  ]);
  assert.equal(quote.subtotal, 7500);
  assert.equal(quote.estimate, 7500);
});

test('custom screens and screen requests are flagged for review', () => {
  const quote = calculateQuote({
    ...standard,
    addOns: ['Custom screen: A map of every road trip the fan took'],
    screenRequests: [
      { screen: 'Kickoff', request: 'Use the stadium flyover clip.', selected: true },
      { screen: 'Fan type', request: 'Skip the quiz wording.', selected: false },
      { screen: 'Custom screen 1', request: 'A map of every road trip the fan took', selected: true, custom: true },
    ],
  }, 2500);
  assert.equal(quote.estimate, null);
  assert.deepEqual(quote.review, ['Scope Custom screen: A map of every road trip the fan took.', 'Review the requests for Kickoff.']);
});

test('unpriced scope stays visible and prevents a complete estimate', () => {
  const quote = calculateQuote({
    ...standard,
    totalExperiences: 2,
    numberOfDataSources: 3,
    dataConnection: 'Standard API or SFTP',
    openingMethod: 'In your app',
    addOns: ['App integration', 'Donor dashboard'],
  }, 50001);
  assert.equal(quote.subtotal, 14000);
  assert.equal(quote.estimate, null);
  assert.equal(quote.review.length, 5);
  assert.equal(quote.review.filter(item => item.includes('integration')).length, 1);
  assert.equal(calculateQuote(standard).estimate, null);
  assert.throws(() => calculateQuote(standard, 2.5), /positive whole number/);
});
