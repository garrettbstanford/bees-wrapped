import { canvasAt } from './loadout-art.js';
import { projectedY, roomW, roomH } from './clubhouse-projection.js';
import { readScreen } from './fan-cave-lighting.js';

// Only the left 327 pixels of the 447-pixel TV are in the photograph.
// Follow the projected glass edge while the native video plays at its own frame rate.
export function clubhouseTV(anchor, still, clip, mask) {
  const screen = document.createElement('div');
  screen.className = 'clubhouse-tv';
  screen.setAttribute('aria-hidden', 'true');
  const x = 1209, visibleWidth = roomW - x;
  const top = projectedY(1, 240 / roomH), bottom = projectedY(1, 492 / roomH);
  const leftTop = projectedY(x / roomW, 240 / roomH), leftBottom = projectedY(x / roomW, 492 / roomH);
  screen.style.left = 100 * x / roomW + '%';
  screen.style.top = 100 * top + '%';
  screen.style.height = 100 * (bottom - top) + '%';
  screen.style.clipPath = `polygon(0 ${100 * (leftTop - top) / (bottom - top)}%,100% 0,100% 100%,0 ${100 * (leftBottom - top) / (bottom - top)}%)`;
  screen.style.setProperty('--picture-width', 100 * 447 / visibleWidth + '%');
  screen.append(still);
  const video = clip ? document.createElement('video') : null;
  if (video) {
    video.muted = video.defaultMuted = video.playsInline = video.loop = true;
    video.disablePictureInPicture = true;
    video.preload = 'none';
    video.dataset.entryClip = '';
    screen.append(video);
  }
  const glow = canvasAt(mask.width, mask.height), ink = glow.getContext('2d');
  glow.className = 'clubhouse-screen-glow';
  glow.setAttribute('aria-hidden', 'true');
  anchor.before(glow, screen);

  const sampler = canvasAt(16, 10).getContext('2d', {willReadFrequently:true});
  function color(source) {
    const zones = readScreen(sampler, source);
    return [0, 1, 2].map(c => .30 * zones[c] + .20 * zones[c + 3] + .30 * zones[c + 6] + .20 * zones[c + 9]);
  }
  let posterColor = [112, 135, 156];
  try { posterColor = color(still); } catch { /* A remote poster may only permit display. */ }
  let target = posterColor, light = posterColor.slice(), lastColor = '', lastSample = -Infinity;
  let lastTime = null, playing = false, requested = false, readable = true;
  function showVideo(value) {
    playing = value;
    screen.classList.toggle('is-playing', value);
  }
  video?.addEventListener('playing', () => showVideo(requested));
  video?.addEventListener('error', () => showVideo(false));
  function sync(retain, run) {
    if (!video) return;
    if (run !== requested) {
      requested = run;
      if (run) {
        if (!video.hasAttribute('src')) video.src = clip;
        video.play().catch(error => { if (error.name !== 'AbortError') showVideo(false); });
      } else video.pause();
    }
    if (!retain && video.hasAttribute('src')) {
      showVideo(false);
      video.removeAttribute('src');
      video.load();
    }
  }
  function draw(time, motion) {
    const dt = lastTime === null ? 1 : Math.max(0, time - lastTime);
    lastTime = time;
    let exposure = 1;
    if (playing) {
      if (video.readyState >= 2 && readable && time - lastSample >= .14) {
        lastSample = time;
        try { target = color(video); } catch { readable = false; target = posterColor; }
      }
    } else {
      target = posterColor;
      // Give a school without a loop a slow camera move across its own artwork.
      const pan = motion ? Math.sin(time * .31) : 0;
      exposure = motion ? .86 + .12 * Math.sin(time * .83) : 1;
      still.style.transform = motion ? `scale(1.09) translateX(${pan * 3}%)` : '';
      still.style.opacity = exposure;
    }
    const ease = motion ? 1 - Math.exp(-dt / .20) : 1;
    for (let c = 0; c < 3; c++) light[c] += (target[c] * exposure - light[c]) * ease;
    const tint = 'rgb(' + light.map(Math.round).join(' ') + ')';
    if (lastColor === tint) return;
    lastColor = tint;
    ink.globalCompositeOperation = 'copy';
    ink.drawImage(mask, 0, 0);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = tint;
    ink.fillRect(0, 0, glow.width, glow.height);
  }
  return {sync, draw, dispose() {
    sync(false, false);
    screen.remove();
    glow.remove();
    for (const canvas of [glow, sampler.canvas, still, mask]) canvas.width = canvas.height = 0;
  }};
}
