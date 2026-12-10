// The football build's media checks (tools/football/build.mjs): a picture's size read from its header, and the
// warning for a picture large enough to crowd a phone's memory once shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { imageSize, validateMedia } from './build.mjs';

const art = name => new URL(`../../public/college-football/art/${name}`, import.meta.url);

test('a picture\'s size comes from its header in each format the recap uses', async () => {
  const cases = [
    ['eccles-opener.webp', 2206, 2200],             // lossy WebP
    ['jersey-blank.webp', 900, 900],                // extended WebP (alpha)
    ['fan-wheel-pointer.webp', 224, 380],
    ['coach-sample-avatar.webp', 480, 480],         // lossless WebP
    ['fan-foam-finger-outline.webp', 256, 384],
    ['uc-davis-logo.png', 500, 500],
    ['suu-thunderbird.png', 256, 157],
    ['suu-acronym.jpg', 711, 400],                  // JPEG with its size after EXIF metadata
  ];
  for (const [name, width, height] of cases) {
    assert.deepEqual(imageSize(await readFile(art(name))), { width, height }, name);
  }
  assert.equal(imageSize(Buffer.from('not a picture')), null);
});

test('a picture over 6 megapixels is flagged for its memory, not its file size', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'football-media-'));
  try {
    // A PNG header alone: 4032 × 3024, a phone camera's 12 megapixels
    const header = Buffer.alloc(33);
    Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(header);
    header.writeUInt32BE(4032, 16);
    header.writeUInt32BE(3024, 20);
    const camera = join(folder, 'camera-original.png');
    await writeFile(camera, header);
    const warnings = [];
    await validateMedia(camera, warnings);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /4032 × 3024 px, about 47 MB/);

    const opening = [];
    await validateMedia(new URL(art('eccles-opener.webp')).pathname, opening);
    assert.deepEqual(opening, [], 'an opening photo the checklist asks for stays under the limit');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
