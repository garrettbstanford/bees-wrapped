import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./demo-gate/', import.meta.url));
const fonts = fileURLToPath(new URL('../../public/college-football/art/', import.meta.url));
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const color = (value, fallback) => /^#[a-f\d]{6}$/i.test(value) ? value : fallback;

export async function writeDemoGate(output, season) {
  const target = join(output, '_demo');
  await mkdir(target, { recursive: true });
  const { artwork = {}, colors = {} } = season;
  let mark = '';
  let icon = '';
  for (const asset of [artwork.loadingMark, artwork.openingEmblem, artwork.emblem]) {
    if (!asset) continue;
    const football = resolve(output, 'college-football');
    const from = asset.startsWith('/') ? resolve(output, '.' + asset) : resolve(football, asset);
    const ext = extname(from).toLowerCase();
    if (!from.startsWith(football + sep) || !['.png', '.webp', '.jpg', '.jpeg', '.svg'].includes(ext)) continue;
    const url = '/_demo/mark' + ext;
    try { await copyFile(from, target + '/mark' + ext); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    mark = '<img class="team-mark" src="' + url + '" width="52" height="52" alt="">';
    icon = '<link rel="icon" href="' + url + '">';
    break;
  }
  const tokens = {
    TEAM: escapeHtml(season.team), MARK: mark, ICON: icon,
    BACKGROUND: color(colors.background, '#101217'), DEEP: color(colors.deep, '#242932'),
    ACCENT: color(colors.accent, '#d7e5f6'), INK: color(colors.paper, '#f5f8fc'),
  };
  const html = (await readFile(join(dir, 'index.html'), 'utf8')).replace(/{{([A-Z]+)}}/g, (_, key) => tokens[key]);
  await Promise.all([
    writeFile(join(target, 'index.html'), html),
    ...['gate.css', 'gate.js'].map(name => copyFile(join(dir, name), join(target, name))),
    ...['Barlow-Regular.woff2', 'Barlow-Bold.woff2', 'Barlow-OFL.txt'].map(name => copyFile(join(fonts, name), join(target, name))),
    copyFile(join(fonts, 'barlow-black-italic.ttf'), join(target, 'display.ttf')),
  ]);
}
