import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function webpEncoder(ffmpeg) {
  const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  return {
    still(input, output, quality, filter) {
      const args = ['-i', input, ...(filter ? ['-vf', filter] : []), '-frames:v', '1'];
      if (encoders.includes(' libwebp ')) {
        ffmpeg([...args, '-c:v', 'libwebp', '-quality', String(quality), output]);
        return;
      }
      const frame = `${output}.png`;
      ffmpeg([...args, frame]);
      execFileSync('cwebp', ['-quiet', '-q', String(quality), frame, '-o', output], { stdio: 'inherit' });
      rmSync(frame);
    },
    motion(input, output, quality, filter) {
      if (encoders.includes(' libwebp_anim ')) {
        ffmpeg(['-i', input, '-vf', filter, '-c:v', 'libwebp_anim', '-quality', String(quality), '-loop', '1', output]);
        return;
      }
      const staging = mkdtempSync(join(dirname(output), '.webp-'));
      try {
        ffmpeg(['-i', input, '-vf', `fps=12,${filter}`, join(staging, 'frame-%04d.png')]);
        const frames = readdirSync(staging).sort().map(file => join(staging, file));
        execFileSync('img2webp', ['-loop', '1', '-lossy', '-q', String(quality), '-d', '83',
          ...frames, '-o', output], { stdio: 'inherit' });
      } finally {
        rmSync(staging, { recursive: true, force: true });
      }
    },
  };
}
