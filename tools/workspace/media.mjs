import { createWriteStream } from 'node:fs';
import { access, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { validateMedia } from '../football/build.mjs';
import { assetPattern, fail, uid } from './store.mjs';

const aws = promisify(execFile);
const limit = 100 * 1024 * 1024;

export function mediaStore(root, bucket = process.env.WRAPPED_MEDIA_BUCKET) {
  const folder = join(root, 'objects');
  const key = filename => 'team-media/' + filename;
  const pathFor = filename => {
    if (!assetPattern.test(filename)) throw fail(404, 'Media not found.');
    return join(folder, filename);
  };
  const prepare = () => mkdir(folder, { recursive: true, mode: 0o700 });

  async function put(req, name) {
    const filename = uid() + extname(name).toLowerCase();
    if (!assetPattern.test(filename)) throw fail(400, 'Use PNG, JPEG, WebP, ICO, MP4, WebM, MOV, MP3, or VTT.');
    if (Number(req.headers['content-length']) > limit) throw fail(413, 'Each file must be 100 MB or smaller.');
    await prepare();
    const destination = pathFor(filename);
    // Preserve the suffix so the shared format checker can inspect the upload.
    const temporary = join(folder, '.' + filename);
    let bytes = 0;
    const bound = new Transform({
      transform(chunk, encoding, callback) {
        bytes += chunk.length;
        callback(bytes > limit ? fail(413, 'Each file must be 100 MB or smaller.') : null, chunk);
      },
    });
    try {
      await pipeline(req, bound, createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
      try { await validateMedia(temporary); } catch { throw fail(400, 'This file does not match its declared format.'); }
      if (bucket) await aws('aws', ['s3api','put-object','--bucket',bucket,'--key',key(filename),'--body',temporary,'--no-cli-pager']);
      await rename(temporary, destination);
      return filename;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async function get(filename) {
    const destination = pathFor(filename);
    if (!bucket) return destination;
    try { await access(destination); return destination; } catch {}
    await prepare();
    const temporary = join(folder, '.' + uid());
    try {
      await aws('aws', ['s3api','get-object','--bucket',bucket,'--key',key(filename),'--no-cli-pager',temporary]);
      await rename(temporary, destination);
      return destination;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  return { put, get, async copy(filename, destination) { await copyFile(await get(filename), destination); } };
}
