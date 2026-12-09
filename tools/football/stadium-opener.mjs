import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { webpEncoder } from './webp.mjs';

const [photo, output] = process.argv.slice(2);
if (!photo || !output) throw new Error('Usage: node tools/football/stadium-opener.mjs <approved stadium photo> <output folder>');

await mkdir(output, { recursive: true });
const staging = await mkdtemp(join(output, '.stadium-opener-'));
const video = 'stadium-opening.mp4';
const motion = 'stadium-opening-motion.webp';
const ffmpeg = args => execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-nostdin',...args], { stdio:'inherit' });
try {
  const framing = 'scale=2700:4800:force_original_aspect_ratio=increase:flags=lanczos,crop=2700:4800';
  const move = "zoompan=z='1+0.0018*on':x='iw/2-iw/zoom/2':y='(ih-ih/zoom)*(.76-.004*on)':d=84:s=1080x1920:fps=24";
  ffmpeg(['-i',photo,'-vf',`${framing},${move},setsar=1,format=yuv420p`,'-frames:v','84','-an',
    '-c:v','libx264','-crf','18','-preset','slow','-movflags','+faststart',join(staging,video)]);
  webpEncoder(ffmpeg).motion(join(staging, video), join(staging, motion), 75, 'scale=320:568:flags=lanczos');
  for (const file of [video,motion]) await rename(join(staging,file),join(output,file));
} finally {
  await rm(staging,{ recursive:true, force:true });
}
