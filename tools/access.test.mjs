import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../infra/access.js', import.meta.url), 'utf8');
const require = createRequire(import.meta.url);
const reviewToken = '0123456789abcdef'.repeat(3);
const reviewHash = createHash('sha256').update(reviewToken).digest('hex');
const makeHandler = site => runInNewContext(source.replace('__SITE__', site)
  .replace('__UTAH_STATE_REVIEW_HASH__', reviewHash) + '\nhandler;', { require });
const handler = makeHandler('wrapped');
const toteHandler = makeHandler('tote');
const byuHandler = makeHandler('byu');
const suuHandler = makeHandler('suu');
const landingHandler = makeHandler('season-wrapped');
const request = (uri, host, options) => ({ uri, method: 'GET', cookies: {}, querystring: {}, ...options,
  headers: { host: { value: host }, ...options.headers } });
const call = (uri = '/', options = {}) => handler({ request: request(uri, 'bees.builtbyaether.com', options) });
const callTote = (uri = '/', options = {}) => toteHandler({ request: request(uri, 'totebag.builtbyaether.com', options) });
const callByu = (uri = '/', options = {}) => byuHandler({ request: request(uri, 'byuathletics.builtbyaether.com', options) });
const callSuu = (uri = '/', options = {}) => suuHandler({ request: request(uri, 'suu.builtbyaether.com', options) });
const callLanding = (uri = '/', options = {}) => landingHandler({ request: request(uri, 'seasonwrapped.builtbyaether.com', options) });

test('BYU football serves its own hostname and rejects the donor hostname', () => {
  const football = makeHandler('byu-football');
  const host = 'byuwrapped.builtbyaether.com';
  assert.equal(football({ request: request('/', host, {}) }).uri, '/');
  assert.equal(football({ request: request('/college-football/', host, {}) }).uri, '/college-football/index.html');
  assert.equal(football({ request: request('/', 'byuathletics.builtbyaether.com', {}) }).statusCode, 403);
  assert.equal(football({ request: request('/college-football/implementation.html', host, {}) }).statusCode, 404);
});

test('SUU serves its recap at the root and its directory link', () => {
  assert.equal(callSuu('/').uri, '/');
  assert.equal(callSuu('/college-football/').uri, '/college-football/index.html');
  assert.equal(callSuu('/college-football/for-schools.html').uri, '/college-football/for-schools.html');
  assert.equal(callSuu('/', { headers: { host: { value: 'bees.builtbyaether.com' } } }).statusCode, 403);
});

test('Utah State keeps the review and its media behind the same invite', () => {
  const football = makeHandler('utah-state');
  const host = 'usuwrapped.builtbyaether.com';
  const callReview = (path, options = {}, hostname = host) => football({ request: request(path, hostname, options) });
  const media = '/college-football/team-media/intro.mp4';
  for (const path of ['/', '/college-football/', '/college-football/campaign.js', media]) {
    assert.equal(callReview(path).statusCode, 403, path);
  }
  const querystring = { preview: { value: reviewToken } };
  assert.equal(callReview('/', { querystring }, 'distribution.cloudfront.net').statusCode, 403);
  assert.equal(callReview(media, { querystring }).statusCode, 403);
  assert.equal(callReview('/', { querystring: { preview: { value: 'a'.repeat(48) } } }).statusCode, 403);

  const entry = callReview('/', { querystring });
  assert.equal(entry.statusCode, 302);
  assert.equal(entry.headers.location.value, '/');
  const cookie = entry.cookies['__Host-usu-preview'];
  assert.equal(cookie.value, reviewToken);
  const attributes = cookie.attributes.toLowerCase().split(';').map(attribute => attribute.trim());
  for (const attribute of ['secure', 'httponly', 'path=/', 'samesite=lax']) assert.ok(attributes.includes(attribute), attribute);

  const session = { cookies: { '__Host-usu-preview': { value: cookie.value } } };
  assert.equal(callReview('/', session).uri, '/');
  assert.equal(callReview(media, { ...session, method: 'HEAD' }).uri, media);
  assert.equal(callReview('/college-football/', session).uri, '/college-football/index.html');
  assert.equal(callReview(media, { cookies: { '__Host-usu-preview': { value: 'a'.repeat(48) } } }).statusCode, 403);
});

test('public sites serve every page and file without a password', () => {
  for (const method of ['GET', 'HEAD']) {
    for (const path of ['/', '/index.html', '/app.js', '/music.mp3', '/big-hit.mp4', '/bobbleheads/player-head.webp']) {
      assert.equal(call(path, { method }).uri, path);
    }
    for (const path of ['/', '/index.html', '/models/tote.glb', '/patches/terrace-club.png', '/assets/app.js']) {
      assert.equal(callTote(path, { method }).uri, path);
    }
    for (const path of ['/', '/index.html', '/app.js', '/music.mp3', '/stadium.png', '/blur/stadium-blur-1.webp']) {
      assert.equal(callByu(path, { method }).uri, path);
    }
    for (const path of ['/', '/site.css', '/assets/loadout.webp']) {
      assert.equal(callLanding(path, { method }).uri, path);
    }
  }
});

