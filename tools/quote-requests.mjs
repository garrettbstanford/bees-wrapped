// Read the private quote table with an authenticated AWS profile.
import { execFileSync } from 'node:child_process';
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
const result = aws('dynamodb', 'scan', '--table-name', table);
const requests = result.Items.map(item => {
  const record = Object.fromEntries(Object.entries(item).map(([key, value]) => [key, unpack(value)]));
  record.answers = JSON.parse(record.answers);
  record.createdAt = new Date(record.createdAt).toISOString();
  return record;
});
requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
if (process.argv.includes('--json')) console.log(JSON.stringify(requests, null, 2));
else console.table(requests.map(({ createdAt, email, answers }) => ({
  received: createdAt, email, teams: answers.teams.join(', '), experiences: answers.totalExperiences,
  audience: answers.audienceRange, data: answers.dataSources.join(', '), sources: answers.numberOfDataSources,
  connection: answers.dataConnection, prep: answers.dataPrep, opening: answers.openingMethod,
  addOns: answers.addOns.join(', '), combined: answers.combinedExperience,
  experienceCounts: JSON.stringify(answers.experienceCounts), distinctDesign: answers.distinctExperienceDesign,
})));
