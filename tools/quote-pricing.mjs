// Internal USD starting rates for one football campaign using existing templates.
const addOnRates = new Map([
  ['Personalized jersey', 1000],
  ['Gameday Loadout', 2500],
  ['Gameday Photos', 1500],
  ['Post of the Season', 750],
  ['Game Day Heroes', 4000],
  ['Team merchandise', 750],
  ['Donor member experience', 4000],
  ['Ticket buttons', 750],
  ['Social sharing', 1250],
  ['Personalized trading cards', 2500],
  ['Delivery support', 2000],
  ['Remove Aether branding', 1000],
  ['Music integration', 1500],
]);

const audiences = [
  { from: 2500, through: 10000, cents: 40 },
  { from: 10000, through: 25000, cents: 20 },
  { from: 25000, through: 50000, cents: 12 },
];

export function calculateQuote(answers, audience) {
  const lines = [];
  const review = [];
  const line = (scope, amount) => lines.push({ scope, amount });

  line('Core football recap', 5000);
  if (answers.teams.length !== 1 || answers.teams[0] !== 'Football' || answers.totalExperiences !== 1) {
    review.push('Confirm production for additional experiences or sports based on template reuse.');
  }
  if (audience === undefined) {
    review.push(`Confirm the exact eligible-account cap (requested range: ${answers.audienceRange}).`);
  } else {
    if (!Number.isSafeInteger(audience) || audience < 1) {
      throw new Error('Audience cap must be a positive whole number of eligible accounts.');
    }
    line('First 2,500 eligible accounts', 0);
    for (const { from, through, cents } of audiences) {
      const count = Math.min(audience, through) - from;
      if (count > 0) line(`Audience: ${count} × $${(cents / 100).toFixed(2)}`, count * cents / 100);
    }
    if (audience > 50000) review.push('Scope capacity and support above 50,000 eligible accounts.');
  }

  if (answers.dataPrep === 'Ready in one file' && answers.numberOfDataSources === 1) {
    line('One ready file', 0);
  } else if (answers.dataPrep === 'Combine several files') {
    line('Combine files', 1500);
  } else if (answers.dataPrep === 'Clean up or match records') {
    line('Clean or match records', 3000);
  } else {
    review.push('Review a sanitized sample and scope preparation for the supplied sources.');
  }

  const addOns = new Set(answers.addOns);
  const app = answers.openingMethod === 'In your app' || addOns.has('App integration');
  addOns.delete('App integration');
  if (app || answers.dataConnection !== 'Flat files') {
    review.push('Scope the app or data integration together, including vendor access and implementation.');
  }
  if (answers.openingMethod === 'On your own domain') line('School domain setup', 1000);
  else if (answers.openingMethod === 'A standalone recap site') line('Standalone recap site', 0);
  else if (answers.openingMethod !== 'In your app') review.push('Confirm where fans will open the recap.');

  for (const name of addOns) {
    // A standard screen the school left out of its recap ("Without Kickoff") changes the scope, not the base.
    if (name.startsWith('Without ')) {
      line(name, 0);
      continue;
    }
    const amount = addOnRates.get(name);
    if (amount === undefined) review.push(`Scope ${name}.`);
    else line(name, amount);
  }
  // Notes on the standard screens. Custom screens arrive as add-ons too ("Custom screen: …"), flagged above.
  const notes = (answers.screenRequests || []).filter(entry => !entry.custom && entry.selected && entry.request);
  if (notes.length) review.push(`Review the requests for ${notes.map(entry => entry.screen).join(', ')}.`);
  if (addOns.has('Donor member experience')) review.push('Scope private donor eligibility, CRM mapping, and access.');
  if (addOns.has('Delivery support')) review.push('Confirm email or text provider fees.');
  if (addOns.has('Music integration')) review.push('Confirm music clearance and license costs.');
  if (addOns.has('Game Day Heroes') && addOns.has('Personalized trading cards')) {
    review.push('Credit athlete asset preparation shared by Game Day Heroes and trading cards.');
  }

  const subtotal = lines.reduce((cents, entry) => cents + Math.round(entry.amount * 100), 0) / 100;
  return { lines, review, subtotal, estimate: review.length ? null : Math.ceil(subtotal / 500) * 500 };
}
