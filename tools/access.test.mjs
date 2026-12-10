import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { accessCode } from './build-hosting.mjs';
import { buildSchoolFrontDoor, configureSchoolDomains } from './football/school-hosting.mjs';
import verifier from '../infra/football-demo-unlock.cjs';
import { demoCredential } from './football/demo-credentials.mjs';
import { buildPreview } from './football/build.mjs';
import { buildSuuDemo } from './football/build-suu-demo.mjs';
import { writeDemoGate } from './football/demo-gate.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);
const codes = { byu: '0482', usu: '6935', suu: '2831' };
const credentials = Object.fromEntries(Object.entries(codes).map(([school, code], i) =>
  [school, demoCredential(code, String(i + 1).repeat(64))]));
const hosts = {
  wrapped: 'bees.builtbyaether.com', tote: 'totebag.builtbyaether.com', byu: 'byuathletics.builtbyaether.com',
  'season-wrapped': 'seasonwrapped.builtbyaether.com', 'byu-football': 'byuwrapped.builtbyaether.com',
  'utah-state': 'usuwrapped.builtbyaether.com', suu: 'suu.builtbyaether.com',
};
const demoSites = ['byu-football', 'utah-state', 'suu'];
const releases = Object.fromEntries(demoSites.map((name, i) => [name, String(i + 1).repeat(24)]));
const codeFor = site => codes[{ 'byu-football': 'byu', 'utah-state': 'usu', suu: 'suu' }[site]];
const cookiesFrom = result => ({ '__Host-wrapped-demo': { value: result.cookies[0].match(/=([^;]+)/)[1] } });
const unlockInput = (site, code = codeFor(site)) => ({
  requestContext: {domainName:hosts[site], http:{method:'POST', sourceIp:'192.0.2.1'}},
  headers: {origin:'https://' + hosts[site], 'x-demo-code':code},
});
const gatewayCredentials = {BYU_CREDENTIAL:credentials.byu, USU_CREDENTIAL:credentials.usu, SUU_CREDENTIAL:credentials.suu};
const unlock = verifier.unlock({credentials:gatewayCredentials, takeAttempt:async () => true});
const event = (uri, host, options = {}) => ({ request: { uri, method: 'GET', querystring: {}, cookies: {}, ...options,
  headers: { host: { value: host }, ...options.headers } } });
const makeHandler = (site, demo = credentials, Date = globalThis.Date) => {
  const handle = runInNewContext(accessCode(site, demo) + '\nhandler;', { require, Date });
  return (uri, options) => handle(event(uri, hosts[site], options));
};
const template = JSON.parse(read('../infra/byu-hosting.json'));
configureSchoolDomains(template, accessCode('byu', credentials));
const distribution = template.Resources.Distribution.Properties.DistributionConfig;
const cloudfront = template.Resources.AccessFunction.Properties.FunctionCode['Fn::Sub'];
const origins = [];
const route = runInNewContext(cloudfront.replace(/^import[^\n]+\n/, '')
  .replace('${ByuRelease}', releases['byu-football']).replace('${UsuRelease}', releases['utah-state'])
  .replace('${SuuRelease}', releases.suu) + '\nhandler;',
{ require, cf: { updateRequestOrigin: origin => origins.push(origin.domainName) } });
const proxy = (site, uri, options = {}) => route(event(uri, hosts.byu, { ...options,
  headers: { ...options.headers, 'x-football-school': { value: hosts[site] } } }));
const internal = (site, path) => '/' + hosts[site] + '/' + releases[site] + path;

