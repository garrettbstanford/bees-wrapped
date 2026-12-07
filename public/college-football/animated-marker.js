const SVG_NS = 'http://www.w3.org/2000/svg';
let nextClipId = 0;

function element(name, attributes = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

const clamp = value => Math.max(0, Math.min(1, value));
const easeOut = value => 1 - (1 - value) ** 2;

export function createAnimatedMarker({
  width = 192,
  height = 39,
  color = '#080808',
  duration = 650,
  isPaused = () => false,
  clock = {
    now: () => performance.now(),
    frame: callback => requestAnimationFrame(callback),
    cancel: id => cancelAnimationFrame(id),
  },
} = {}) {
  const svg = element('svg', {
    viewBox: '0 0 192 39',
    preserveAspectRatio: 'none',
    width,
    height,
    'aria-hidden': 'true',
  });

  const clipId = `marker-reveal-${++nextClipId}`;
  const clip = element('clipPath', { id:clipId });
  const sweep = element('polygon');
  const turn = element('polygon');
  const flick = element('polygon');
  clip.append(sweep, turn, flick);

  const ink = element('path', {
    fill:color,
    d:[
      'M 2 3',
      'C 10 9 65 4 107 3.4',
      'C 142 2 178 1 186 4',
      'C 189 6 191 12 189 16',
      'C 178 19 143 28 131 32',
      'C 128 34 139 35 146 35',
      'C 134 37 118 40 112 35',
      'C 108 31 115 22 122 17',
      'C 95 20 43 26 10 24',
      'C 6 24 2 14 2 3 Z',
    ].join(' '),
  });
  svg.append(clip, ink);

  const underside = [[-8, 27], [70, 24], [122, 17], [198, 17]];
  let frame = 0;

  function seek(progress) {
    const time = clamp(progress);
    if (time === 1) {
      ink.removeAttribute('clip-path');
      return;
    }
    ink.setAttribute('clip-path', `url(#${clipId})`);

    // Sweep the angled edge of the broad nib from left to right.
    const t = clamp(time / .68);
    const edge = 202 * t * t * (3 - 2 * t) - 2;
    const nibX = y => edge + 2 - ((y + 4) * 5) / 31;
    const base = [underside[0]];
    for (let index = 1; index < underside.length; index++) {
      const [x, y] = underside[index];
      if (x <= nibX(y)) {
        base.push([x, y]);
        continue;
      }
      const [previousX, previousY] = underside[index - 1];
      const mix = (nibX(previousY) - previousX) / (x - previousX + ((y - previousY) * 5) / 31);
      base.push([previousX + (x - previousX) * mix, previousY + (y - previousY) * mix]);
      break;
    }
    sweep.setAttribute('points', [[-8, -4], [edge + 2, -4], ...base.reverse()].map(point => point.join(',')).join(' '));

    // Roll the nib down and back, then lift it with a short rightward flick.
    const back = easeOut(clamp((time - .68) / .23));
    const heel = 198 - 89 * back;
    turn.setAttribute('points', back ? `${heel},17 198,17 198,32 ${heel - 7},32` : '');
    const curl = easeOut(clamp((time - .91) / .09));
    const tip = 104 + 48 * curl;
    flick.setAttribute('points', curl ? `100,31 ${tip - 5},31 ${tip},40 100,40` : '');
  }

  function stop() {
    clock.cancel(frame);
  }
  function reset() {
    stop();
    seek(0);
  }

  function play(onComplete) {
    reset();
    if (duration <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seek(1);
      onComplete?.();
      return;
    }

    let previous = clock.now();
    let elapsed = 0;
    function tick(now) {
      if (!isPaused()) elapsed += Math.min(now - previous, 80);
      previous = now;
      const progress = elapsed / duration;
      seek(progress);
      if (progress < 1) frame = clock.frame(tick);
      else onComplete?.();
    }
    frame = clock.frame(tick);
  }

  seek(0);
  return { svg, play, seek, stop, reset };
}
