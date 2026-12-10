// Used only on the distribution that serves the football domains and the donor site.
var actualHost = event.request.headers.host && event.request.headers.host.value;
if (actualHost === hosts.byu && event.request.uri === '/_demo/unlock') {
  var bridge = readValue(event.request.headers, 'x-football-unlock-bridge');
  var expectedBridge = '${DemoUnlockBridge}';
  if (!/^[a-f0-9]{64}$/.test(bridge) || !/^[a-f0-9]{64}$/.test(expectedBridge) || !equalDigest(bridge, expectedBridge)) {
    return response(403, '{"ok":false}');
  }
  var unlockOrigin = readValue(event.request.headers, 'origin');
  var audience = unlockOrigin === 'https://' + hosts['byu-football'] ? 'byu-football' :
    unlockOrigin === 'https://' + hosts['utah-state'] ? 'utah-state' :
    unlockOrigin === 'https://' + hosts.suu ? 'suu' : '';
  if (!audience) return response(403, '{"ok":false}');
  return unlockDemo(event.request, audience);
}
var schoolHeader = event.request.headers['x-football-school'];
var schoolHost = actualHost === hosts.byu && schoolHeader ? schoolHeader.value : '';
var school = schoolHost === hosts['byu-football'] ? 'byu-football' : schoolHost === hosts['utah-state'] ? 'utah-state' : schoolHost === hosts.suu ? 'suu' : '';
if (school) {
  var result = serveSite(event.request, school, schoolHost);
  if (result.statusCode) return result;
  var release = school === 'byu-football' ? '${ByuRelease}' : school === 'utah-state' ? '${UsuRelease}' : '${SuuRelease}';
  if (!/^[a-f0-9]{24}$/.test(release)) return response(404, '');
  var relative = result.uri;
  if (relative.endsWith('/')) relative += 'index.html';
  result.uri = '/' + schoolHost + '/' + release + relative;
  cf.updateRequestOrigin({ domainName: '${SchoolBucket}.s3.${AWS::Region}.${AWS::URLSuffix}' });
  return result;
}

// The donor domain shares the edge cache. Reserve the internal school namespaces there.
if (actualHost === hosts.byu) {
  var path;
  try { path = decodeURIComponent(event.request.uri); } catch (e) { return response(400, ''); }
  if (/%|\\|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path) ||
    /(?:^|\/)(?:byuwrapped|usuwrapped|suu)\.builtbyaether\.com(?:\/|$)/i.test(path)) return response(404, '');
}
