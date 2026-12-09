import { execFileSync } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webpEncoder } from './football/webp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fps = 24;
const transitionFrames = 31; // The recap's transition frame player uses a fixed 31 frames.
const maxSheetRows = Math.floor(16383 / 568); // WebP's side length limit.
const maxSheetColumns = Math.floor(16383 / 320);
const coverScale = (width, height) =>
  `scale=${width}:${height}:force_original_aspect_ratio=increase:force_divisible_by=2:flags=lanczos`;
const h264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-maxrate', '14M', '-bufsize', '28M',
  '-movflags', '+faststart'];
const tile = 'scale=320:568,setsar=1';
const canRead = path => access(path).then(() => true, () => false);

function ffmpeg(args) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { stdio: 'inherit' });
}

function probe(path, field, countFrames = false) {
  const value = execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', ...(countFrames ? ['-count_frames'] : []),
    '-show_entries', `stream=${field}`, '-of', 'default=nw=1:nk=1', path,
  ], { encoding: 'utf8' }).trim();
  return Number(value);
}

function cropX({ seconds, speed = 1, focus = .5, endFocus = focus, track }) {
  if (!track) return `(iw-ow)*(${focus}+(${endFocus}-${focus})*min(t/${seconds},1))`;
  // Interpolate the ball's source coordinates, then hold the last position.
  const [first, ...rest] = track;
  const sourceTime = `t*${speed}`;
  const center = rest.reduceRight((tail, point, index) => {
    const previous = track[index];
    const progress = `(${sourceTime}-${previous.at})/${point.at - previous.at}`;
    return `if(lt(${sourceTime},${point.at}),${previous.x}+(${point.x}-${previous.x})*${progress},${tail})`;
  }, track.at(-1).x);
  return `clip(iw*(if(lt(${sourceTime},${first.at}),${first.x},${center}))-ow/2,0,iw-ow)`;
}

function assemble(shots, clips, output, { width = 1080, height = 1920, cueFrame } = {}) {
  const filters = shots.map((shot, i) => {
    const { seconds, speed = 1, zoom = 1, focusY = .5 } = shot;
    const frames = Math.round(seconds * fps);
    const scale = coverScale(Math.round(width * zoom / 2) * 2, Math.round(height * zoom / 2) * 2);
    return `[${i}:v]setpts=(PTS-STARTPTS)/${speed},fps=${fps},${scale},` +
      `crop=${width}:${height}:x='${cropX(shot)}':y='(ih-oh)*${focusY}',setsar=1,` +
      `tpad=stop_mode=clone:stop_duration=0.09,trim=end_frame=${frames},format=yuv420p[v${i}]`;
  });
  const inputs = shots.map((_, i) => `[v${i}]`).join('');
  ffmpeg([
    ...clips.flatMap((path, i) => ['-ss', String(shots[i].start ?? 0),
      '-t', String(shots[i].seconds * (shots[i].speed ?? 1)), '-i', path]),
    '-filter_complex_threads', '1',
    '-filter_complex', [...filters, `${inputs}concat=n=${shots.length}:v=1:a=0[out]`].join(';'),
    '-map', '[out]', ...h264, ...(cueFrame ? ['-force_key_frames', `expr:eq(n,${cueFrame})`, '-forced-idr', '1'] : []), output,
  ]);
}

function frameCount(shots) {
  return shots.reduce((count, shot) => count + Math.round(shot.seconds * fps), 0);
}

function validShot(shot) {
  return shot && slug.test(shot.id ?? '') && slug.test(shot.source ?? shot.id ?? '') &&
    Number.isFinite(shot.seconds) && shot.seconds >= 1 / fps &&
    Number.isFinite(shot.start ?? 0) && (shot.start ?? 0) >= 0 &&
    Number.isFinite(shot.speed ?? 1) && (shot.speed ?? 1) >= .25 && (shot.speed ?? 1) <= 2 &&
    Number.isFinite(shot.zoom ?? 1) && (shot.zoom ?? 1) >= 1 && (shot.zoom ?? 1) <= 1.6 &&
    [shot.focus ?? .5, shot.endFocus ?? .5, shot.focusY ?? .5].every(value =>
      Number.isFinite(value) && value >= 0 && value <= 1) &&
    (shot.track === undefined || (Array.isArray(shot.track) && shot.track.length > 0 &&
      shot.track.every((point, i, track) => point && Number.isFinite(point.at) && point.at >= 0 &&
        (i === 0 || point.at > track[i - 1].at) && Number.isFinite(point.x) && point.x >= 0 && point.x <= 1)));
}

