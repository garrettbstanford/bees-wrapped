// CloudFront viewer-request function. It pins each public distribution to its own host,
// keeps the requests read-only, and keeps the staff implementation notes off the web.
var site = '__SITE__';
var hosts = { wrapped: 'bees.builtbyaether.com', tote: 'totebag.builtbyaether.com', byu: 'byuathletics.builtbyaether.com', 'byu-football': 'byuwrapped.builtbyaether.com', suu: 'suu.builtbyaether.com', 'season-wrapped': 'seasonwrapped.builtbyaether.com' };
var siteHost = hosts[site] || hosts.wrapped;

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

function handler(event) {
  var request = event.request;
  var host = request.headers.host;
  if (!host || host.value !== siteHost) return response(403, '{"ok":false}');
  if (request.method !== 'GET' && request.method !== 'HEAD') return response(405, '{"ok":false}');

  // The implementation notes are never uploaded; this also stops a copy left over from an earlier upload,
  // however the path is spelled (S3 decodes %-escapes, so check the decoded path).
  var path;
  try { path = decodeURIComponent(request.uri); } catch (e) { return response(400, '{"ok":false}'); }
  if (/implementation/i.test(path)) return response(404, '{"ok":false}');

  // The retired password screen: old bookmarks go straight to the site they were for.
  if (request.uri === '/gate.html') {
    var target = request.querystring && request.querystring.site;
    return redirect(target && target.value === 'tote' ? 'https://totebag.builtbyaether.com/' : '/');
  }
  if ((site === 'suu' || site === 'byu-football') && request.uri === '/college-football/') request.uri = '/college-football/index.html';
  return request;
}
