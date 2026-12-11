import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCompiledCampaign, buildPreview } from './build.mjs';
import { verifySchoolChapters } from './school-chapters.mjs';
import { addSuuSalesSite, suuDemoContent } from './suu-demo-content.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const schoolDemos = {
  byu: { domain: 'byuwrapped.builtbyaether.com', packet: 'byu-football', release: 'ByuRelease', slug: 'byu' },
  usu: { domain: 'usuwrapped.builtbyaether.com', packet: 'utah-state-football', release: 'UsuRelease', slug: 'utah-state' },
  suu: { domain: 'suu.builtbyaether.com', release: 'SuuRelease', slug: 'southern-utah', content: suuDemoContent, addFiles: addSuuSalesSite },
};

export function verifySchoolRuntimeIds(releases) {
  const ids = Object.keys(schoolDemos).map(school => releases[school]);
  if (!ids.every(value => /^[a-f0-9]{64}$/.test(value)) || new Set(ids).size !== 1) {
    throw new Error('The schools would run different player versions. Release shared runtime changes together with deploy:team-demos.');
  }
}

export async function buildSchoolDemo(name, { targetRoot = join(root, '.deploy', 'football'), sample = false, demoName = 'John Doe' } = {}) {
  if (!Object.hasOwn(schoolDemos, name)) throw new Error(`Unknown football demo: ${name}.`);
  const school = schoolDemos[name];
  const fullReview = name === 'usu' && !sample;
  const profile = name === 'usu' ? (sample ? 'usuSample' : 'usuFull') : name;
  let plan;
  const options = { demoName, demoGate: true, verifyRecap: (recap) => {
    if (recap.season.slug !== school.slug) throw new Error('School content does not match the selected host.');
    if (fullReview && (recap.season.season !== 2026 || !recap.season.introCuts)) {
      throw new Error('The full Utah State 2026 review packet needs its reviewed opening cuts.');
    }
    plan = verifySchoolChapters(profile, recap);
  } };

  if (school.content) {
    const { compiled, copyMedia } = await school.content();
    const build = await buildCompiledCampaign(compiled, copyMedia, targetRoot, {
      ...options, keepDecisionLink: Boolean(school.addFiles), addFiles: school.addFiles,
    });
    return { ...build, ...plan };
  }
  const example = join(root, 'examples', school.packet);
  const packet = fullReview ? join(root, '.football-intake/utah-state-2026/packet.json') : join(example, 'packet.json');
  if (!existsSync(packet)) throw new Error('The full Utah State review packet is missing. Use --sample only if you intend to publish the stadium sample.');
  const reviewOverview = join(dirname(packet), 'overview', 'overview.json');
  const overviewPath = fullReview && existsSync(reviewOverview) ? reviewOverview : join(example, 'overview', 'overview.json');
  const build = await buildPreview(packet, { ...options, targetRoot, overviewPath });
  return { ...build, ...plan };
}