test('shared slide links open directly, including links signed while the site had a password', () => {
  for (const value of ['mvp', 'mvp.1790000000.' + 'a'.repeat(32)]) {
    assert.equal(call('/', { querystring: { s: { value }, c: { value: '1' } } }).uri, '/');
  }
});

test('implementation notes are not served on any site, however the path is spelled', () => {
  for (const invoke of [call, callTote, callByu, callSuu, callLanding]) {
    for (const path of ['/implementation.html', '/Implementation.HTML', '/%69mplementation.html', '/x/../implementation.html', '/implementation']) {
      const result = invoke(path);
      assert.equal(result.statusCode, 404, path);
      assert.equal(result.headers['cache-control'].value, 'no-store');
    }
    assert.equal(invoke('/%E0%A4%A').statusCode, 400);
  }
});

test('the retired password screen sends visitors to the site they were going to', () => {
  assert.equal(call('/gate.html').headers.location.value, '/');
  assert.equal(call('/gate.html', { querystring: { site: { value: 'tote' } } }).headers.location.value, 'https://totebag.builtbyaether.com/');
  assert.equal(callTote('/gate.html').headers.location.value, '/');
  assert.equal(callTote('/gate.html', { querystring: { site: { value: 'tote' } } }).headers.location.value, 'https://totebag.builtbyaether.com/');
});

test('only reads are accepted', () => {
  for (const invoke of [call, callTote, callByu, callSuu, callLanding]) {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) assert.equal(invoke('/index.html', { method }).statusCode, 405);
  }
});

test('each distribution answers only for its own host', () => {
  for (const invoke of [call, callTote, callByu, callSuu, callLanding]) {
    for (const host of ['other.builtbyaether.com', 'example.com', 'distribution.cloudfront.net']) {
      assert.equal(invoke('/', { headers: { host: { value: host } } }).statusCode, 403);
    }
    assert.equal(invoke('/', { headers: { host: undefined } }).statusCode, 403);
  }
  assert.equal(call('/', { headers: { host: { value: 'totebag.builtbyaether.com' } } }).statusCode, 403);
  assert.equal(callTote('/', { headers: { host: { value: 'bees.builtbyaether.com' } } }).statusCode, 403);
  assert.equal(callByu('/', { headers: { host: { value: 'bees.builtbyaether.com' } } }).statusCode, 403);
  assert.equal(call('/', { headers: { host: { value: 'byuathletics.builtbyaether.com' } } }).statusCode, 403);
  assert.ok(Buffer.byteLength(source) < 10000, 'CloudFront function must fit its 10 KB code limit');
});

test('school aliases select separate release paths and keep the donor origin isolated', () => {
  const routes = readFileSync(new URL('../infra/football-school-routes.js', import.meta.url), 'utf8')
    .replace('${ByuRelease}', 'byu-release').replace('${UsuRelease}', 'usu-release');
  const shared = source.replace('__SITE__', 'byu').replace('__UTAH_STATE_REVIEW_HASH__', reviewHash)
    .replace('// SCHOOL_ROUTES', () => routes);
  const origins = [];
  const route = runInNewContext(shared + '\nhandler;', { require, cf: { updateRequestOrigin: origin => origins.push(origin.domainName) } });
  const visit = (host, path, options = {}) => {
    const forwarded = host === byu || host === usu;
    const headers = forwarded ? { 'x-football-school': { value: host } } : {};
    return route({ request: request(path, forwarded ? 'byuathletics.builtbyaether.com' : host, { ...options, headers }) });
  };
  const byu = 'byuwrapped.builtbyaether.com';
  const usu = 'usuwrapped.builtbyaether.com';
  assert.equal(visit('byuathletics.builtbyaether.com', '/').uri, '/');
  assert.equal(visit('byuathletics.builtbyaether.com', '/' + usu + '/usu-release/index.html').statusCode, 404);
  assert.equal(visit(usu, '/college-football/campaign.js').statusCode, 403);
  assert.equal(visit(usu, '/', { querystring: { preview: { value: reviewToken } } }).statusCode, 302);
  assert.equal(visit('example.com', '/').statusCode, 403);
  assert.equal(visit(byu, '/%2e%2e/other').statusCode, 404);
  assert.equal(visit(byu, '/%252e%252e/other').statusCode, 404);
  assert.deepEqual(origins, []);
  assert.equal(visit(byu, '/').uri, '/' + byu + '/byu-release/index.html');
  const session = { cookies: { '__Host-usu-preview': { value: reviewToken } } };
  assert.equal(visit(usu, '/college-football/', session).uri, '/' + usu + '/usu-release/college-football/index.html');
  assert.deepEqual(origins, Array(2).fill('${SchoolBucket}.s3.${AWS::Region}.${AWS::URLSuffix}'));
});
