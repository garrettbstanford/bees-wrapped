// Publish the SUU demo to the repository's GitHub Pages branch.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../public/', import.meta.url));
const checkout = mkdtempSync(join(tmpdir(), 'suu-pages-'));
const repository = 'https://github.com/garrettbstanford/bees-wrapped.git';
const branch = 'gh-pages';
const domain = 'suu.builtbyaether.com';
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });

try {
  git('clone', '--quiet', '--depth=1', '--single-branch', '--branch', branch, repository, '.');
  const football = join(checkout, 'college-football');
  rmSync(football, { recursive: true, force: true });
  cpSync(join(source, 'college-football'), football, {
    recursive: true,
    filter: path => !basename(path).startsWith('.') && !/implementation/i.test(basename(path)),
  });
  for (const file of ['styles.css', 'slides.css', 'app.js', 'slides.js', 'sound.js', 'music.mp3']) {
    copyFileSync(join(source, file), join(checkout, file));
  }
  copyFileSync(join(football, 'index.html'), join(checkout, 'index.html'));
  writeFileSync(join(checkout, 'CNAME'), domain + '\n');
  writeFileSync(join(checkout, '.nojekyll'), '');
  git('add', '-A');
  if (git('diff', '--cached', '--name-only').trim()) {
    git('commit', '-qm', 'Publish SUU Season Wrapped');
    git('push', 'origin', branch);
    console.log('Published the updated files to the GitHub Pages branch.');
  } else {
    console.log('The GitHub Pages branch already contains this build.');
  }
} finally {
  rmSync(checkout, { recursive: true, force: true });
}
