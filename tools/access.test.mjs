import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { accessCode } from './build-hosting.mjs';
import { buildSchoolFrontDoor, configureSchoolDomains } from './football/school-hosting.mjs';
import { demoCredential } from './football/demo-credentials.mjs';
import { buildSchoolDemo, verifySchoolRuntimeIds } from './football/school-demos.mjs';
import { schoolChapterOrder, verifySchoolChapters } from './football/school-chapters.mjs';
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
const bridge = 'f'.repeat(64);
const demoSites = ['byu-football', 'utah-state', 'suu'];
const releases = Object.fromEntries(demoSites.map((name, i) => [name, String(i + 1).repeat(24)]));
const codeFor = site => codes[{ 'byu-football': 'byu', 'utah-state': 'usu', suu: 'suu' }[site]];

test('football sharing keeps chapter links clean and hands Story images to the phone by themselves', async () => {
  const elements = new Map(), shares = [], copy = [];
  const find = selector => {
    if (!elements.has(selector)) elements.set(selector, {
      listeners: {}, addEventListener(event, handler) { this.listeners[event] = handler; },
      showModal() { this.open = true; }, removeAttribute() {}, querySelector: find,
    });
    return elements.get(selector);
  };
  const theme = {};
  const context = {
    document: { querySelector:find }, window: { storyTheme:theme }, URL,
    navigator: { share: async payload => shares.push(payload), canShare: ({files}) => files?.length === 1,
      clipboard: { writeText: async url => copy.push(url) } },
    Image: class { naturalWidth = 1080; naturalHeight = 1920; set src(value) { queueMicrotask(() => this.onload()); } },
  };
  runInNewContext(read('../public/college-football/chapter-share.js'), context);
  const sourceURL = 'https://demo.example/college-football/?s=games&perf=low#previewName=Example&demo=donor';
  assert.equal(theme.chapterShareLink('jersey', sourceURL), 'https://demo.example/college-football/?s=jersey');
  for (const key of ['opening', 'heroes', 'question', 'thanks', 'locker', '/anything']) assert.equal(theme.chapterShareLink(key, sourceURL), '');
  const url = theme.chapterShareLink('jersey', sourceURL);
  const file = new File(['fixture'], 'selected-jersey.png', { type:'image/png' });
  assert.equal(theme.openChapterShare({ key:'jersey', label:'Personalized jersey', url, source:{file} }), true);
  await new Promise(resolve => setImmediate(resolve));
  await find('[data-share-link]').listeners.click();
  await find('[data-share-image]').listeners.click();
  await find('[data-copy-link]').listeners.click();
  assert.equal(shares.length,2);
  assert.equal(shares[0].url,url);
  assert.equal(shares[0].files,undefined);
  assert.equal(shares[1].files[0],file);
  assert.equal(shares[1].url,undefined);
  assert.deepEqual(copy,[url]);
  find('#chapter-share').open = false;
  find('#chapter-share').listeners.close();
  assert.equal(theme.openChapterShare({ key:'coach', label:'Coach message', url:theme.chapterShareLink('coach',sourceURL) }),true);
  assert.equal(find('[data-story-options]').hidden,true);
});
const cookiesFrom = result => ({ '__Host-wrapped-demo': { value: result.cookies['__Host-wrapped-demo'].value } });
const unlockInput = (site, code = codeFor(site)) => ({
  method: 'POST', headers: { origin: { value: 'https://' + hosts[site] }, 'x-demo-code': { value: code } },
});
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
  .replace('${SuuRelease}', releases.suu).replace('${DemoUnlockBridge}', bridge) + '\nhandler;',
{ require, cf: { updateRequestOrigin: origin => origins.push(origin.domainName) } });
const proxy = (site, uri, options = {}) => route(event(uri, hosts.byu, { ...options,
  headers: { ...options.headers, 'x-football-school': { value: hosts[site] } } }));
const gateway = (site, options = {}) => route(event('/_demo/unlock', hosts.byu, {...options,
  headers:{...options.headers, 'x-football-unlock-bridge':{value:bridge}}}));
const internal = (site, path) => '/' + hosts[site] + '/' + releases[site] + path;

test('entering four digits checks the code once and accepts a correction after rejection', async () => {
  const form = new EventTarget();
  form.querySelector = () => ({ hidden: true });
  form.requestSubmit = () => form.dispatchEvent(new Event('submit', { cancelable: true }));
  const input = Object.assign(new EventTarget(), {
    form, validity: { valid: true }, setAttribute() {}, removeAttribute() {}, focus() {},
  });
  const status = {};
  const requests = [];
  let reloads = 0;
  runInNewContext(read('./football/demo-gate/gate.js'), {
    document: { getElementById: id => id === 'demo-code' ? input : status },
    fetch: (url, options) => new Promise(resolve => requests.push({ url, options, resolve })),
    location: { reload() { reloads++; } },
  });
  function enter(value) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  enter('012');
  assert.equal(requests.length, 0);
  enter('0124');
  form.requestSubmit();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/_demo/unlock');
  assert.equal(requests[0].options.headers['X-Demo-Code'], '0124');
  requests[0].resolve({ status: 401, ok: false });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(input.value, '');
  assert.equal(reloads, 0);

  enter('01 23');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].options.headers['X-Demo-Code'], '0123');
  requests[1].resolve({ status: 200, ok: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reloads, 1);
});

