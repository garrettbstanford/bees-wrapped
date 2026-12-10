import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configureSchoolDomains } from './football/school-hosting.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const TEMPLATES = { wrapped: 'hosting.json', tote: 'tote-hosting.json', byu: 'byu-hosting.json', 'season-wrapped': 'tote-hosting.json' };
export function accessCode(site, demo = {}) {
  return readFileSync(root + 'infra/access.js', 'utf8')
    .replace('__SITE__', site).replace('__BYU_DEMO__', demo.byu || '')
    .replace('__USU_DEMO__', demo.usu || '').replace('__SUU_DEMO__', demo.suu || '');
}

export function buildHosting(site = 'wrapped') {
  const filename = TEMPLATES[site];
  if (!filename) throw new Error('Unknown site: ' + site);
  const template = JSON.parse(readFileSync(root + 'infra/' + filename, 'utf8'));
  if (site === 'season-wrapped') {
    template.Description = 'Season Wrapped public product site';
    template.Parameters.DomainName.Default = 'seasonwrapped.builtbyaether.com';
    template.Resources.Distribution.Properties.DistributionConfig.Comment = 'Season Wrapped';
    template.Resources.AccessFunction.Properties.FunctionConfig.Comment = 'Season Wrapped host and path rules';
  }
  template.Resources.AccessFunction.Properties.FunctionCode = accessCode(site);
  if (site === 'byu') configureSchoolDomains(template, accessCode('byu', {
    byu: '${ByuDemoCredential}', usu: '${UsuDemoCredential}', suu: '${SuuDemoCredential}',
  }));
  mkdirSync(root + '.deploy', { recursive: true, mode: 0o700 });
  const path = root + '.deploy/' + (site === 'season-wrapped' ? site + '-hosting.json' : filename);
  writeFileSync(path, JSON.stringify(template), { mode: 0o600 });
  return path;
}
