import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMNS, FORM, SETTINGS, donorTables, optionalStatTables } from '../football/packet.mjs';
import { gamedayHeroes } from '../football/gameday-heroes.mjs';
import { dataRoot, openStore, fail, campaignPattern, OPERATIONS, withAthleteStories, isClubMember } from './store.mjs';
import { mediaStore } from './media.mjs';
import { renderCampaign } from './campaign.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const publicRoot = resolve(here, '../../public');
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.woff2':'font/woff2', '.ttf':'font/ttf', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.webp':'image/webp', '.ico':'image/x-icon', '.svg':'image/svg+xml', '.mp4':'video/mp4', '.webm':'video/webm', '.mov':'video/quicktime',
  '.mp3':'audio/mpeg', '.vtt':'text/vtt; charset=utf-8',
};
const allowedUi = new Set(['intake.js','workspace.css','access.js']);
const maxJson = 768 * 1024;
const cookieName = (role, id) => `wrapped_${role}_${id}`;
const findCookie = (req, role, id) => (req.headers.cookie ?? '').split(/;\s*/).find(cookie => cookie.startsWith(cookieName(role,id) + '='))?.split('=')[1];
const isMissing = error => ['ENOENT','ENOTDIR'].includes(error.code);

function send(res, status, data, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(data);
}
const json = (res, status, data) => send(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415, 'Send JSON.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maxJson) throw fail(413, 'This request is too large.');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); } catch { throw fail(400, 'Invalid JSON.'); }
}

function rewriteRecap(data, prefix) {
  return data.replaceAll('/college-football/', prefix + '/college-football/')
    .replace(/(["'])\/(app\.js|slides\.js|styles\.css|slides\.css|sound\.js|music\.mp3)(?=["'])/g, `$1${prefix}/$2`);
}

async function staticFile(req, res, path, transform) {
  const type = mime[extname(path).toLowerCase()];
  if (!type) throw fail(404, 'Not found.');
  const info = await stat(path).catch(error => { if (isMissing(error)) throw fail(404, 'Not found.'); throw error; });
  if (!info.isFile()) throw fail(404, 'Not found.');
  if (transform) {
    const value = transform(await readFile(path, 'utf8'));
    res.setHeader('Content-Length', Buffer.byteLength(value));
    return send(res, 200, req.method === 'HEAD' ? undefined : value, type);
  }
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  const size = info.size;
  const start = range ? (range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))) : 0;
  const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  res.setHeader('Accept-Ranges', 'bytes');
  if (range && (start >= size || start > end)) {
    res.setHeader('Content-Range', `bytes */${size}`);
    return send(res, 416, 'Invalid range.');
  }
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200, { 'Content-Type': type, 'Content-Length': Math.max(0, end - start + 1) });
  if (req.method === 'HEAD' || !size) return res.end();
  createReadStream(path, { start, end }).on('error', () => res.destroy()).pipe(res);
}

function responseModel(store, row) {
  const packet = JSON.parse(row.packet);
  packet.tables.Athletes = withAthleteStories(packet.tables.Athletes);
  for (const tab of optionalStatTables) delete packet.tables[tab];
  for (const tab of ['HeroMedia', 'FanQuestion', ...donorTables]) packet.tables[tab] ??= [COLUMNS[tab]];
  return {
    id: row.id, revision: row.revision, updated: row.updated, status: row.status,
    packet, assets: store.files(row.id), preview: Boolean(row.preview),
  };
}

