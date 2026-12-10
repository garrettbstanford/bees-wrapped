// Publish a built school recap atomically after its files are present in private storage.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHosting } from './build-hosting.mjs';
import { buildPreview } from './football/build.mjs';
import { buildSuuDemo } from './football/build-suu-demo.mjs';
import { demoParameters, localDemoCredential } from './football/demo-credentials.mjs';
import { retireFootballPages } from './football/retire-pages.mjs';
import { buildSchoolFrontDoor } from './football/school-hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const schools = {
  byu: { domain: 'byuwrapped.builtbyaether.com', packet: 'byu-football', release: 'ByuRelease', slug: 'byu' },
  usu: { domain: 'usuwrapped.builtbyaether.com', packet: 'utah-state-football', release: 'UsuRelease', slug: 'utah-state' },
  suu: { domain: 'suu.builtbyaether.com', release: 'SuuRelease' },
};
const storageStack = 'football-regional-preview-storage';
const frontStack = 'football-school-domains';
const stack = 'byu-wrapped';
const awsOptions = ['--profile', process.env.AWS_PROFILE || 'aether-prod', '--region', 'us-east-1', '--no-cli-pager'];

function aws(args, capture = false) {
  try {
    return execFileSync('aws', [...args, ...awsOptions], {
      cwd: root, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    })?.trim();
  } catch {
    throw new Error('AWS ' + args.slice(0, 2).join(' ') + ' failed.');
  }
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
  let destination;
  if (name === 'suu') {
    destination = join(targetRoot, 'suu');
    await buildSuuDemo(destination);
  } else {
    const fullReview = name === 'usu' && !sample;
    const packet = fullReview ? join(root, '.football-intake/utah-state-2026/packet.json')
      : join(root, 'examples', school.packet, 'packet.json');
    if (!existsSync(packet)) throw new Error('The full Utah State review packet is missing. Use --sample only if you intend to publish the stadium sample.');
    const build = await buildPreview(packet, { targetRoot, demoName: 'John Doe', demoGate: true });
    destination = build.destination;
    for (const warning of build.warnings) console.warn(warning);
    const campaign = readFileSync(join(destination, 'college-football/campaign.js'), 'utf8');
    if (!campaign.includes('"slug": "' + school.slug + '"')) throw new Error('School packet does not match the selected host.');
    if (fullReview && (!campaign.includes('"season": 2026') || !campaign.includes('"introCuts":'))) {
      throw new Error('The full Utah State 2026 review packet needs its reviewed opening cuts.');
    }
  }
  const id = releaseId(destination);
  const prefix = 's3://' + bucket + '/' + school.domain + '/' + id + '/';
  aws(['s3', 'cp', destination, prefix, '--recursive', '--exclude', '.*', '--exclude', '*/.*',
    '--exclude', '*implementation*', '--only-show-errors', '--cache-control', 'private,no-store']);
  return id;
}

const describe = name => JSON.parse(aws(['cloudformation', 'describe-stacks', '--stack-name', name, '--output', 'json'], true)).Stacks[0];
const outputs = record => Object.fromEntries(record.Outputs.map(({ OutputKey, OutputValue }) => [OutputKey, OutputValue]));
const deploy = ['cloudformation', 'deploy', '--no-fail-on-empty-changeset'];

function checkSchool(host, target, code) {
  const curl = (path, flags = [], input) => execFileSync('curl', ['--silent', '--show-error', '--max-time', '15',
    ...(target ? ['--connect-to', host + ':443:' + target + ':443'] : []), ...flags, 'https://' + host + path],
    { encoding: 'utf8', input });
  const asset = '/college-football/football.css';
  if (!curl('/').includes('id="demo-code"') ||
    curl(asset, ['-o', '/dev/null', '-w', '%{http_code}']) !== '403') {
    throw new Error('The gate or asset protection did not pass the smoke check on ' + host + '.');
  }
  if (!code) return;
  const headers = curl('/_demo/unlock', ['-X', 'POST', '-D', '-', '-o', '/dev/null', '--config', '-'],
    'header = "Origin: https://' + host + '"\nheader = "X-Demo-Code: ' + code + '"\n');
  const cookie = /^set-cookie: (__Host-wrapped-demo=[0-9]{10}\.[a-f0-9]{64});/im.exec(headers)?.[1];
  if (!cookie || curl(asset, ['-o', '/dev/null', '-w', '%{http_code}', '--config', '-'],
    'cookie = "' + cookie + '"\n') !== '200') throw new Error('The access code did not pass the smoke check on ' + host + '.');
}

function cutOverSuu({ SuuTarget, SuuTargetZone, HostedZoneId }, folder, code) {
  const host = schools.suu.domain;
  checkSchool(host, SuuTarget, code);
  const oldRecords = JSON.parse(aws(['route53', 'list-resource-record-sets', '--hosted-zone-id', HostedZoneId,
    '--query', 'ResourceRecordSets[?Name==`' + host + '.`]', '--output', 'json'], true));
  const cname = oldRecords.find(record => record.Type === 'CNAME');
  if (!cname && oldRecords.some(record => record.Type === 'A' && record.AliasTarget?.DNSName === SuuTarget + '.')) return;
  if (cname && cname.ResourceRecords[0]?.Value !== 'garrettbstanford.github.io.') throw new Error('SUU DNS no longer points to GitHub Pages.');
  const filename = join(folder, 'suu-dns.json');
  writeFileSync(filename, JSON.stringify({ Changes: [
    ...(cname ? [{ Action: 'DELETE', ResourceRecordSet: cname }] : []),
    { Action: 'UPSERT', ResourceRecordSet: { Name: host, Type: 'A', AliasTarget: {
      HostedZoneId: SuuTargetZone, DNSName: SuuTarget, EvaluateTargetHealth: false,
    } } },
  ] }), { mode: 0o600 });
  const change = aws(['route53', 'change-resource-record-sets', '--hosted-zone-id', HostedZoneId,
    '--change-batch', 'file://' + filename, '--query', 'ChangeInfo.Id', '--output', 'text'], true);
  aws(['route53', 'wait', 'resource-record-sets-changed', '--id', change]);
}

