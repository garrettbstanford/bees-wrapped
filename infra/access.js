// CloudFront viewer-request function. Authentication runs before the shared cache.
var site = '__SITE__';
var hosts = { wrapped: 'bees.builtbyaether.com', tote: 'totebag.builtbyaether.com', byu: 'byuathletics.builtbyaether.com', 'byu-football': 'byuwrapped.builtbyaether.com', suu: 'suu.builtbyaether.com', 'season-wrapped': 'seasonwrapped.builtbyaether.com', 'utah-state': 'usuwrapped.builtbyaether.com' };
var demoCredentials = { 'byu-football': '__BYU_DEMO__', 'utah-state': '__USU_DEMO__', suu: '__SUU_DEMO__' };
var demoCookie = '__Host-wrapped-demo';
var sessionAge = 604800;

function equalDigest(a, b) {
  var diff = 0;
  for (var i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function sign(secret, message) {
  return require('crypto').createHmac('sha256', secret).update(message).digest('hex');
}

function readValue(values, name) {
  var field = values && values[name];
  return field && !field.multiValue ? field.value : '';
}

function unlockDemo(request, activeSite) {
  var credential = /^([a-f0-9]{64}):([a-f0-9]{64})$/.exec(demoCredentials[activeSite]);
  var now = Math.floor(Date.now() / 1000);
  if (request.method !== 'POST') return response(405, '{"ok":false}');
  var code = readValue(request.headers, 'x-demo-code');
  var origin = readValue(request.headers, 'origin');
  if (!credential) return response(503, '{"ok":false}');
  if (origin !== 'https://' + hosts[activeSite]) return response(403, '{"ok":false}');
  if (!/^[0-9]{4}$/.test(code) || !equalDigest(sign(credential[1], 'code:' + code), credential[2])) {
    return response(401, '{"ok":false}');
  }
  var expiry = String(now + sessionAge);
  var result = response(200, '{"ok":true}');
  result.cookies = {};
  result.cookies[demoCookie] = {
    value: expiry + '.' + sign(credential[1], 'session:' + activeSite + ':' + expiry),
    attributes: 'Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + sessionAge
  };
  return result;
}

function demoAccess(request, activeSite) {
  var credential = /^([a-f0-9]{64}):([a-f0-9]{64})$/.exec(demoCredentials[activeSite]);
  var path = request.uri;
  var now = Math.floor(Date.now() / 1000);
  if (request.method !== 'GET' && request.method !== 'HEAD') return response(405, '{"ok":false}');
  if (/^\/_demo\/(?:gate\.(?:css|js)|Barlow-(?:Regular|Bold)\.woff2|Barlow-OFL\.txt|display\.ttf|mark\.(?:png|webp|jpe?g|svg))$/.test(path)) return;
  if (activeSite === 'suu' && publicSuuPage(path)) {
    if (path === '/season-wrapped/' || path === '/season-wrapped') request.uri = '/season-wrapped/index.html';
    return;
  }
  if (activeSite === 'suu' && /^\/byu-preview(?:\/|$)/.test(path)) return redirect('https://' + hosts['byu-football'] + '/');

  var session = /^([0-9]{10})\.([a-f0-9]{64})$/.exec(readValue(request.cookies, demoCookie));
  var signedIn = credential && session && Number(session[1]) > now && Number(session[1]) <= now + sessionAge &&
    equalDigest(sign(credential[1], 'session:' + activeSite + ':' + session[1]), session[2]);
  if (path === '/_demo/index.html') return signedIn ? redirect('/') : undefined;
  if (signedIn) return;
  if (path === '/' || path === '/college-football/' || path === '/college-football' || /\.html$/.test(path)) {
    request.uri = '/_demo/index.html';
    request.querystring = {};
    return;
  }
  return response(403, '{"ok":false}');
}

function publicSuuPage(path) {
  return /^\/season-wrapped(?:\/|$)/.test(path) ||
    /^\/college-football\/(?:for-schools\.(?:html|css)|pricing\.(?:html|js)|(?:loading|recipient-wheel)\.(?:css|js)|fonts\.css|(?:hero-phones|school-entry|school-navigation|scroll-reveal|screen-wheel|haptics)\.js)$/.test(path) ||
    /^\/college-football\/art\/(?:Barlow[-A-Za-z]+\.woff2|barlow-black-italic\.ttf|suu-(?:acronym\.jpg|favicon\.png|thunderbird\.png)|(?:hero-[a-z-]+|school-stadium-lower-bowl|wrapped-fans-phone)\.(?:webp|mp4)|screens\/[a-z-]+\.webp|aether\/[a-z-]+\.(?:webp|png))$/.test(path);
}

function redirect(location) {
  var result = response(302, '');
  result.headers.location = { value: location };
  return result;
}

function response(status, body) {
  return {
    statusCode: status,
    headers: {
      'content-type': { value: 'application/json; charset=utf-8' },
      'cache-control': { value: 'no-store' },
      'strict-transport-security': { value: 'max-age=31536000' },
      'x-content-type-options': { value: 'nosniff' },
      'x-robots-tag': { value: 'noindex, nofollow' }
    },
    body: body
  };
}

function serveSite(request, activeSite, schoolHost) {
  var siteHost = hosts[activeSite];
  var host = request.headers.host;
  if (!host || (schoolHost || host.value) !== siteHost) return response(403, '{"ok":false}');
  var path;
  try { path = decodeURIComponent(request.uri); } catch (e) { return response(400, '{"ok":false}'); }
  if (/implementation/i.test(path)) return response(404, '{"ok":false}');

  // The Bees deployment used to upload a second copy of the football demo.
  if (activeSite === 'wrapped' && /^\/(?:college-football|byu-preview)(?:\/|$)/i.test(path)) {
    return response(404, '{"ok":false}');
  }
  if (Object.prototype.hasOwnProperty.call(demoCredentials, activeSite)) {
    // Gate and public paths must match exactly, including what S3 will decode.
    if (/%|\\|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) return response(404, '{"ok":false}');
    var access = demoAccess(request, activeSite);
    if (access) return access;
  } else if (request.method !== 'GET' && request.method !== 'HEAD') {
    return response(405, '{"ok":false}');
  }

  if (request.uri === '/gate.html') {
    var target = request.querystring && request.querystring.site;
    return redirect(target && target.value === 'tote' ? 'https://totebag.builtbyaether.com/' : '/');
  }
  if (Object.prototype.hasOwnProperty.call(demoCredentials, activeSite) && /^\/college-football\/?$/.test(request.uri)) request.uri = '/college-football/index.html';
  return request;
}

function handler(event) {
  // SCHOOL_ROUTES
  return serveSite(event.request, site);
}
