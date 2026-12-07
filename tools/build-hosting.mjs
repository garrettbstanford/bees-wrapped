import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const TEMPLATES = { wrapped: 'hosting.json', tote: 'tote-hosting.json', byu: 'byu-hosting.json', 'byu-football': 'byu-hosting.json', suu: 'suu-hosting.json', 'season-wrapped': 'tote-hosting.json' };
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
  if (site === 'byu-football') {
    template.Description = 'Aether BYU Football Wrapped concept';
    template.Parameters.DomainName.Default = 'byuwrapped.builtbyaether.com';
    template.Resources.Distribution.Properties.DistributionConfig.Comment = 'BYU Football Wrapped';
    template.Resources.AccessFunction.Properties.FunctionConfig.Comment = 'BYU Football Wrapped host and path rules';
  }
  template.Resources.AccessFunction.Properties.FunctionCode = readFileSync(root + 'infra/access.js', 'utf8')
    .replace('__SITE__', site);
  mkdirSync(root + '.deploy', { recursive: true, mode: 0o700 });
  const path = root + '.deploy/' + (['season-wrapped', 'byu-football'].includes(site) ? site + '-hosting.json' : filename);
  writeFileSync(path, JSON.stringify(template), { mode: 0o600 });
  return path;
}
