import { execFileSync } from 'node:child_process';
import { access, readFile, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const canRead = path => access(path).then(() => true, () => false);

async function assemble(shots, clips, output) {
  const filters = shots.map(({ seconds, start = 0 }, i) =>
    `[${i}:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=30,` +
    `trim=start=${start}:duration=${seconds},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`);
  const inputs = shots.map((_, i) => `[v${i}]`).join('');
  const staging = output.replace(/\.mp4$/, `.${process.pid}.mp4`);
  try {
    execFileSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
      ...clips.flatMap(path => ['-i', path]),
      '-filter_complex_threads', '1',
      '-filter_complex', [...filters, `${inputs}concat=n=${shots.length}:v=1:a=0[out]`].join(';'),
      '-map', '[out]', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', staging,
    ], { stdio: 'inherit' });
    await rename(staging, output);
  } finally {
    await rm(staging, { force: true });
  }
}

async function main() {
  const [command, manifest = 'tools/football-intros/southern-utah-2026.json'] = process.argv.slice(2);
  if (!['plan', 'assemble'].includes(command)) {
    throw new Error('Usage: node tools/football-intro.mjs <plan | assemble> [manifest]');
  }
  const { id, team, shots } = JSON.parse(await readFile(resolve(manifest), 'utf8'));
  if (!slug.test(id ?? '') || !Array.isArray(shots) || shots.length === 0 ||
      shots.some(shot => !slug.test(shot.id ?? '') || !Number.isFinite(shot.seconds) || shot.seconds <= 0 ||
        !Number.isFinite(shot.start ?? 0) || (shot.start ?? 0) < 0) ||
      new Set(shots.map(shot => shot.id)).size !== shots.length) {
    throw new Error('Use a valid season ID and unique shot IDs, with a positive duration and optional start time for each shot.');
  }

  const media = join(root, '.intro-media', id);
  const clips = shots.map(shot => join(media, 'approved', shot.id + '.mp4'));
  const approvals = await Promise.all(clips.map(canRead));
  const missing = shots.filter((_, i) => !approvals[i]).map(shot => shot.id);
  if (command === 'plan') {
    console.log(`${team} · ${shots.reduce((total, shot) => total + shot.seconds, 0)}s · 9:16`);
    for (const [i, shot] of shots.entries()) {
      const source = approvals[i] ? 'ready' : 'missing';
      console.log(`${shot.id} · ${shot.seconds}s · ${source}\n  ${shot.direction}`);
    }
    console.log(`Media folder: ${media}`);
    return;
  }
  if (missing.length) throw new Error(`Missing clips: ${missing.join(', ')}.`);
  const output = join(media, 'intro.mp4');
  await assemble(shots, clips, output);
  console.log(`Assembled silent rough cut ${output}`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