test('all three school demos boot into the branded gate and enforce the code on story files', async () => {
  for (const site of demoSites) {
    const paths = ['/', '/index.html', '/college-football/', '/college-football/index.html', '/college-football/finale/index.html', '/gate.html'];
    for (const path of paths) {
      assert.equal(proxy(site, path).uri, internal(site, '/_demo/index.html'));
      assert.equal(proxy(site, path, { method: 'HEAD' }).uri, internal(site, '/_demo/index.html'));
    }
    assert.equal(proxy(site, '/_demo/gate.css').uri, internal(site, '/_demo/gate.css'));
    assert.equal(proxy(site, '/_demo/mark.png').uri, internal(site, '/_demo/mark.png'));
    for (const path of ['/app.js', '/college-football/campaign.js', '/college-football/team-media/intro.mp4']) {
      assert.equal(proxy(site, path).statusCode, 403);
      assert.equal(proxy(site, path, { method: 'HEAD' }).statusCode, 403);
    }
    assert.equal(proxy(site, '/_demo/unlock', {method:'POST'}).statusCode, 405);
    assert.equal((await unlock(unlockInput(site, '9999'))).statusCode, 401);
    assert.equal((await unlock(unlockInput(site, codeFor(site) + ' '))).statusCode, 401);
    assert.equal((await unlock({...unlockInput(site), headers:{origin:'https://example.com'}})).statusCode, 403);
    assert.equal((await unlock({...unlockInput(site), headers:{origin:'https://' + hosts[site]}})).statusCode, 401);
    const grant = await unlock(unlockInput(site));
    assert.equal(grant.statusCode, 200);
    assert.equal(grant.headers['cache-control'], 'no-store');
    const cookie = cookiesFrom(grant)['__Host-wrapped-demo'];
    assert.match(cookie.value, /^[0-9]{10}\.[a-f0-9]{64}$/);
    assert.ok(!cookie.value.startsWith(codeFor(site) + '.'));
    assert.equal(grant.cookies[0], '__Host-wrapped-demo=' + cookie.value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800');
    const cookies = cookiesFrom(grant);
    assert.equal(proxy(site, '/', { cookies }).uri, internal(site, '/index.html'));
    assert.equal(proxy(site, '/college-football/', { cookies }).uri, internal(site, '/college-football/index.html'));
    const media = '/college-football/team-media/intro.mp4';
    assert.equal(proxy(site, media, { method: 'HEAD', cookies }).uri, internal(site, media));
    const shared = proxy(site, '/', { cookies, querystring: { s: { value: 'kickoff' } } });
    assert.equal(shared.querystring.s.value, 'kickoff');
    assert.equal(proxy(site, '/app.js', { cookies: { '__Host-wrapped-demo': { value: cookie.value.slice(0, -1) + 'z' } } }).statusCode, 403);
    for (const other of demoSites.filter(other => other !== site)) {
      assert.equal(proxy(other, '/app.js', { cookies }).statusCode, 403);
      assert.equal((await unlock(unlockInput(other, codeFor(site)))).statusCode, 401);
    }
  }
});

test('school sessions expire and rotation revokes them', async () => {
  const site = 'byu-football';
  const cookies = cookiesFrom(await unlock(unlockInput(site)));
  const later = makeHandler(site, credentials, { now: () => Date.now() + 604801000 });
  assert.equal(later('/app.js', { cookies }).statusCode, 403);
  const rotated = makeHandler(site, { ...credentials, byu: demoCredential('0178', '4'.repeat(64)) });
  assert.equal(rotated('/app.js', { cookies }).statusCode, 403);
  const grant = verifier.unlock({credentials:{BYU_CREDENTIAL:demoCredential('0178', '4'.repeat(64))}, takeAttempt:async () => true});
  assert.equal((await grant(unlockInput(site))).statusCode, 401);
  assert.equal((await verifier.unlock({credentials:{}, takeAttempt:async () => true})(unlockInput(site))).statusCode, 503);
});

test('unlock checks both the shared quota and the caller quota atomically', async () => {
  class Transaction { constructor(value) { this.value = value; } }
  let requests = 0;
  const db = { async send({value}) {
    const rules = value.TransactItems.map(item => item.Update);
    assert.deepEqual(rules.map(rule => rule.Key.key.S.split(':').slice(1).join(':')), ['global', 'ip:192.0.2.1']);
    assert.deepEqual(rules.map(rule => rule.ExpressionAttributeValues[':limit'].N), ['45', '10']);
    assert.ok(rules.every(rule => rule.ConditionExpression.includes('attempts < :limit')));
    if (requests++) throw Object.assign(new Error(), {name:'TransactionCanceledException',
      CancellationReasons:[{Code:'None'}, {Code:'ConditionalCheckFailed'}]});
  }};
  const limited = verifier.unlock({credentials:gatewayCredentials,
    takeAttempt:verifier.counters(db, 'attempts', Transaction)});
  assert.equal((await limited(unlockInput('suu'))).statusCode, 200);
  assert.equal((await limited(unlockInput('suu'))).statusCode, 429);
  const unavailable = verifier.unlock({credentials:gatewayCredentials, takeAttempt:async () => { throw new Error(); }});
  assert.equal((await unavailable(unlockInput('suu'))).statusCode, 503);
});

test('demo builds use each recap’s branding without exposing a code or recipient data', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'school-demo-test-'));
  try {
    const suu = join(temp, 'suu');
    const byu = buildPreview(fileURLToPath(new URL('../examples/byu-football/packet.json', import.meta.url)),
      { targetRoot: temp, demoGate: true, demoName: 'Sample Reviewer' });
    const usu = buildPreview(fileURLToPath(new URL('../examples/utah-state-football/packet.json', import.meta.url)),
      { targetRoot: temp, demoGate: true });
    const fallback = join(temp, 'fallback');
    const [, byuBuild, usuBuild] = await Promise.all([buildSuuDemo(suu), byu, usu,
      writeDemoGate(fallback, { team: 'North & Summit', colors: { accent: 'invalid' }, artwork: { emblem: 'missing.png' } })]);
    for (const [directory, team, accent] of [[suu, 'Southern Utah', '#ff5e63'],
      [byuBuild.destination, 'BYU', '#90BCFF'], [usuBuild.destination, 'Utah State', '#8AAFD0']]) {
      const html = await readFile(join(directory, '_demo', 'index.html'), 'utf8');
      assert.ok(html.includes(team + ' Football') && html.includes(accent));
      assert.ok(html.includes('inputmode="numeric"') && html.includes('Private team demo'));
      assert.ok(!html.includes('Sample Reviewer') && !html.includes('window.footballFan'));
      const mark = /src="\/_demo\/(mark\.[a-z]+)"/.exec(html)?.[1];
      assert.ok((await readFile(join(directory, '_demo', mark))).length > 0);
    }
    const plain = await readFile(join(fallback, '_demo', 'index.html'), 'utf8');
    assert.ok(plain.includes('North &amp; Summit') && plain.includes('#d7e5f6'));
    assert.ok(!plain.includes('class="team-mark"'));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('the old Utah State key is not accepted and the SUU sales, quote and product links are still public', () => {
  assert.equal(proxy('utah-state', '/', { querystring: { preview: { value: 'a'.repeat(48) } } }).uri,
    internal('utah-state', '/_demo/index.html'));
  for (const path of ['/college-football/for-schools.html', '/college-football/pricing.html',
    '/college-football/art/screens/kickoff.webp', '/college-football/pricing.js', '/season-wrapped/site.css']) {
    assert.equal(proxy('suu', path).uri, internal('suu', path));
  }
  assert.equal(proxy('suu', '/season-wrapped/').uri, internal('suu', '/season-wrapped/index.html'));
  assert.equal(proxy('suu', '/byu-preview/').headers.location.value, 'https://byuwrapped.builtbyaether.com/');
  assert.equal(proxy('suu', '/college-football/art/eccles-opener.webp').statusCode, 403);
});

test('the public product sites stay public and the Bees origin cannot serve the old school demo', () => {
  for (const site of ['wrapped', 'tote', 'byu', 'season-wrapped']) {
    const invoke = makeHandler(site);
    for (const method of ['GET', 'HEAD']) {
      for (const path of ['/', '/index.html', '/app.js', '/music.mp3']) assert.equal(invoke(path, { method }).uri, path);
    }
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
      assert.equal(invoke('/index.html', { method }).statusCode, 405);
    }
    assert.equal(invoke('/gate.html').headers.location.value, '/');
  }
  const bees = makeHandler('wrapped');
  assert.equal(bees('/gate.html', { querystring: { site: { value: 'tote' } } }).headers.location.value, 'https://totebag.builtbyaether.com/');
  for (const value of ['mvp', 'mvp.1790000000.' + 'a'.repeat(32)]) {
    assert.equal(bees('/', { querystring: { s: { value }, c: { value: '1' } } }).uri, '/');
  }
  for (const path of ['/college-football/', '/College-Football/index.html', '/%63ollege-football/southern-utah.js', '/byu-preview/']) {
    assert.equal(bees(path).statusCode, 404);
  }
});

