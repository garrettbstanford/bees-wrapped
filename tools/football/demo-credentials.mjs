import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = fileURLToPath(new URL('../../.deploy/demo-codes/', import.meta.url));
export const demoParameters = { byu: 'ByuDemoCredential', usu: 'UsuDemoCredential', suu: 'SuuDemoCredential' };
const credentialPath = name => resolve(folder, name + '.json');

export function demoCredential(code, secret) {
  if (!/^[0-9]{4}$/.test(code) || !/^[a-f0-9]{64}$/.test(secret)) throw new Error('Invalid demo code file.');
  return secret + ':' + createHmac('sha256', secret).update('code:' + code).digest('hex');
}

function readCredential(name) {
  if (!Object.hasOwn(demoParameters, name)) throw new Error('Unknown football demo.');
  const { code, secret } = JSON.parse(readFileSync(credentialPath(name), 'utf8'));
  return { code, credential: demoCredential(code, secret) };
}

export function localDemoCredential(name) {
  return existsSync(credentialPath(name)) ? readCredential(name) : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, action, extra] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(demoParameters, name) || extra || (action && action !== '--show' && action !== '--rotate')) {
      throw new Error('Usage: npm run demo:code -- byu|usu|suu [--show|--rotate]');
    }
    if (action === '--show') {
      console.log(readCredential(name).code);
    } else {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      if (action === '--rotate' || !existsSync(credentialPath(name))) {
        const secret = randomBytes(32).toString('hex');
        const code = String(randomInt(10000)).padStart(4, '0');
        const scratch = credentialPath(name) + '.' + process.pid;
        writeFileSync(scratch, JSON.stringify({ code, secret }) + '\n', { flag: 'wx', mode: 0o600 });
        renameSync(scratch, credentialPath(name));
      }
      console.log('Saved the ' + name.toUpperCase() + ' demo code locally. Use --show to copy it for an invitation.');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