test('all three school demos boot into the branded gate and enforce the code on story files', () => {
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
    assert.equal(gateway(site, {headers:unlockInput(site).headers}).statusCode, 405);
    assert.equal(proxy(site, '/_demo/unlock', unlockInput(site)).statusCode, 403);
    assert.equal(gateway(site, unlockInput(site, '9999')).statusCode, 401);
    assert.equal(gateway(site, unlockInput(site, codeFor(site) + ' ')).statusCode, 401);
    assert.equal(gateway(site, unlockInput('byu', codeFor(site))).statusCode, 403);
    assert.equal(proxy(site, '/_demo/unlock', { method: 'POST', querystring: { code: { value: codeFor(site) } } }).statusCode, 403);
    const grant = gateway(site, unlockInput(site));
    assert.equal(grant.statusCode, 200);
    assert.equal(grant.headers['cache-control'].value, 'no-store');
    const cookie = grant.cookies['__Host-wrapped-demo'];
    assert.match(cookie.value, /^[0-9]{10}\.[a-f0-9]{64}$/);
    assert.ok(!cookie.value.startsWith(codeFor(site) + '.'));
    assert.equal(cookie.attributes, 'Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800');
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
      assert.equal(gateway(other, unlockInput(other, codeFor(site))).statusCode, 401);
    }
  }
});

test('school sessions expire and rotation revokes them', () => {
  const site = 'byu-football';
  const cookies = cookiesFrom(gateway(site, unlockInput(site)));
  const later = makeHandler(site, credentials, { now: () => Date.now() + 604801000 });
  assert.equal(later('/app.js', { cookies }).statusCode, 403);
  const rotated = makeHandler(site, { ...credentials, byu: demoCredential('0178', '4'.repeat(64)) });
  assert.equal(rotated('/app.js', { cookies }).statusCode, 403);
});