export function makeServer({ root = dataRoot, origin = process.env.WRAPPED_ORIGIN, bucket, store = openStore(root) } = {}) {
  const media = mediaStore(root, bucket);
  const secure = origin?.startsWith('https://');
  if (origin && new URL(origin).origin !== origin) throw new Error('WRAPPED_ORIGIN must be an origin such as https://intake.example.com');
  const working = new Set();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const method = req.method;
    const read = method === 'GET' || method === 'HEAD';
    try {
      const pageOrigin = origin || `http://${req.headers.host}`;
      if (!read && req.headers.origin !== pageOrigin) throw fail(403, 'Open the workspace directly before making changes.');
      const url = new URL(req.url, pageOrigin);
      const parts = url.pathname.split('/').slice(1);
      const [route, id, ...rest] = parts;
      if (read && route === 'workspace' && !rest.length && allowedUi.has(id)) {
        return await staticFile(req,res,join(here,'ui',id));
      }
      if (read && route === 'workspace' && !rest.length && id === 'schema.js') {
        return send(res, 200, `export const { FORM,COLUMNS,SETTINGS,OPERATIONS } = ${JSON.stringify({ FORM,COLUMNS,SETTINGS,OPERATIONS })};`, mime['.js']);
      }
      if (read && route === 'workspace' && !rest.length && id === 'stadium.webp') {
        return await staticFile(req,res,join(publicRoot,'college-football/art/kickoff-night-stadium.webp'));
      }
      if (read && route === 'workspace' && !rest.length && id === 'icon.webp') {
        return await staticFile(req,res,join(publicRoot,'college-football/art/fan-icons/bolt.webp'));
      }
      if (read && route === 'workspace' && !rest.length && id === 'Barlow-Regular.woff2') {
        return await staticFile(req,res,join(publicRoot,'college-football/art/Barlow-Regular.woff2'));
      }
      if (read && route === 'workspace' && !rest.length && id === 'Barlow-ExtraBold.woff2') {
        return await staticFile(req,res,join(publicRoot,'college-football/art/Barlow-ExtraBold.woff2'));
      }
      if (!campaignPattern.test(id ?? '') || !['intake','preview','recap'].includes(route)) throw fail(404, 'This link is unavailable.');
      const role = route === 'recap' ? 'fan' : 'team';
      const authorise = role === 'fan' ? store.recipient : store.editor;
      const prefix = `/${route}/${id}`;
      const action = rest.join('/');
      if (read && action === 'invite' && route !== 'preview') {
        res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        return await staticFile(req,res,join(here,'ui/access.html'));
      }
      if (route !== 'preview' && action === 'access' && method === 'POST') {
        const { token } = await body(req);
        if (typeof token !== 'string' || !authorise(id, token)) throw fail(401, 'This invite has expired or is invalid.');
        const name = cookieName(role,id);
        res.setHeader('Set-Cookie', `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secure ? '; Secure' : ''}`);
        return json(res, 200, { ok:true });
      }
      const permission = authorise(id, findCookie(req,role,id));
      if (!permission) {
        if (read && !action && route !== 'preview') {
          res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          return await staticFile(req,res,join(here,'ui/access.html'));
        }
        throw fail(401, 'A valid invite is required.');
      }
      if (route === 'intake') {
        if (read && !action) {
          res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          return await staticFile(req,res,join(here,'ui/intake.html'));
        }
        if (read && action === 'state') return json(res,200,responseModel(store,permission));
        if (read && rest[0] === 'media' && rest.length === 2 && store.owns(id,rest[1])) {
          return await staticFile(req,res,await media.get(rest[1]));
        }
        if (method === 'POST' && action === 'media') {
          if (permission.status !== 'draft') throw fail(409, 'This campaign is in review.');
          if (store.files(id).length >= 400) throw fail(400, 'This campaign has reached its upload limit.');
          const label = (url.searchParams.get('name') || '').split(/[\\/]/).at(-1).slice(0,160);
          const filename = await media.put(req,label);
          store.addFile(id,filename,label);
          return json(res,201,{ filename,label });
        }
        if (method === 'PUT' && ['state','submit'].includes(action)) {
          const { revision, packet } = await body(req);
          if (!Number.isInteger(revision)) throw fail(400, 'A draft revision is required.');
          const row = store.save(permission,revision,packet,action === 'submit');
          return json(res,200,responseModel(store,row));
        }
        if (method === 'POST' && action === 'preview') {
          if (working.has(id)) throw fail(409, 'A preview is already building.');
          working.add(id);
          try {
            const warnings = await renderCampaign(store,media,root,permission,'preview');
            return json(res,200,{ link: `/preview/${id}/`,warnings });
          } finally { working.delete(id); }
        }
        throw fail(404, 'Not found.');
      }

      if (!read) throw fail(405, 'This route is read-only.');
      const row = role === 'fan' ? store.get(id) : permission;
      const folder = route === 'recap' ? row?.release : row.preview;
      if (!folder) throw fail(404, 'This recap has not been built yet.');
      const build = join(root,'builds',folder);
      let relative = action || 'index.html';
      if (relative.endsWith('/')) relative += 'index.html';
      if (!relative.split('/').every(part => /^[a-z0-9][a-z0-9_.-]*$/i.test(part))) throw fail(404, 'Not found.');
      if (role === 'fan' && relative === 'college-football/campaign.js') {
        const season = JSON.parse(await readFile(join(build,'.season.json'),'utf8'));
        const lines = await readFile(join(build,'.hero-stats.json'),'utf8').catch(error => {
          if (isMissing(error)) return '[]';
          throw error;
        });
        const fan = JSON.parse(permission.payload);
        if (!isClubMember(fan.donorClub, season)) {
          delete season.donorClub;
          delete fan.donorClub;
        }
        const heroes = gamedayHeroes(JSON.parse(lines), fan.attended);
        if (heroes) fan.gamedayHeroes = heroes;
        return send(res,200,method === 'HEAD' ? undefined : `window.footballSeason = ${JSON.stringify(season)};\nwindow.footballFan = ${JSON.stringify(fan)};\n`,mime['.js']);
      }
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'none'");
      const transform = ['.html','.css','.js'].includes(extname(relative)) ? value => rewriteRecap(value,prefix) : null;
      return await staticFile(req,res,join(build,relative),transform);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (!error.status) console.error('Workspace request failed:',error.code || error.name);
      return json(res,error.status || 500,{ error:error.status ? error.message : 'The workspace could not finish this request.' });
    }
  });
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4395;
  const host = process.env.WRAPPED_BIND || '127.0.0.1';
  if (!['127.0.0.1','::1','localhost'].includes(host) && !process.env.WRAPPED_ORIGIN?.startsWith('https://')) {
    throw new Error('Set the public HTTPS WRAPPED_ORIGIN before listening outside localhost.');
  }
  makeServer().listen(port,host,() => console.log(`Season Wrapped workspace at ${process.env.WRAPPED_ORIGIN || `http://localhost:${port}`}`));
}