test('private infrastructure and edge routing separate the origin cache by school and release', () => {
  assert.ok(Buffer.byteLength(cloudfront) < 10000, 'the bundled CloudFront function fits its 10 KB limit');
  assert.equal(distribution.WebACLId, undefined);
  const gateway = buildSchoolFrontDoor(read('../infra/football-school-domains.yml'));
  assert.match(gateway, /RouteKey: 'POST \/_demo\/unlock'/);
  assert.match(gateway, /TimeToLiveSpecification: \{AttributeName: expires, Enabled: true\}/);
  assert.doesNotMatch(gateway, /__UNLOCK_CODE__/);
  for (const parameter of ['ByuDemoCredential', 'UsuDemoCredential', 'SuuDemoCredential']) assert.ok(template.Parameters[parameter].NoEcho);
  const before = origins.length;
  assert.equal(route(event('/', hosts.byu)).uri, '/');
  for (const school of demoSites) {
    assert.equal(route(event(internal(school, '/index.html'), hosts.byu)).statusCode, 404);
    assert.equal(proxy(school, '/%2e%2e/other').statusCode, 404);
    assert.equal(proxy(school, '/%252e%252e/other').statusCode, 404);
    assert.equal(proxy(school, '/_demo/..%2fapp.js').statusCode, 404);
    assert.equal(proxy(school, '/_demo/unlock%3f', {method:'POST'}).statusCode, 405);
    assert.equal(proxy(school, '/app.js').statusCode, 403);
  }
  assert.equal(origins.length, before);
  assert.equal(proxy('suu', '/').uri, internal('suu', '/_demo/index.html'));
  assert.equal(origins.at(-1), '${SchoolBucket}.s3.${AWS::Region}.${AWS::URLSuffix}');
});

test('staff notes and wrong hosts are rejected before serving', () => {
  for (const site of Object.keys(hosts)) {
    const invoke = makeHandler(site);
    for (const path of ['/implementation.html', '/Implementation.HTML', '/%69mplementation.html', '/x/../implementation.html']) {
      assert.equal(invoke(path).statusCode, 404, path);
    }
    assert.equal(invoke('/%E0%A4%A').statusCode, 400);
    for (const host of ['other.builtbyaether.com', 'example.com', 'distribution.cloudfront.net']) {
      assert.equal(invoke('/', { headers: { host: { value: host } } }).statusCode, 403);
    }
    assert.equal(invoke('/', { headers: { host: undefined } }).statusCode, 403);
  }
});
