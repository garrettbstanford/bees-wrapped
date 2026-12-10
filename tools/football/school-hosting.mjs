import { readFileSync } from 'node:fs';

export function configureSchoolDomains(template, guard) {
  const resources = template.Resources;
  Object.assign(template.Parameters, {
    SchoolBucket: { Type: 'String' },
    ByuRelease: { Type: 'String', AllowedPattern: '[a-f0-9]{24}' },
    UsuRelease: { Type: 'String', AllowedPattern: '[a-f0-9]{24}' },
    UsuReviewHash: { Type: 'String', AllowedPattern: '[a-f0-9]{64}' },
  });
  const routes = readFileSync(new URL('../../infra/football-school-routes.js', import.meta.url), 'utf8');
  const code = "import cf from 'cloudfront';\n" + guard.replace('// SCHOOL_ROUTES', () => routes);
  resources.AccessFunction.Properties.FunctionCode = { 'Fn::Sub': code };
}
