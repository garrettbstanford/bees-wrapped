// Read the private quote table with an authenticated AWS profile.
import { execFileSync } from 'node:child_process';
import { calculateQuote } from './quote-pricing.mjs';
const profile = process.env.AWS_PROFILE || 'aether-prod';
const region = process.env.AWS_REGION || 'us-east-2';
const stack = process.env.QUOTE_STACK || 'season-wrapped-quote-requests';
function aws(...args) {
  return JSON.parse(execFileSync('aws', [...args, '--profile', profile, '--region', region, '--output', 'json', '--no-cli-pager'], { encoding: 'utf8' }));
}
const description = aws('cloudformation', 'describe-stacks', '--stack-name', stack);
const table = description.Stacks[0].Outputs.find(output => output.OutputKey === 'TableName')?.OutputValue;
if (!table) throw new Error('Quote table not found in stack outputs');
function unpack(value) {
  if ('S' in value) return value.S;
  if ('N' in value) return Number(value.N);
  if ('BOOL' in value) return value.BOOL;
  if ('NULL' in value) return null;
  if ('L' in value) return value.L.map(unpack);
  if ('M' in value) return Object.fromEntries(Object.entries(value.M).map(([key, item]) => [key, unpack(item)]));
  throw new Error('Unexpected DynamoDB value');
}
function unpackRequest(item) {
  const record = Object.fromEntries(Object.entries(item).map(([key, value]) => [key, unpack(value)]));
  record.answers = JSON.parse(record.answers);
  record.createdAt = new Date(record.createdAt).toISOString();
  return record;
}
if (process.argv[2] === '--price') {
  const [, , , id, cap] = process.argv;
  if (!id) throw new Error('Usage: node tools/quote-requests.mjs --price <request-id> [eligible-account-cap]');
  const key = JSON.stringify({ id: { S: id } });
  const { Item } = aws('dynamodb', 'get-item', '--table-name', table, '--key', key);
  if (!Item) throw new Error('Quote request not found');
  const { answers } = unpackRequest(Item);
  const { lines, review, subtotal, estimate } = calculateQuote(answers, cap === undefined ? undefined : Number(cap));
  const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  console.table(lines.map(({ scope, amount }) => ({ scope, amount: dollars.format(amount) })));
  console.log(`Priced scope subtotal: ${dollars.format(subtotal)}`);
  if (estimate !== null) console.log(`Rounded budget estimate: ${dollars.format(estimate)}`);
  for (const item of review) console.log(`• ${item}`);
  if (answers.screenRequests) {
    console.log('Selected screens:', answers.screenRequests.filter(item => item.selected).map(item => item.screen).join(', '));
    for (const { screen, request, selected } of answers.screenRequests.filter(item => item.request)) {
      console.log(`${screen}${selected ? '' : ' (left out)'}: ${request}`);
    }
  }
} else {
  const result = aws('dynamodb', 'scan', '--table-name', table);
  const requests = result.Items.map(unpackRequest);
  requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (process.argv.includes('--json')) console.log(JSON.stringify(requests, null, 2));
  else console.table(requests.map(({ id, createdAt, email, answers }) => ({
    id, received: createdAt, email, teams: answers.teams.join(', '), experiences: answers.totalExperiences,
    audience: answers.audienceRange, data: answers.dataSources.join(', '), sources: answers.numberOfDataSources,
    connection: answers.dataConnection, prep: answers.dataPrep, opening: answers.openingMethod,
    addOns: answers.addOns.join(', '), combined: answers.combinedExperience,
    screenRequests: (answers.screenRequests || []).filter(item => item.request).map(({ screen, request }) => `${screen}: ${request}`).join(' | '),
    experienceCounts: JSON.stringify(answers.experienceCounts), distinctDesign: answers.distinctExperienceDesign,
  })));
}
