// CloudFront viewer-request function. It pins each distribution to its own host,
// keeps the requests read-only, and keeps the staff implementation notes off the web.
var site = '__SITE__';
var hosts = { wrapped: 'bees.builtbyaether.com', tote: 'totebag.builtbyaether.com', byu: 'byuathletics.builtbyaether.com', 'byu-football': 'byuwrapped.builtbyaether.com', suu: 'suu.builtbyaether.com', 'season-wrapped': 'seasonwrapped.builtbyaether.com', 'utah-state': 'usuwrapped.builtbyaether.com' };
var reviewCookie = '__Host-usu-preview';

function validReviewKey(key) {
  return key && /^[a-f0-9]{48}$/.test(key.value) &&
    require('crypto').createHash('sha256').update(key.value).digest('hex') === '__UTAH_STATE_REVIEW_HASH__';
}

function reviewAccess(request) {
  var key = request.querystring && request.querystring.preview;
  if (request.uri === '/' && request.method === 'GET' && validReviewKey(key)) {
    var granted = redirect('/');
    granted.headers['referrer-policy'] = { value: 'no-referrer' };
    granted.cookies = {};
    granted.cookies[reviewCookie] = { value: key.value, attributes: 'Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800' };
    return granted;
  }
  if (validReviewKey(request.cookies && request.cookies[reviewCookie])) return;
  var denied = response(403, 'Open this Utah State demo using your private review link.');
  denied.headers['content-type'] = { value: 'text/plain; charset=utf-8' };
  denied.headers['x-robots-tag'] = { value: 'noindex, nofollow' };
  return denied;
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
      'x-content-type-options': { value: 'nosniff' }
    },
    body: body
  };
}

function serveSite(request, activeSite, schoolHost) {
  var siteHost = hosts[activeSite];
  var host = request.headers.host;
  if (!host || (schoolHost || host.value) !== siteHost) return response(403, '{"ok":false}');
  if (request.method !== 'GET' && request.method !== 'HEAD') return response(405, '{"ok":false}');

  // The implementation notes are never uploaded; this also stops a copy left over from an earlier upload,
  // however the path is spelled (S3 decodes %-escapes, so check the decoded path).
  var path;
  try { path = decodeURIComponent(request.uri); } catch (e) { return response(400, '{"ok":false}'); }
  if (/implementation/i.test(path)) return response(404, '{"ok":false}');

  if (activeSite === 'utah-state') {
    var access = reviewAccess(request);
    if (access) return access;
  }

  // The retired password screen: old bookmarks go straight to the site they were for.
  if (request.uri === '/gate.html') {
    var target = request.querystring && request.querystring.site;
    return redirect(target && target.value === 'tote' ? 'https://totebag.builtbyaether.com/' : '/');
  }
  if ((activeSite === 'suu' || activeSite === 'byu-football' || activeSite === 'utah-state') && request.uri === '/college-football/') request.uri = '/college-football/index.html';
  return request;
}

function handler(event) {
  // SCHOOL_ROUTES
  return serveSite(event.request, site);
}
