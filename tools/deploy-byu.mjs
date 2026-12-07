// The donor prototype and football campaign use separate hosting stacks.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildHosting } from './build-hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const profile = process.env.AWS_PROFILE || 'aether-prod';
const region = 'us-east-1'; // CloudFront requires the ACM certificate in this region.
const football = process.argv.includes('--football');
const site = football ? 'byu-football' : 'byu';
const stack = football ? 'byu-football-wrapped' : 'byu-wrapped';
const source = football ? '.deploy/football/byu-2026/' : 'byu/public/';
const domain = football ? 'byuwrapped.builtbyaether.com' : 'byuathletics.builtbyaether.com';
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

function main() {
  if (football && !process.argv.includes('--provision-only')) {
    const campaign = readFileSync(root + source + 'college-football/campaign.js', 'utf8');
    if (!campaign.includes('"slug": "byu"') || !campaign.includes('"season": 2026')) {
      throw new Error('Build the BYU 2026 football packet before deploying.');
    }
  }
  const template = buildHosting(site);
  const identity = aws(['sts', 'get-caller-identity', '--output', 'json'], true);
  if (identity.Account !== account) throw new Error(`Expected Aether production account ${account}; signed into ${identity.Account}.`);

  console.log(`Provisioning HTTPS hosting for ${domain}…`);
  aws(['cloudformation', 'deploy', '--stack-name', stack,
    '--template-file', template, '--no-fail-on-empty-changeset',
    '--tags', `Project=${stack}`, 'ManagedBy=CloudFormation']);
  if (process.argv.includes('--provision-only')) return;

  const result = aws(['cloudformation', 'describe-stacks', '--stack-name', stack, '--output', 'json'], true);
  const outputs = Object.fromEntries(result.Stacks[0].Outputs.map(o => [o.OutputKey, o.OutputValue]));
  for (const key of ['BucketName', 'DistributionId', 'SiteUrl']) {
    if (!outputs[key]) throw new Error(`Stack output ${key} is missing.`);
  }

  console.log('Uploading site files…');
  aws(['s3', 'cp', source, `s3://${outputs.BucketName}/`, '--recursive',
    '--exclude', '.*', '--exclude', '*/.*', '--exclude', 'implementation.html',
    '--cache-control', 'public,max-age=0,s-maxage=300,must-revalidate', '--only-show-errors']);

  const invalidation = aws(['cloudfront', 'create-invalidation', '--distribution-id', outputs.DistributionId,
    '--paths', '/*', '--output', 'json'], true);
  console.log('Waiting for CloudFront to serve the new files…');
  aws(['cloudfront', 'wait', 'invalidation-completed', '--distribution-id', outputs.DistributionId,
    '--id', invalidation.Invalidation.Id]);
  console.log(`Published: ${outputs.SiteUrl}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
