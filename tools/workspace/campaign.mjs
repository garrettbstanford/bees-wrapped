import { join } from 'node:path';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { buildCampaign } from '../football/build.mjs';
import { compilePacket, FORM } from '../football/packet.mjs';
import { fail, uid } from './store.mjs';

export async function renderCampaign(store, media, root, row, kind) {
  if (kind === 'release' && row.status !== 'submitted') throw fail(409, 'The team must submit this draft before it can be published.');
  const packet = JSON.parse(row.packet);
  // The private preview is available before formal submission.
  packet.answers[FORM.approved] = 'Yes';
  if (kind === 'release') packet.tables.Settings = packet.tables.Settings.filter(([key]) => key !== 'coachMessage.preview');
  let configuration;
  try { configuration = compilePacket(packet); } catch (error) { throw fail(422, error.message); }
  const parent = join(root, 'builds');
  const folder = uid();
  const staging = join(parent, '.' + folder);
  const destination = join(parent, folder);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  try {
    const build = await buildCampaign(packet, (filename, path) => {
      if (!store.owns(row.id, filename)) throw fail(400, 'A referenced file is not assigned to this campaign.');
      return media.copy(filename, path);
    }, staging);
    await writeFile(join(build.destination, '.season.json'), JSON.stringify(configuration.season), { mode: 0o600 });
    if (configuration.heroStats.length) {
      await writeFile(join(build.destination, '.hero-stats.json'), JSON.stringify(configuration.heroStats), { mode: 0o600 });
    }
    await rename(build.destination, destination);
    try { store.setBuild(row, kind, folder); }
    catch (error) { await rm(destination, { force: true, recursive: true }); throw error; }
    return build.warnings;
  } finally { await rm(staging, { force: true, recursive: true }); }
}
