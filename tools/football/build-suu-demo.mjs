import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { writeDemoGate } from './demo-gate.mjs';

const source = fileURLToPath(new URL('../../public/', import.meta.url));

export async function buildSuuDemo(output) {
  await mkdir(output, { recursive: true });
  const options = { recursive: true, filter: path => !basename(path).startsWith('.') && !/implementation/i.test(basename(path)) };
  await Promise.all([
    ...['college-football', 'season-wrapped', 'styles.css', 'slides.css', 'app.js', 'slides.js', 'sound.js', 'music.mp3']
      .map(path => cp(join(source, path), join(output, path), options)),
  ]);
  const config = await readFile(join(source, 'college-football/southern-utah.js'), 'utf8');
  const window = { location: { hash: '' } };
  runInNewContext(config, { window, URLSearchParams });
  await Promise.all([
    writeDemoGate(output, window.footballSeason),
    cp(join(output, 'college-football/index.html'), join(output, 'index.html')),
  ]);
}
