// Publish the selected site. Staff notes and local files stay out of S3.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildHosting } from './build-hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const profile = process.env.AWS_PROFILE || 'aether-prod';
const region = 'us-east-1'; // CloudFront requires the ACM certificate in this region.
const landing = process.argv.includes('--season-wrapped');
const utahState = process.argv.includes('--utah-state');
const site = utahState ? {
  hosting: 'utah-state', stack: 'utah-state-wrapped', hostname: 'usuwrapped.builtbyaether.com',
  source: '.deploy/football/utah-state-2026/',
} : landing ? {
  hosting: 'season-wrapped', stack: 'season-wrapped-site', hostname: 'seasonwrapped.builtbyaether.com',
  source: 'public/season-wrapped/',
} : {
  hosting: 'wrapped', stack: 'bees-wrapped', hostname: 'bees.builtbyaether.com', source: 'public/',
};
const { hosting, stack, hostname, source } = site;
const account = '200159632733';

function aws(args, capture = false) {
  const result = spawnSync('aws', [...args, '--profile', profile, '--region', region, '--no-cli-pager'], {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    env: { ...process.env, AWS_PAGER: '' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`aws ${args.slice(0, 2).join(' ')} failed (exit ${result.status})`);
  return capture ? JSON.parse(result.stdout) : undefined;
}

function utahStateReviewHash() {
  const campaign = readFileSync(root + source + 'college-football/campaign.js', 'utf8');
  if (!campaign.includes('"slug": "utah-state"') || !campaign.includes('"season": 2026') || !campaign.includes('"introCuts":')) {
    throw new Error('Build the full Utah State 2026 review packet before deploying.');
  }
  const file = root + '.deploy/utah-state-preview-key';
  mkdirSync(root + '.deploy', { recursive: true, mode: 0o700 });
  try { writeFileSync(file, randomBytes(24).toString('hex') + '\n', { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const key = readFileSync(file, 'utf8').trim();
  if (!/^[a-f0-9]{48}$/.test(key)) throw new Error('Invalid Utah State review key in .deploy/utah-state-preview-key.');
  return createHash('sha256').update(key).digest('hex');
}

try {
  if (landing && utahState) throw new Error('Select one site to deploy.');
  const identity = aws(['sts', 'get-caller-identity', '--output', 'json'], true);
  if (identity.Account !== account) throw new Error(`Expected Aether production account ${account}; signed into ${identity.Account}.`);
  const template = buildHosting(hosting, utahState ? utahStateReviewHash() : undefined);

  console.log(`Provisioning HTTPS hosting for ${hostname}…`);
  aws(['cloudformation', 'deploy', '--stack-name', stack,
    '--template-file', template, '--no-fail-on-empty-changeset',
    '--tags', `Project=${stack}`, 'ManagedBy=CloudFormation']);

  const result = aws(['cloudformation', 'describe-stacks', '--stack-name', stack, '--output', 'json'], true);
  const outputs = Object.fromEntries(result.Stacks[0].Outputs.map(o => [o.OutputKey, o.OutputValue]));
  for (const key of ['BucketName', 'DistributionId', 'SiteUrl']) {
    if (!outputs[key]) throw new Error(`Stack output ${key} is missing.`);
  }

  console.log('Uploading site files…');
  aws(['s3', 'cp', source, `s3://${outputs.BucketName}/`, '--recursive',
    '--exclude', '.*', '--exclude', '*/.*', '--exclude', 'implementation.html',
    '--cache-control', utahState ? 'private,no-store' : 'public,max-age=0,s-maxage=300,must-revalidate', '--only-show-errors']);

  const invalidation = aws(['cloudfront', 'create-invalidation', '--distribution-id', outputs.DistributionId,
    '--paths', '/*', '--output', 'json'], true);
  console.log('Waiting for CloudFront to serve the new files…');
  aws(['cloudfront', 'wait', 'invalidation-completed', '--distribution-id', outputs.DistributionId,
    '--id', invalidation.Invalidation.Id]);
  console.log(`Published: ${outputs.SiteUrl}`);
  if (utahState) console.log('Use the private review key in .deploy/utah-state-preview-key to open the demo.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
