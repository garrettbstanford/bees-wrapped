// Publish the shared football site and its school pages, or the standalone product page.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPreview } from './football/build.mjs';

const source = fileURLToPath(new URL('../public/', import.meta.url));
const staging = mkdtempSync(join(tmpdir(), 'football-pages-'));
const checkout = join(staging, 'pages');
const repository = 'https://github.com/garrettbstanford/bees-wrapped.git';
const branch = 'gh-pages';
const domain = 'suu.builtbyaether.com';
const landing = process.argv.includes('--landing');
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' });

function versionRecapAssets() {
  const assets = [
    'app.js', 'slides.js', 'college-football/football.css', 'college-football/opening-title.js', 'college-football/donor-club.js',
    'college-football/scoreboard.js', 'college-football/scoreboard-fireworks.js', 'college-football/stadium-fireworks.js',
    'college-football/gameday-heroes.css', 'college-football/gameday-heroes.js',
    'college-football/gameday-loadout.css', 'college-football/gameday-loadout.js',
    'college-football/southern-utah.js', 'college-football/suu-demo-heroes.js',
  ];
  const versions = assets.map(path => [path, createHash('sha256').update(readFileSync(join(checkout, path))).digest('hex').slice(0, 12)]);
  for (const path of ['college-football/index.html', 'byu-preview/index.html', 'byu-preview/college-football/index.html']) {
    const page = join(checkout, path);
    let html = readFileSync(page, 'utf8');
    for (const [asset, version] of versions) html = html.replaceAll(`"/${asset}"`, `"/${asset}?v=${version}"`);
    writeFileSync(page, html);
  }
}

try {
  execFileSync('git', ['clone', '--quiet', '--depth=1', '--single-branch', '--branch', branch, repository, checkout]);
  if (landing) {
    // Replace the folder so files deleted locally are removed from the live preview too.
    rmSync(join(checkout, 'season-wrapped'), { recursive: true, force: true });
    cpSync(join(source, 'season-wrapped'), join(checkout, 'season-wrapped'), {
      recursive:true, filter:path => !basename(path).startsWith('.'),
    });
    git('add', '-A', 'season-wrapped');
  } else {
    const packet = fileURLToPath(new URL('../examples/byu-football/packet.json', import.meta.url));
    const byu = await buildPreview(packet, {
      targetRoot: join(staging, 'campaigns'), mountPath: '/byu-preview', demoName: 'John Doe',
    });
    const byuPath = join(checkout, 'byu-preview');
    rmSync(byuPath, { recursive: true, force: true });
    rmSync(join(byu.destination, '.football-preview'));
    renameSync(byu.destination, byuPath);
    const football = join(checkout, 'college-football');
    rmSync(football, { recursive: true, force: true });
    cpSync(join(source, 'college-football'), football, {
      recursive: true,
      filter: path => !basename(path).startsWith('.') && !/implementation/i.test(basename(path)),
    });
    for (const file of ['styles.css', 'slides.css', 'app.js', 'slides.js', 'sound.js', 'music.mp3']) {
      copyFileSync(join(source, file), join(checkout, file));
    }
    versionRecapAssets();
    copyFileSync(join(football, 'index.html'), join(checkout, 'index.html'));
    writeFileSync(join(checkout, 'CNAME'), domain + '\n');
    writeFileSync(join(checkout, '.nojekyll'), '');
    git('add', '-A');
  }
  if (git('diff', '--cached', '--name-only').trim()) {
    git('commit', '-qm', landing ? 'Publish the Season Wrapped product site' : 'Publish SUU and BYU from the shared football runtime');
    git('push', 'origin', branch);
    console.log('Published the updated files to the GitHub Pages branch.');
  } else {
    console.log('The GitHub Pages branch already contains this build.');
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