export async function publishSchool(name, option) {
  const sample = option === '--sample';
  if ((!['all', 'both'].includes(name) && !Object.hasOwn(schools, name)) ||
    (option && (!sample || !['all', 'both', 'usu'].includes(name)))) {
    throw new Error('Usage: node tools/deploy-football-schools.mjs byu | usu | suu | all [--sample]');
  }
  const account = aws(['sts', 'get-caller-identity', '--query', 'Account', '--output', 'text'], true);
  if (account !== '200159632733') throw new Error('Select the Aether production AWS account.');
  const existing = describe(stack);
  const { DistributionId } = outputs(existing);
  const previous = new Set(existing.Parameters.map(({ ParameterKey }) => ParameterKey));
  if (!previous.has('SuuDemoCredential') && name !== 'all') {
    throw new Error('Initialize branded demo gates together with npm run deploy:team-demos before deploying one school.');
  }
  const selected = name === 'all' ? Object.keys(schools) : name === 'both' ? ['byu', 'usu'] : [name];
  const overrides = {};
  const bridgeFile = join(root, '.deploy/demo-codes/unlock-bridge');
  if (!previous.has('DemoUnlockBridge') && !existsSync(bridgeFile)) {
    mkdirSync(join(root, '.deploy/demo-codes'), {recursive:true, mode:0o700});
    writeFileSync(bridgeFile, randomBytes(32).toString('hex'), {flag:'wx', mode:0o600});
  }
  if (existsSync(bridgeFile)) overrides.DemoUnlockBridge = readFileSync(bridgeFile, 'utf8').trim();
  const codes = {};
  for (const school of selected) {
    const local = localDemoCredential(school);
    const parameter = demoParameters[school];
    if (!local && !previous.has(parameter)) throw new Error('Create the ' + school + ' code with npm run demo:code -- ' + school + '.');
    if (local) {
      overrides[parameter] = local.credential;
      codes[school] = local.code;
    }
  }

  aws([...deploy, '--stack-name', storageStack, '--template-file', join(root, 'infra/football-preview-storage.yml'),
    '--parameter-overrides', 'DistributionId=' + DistributionId,
    '--tags', 'Project=football-previews', 'ManagedBy=CloudFormation']);
  const { BucketName, CertificateArn, SuuCertificateArn } = outputs(describe(storageStack));
  if (!BucketName || !CertificateArn || !SuuCertificateArn) throw new Error('School hosting outputs are missing.');
  overrides.SchoolBucket = BucketName;
  mkdirSync(join(root, '.deploy'), { recursive: true, mode: 0o700 });
  const buildDir = mkdtempSync(join(root, '.deploy/school-build-'));
  try {
    for (const school of selected) overrides[schools[school].release] = await upload(school, sample, BucketName, buildDir);
    const params = join(buildDir, 'parameters.json');
    writeFileSync(params, JSON.stringify(Object.entries(overrides).map(([ParameterKey, ParameterValue]) => ({ ParameterKey, ParameterValue }))), { mode: 0o600 });
    const frontTemplate = join(buildDir, 'school-front-door.yml');
    writeFileSync(frontTemplate, buildSchoolFrontDoor(readFileSync(join(root, 'infra/football-school-domains.yml'), 'utf8')));
    const frontParams = join(buildDir, 'front-parameters.json');
    const frontOverrides = { CertificateArn, SuuCertificateArn,
      ...(overrides.DemoUnlockBridge ? {DemoUnlockBridge:overrides.DemoUnlockBridge} : {}) };
    writeFileSync(frontParams, JSON.stringify(Object.entries(frontOverrides).map(([ParameterKey, ParameterValue]) =>
      ({ ParameterKey, ParameterValue }))), { mode: 0o600 });
    aws([...deploy, '--stack-name', frontStack, '--template-file', frontTemplate,
      '--parameter-overrides', 'file://' + frontParams, '--tags', 'Project=football-previews', 'ManagedBy=CloudFormation']);
    aws([...deploy, '--stack-name', stack, '--template-file', buildHosting('byu'),
      '--parameter-overrides', 'file://' + params, '--tags', 'Project=byu-wrapped', 'ManagedBy=CloudFormation']);
    for (const school of selected.filter(school => school !== 'suu')) checkSchool(schools[school].domain, undefined, codes[school]);
    if (selected.includes('suu')) {
      if (name === 'all') {
        aws([...deploy, '--stack-name', 'bees-wrapped', '--template-file', buildHosting('wrapped'),
          '--tags', 'Project=bees-wrapped', 'ManagedBy=CloudFormation']);
      }
      cutOverSuu(outputs(describe(frontStack)), buildDir, codes.suu);
      retireFootballPages();
    }
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
  for (const school of selected) console.log('Published gated demo at https://' + schools[school].domain + '/');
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