async function main() {
  const [command, manifest = 'tools/football-intros/southern-utah-2026.json', previewFolder] = process.argv.slice(2);
  if (!['plan', 'preview', 'assemble'].includes(command) ||
      (previewFolder !== undefined && (command !== 'preview' || !/^preview-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(previewFolder)))) {
    throw new Error('Usage: node tools/football-intro.mjs <plan | preview | assemble> [manifest] [preview-name]');
  }
  const { id, team, shots, entryShots, exitShots, titleAfter, musicAfterTitle, introCuts = {},
    chapterTransitions = {}, fanCaveShots, coach = false } = JSON.parse(await readFile(resolve(manifest), 'utf8'));
  const transitions = [
    ['highlight-entry', 'highlightTransition', entryShots],
    ['highlight-exit', 'highlightExitTransition', exitShots],
    ...Object.entries(introCuts).map(([cue, group]) => [`intro-${cue}`, `introCuts.${cue}`, group]),
    ...Object.entries(chapterTransitions).map(([key, group]) => [`chapter-${key}`, `chapterTransitions.${key}`, group]),
  ].filter(([, , group]) => group !== undefined);
  const slots = [['intro', null, shots], ...transitions];
  const groups = [...slots.map(([, , group]) => group), fanCaveShots].filter(group => group !== undefined);
  if (!slug.test(id ?? '') || typeof team !== 'string' || !team.trim() ||
      !Array.isArray(shots) || !shots.length || typeof coach !== 'boolean' ||
      Object.keys(introCuts).some(key => !['games', 'moments', 'memories'].includes(key)) ||
      Object.keys(chapterTransitions).some(key => !/^[a-z]+-to-[a-z]+$/.test(key)) ||
      groups.some(group => !Array.isArray(group) || !group.length || group.some(shot => !validShot(shot)) ||
        new Set(group.map(shot => shot.id)).size !== group.length) ||
      (titleAfter !== undefined && (!Number.isInteger(titleAfter) || titleAfter < 1 || titleAfter >= shots.length)) ||
      (musicAfterTitle !== undefined && (titleAfter === undefined || !Number.isFinite(musicAfterTitle) ||
        musicAfterTitle < 0 || musicAfterTitle >= frameCount(shots.slice(titleAfter)) / fps))) {
    throw new Error('Use a valid season ID and team, unique shot IDs per clip, valid shot timing and framing, and a title cue between shots.');
  }

  if (transitions.some(([, , group]) => frameCount(group) !== transitionFrames)) {
    throw new Error('Each transition must total 31 frames at 24 fps (about 1.292 seconds).');
  }

  if (frameCount(shots) > maxSheetRows * maxSheetColumns) {
    throw new Error('Opening is too long for the WebP frame sheet. Shorten the shot list.');
  }

  const media = join(root, '.intro-media', id);
  const source = (shot, folder) => join(media, folder, (shot.source ?? shot.id) + '.mp4');
  const folder = command === 'preview' ? 'sources' : 'approved';
  const coachFiles = coach ? [join(media, folder, 'coach.mp4'), join(media, folder, 'coach.vtt')] : [];
  const inputs = [...new Set(groups.flat().map(shot => source(shot, folder)).concat(coachFiles))];
  const missing = [];
  for (const path of inputs) {
    if (!await canRead(path)) missing.push(path);
  }
  if (command === 'plan') {
    console.log(`${team} · 9:16\nMedia folder: ${media}`);
    for (const [name, , group] of [...slots, ['fan-cave', null, fanCaveShots]]) {
      if (!group) continue;
      console.log(name);
      for (const shot of group) {
        const status = missing.includes(source(shot, folder)) ? 'awaiting approved input' : 'ready';
        console.log(`  ${shot.id} · ${shot.source ?? shot.id}.mp4 · ${shot.seconds}s · ${status}\n    ${shot.direction ?? ''}`);
      }
    }
    if (coach) console.log('Coach message requires coach.mp4 and coach.vtt.');
    return;
  }
  if (missing.length) throw new Error(`Missing footage or captions:\n${missing.join('\n')}`);

  const durations = new Map(inputs.filter(path => path.endsWith('.mp4')).map(path => [path, probe(path, 'duration')]));
  for (const shot of groups.flat()) {
    const requested = (shot.start ?? 0) + shot.seconds * (shot.speed ?? 1);
    if (!(durations.get(source(shot, folder)) + .02 >= requested)) {
      throw new Error(`${shot.id} runs past the available source footage or has no video track.`);
    }
  }
  if (coach && !/^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/.test(await readFile(coachFiles[1], 'utf8'))) {
    throw new Error('coach.vtt must be a WebVTT caption file.');
  }

  const output = command === 'preview' ? join(media, previewFolder ?? 'preview') : media;
  await mkdir(output, { recursive: true });
  const staging = await mkdtemp(join(media, '.render-'));
  const files = [];
  const settings = {};
  try {
    const webp = webpEncoder(ffmpeg);
    for (const [name, setting, group] of slots) {
      const video = `${name}.mp4`;
      const frames = `${name}-frames.webp`;
      const input = join(staging, video);
      const cueFrame = !setting && titleAfter !== undefined ? frameCount(group.slice(0, titleAfter)) : 0;
      assemble(group, group.map(shot => source(shot, folder)), input, { cueFrame });
      const count = probe(input, 'nb_read_frames', true);
      const expected = frameCount(group);
      if (count !== expected) throw new Error(`${name} encoded ${count} of ${expected} expected frames.`);
      const columns = Math.max(8, Math.ceil(count / maxSheetRows));
      webp.still(input, join(staging, frames), 76, `${tile},tile=${columns}x${Math.ceil(count / columns)}`);
      files.push(video, frames);
      if (setting) {
        const poster = `${name}.webp`;
        webp.still(input, join(staging, poster), 88);
        files.push(poster);
        const [key, slot] = setting.split('.');
        const cut = { video, poster, frames };
        if (slot) (settings[key] ??= {})[slot] = cut;
        else settings[key] = cut;
      } else {
        const motion = 'intro-motion.webp';
        webp.motion(input, join(staging, motion), 68, tile);
        files.push(motion);
        settings.introVideo = video;
        settings.introMotionImage = motion;
        settings.introFrames = { image: frames, count };
        if (cueFrame) {
          settings.introTitleCue = cueFrame / fps;
          // Prepare short closing shots separately so the phone needn't decode
          // the stadium frames a second time while its opening titles play.
          const tail = count - cueFrame;
          if (tail <= fps * 2) {
            const resume = 'intro-resume-frames.webp';
            const cols = Math.ceil(Math.sqrt(tail));
            webp.still(input, join(staging, resume), 85, `trim=start_frame=${cueFrame},${tile},tile=${cols}x${Math.ceil(tail / cols)}`);
            settings.introFrames.resumeImage = resume;
            files.push(resume);
          }
          if (musicAfterTitle !== undefined) settings.introMusicCue = settings.introTitleCue + musicAfterTitle;
        }
      }
    }
    if (fanCaveShots) {
      const video = 'fan-cave.mp4';
      const input = join(staging, video);
      assemble(fanCaveShots, fanCaveShots.map(shot => source(shot, folder)), input, { width:960, height:540 });
      const count = probe(input, 'nb_read_frames', true);
      const expected = frameCount(fanCaveShots);
      if (count !== expected) throw new Error(`fan-cave encoded ${count} of ${expected} expected frames.`);
      files.push(video);
      settings.gamedayLoadout = { fanCaveVideo: video };
    }
    if (coach) {
      const [recording, captions] = coachFiles;
      const video = join(staging, 'coach.mp4');
      ffmpeg(['-i', recording, '-vf', `${coverScale(1080, 1920)},crop=1080:1920,setsar=1`, '-map', '0:v:0', '-map', '0:a:0',
        ...h264, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', video]);
      webp.still(video, join(staging, 'coach.webp'), 88);
      await copyFile(captions, join(staging, 'coach.vtt'));
      files.push('coach.mp4', 'coach.webp', 'coach.vtt');
      settings.coachMessage = { video: 'coach.mp4', poster: 'coach.webp', captions: 'coach.vtt' };
    }
    await writeFile(join(staging, 'video-settings.json'), JSON.stringify(settings, null, 2) + '\n');
    for (const file of [...files, 'video-settings.json']) {
      await rename(join(staging, file), join(output, file));
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  console.log(`${command === 'preview' ? 'Private review' : 'Approved-source render'}: ${output}`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