test('school demos share the release template and chapter order without losing branding or exposing recipient data', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'school-demo-test-'));
  try {
    const suu = buildSchoolDemo('suu', { targetRoot: temp });
    const byu = buildSchoolDemo('byu', { targetRoot: temp, demoName: 'Sample Reviewer' });
    const usu = buildSchoolDemo('usu', { targetRoot: temp, sample: true, demoName: '' });
    const fallback = join(temp, 'fallback');
    // Wait for all builds before cleaning the shared scratch directory, even if a build fails.
    const built = await Promise.allSettled([suu, byu, usu,
      writeDemoGate(fallback, { team: 'North & Summit', colors: { accent: 'invalid' }, artwork: { emblem: 'missing.png' } })]);
    const [suuBuild, byuBuild, usuBuild] = built.map(result => {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    });
    for (const [directory, team, accent] of [[suuBuild.destination, 'Southern Utah', '#ff5e63'],
      [byuBuild.destination, 'BYU', '#90BCFF'], [usuBuild.destination, 'Utah State', '#8AAFD0']]) {
      const html = await readFile(join(directory, '_demo', 'index.html'), 'utf8');
      assert.ok(html.includes(team + ' Football') && html.includes(accent));
      assert.match(html, /inputmode="numeric"/);
      assert.match(html, /<label for="demo-code">Enter your four-digit code<\/label>/);
      assert.doesNotMatch(html, /Private team demo|Built by Aether|Season Wrapped/i);
      assert.ok(!html.includes('Sample Reviewer') && !html.includes('window.footballFan'));
      const mark = /src="\/_demo\/(mark\.[a-z]+)"/.exec(html)?.[1];
      assert.ok((await readFile(join(directory, '_demo', mark))).length > 0);
    }
    const plain = await readFile(join(fallback, '_demo', 'index.html'), 'utf8');
    assert.ok(plain.includes('North &amp; Summit') && plain.includes('#d7e5f6'));
    assert.ok(!plain.includes('class="team-mark"'));
    const commonFiles = ['app.js', 'slides.js', 'sound.js', 'college-football/season.js', 'college-football/football.css',
      'college-football/loading.js', 'college-football/athlete-pack.js', 'college-football/gameday-loadout.js',
      'college-football/chapter-share.js', 'college-football/chapter-share.css'];
    const runtimeIds = { suu:suuBuild.runtimeId, byu:byuBuild.runtimeId, usu:usuBuild.runtimeId };
    verifySchoolRuntimeIds(runtimeIds);
    assert.throws(() => verifySchoolRuntimeIds({ ...runtimeIds, usu:'a'.repeat(64) }), /different player versions/);
    assert.throws(() => verifySchoolRuntimeIds({ ...runtimeIds, usu:undefined }), /different player versions/);
    for (const file of commonFiles) {
      const all = await Promise.all([suuBuild, byuBuild, usuBuild].map(build => readFile(join(build.destination, file), 'utf8')));
      assert.ok(all.every(content => content === all[0]), file + ' is the same in all three releases');
    }
    for (const [build, team] of [[suuBuild, 'Southern Utah'], [byuBuild, 'BYU'], [usuBuild, 'Utah State']]) {
      assert.ok(build.chapters.includes('thanks') && build.chapters.includes('locker') && !build.chapters.includes('heroes'));
      assert.deepEqual(build.chapters, schoolChapterOrder.filter(key => !Object.hasOwn(build.omissions, key)));
      const page = await readFile(join(build.destination, 'college-football', 'index.html'), 'utf8');
      assert.match(page, /class="slide story s-heroes" hidden/);
      assert.match(page, /data-season-config src="\/college-football\/campaign\.js"/);
      assert.match(page, /class="header-bubble decision-link" href="\/college-football\/for-schools\.html"/);
      const overview = await readFile(join(build.destination, 'college-football', 'for-schools.html'), 'utf8');
      assert.ok(overview.includes(team + ' Season Wrapped'));
      assert.ok(overview.includes('src="/college-football/school-entry.js"'));
      assert.doesNotMatch(page, /src="[^"]*(?:southern-utah\.js|suu-demo-heroes\.js|championship-preview\.js)"/);
    }
    for (const [directory, defaultName] of [[suuBuild.destination, 'John Doe'], [byuBuild.destination, 'Sample Reviewer'], [usuBuild.destination, 'Alex Taylor']]) {
      const campaign = await readFile(join(directory, 'college-football', 'campaign.js'), 'utf8');
      const preview = (hash, search = '') => {
        const window = { location:{ hash, search } };
        runInNewContext(campaign, { window, URLSearchParams });
        return window.footballFan;
      };
      assert.ok(!campaign.includes('Taylor Example'));
      const original = preview('');
      assert.equal(original.name, defaultName);
      const named = preview('#previewName=%20Taylor%20%20Example%20');
      assert.equal(named.name, 'Taylor Example');
      assert.equal(JSON.stringify(named.attended), JSON.stringify(original.attended));
      assert.ok(original.donorClub.level);
      assert.equal(named.donorClub.level, original.donorClub.level);
      assert.equal(preview('#demo=fan').donorClub, undefined);
      assert.equal(preview('#demo=donor', '?s=next').donorClub, undefined);
      assert.equal(preview('#previewName=%20').name, defaultName);
      assert.equal(preview('#previewName=' + 'X'.repeat(81)).name, defaultName);
    }
    const suuFile = await readFile(join(suuBuild.destination, 'college-football/campaign.js'), 'utf8');
    const window = { location:{ hash:'#demo=donor' } };
    runInNewContext(suuFile, { window, URLSearchParams });
    assert.equal(window.footballFan.donorClub.level, 'level-3');
    assert.equal(window.footballFan.donorClub.since, 2019);
    const document = await readFile(join(suuBuild.destination, 'college-football/index.html'), 'utf8');
    const { footballSeason:season, footballFan:fan } = window;
    assert.throws(() => verifySchoolChapters('suu', { document, season:{ ...season, fanQuestion: undefined }, fan }), /Missing: question/);
    assert.throws(() => verifySchoolChapters('suu', { document:document.replace('s-jersey', 's-missing'), season, fan }), /chapter order changed/);
    for (const path of ['finale/index.html', 'finale/Back_In_2027.html', 'for-schools.html', 'pricing.html']) {
      assert.ok((await readFile(join(suuBuild.destination, 'college-football', path))).length > 0);
    }
    assert.ok((await readFile(join(suuBuild.destination, 'season-wrapped', 'index.html'))).length > 0);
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
  const front = buildSchoolFrontDoor(read('../infra/football-school-domains.yml'));
  assert.match(front, /Scope: REGIONAL/);
  assert.match(front, /AggregateKeyType: IP, Limit: 10/);
  assert.match(front, /Limit: 45/);
  assert.equal(front.match(/DependsOn: UnlockProtection/g).length, 3);
  assert.equal(front.match(/ApiMappingKey: _demo\/unlock/g).length, 3);
  for (const parameter of ['ByuDemoCredential', 'UsuDemoCredential', 'SuuDemoCredential']) assert.ok(template.Parameters[parameter].NoEcho);
  const before = origins.length;
  assert.equal(route(event('/', hosts.byu)).uri, '/');
  for (const school of demoSites) {
    assert.equal(route(event(internal(school, '/index.html'), hosts.byu)).statusCode, 404);
    assert.equal(proxy(school, '/%2e%2e/other').statusCode, 404);
    assert.equal(proxy(school, '/%252e%252e/other').statusCode, 404);
    assert.equal(proxy(school, '/_demo/..%2fapp.js').statusCode, 404);
    assert.equal(proxy(school, '/_demo/unlock%3f', unlockInput(school)).statusCode, 405);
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
