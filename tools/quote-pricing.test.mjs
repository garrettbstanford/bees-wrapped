import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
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

test('every new chapter is selectable and has a starting fee', () => {
  const html = readFileSync(new URL('../public/college-football/pricing.html', import.meta.url), 'utf8');
  const chapters = html.split('<legend>Optional recap chapters</legend>')[1].split('</fieldset>')[0];
  const addOns = Array.from(chapters.matchAll(/name="add-on" value="([^"]+)"/g), match => match[1]);
  assert.equal(addOns.length, 7);
  const quote = calculateQuote({ ...standard, addOns }, 2500);
  assert.equal(quote.subtotal, 19500);
  assert.equal(quote.estimate, null);
  assert.match(quote.review.join(' '), /private donor eligibility/);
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
