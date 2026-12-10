// Used only on the distribution that serves the two football domains and the donor site.
var actualHost = event.request.headers.host && event.request.headers.host.value;
var schoolHeader = event.request.headers['x-football-school'];
var schoolHost = actualHost === hosts.byu && schoolHeader ? schoolHeader.value : '';
var school = schoolHost === hosts['byu-football'] ? 'byu-football' : schoolHost === hosts['utah-state'] ? 'utah-state' : '';
if (school) {
  var result = serveSite(event.request, school, schoolHost);
  if (result.statusCode) return result;
  var file = decodeURIComponent(result.uri);
  if (/%|\\|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(file)) return response(404, '');
  var release = school === 'byu-football' ? '${ByuRelease}' : '${UsuRelease}';
  var relative = result.uri;
  if (relative.endsWith('/')) relative += 'index.html';
  result.uri = '/' + schoolHost + '/' + release + relative;
  cf.updateRequestOrigin({ domainName: '${SchoolBucket}.s3.${AWS::Region}.${AWS::URLSuffix}' });
  return result;
}

// The donor domain shares the edge cache. Reserve the two internal cache-key namespaces there as well.
if (actualHost === hosts.byu) {
  var path;
  try { path = decodeURIComponent(event.request.uri); } catch (e) { return response(400, ''); }
  if (/(?:^|\/)(?:byuwrapped|usuwrapped)\.builtbyaether\.com(?:\/|$)/i.test(path)) return response(404, '');
}
