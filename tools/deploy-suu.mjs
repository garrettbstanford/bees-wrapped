// Publish the shared football site and its school pages, or the standalone product page.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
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
  function versioned(url) {
    const hash = createHash('sha256').update(readFileSync(join(checkout, url.slice(1)))).digest('hex');
    return `${url}?v=${hash.slice(0, 12)}`;
  }
  // The picker imports its scenes on demand. Map their nested imports too so
  // every scene gets the same instance of the swipe and artwork scheduler.
  const loadoutModules = [
    'animated-marker.js', 'clubhouse-light.js', 'clubhouse-projection.js', 'clubhouse-tv.js', 'donor-room.js', 'fan-cave.js', 'fan-cave-lighting.js', 'gameday-result.js',
    'loadout-art.js', 'loadout-stadium.js', 'loadout-tailgate.js', 'tailgate-lights.js',
  ];
  const imports = Object.fromEntries(loadoutModules.map(name => {
    const url = '/college-football/' + name;
    return [url, versioned(url)];
  }));
  const recapPages = ['college-football/index.html', 'byu-preview/index.html', 'byu-preview/college-football/index.html'];
  const finalePages = ['college-football/finale/Back_In_2027.html', 'byu-preview/college-football/finale/index.html']
    .filter(path => existsSync(join(checkout, path)));
  for (const path of [...recapPages, ...finalePages, 'college-football/for-schools.html', 'college-football/pricing.html']) {
    const page = join(checkout, path);
    let html = readFileSync(page, 'utf8');
    html = html.replace(/\b(src|href)="(\/(?!\/)[^"?#]+\.(?:css|js))"/g, (_, attribute, url) =>
      `${attribute}="${versioned(url)}"`);
    if (recapPages.includes(path)) {
      html = html.replace('<head>', `<head>\n<script type="importmap">${JSON.stringify({ imports })}</script>`);
    }
    writeFileSync(page, html);
  }
}

try {
  execFileSync('git', ['clone', '--quiet', '--depth=1', '--single-branch', '--branch', branch,
    ...(landing ? ['--filter=blob:none', '--no-checkout'] : []), repository, checkout]);
  if (landing) {
    git('sparse-checkout', 'set', '--no-cone', '/season-wrapped/');
    git('checkout', '--quiet', branch);
    const { buildSeasonWrapped } = await import('./build-season-wrapped.mjs');
    const product = await buildSeasonWrapped(join(staging, 'product'));
    // Replace the folder so files deleted locally are removed from the live preview too.
    rmSync(join(checkout, 'season-wrapped'), { recursive: true, force: true });
    cpSync(product, join(checkout, 'season-wrapped'), {
      recursive: true, filter: path => !basename(path).startsWith('.'),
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
