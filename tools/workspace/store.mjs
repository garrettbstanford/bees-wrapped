import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { COLUMNS, FORM, compilePacket, donorTables, optionalStatTables } from '../football/packet.mjs';

export function isClubMember(member, season) {
  if (!season?.donorClub?.name || !member || typeof member !== 'object') return false;
  const {level, since} = member;
  return Object.keys(member).every(key => key === 'level' || key === 'since') &&
    typeof level === 'string' && level.trim() === level && level.length > 0 && level.length <= 100 &&
    (!season.donorClub.levels?.length || season.donorClub.levels.some(item => item.id === level)) &&
    (since === undefined || (Number.isInteger(since) && since >= 1800 && since <= season.season));
}

export const dataRoot = resolve(process.env.WRAPPED_DATA_DIR || fileURLToPath(new URL('../../.wrapped-workspace',import.meta.url)));
export const OPERATIONS = {
  coordinator: 'Media coordinator name',
  email: 'Media coordinator work email',
  launch: 'Target launch date',
  notes: 'Review notes',
};
export const campaignPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}$/;
export const assetPattern = /^[0-9a-f]{32}\.(?:png|jpe?g|webp|mp4|webm|mov|mp3|vtt|ico)$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const hash = secret => createHash('sha256').update(secret).digest('hex');
const day = 86400000;
export const uid = () => randomBytes(16).toString('hex');
export const fail = (status, message) => Object.assign(new Error(message), { status });

// Drafts saved before player stories used the same leading athlete columns.
export function withAthleteStories(table) {
  const header = COLUMNS.Athletes;
  const firstStory = header.indexOf('walkoutSong');
  if (!Array.isArray(table) || JSON.stringify(table[0]) !== JSON.stringify(header.slice(0, firstStory))) return table;
  const emptyStories = header.slice(firstStory).map(() => '');
  return [header, ...table.slice(1).map(row => {
    if (!Array.isArray(row) || row.length !== firstStory) throw fail(400, 'Invalid Athletes row.');
    return row.concat(emptyStories);
  })];
}

