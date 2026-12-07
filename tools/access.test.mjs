import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../infra/access.js', import.meta.url), 'utf8');
const makeHandler = site => runInNewContext(source.replace('__SITE__', site) + '\nhandler;', {});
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

test('all sites serve every page and file without a password', () => {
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
