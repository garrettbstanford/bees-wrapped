import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const TEMPLATES = { wrapped: 'hosting.json', tote: 'tote-hosting.json', byu: 'byu-hosting.json', suu: 'suu-hosting.json' };
export function buildHosting(site = 'wrapped') {
  const filename = TEMPLATES[site];
  if (!filename) throw new Error('Unknown site: ' + site);
  const template = JSON.parse(readFileSync(root + 'infra/' + filename, 'utf8'));
  template.Resources.AccessFunction.Properties.FunctionCode = readFileSync(root + 'infra/access.js', 'utf8')
    .replace('__SITE__', site);
  mkdirSync(root + '.deploy', { recursive: true, mode: 0o700 });
  const path = root + '.deploy/' + filename;
  writeFileSync(path, JSON.stringify(template), { mode: 0o600 });
  return path;
}
