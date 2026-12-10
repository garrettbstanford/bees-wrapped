import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function retireFootballPages() {
  const staging = mkdtempSync(join(tmpdir(), 'retire-football-pages-'));
  const git = (...args) => execFileSync('git', ['-C', staging, ...args], { encoding: 'utf8' });
  try {
    git('clone', '--quiet', '--depth=1', '--single-branch', '--branch', 'gh-pages',
      'https://github.com/garrettbstanford/bees-wrapped.git', '.');
    const cname = join(staging, 'CNAME');
    if (!existsSync(cname)) return;
    if (readFileSync(cname, 'utf8').trim() !== 'suu.builtbyaether.com') throw new Error('GitHub Pages no longer points to SUU.');
    git('rm', '-rq', '--', 'CNAME', 'app.js', 'byu-preview', 'college-football', 'music.mp3',
      'season-wrapped', 'slides.css', 'slides.js', 'sound.js', 'styles.css');
    writeFileSync(join(staging, 'index.html'), '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Season Wrapped</title><p>The team demos have moved. <a href="https://suu.builtbyaether.com/">Southern Utah</a> · <a href="https://byuwrapped.builtbyaether.com/">BYU</a> · <a href="https://usuwrapped.builtbyaether.com/">Utah State</a></p>\n');
    git('add', 'index.html');
    git('commit', '-qm', 'Retire the public Pages copies of school demos');
    git('push', 'origin', 'gh-pages');
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
