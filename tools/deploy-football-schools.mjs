// Publish a built school recap atomically after its files are present in private storage.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHosting, utahStateReviewKeyHash } from './build-hosting.mjs';
import { buildPreview } from './football/build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const schools = {
  byu: { domain: 'byuwrapped.builtbyaether.com', packet: 'byu-football' },
  usu: { domain: 'usuwrapped.builtbyaether.com', packet: 'utah-state-football' },
};
const storageStack = 'football-regional-preview-storage';
const awsOptions = ['--profile', process.env.AWS_PROFILE || 'aether-prod', '--region', 'us-east-1', '--no-cli-pager'];

function aws(args, capture = false) {
  return execFileSync('aws', [...args, ...awsOptions], {
    cwd: root, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  })?.trim();
}

function releaseId(directory) {
  const hash = createHash('sha256');
  const files = readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(directory.length + 1))
    .filter(path => !path.split('/').some(part => part.startsWith('.')) && !/implementation/i.test(path))
    .sort();
  for (const file of files) {
    hash.update(file + '\0');
    hash.update(createHash('sha256').update(readFileSync(join(directory, file))).digest());
  }
  return hash.digest('hex').slice(0, 24);
}

async function upload(name, sample, bucket, targetRoot) {
  const school = schools[name];
  const fullReview = name === 'usu' && !sample;
  const packet = fullReview ? join(root, '.football-intake/utah-state-2026/packet.json')
    : join(root, 'examples', school.packet, 'packet.json');
  if (!existsSync(packet)) throw new Error('The full review packet is missing. To publish the stadium sample, pass --sample.');
  const { destination, warnings } = await buildPreview(packet, {
    targetRoot, demoName: 'John Doe',
  });
  for (const warning of warnings) console.warn(warning);
  const expected = name === 'usu' ? 'utah-state' : 'byu';
  const campaign = readFileSync(join(destination, 'college-football/campaign.js'), 'utf8');
  if (!campaign.includes('"slug": "' + expected + '"')) throw new Error('School packet does not match the selected host.');

  if (fullReview && (!campaign.includes('"season": 2026') || !campaign.includes('"introCuts":'))) {
    throw new Error('The full Utah State 2026 review packet needs its reviewed opening cuts.');
  }
  const id = releaseId(destination);
  const prefix = 's3://' + bucket + '/' + school.domain + '/' + id + '/';
  aws(['s3', 'cp', destination, prefix, '--recursive', '--exclude', '.*', '--exclude', '*/.*',
    '--exclude', '*implementation*', '--only-show-errors', '--cache-control',
    name === 'usu' ? 'private,no-store' : 'public,max-age=0,s-maxage=300,must-revalidate']);
  return id;
}

const outputs = stack => Object.fromEntries(JSON.parse(aws(['cloudformation', 'describe-stacks',
  '--stack-name', stack, '--query', 'Stacks[0].Outputs', '--output', 'json'], true))
  .map(({ OutputKey, OutputValue }) => [OutputKey, OutputValue]));

export async function publishSchool(name, option) {
  const both = name === 'both';
  const sample = (both || name === 'usu') && option === '--sample';
  if ((!both && !Object.hasOwn(schools, name)) || (option && !sample)) {
    throw new Error('Usage: node tools/deploy-football-schools.mjs byu | usu | both [--sample]');
  }
  const account = aws(['sts', 'get-caller-identity', '--query', 'Account', '--output', 'text'], true);
  if (account !== '200159632733') throw new Error('Select the Aether production AWS account.');
  const stack = 'byu-wrapped';
  const { DistributionId } = outputs(stack);
  const deploy = ['cloudformation', 'deploy', '--no-fail-on-empty-changeset'];
  aws([...deploy, '--stack-name', storageStack, '--template-file', join(root, 'infra/football-preview-storage.yml'),
    '--parameter-overrides', 'DistributionId=' + DistributionId,
    '--tags', 'Project=football-previews', 'ManagedBy=CloudFormation']);
  const { BucketName, CertificateArn } = outputs(storageStack);
  if (!BucketName || !CertificateArn) throw new Error('School hosting outputs are missing.');
  const selected = both ? Object.keys(schools) : [name];
  const parameters = ['SchoolBucket=' + BucketName];
  mkdirSync(join(root, '.deploy'), { recursive: true, mode: 0o700 });
  const buildDir = mkdtempSync(join(root, '.deploy/school-build-'));
  try {
    for (const school of selected) {
      const id = await upload(school, sample, BucketName, buildDir);
      parameters.push((school === 'byu' ? 'ByuRelease=' : 'UsuRelease=') + id);
      if (school === 'usu') {
        const deployedHash = aws(['cloudformation', 'describe-stacks', '--stack-name', stack, '--query',
          'Stacks[0].Parameters[?ParameterKey==`UsuReviewHash`].ParameterValue | [0]', '--output', 'text'], true);
        const haveKey = existsSync(join(root, '.deploy/utah-state-preview-key'));
        const hash = !haveKey && /^[a-f0-9]{64}$/.test(deployedHash) ? deployedHash : utahStateReviewKeyHash();
        parameters.push('UsuReviewHash=' + hash);
      }
    }
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
  aws([...deploy, '--stack-name', stack, '--template-file', buildHosting('byu'),
    '--parameter-overrides', ...parameters, '--tags', 'Project=byu-wrapped', 'ManagedBy=CloudFormation']);
  aws([...deploy, '--stack-name', 'football-school-domains', '--template-file', join(root, 'infra/football-school-domains.yml'),
    '--parameter-overrides', 'CertificateArn=' + CertificateArn, '--tags', 'Project=football-previews', 'ManagedBy=CloudFormation']);
  for (const school of selected) console.log('Published https://' + schools[school].domain + '/');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 4) throw new Error('Too many deployment arguments.');
    await publishSchool(...process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
