import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const TEMPLATES = { wrapped: 'hosting.json', tote: 'tote-hosting.json', byu: 'byu-hosting.json', 'byu-football': 'byu-hosting.json', suu: 'suu-hosting.json', 'season-wrapped': 'tote-hosting.json', 'utah-state': 'byu-hosting.json' };
export function buildHosting(site = 'wrapped', reviewKeyHash) {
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
  if (site === 'utah-state') {
    if (!/^[a-f0-9]{64}$/.test(reviewKeyHash)) throw new Error('Utah State hosting requires a review key hash.');
    template.Description = 'Aether Utah State Football Wrapped review';
    template.Parameters.DomainName.Default = 'usuwrapped.builtbyaether.com';
    template.Resources.Distribution.Properties.DistributionConfig.Comment = 'Utah State Football Wrapped';
    template.Resources.AccessFunction.Properties.FunctionConfig.Comment = 'Utah State Football Wrapped private review access';
    template.Resources.ResponseHeadersPolicy.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.ReferrerPolicy.ReferrerPolicy = 'no-referrer';
  }
  template.Resources.AccessFunction.Properties.FunctionCode = readFileSync(root + 'infra/access.js', 'utf8')
    .replace('__SITE__', site).replace('__UTAH_STATE_REVIEW_HASH__', reviewKeyHash ?? '');
  mkdirSync(root + '.deploy', { recursive: true, mode: 0o700 });
  const path = root + '.deploy/' + (['season-wrapped', 'byu-football', 'utah-state'].includes(site) ? site + '-hosting.json' : filename);
  writeFileSync(path, JSON.stringify(template), { mode: 0o600 });
  return path;
}
