import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mimeExtensions = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
]);

function htmlText(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, match => {
    const code = match.slice(1, -1).toLowerCase();
    const number = code.startsWith('#x') ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    if (code.startsWith('#')) return number <= 0x10ffff ? String.fromCodePoint(number) : match;
    return { amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ' }[code] ?? match;
  });
}

function attributes(tag) {
  return Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
    ([,name,double,single]) => [name.toLowerCase(), htmlText(double ?? single)]));
}

function https(value, base) {
  const url = new URL(value, base);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use a public HTTPS source URL.');
  return url.href;
}

export function inspectPage(html, page, candidate) {
  const meta = new Map();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attribute = attributes(tag);
    const key = attribute.property || attribute.name;
    if (key && attribute.content && !meta.has(key)) meta.set(key, attribute.content);
  }
  const label = meta.get('og:title') || htmlText(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '');
  const image = candidate.image || meta.get('og:image:secure_url') || meta.get('og:image') || meta.get('twitter:image');
  if (!label || !image) throw new Error('Page has no usable title or image metadata. Supply a source image after inspecting the page.');
  const result = { id:candidate.id, kind:candidate.kind, title:candidate.title || label, page, image:https(image, page) };
  if (candidate.kind === 'merch') {
    const availability = meta.get('product:availability') || html.match(/"availability"\s*:\s*"([^"]+)"/i)?.[1];
    if (availability) result.availability = availability;
    if (/outofstock|out of stock|sold out|discontinued/i.test(availability || '')) throw new Error('This product is no longer available.');
  } else {
    const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!candidate.name || !normalize(label).includes(normalize(candidate.name))) {
      throw new Error('Official athlete page title does not match the selected athlete.');
    }
    const headshot = (html.match(/<img\b[^>]*>/gi) ?? []).map(attributes).find(item =>
      item.alt && normalize(item.alt) === normalize(candidate.name) &&
      !/^(data:|blob:)/i.test(item.url || item.src || 'data:') && item.caption &&
      /coat and tie|headshot|portrait/i.test(item.title || item.caption));
    const portrait = candidate.portrait || headshot?.url || headshot?.src;
    if (portrait) result.portrait = https(portrait, page);
    result.portraitOnly = !portrait || result.image === result.portrait;
    const credit = headshot?.caption.match(/Photo by ([^\r\n]+)/i)?.[1];
    if (credit) result.portraitCredit = credit;
  }
  return result;
}

async function fetchSource(url) {
  const response = await fetch(url, { signal:AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  https(response.url);
  return response;
}

async function checkImage(url, filename) {
  const response = await fetchSource(url);
  const extension = mimeExtensions.get(response.headers.get('content-type')?.split(';')[0]);
  if (!extension) {
    await response.body?.cancel();
    throw new Error('Selected URL did not return JPEG, PNG, or WebP.');
  }
  if (!filename) {
    await response.body?.cancel();
    return;
  }
  const data = await response.arrayBuffer();
  if (data.byteLength > 20 * 1024 * 1024) throw new Error('Source image exceeds 20 MB. Supply a web-sized export.');
  await writeFile(`${filename}.${extension}`, Buffer.from(data));
  return `${filename}.${extension}`;
}

async function collect(candidate, folder) {
  const page = await fetchSource(https(candidate.page));
  const record = inspectPage(await page.text(), page.url, candidate);
  if (record.kind === 'merch') {
    await checkImage(record.image);
  } else {
    record.imageFile = await checkImage(record.image, join(folder, record.id + '-feature'));
    if (record.portrait && !record.portraitOnly) {
      record.portraitFile = await checkImage(record.portrait, join(folder, record.id + '-portrait'));
    } else {
      record.portraitFile = record.imageFile;
    }
    record.usage = 'local review until approved';
  }
  return record;
}

async function main() {
  const [manifest, folder] = process.argv.slice(2);
  if (!manifest || !folder) throw new Error('Usage: node tools/football/source-media.mjs <sources.json> <research-directory>');
  const candidates = JSON.parse(await readFile(manifest, 'utf8'));
  if (!Array.isArray(candidates) || !candidates.length ||
      candidates.some(item => !item || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || !['athlete','merch'].includes(item.kind)) ||
      new Set(candidates.map(item => item.id)).size !== candidates.length) {
    throw new Error('Supply an array of candidates with unique lowercase IDs and kind athlete or merch.');
  }
  await mkdir(folder, { recursive:true });
  const records = [];
  const errors = [];
  for (let i = 0; i < candidates.length; i += 4) {
    const batch = candidates.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map(candidate => collect(candidate, folder)));
    for (const [j,result] of results.entries()) {
      if (result.status === 'fulfilled') records.push(result.value);
      else errors.push({ id:batch[j].id, page:batch[j].page, error:result.reason.message });
    }
  }
  await writeFile(join(folder, 'sources.json'), JSON.stringify({ records, errors }, null, 2) + '\n');
  console.log(`Verified ${records.length} of ${candidates.length} sources in ${folder}`);
  for (const error of errors) console.warn(`${error.id}: ${error.error}`);
  if (errors.length) process.exitCode = 1;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
