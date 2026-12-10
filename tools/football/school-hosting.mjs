import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { demoParameters } from './demo-credentials.mjs';

const credentialParameter = { Type: 'String', NoEcho: true, AllowedPattern: '[a-f0-9]{64}:[a-f0-9]{64}' };
const releaseParameter = { Type: 'String', AllowedPattern: '[a-f0-9]{24}' };

export function configureSchoolDomains(template, guard) {
  const resources = template.Resources;
  Object.assign(template.Parameters, {
    SchoolBucket: { Type: 'String' },
    ByuRelease: releaseParameter, UsuRelease: releaseParameter, SuuRelease: releaseParameter,
    DemoUnlockBridge: { Type: 'String', NoEcho: true, AllowedPattern: '[a-f0-9]{64}' },
    ...Object.fromEntries(Object.values(demoParameters).map(name => [name, credentialParameter])),
  });
  const routes = readFileSync(new URL('../../infra/football-school-routes.js', import.meta.url), 'utf8');
  const code = "import cf from 'cloudfront';\n" + guard.replace('// SCHOOL_ROUTES', () => routes);
  // Parameter substitution happens on AWS. It never inserts demo verifiers into the local template.
  resources.AccessFunction.Properties.FunctionCode = { 'Fn::Sub': code };
}

export function buildSchoolFrontDoor(template) {
  const version = createHash('sha256').update(template).digest('hex').slice(0, 12);
  return template.replaceAll('UnlockDeployment', 'UnlockDeployment' + version);
}
