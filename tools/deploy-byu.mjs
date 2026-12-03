// Publish only byu/public/ to its own stack; this never touches Bees Wrapped or the tote site.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildHosting } from './build-hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const profile = process.env.AWS_PROFILE || 'aether-prod';
const region = 'us-east-1'; // CloudFront requires the ACM certificate in this region.
const stack = 'byu-wrapped';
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

try {
  const template = buildHosting('byu');
  const identity = aws(['sts', 'get-caller-identity', '--output', 'json'], true);
  if (identity.Account !== account) throw new Error(`Expected Aether production account ${account}; signed into ${identity.Account}.`);

  console.log('Provisioning HTTPS hosting for byuathletics.builtbyaether.com…');
  aws(['cloudformation', 'deploy', '--stack-name', stack,
    '--template-file', template, '--no-fail-on-empty-changeset',
    '--tags', 'Project=byu-wrapped', 'ManagedBy=CloudFormation']);

  const result = aws(['cloudformation', 'describe-stacks', '--stack-name', stack, '--output', 'json'], true);
  const outputs = Object.fromEntries(result.Stacks[0].Outputs.map(o => [o.OutputKey, o.OutputValue]));
  for (const key of ['BucketName', 'DistributionId', 'SiteUrl']) {
    if (!outputs[key]) throw new Error(`Stack output ${key} is missing.`);
  }

  console.log('Uploading site files…');
  aws(['s3', 'cp', 'byu/public/', `s3://${outputs.BucketName}/`, '--recursive',
    '--exclude', '.*', '--exclude', '*/.*', '--exclude', 'implementation.html',
    '--cache-control', 'public,max-age=0,s-maxage=300,must-revalidate', '--only-show-errors']);

  const invalidation = aws(['cloudfront', 'create-invalidation', '--distribution-id', outputs.DistributionId,
    '--paths', '/*', '--output', 'json'], true);
  console.log('Waiting for CloudFront to serve the new files…');
  aws(['cloudfront', 'wait', 'invalidation-completed', '--distribution-id', outputs.DistributionId,
    '--id', invalidation.Invalidation.Id]);
  console.log(`Published: ${outputs.SiteUrl}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