export function openStore(root = dataRoot) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const teams = new DatabaseSync(join(root, 'campaigns.db'));
  teams.exec(`
    PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY, slug TEXT NOT NULL, year INTEGER NOT NULL,
      packet TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft', updated INTEGER NOT NULL,
      invite_hash TEXT, invite_expires INTEGER, preview TEXT, release TEXT
    );
    CREATE TABLE IF NOT EXISTS assets (
      campaign TEXT NOT NULL REFERENCES campaigns(id), filename TEXT NOT NULL, label TEXT NOT NULL,
      PRIMARY KEY (campaign, filename)
    );
  `);
  const recipients = new DatabaseSync(join(root, 'recipients.db'));
  recipients.exec(`
    PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS grants (
      campaign TEXT NOT NULL, recipient TEXT NOT NULL, payload TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL,
      PRIMARY KEY (campaign, recipient)
    );
  `);
  const get = id => teams.prepare('SELECT * FROM campaigns WHERE id=?').get(id);
  const files = id => teams.prepare('SELECT filename, label FROM assets WHERE campaign=? ORDER BY rowid DESC').all(id);
  const addFile = (id, filename, label) => teams.prepare('INSERT INTO assets VALUES (?,?,?)').run(id, filename, label);
  const owns = (id, filename) => assetPattern.test(filename) &&
    !!teams.prepare('SELECT 1 FROM assets WHERE campaign=? AND filename=?').get(id, filename);

  function create(slug, year, name, from) {
    if (!slugPattern.test(slug) || slug.length > 60 || !Number.isInteger(year) || year < 2000 || year > 2099 || !name?.trim()) {
      throw fail(400, 'Supply a lowercase school slug, four-digit season, and school name.');
    }
    const id = `${slug}-${year}`;
    const previous = from && get(from);
    if (from && (!previous || previous.slug !== slug || previous.year >= year)) throw fail(400, 'Use an earlier season for the same school.');
    const packet = { version: 1, answers: {}, tables: Object.fromEntries(Object.entries(COLUMNS).map(([key, cols]) => [key, [cols]])) };
    packet.tables.Settings.push(['chapters.eventPhotos', 'No'], ['chapters.gamedayHeroes', 'No']);
    if (previous) {
      const old = JSON.parse(previous.packet);
      for (const key of ['team','shortTeam','mascot','venue','city','primary','accent','deep','background','paper']) {
        if (old.answers[FORM[key]]) packet.answers[FORM[key]] = old.answers[FORM[key]];
      }
      const keys = /^(artwork\.(emblem|openingEmblem|wordmark|favicon|loadingMark|openingStadium|recapField)|colors\.(redOnDark|fireworks)|artwork\.openingSkyline\.(at|tilt))$/;
      const settings = old.tables.Settings.slice(1).filter(([key]) => keys.test(key));
      packet.tables.Settings.push(...settings);
      const values = new Set(settings.map(row => row[1]));
      packet.tables.Media.push(...old.tables.Media.slice(1).filter(row => values.has(row[0])));
    }
    Object.assign(packet.answers, { [FORM.team]: name.trim(), [FORM.slug]: slug, [FORM.season]: String(year) });
    teams.exec('BEGIN IMMEDIATE');
    try {
      teams.prepare('INSERT INTO campaigns (id,slug,year,packet,updated) VALUES (?,?,?,?,?)')
        .run(id, slug, year, JSON.stringify(packet), Date.now());
      for (const [, filename] of packet.tables.Media.slice(1)) {
        const file = teams.prepare('SELECT label FROM assets WHERE campaign=? AND filename=?').get(from, filename);
        if (file) addFile(id, filename, file.label);
      }
      teams.exec('COMMIT');
    } catch (error) {
      teams.exec('ROLLBACK');
      throw error;
    }
    return id;
  }

  function invite(id, duration = 90) {
    const token = randomBytes(32).toString('base64url');
    if (!teams.prepare('UPDATE campaigns SET invite_hash=?,invite_expires=? WHERE id=?')
      .run(hash(token), Date.now() + duration * day, id).changes) throw fail(404, 'Campaign not found.');
    return token;
  }
  function editor(id, token) {
    if (!keyPattern.test(token || '')) return null;
    return teams.prepare('SELECT * FROM campaigns WHERE id=? AND invite_hash=? AND invite_expires>?')
      .get(id, hash(token), Date.now());
  }
  function recipient(id, token) {
    if (!keyPattern.test(token || '')) return null;
    return recipients.prepare('SELECT payload, expires FROM grants WHERE campaign=? AND token_hash=? AND expires>?')
      .get(id, hash(token), Date.now());
  }

  function normalize(row, input, operator) {
    if (!input || input.version !== 1 || !input.answers || !input.tables) throw fail(400, 'Invalid campaign packet.');
    const answers = {};
    for (const title of [...Object.values(FORM),...Object.values(OPERATIONS)]) {
      if (typeof input.answers[title] === 'string' && input.answers[title].trim()) answers[title] = input.answers[title].trim().slice(0, 1500);
    }
    answers[FORM.slug] = row.slug;
    answers[FORM.season] = String(row.year);
    const tables = {};
    const savedTables = JSON.parse(row.packet).tables;
    for (const [tab, header] of Object.entries(COLUMNS)) {
      let incoming = input.tables[tab];
      if (optionalStatTables.has(tab)) incoming = (operator ? incoming : savedTables[tab]) ?? [header];
      if (tab === 'HeroMedia' || tab === 'FanQuestion' || donorTables.includes(tab)) incoming ??= savedTables[tab] ?? [header];
      if (tab === 'Athletes') incoming = withAthleteStories(incoming);
      const limit = tab === 'GameStats' ? 3001 : 401;
      if (!Array.isArray(incoming) || incoming.length > limit || JSON.stringify(incoming[0]) !== JSON.stringify(header)) {
        throw fail(400, `Invalid ${tab} table.`);
      }
      tables[tab] = [header, ...incoming.slice(1).map(values => {
        if (!Array.isArray(values) || values.length !== header.length || values.some(v => typeof v !== 'string' || v.length > 2500)) {
          throw fail(400, `Invalid ${tab} row.`);
        }
        return values.map(value => value.trim());
      })];
    }
    for (const [, filename] of tables.Media.slice(1)) {
      if (filename && !owns(row.id, filename)) throw fail(400, 'Choose media uploaded to this campaign.');
    }
    return { version: 1, answers, tables };
  }
  function save(row, revision, packet, submit, { operator = false } = {}) {
    const inReview = operator && row.status === 'submitted';
    if (row.status !== 'draft' && !inReview) throw fail(409, 'This campaign is in review. Ask Aether to reopen it for changes.');
    const next = normalize(row, packet, operator);
    const status = submit || inReview ? 'submitted' : 'draft';
    if (inReview) next.answers[FORM.approved] = JSON.parse(row.packet).answers[FORM.approved];
    if (status === 'submitted') {
      try { compilePacket(next); } catch (error) { throw fail(422, error.message); }
    }
    const updated = Date.now();
    const result = teams.prepare('UPDATE campaigns SET packet=?,revision=revision+1,updated=?,status=? WHERE id=? AND revision=? AND status=?')
      .run(JSON.stringify(next), updated, status, row.id, revision, row.status);
    if (!result.changes) throw fail(409, 'This draft changed in another tab. Reload before saving again.');
    return get(row.id);
  }
  function reopen(id) {
    const row = get(id);
    if (!row || row.status === 'draft') throw fail(409, 'Campaign is missing or already open for editing.');
    const packet = JSON.parse(row.packet);
    delete packet.answers[FORM.approved];
    if (!teams.prepare("UPDATE campaigns SET packet=?,status='draft',revision=revision+1,updated=? WHERE id=? AND revision=? AND status<>'draft'")
      .run(JSON.stringify(packet),Date.now(),id,row.revision).changes) {
      throw fail(409, 'Campaign is missing or already open for editing.');
    }
  }
  function setBuild(row, kind, folder) {
    const column = kind === 'release' ? 'release' : 'preview';
    const status = kind === 'release' ? 'published' : row.status;
    if (!teams.prepare(`UPDATE campaigns SET ${column}=?,status=?,updated=? WHERE id=? AND revision=? AND status=?`)
      .run(folder, status, Date.now(), row.id, row.revision, row.status).changes) {
      throw fail(409, 'Campaign changed while building. Build the latest version again.');
    }
  }
  function issue(id, rows, validGames, duration = 90, season) {
    if (!get(id)?.release) throw fail(409, 'Publish an approved campaign before issuing fan links.');
    if (!Array.isArray(rows) || !rows.length) throw fail(400, 'Provide a JSON array of fan records.');
    const seen = new Set();
    const allowed = new Set(['id','name','firstName','lastName','attended','donorClub']);
    for (const [index, fan] of rows.entries()) {
      const nameFields = ['name', 'firstName', 'lastName'];
      if (!fan || Object.keys(fan).some(k => !allowed.has(k)) || typeof fan.id !== 'string' || !/^[\w.:-]{1,128}$/.test(fan.id) || seen.has(fan.id) ||
          !nameFields.some(key => typeof fan[key] === 'string' && fan[key].trim()) ||
          nameFields.some(key => fan[key] !== undefined && (typeof fan[key] !== 'string' || fan[key].length > 120)) ||
          !Array.isArray(fan.attended) || fan.attended.some(key => !validGames.has(key))) {
        throw fail(400, `Recipient row ${index + 1} has invalid names, duplicate IDs, or unmatched game IDs.`);
      }
      if (fan.donorClub !== undefined && !isClubMember(fan.donorClub, season)) {
        throw fail(400, `Recipient row ${index + 1} has an invalid club level or membership year for this season.`);
      }
      seen.add(fan.id);
    }
    const write = recipients.prepare(`INSERT INTO grants VALUES (?,?,?,?,?)
      ON CONFLICT(campaign,recipient) DO UPDATE SET payload=excluded.payload,token_hash=excluded.token_hash,expires=excluded.expires`);
    recipients.exec('BEGIN IMMEDIATE');
    try {
      const links = rows.map(fan => {
        const token = randomBytes(32).toString('base64url');
        write.run(id, fan.id, JSON.stringify({ ...fan, attended: [...new Set(fan.attended)] }), hash(token), Date.now() + duration * day);
        return { id: fan.id, token };
      });
      recipients.exec('COMMIT');
      return links;
    } catch (error) {
      recipients.exec('ROLLBACK');
      throw error;
    }
  }
  const revoke = (id, recipientId) => recipients.prepare('DELETE FROM grants WHERE campaign=? AND recipient=?').run(id, recipientId);
  return { get, create, files, addFile, owns, invite, editor, recipient, save, reopen, setBuild, issue, revoke, close() { teams.close(); recipients.close(); } };
}
