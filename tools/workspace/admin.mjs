import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { openStore, dataRoot, fail } from './store.mjs';
import { mediaStore } from './media.mjs';
import { renderCampaign } from './campaign.mjs';
import { assetFilename, COLUMNS, FORM, compilePacket } from '../football/packet.mjs';

const origin = (process.env.WRAPPED_ORIGIN || 'http://localhost:4395').replace(/\/$/,'');
const store = openStore(dataRoot);
const [command,id,arg,...extra] = process.argv.slice(2);
const invite = campaign => console.log(`${origin}/intake/${campaign}/invite#${store.invite(campaign)}`);
try {
  switch (command) {
    case 'create':
      invite(store.create(id,Number(arg),extra[0],extra[1]));
      break;
    case 'invite':
      invite(id);
      break;
    case 'reopen':
      store.reopen(id);
      console.log(`Reopened ${id}.`);
      break;
    case 'export': {
      if (!arg) throw new Error('Supply a new private export directory.');
      const row = store.get(id);
      if (!row) throw fail(404,'Campaign not found.');
      const packet = JSON.parse(row.packet);
      packet.revision = row.revision;
      await mkdir(arg, { mode:0o700 });
      const folder = join(arg, 'media');
      await mkdir(folder, { mode:0o700 });
      const media = mediaStore(dataRoot);
      for (const [, filename] of packet.tables.Media.slice(1)) {
        if (store.owns(id, filename)) await media.copy(filename, join(folder, filename));
      }
      await writeFile(join(arg, 'packet.json'), JSON.stringify(packet, null, 2) + '\n', { mode:0o600 });
      console.log(`Exported team content for ${id}.`);
      break;
    }
    case 'prepare': {
      const row = store.get(id);
      if (!row || !['draft','submitted'].includes(row.status)) throw fail(409,'Prepare a draft or a campaign awaiting review.');
      const packet = JSON.parse(await readFile(arg, 'utf8'));
      if (packet.revision !== row.revision) throw fail(409,'Export the latest revision and reapply the enrichment.');
      if (packet.answers[FORM.slug] !== row.slug || Number(packet.answers[FORM.season]) !== row.year) {
        throw fail(400,'The packet is for a different school or season.');
      }
      const ready = structuredClone(packet);
      ready.answers[FORM.approved] = 'Yes';
      compilePacket(ready);
      const media = mediaStore(dataRoot);
      const uploaded = new Map();
      for (const entry of packet.tables.Media.slice(1)) {
        const filename = entry[1];
        if (store.owns(id, filename)) continue;
        if (!assetFilename.test(filename) || filename !== basename(filename)) throw fail(400,'Supply a plain media filename.');
        if (!uploaded.has(filename)) {
          const file = createReadStream(join(dirname(arg), 'media', filename));
          file.headers = {};
          const stored = await media.put(file, filename);
          store.addFile(id, stored, filename);
          uploaded.set(filename, stored);
        }
        entry[1] = uploaded.get(filename);
      }
      const saved = store.save(row, row.revision, packet, false, { operator:true });
      for (const warning of await renderCampaign(store, media, dataRoot, saved, 'preview')) console.warn(warning);
      console.log(`Prepared and built a private preview for ${id}.`);
      break;
    }
    case 'publish': {
      const row = store.get(id);
      if (!row) throw fail(404,'Campaign not found.');
      for (const warning of await renderCampaign(store,mediaStore(dataRoot),dataRoot,row,'release')) console.warn(warning);
      console.log(`Published ${id}. Issue recipient links to distribute it.`);
      break;
    }
    case 'recipients': {
      const row = store.get(id);
      if (!row?.release) throw fail(409,'Publish this campaign before generating links.');
      const season = JSON.parse(await readFile(join(dataRoot,'builds',row.release,'.season.json'),'utf8'));
      const games = new Set([...season.homeGames,...season.otherGames].filter(game => game.completed).map(game => game.id));
      const fans = JSON.parse(await readFile(arg,'utf8'));
      const days = extra[0] === undefined ? 90 : Number(extra[0]);
      if (!Number.isInteger(days) || days < 1 || days > 365) throw fail(400,'Use 1 to 365 days for fan link validity.');
      const links = store.issue(id,fans,games,days,season).map(({id: recipient,token}) =>
        ({ id:recipient, url:`${origin}/recap/${id}/invite#${token}` }));
      console.log(JSON.stringify(links,null,2));
      break;
    }
    case 'revoke':
      store.revoke(id,arg);
      console.log('Recipient link revoked.');
      break;
    case 'demo': {
      const campaign = 'summit-state-2028';
      if (!store.get(campaign)) {
        store.create('summit-state',2028,'Summit State');
        const row = store.get(campaign);
        const packet = JSON.parse(row.packet);
        const values = { shortTeam:'SSU', mascot:'Foxes', venue:'Summit Field', city:'Summit City, UT',
          primary:'#2057B1', accent:'#8BBBFF', deep:'#152A4C', background:'#0A1020', paper:'#F5F8FF' };
        for (const [key,value] of Object.entries(values)) packet.answers[FORM[key]] = value;
        packet.answers[FORM.ticketsUrl] = 'https://example.com/tickets';
        const media = mediaStore(dataRoot);
        for (const [id,name,file,slot] of [
          ['summit-mark','summit-mark.webp','fan-icons/bolt.webp','artwork.emblem'],
          ['summit-field','summit-field.webp','kickoff-night-stadium.webp','artwork.openingStadium'],
        ]) {
          const source = createReadStream(new URL(`../../public/college-football/art/${file}`,import.meta.url));
          source.headers = {};
          const filename = await media.put(source,name);
          store.addFile(campaign,filename,name);
          packet.tables.Media.push([id,filename,'Yes',name.split('.')[0].replaceAll('-',' '),'','','','']);
          packet.tables.Settings.push([slot,id]);
        }
        const games = [
          { id:'ssu-week-01', date:'2028-09-02', opponent:'Canyon Tech', site:'Home', completed:'Yes', points:'31', allowed:'17' },
          { id:'ssu-week-02', date:'2028-09-09', opponent:'Pioneer State', site:'Home', completed:'Yes', points:'24', allowed:'20', rivalry:'Yes' },
          { id:'ssu-week-04', date:'2028-09-23', opponent:'Valley College', site:'Home', completed:'Yes', points:'27', allowed:'14' },
        ];
        packet.tables.Games.push(...games.map(game => COLUMNS.Games.map(key => game[key] || '')));
        store.save(row,row.revision,packet,false);
      }
      invite(campaign);
      break;
    }
    default:
      throw new Error('Usage: workspace:admin -- create <slug> <year> <school name> [previous campaign] | invite <campaign> | reopen <campaign> | export <campaign> <new directory> | prepare <campaign> <packet.json> | publish <campaign> | recipients <campaign> <private JSON> [days] | revoke <campaign> <recipient> | demo');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally { store.close(); }
