(() => {
  const slide = document.querySelector('.s-fan');
  if (!slide) return;
  const frame = slide.closest('.frame');
  const season = window.footballSeason;
  const perf = window.storyPerf;
  const title = slide.querySelector('.fan-result h2');
  const name = title.textContent;
  const colors = season.colors;
  const canvas = slide.querySelector('.fan-wheel');
  const ctx = canvas.getContext('2d');
  const rim = slide.querySelector('.fan-wheel-rim');
  const rimCtx = rim.getContext('2d');
  // The wheel is drawn in a 1080-unit square, scaled to the backing store its shown size needs.
  const DESIGN = 1080;
  const center = DESIGN / 2;
  const faceRadius = center * .92;
  const stage = slide.querySelector('.fan-wheel-stage');
  const result = slide.querySelector('.fan-result');
  const pointer = slide.querySelector('.fan-pointer');
  const drum = slide.querySelector('.fan-drum');
  const announcement = slide.querySelector('.fan-announcement');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const catalog = window.storyTheme.fanTypes;
  const types = [name, ...catalog.filter(type => type !== name)];
  const segment = 360 / types.length;
  const step = Math.PI * 2 / types.length;
  const startAngle = -segment * .65;
  const endAngle = 4 * 360;
  const spinStart = 180;
  const drumStart = 550;
  const spinEnd = 4080;
  const shineStart = spinEnd + 110;
  const shineDuration = 540;
  const answerAt = shineStart + shineDuration / 2;
  const resultAt = 5340;
  let titleMove;
  let onFanChapter = false;
  let shown = false;

  // ---------- The spin, worked out once ----------
  // The wheel turns as one finished picture on the compositor, and the pointer kicks back as each peg passes it: both
  // are animations laid out here from the same curve, so no frame of the spin has to be drawn or styled by the page.
  // The sounds and the chapter's steps are timed against the wheel's own clock.
  const progressAt = elapsed => Math.max(0, Math.min(1, (elapsed - spinStart) / (spinEnd - spinStart)));
  const easedAt = progress => 1 - (1 - progress) ** 2.72;
  const angleAt = elapsed => startAngle + (endAngle - startAngle) * easedAt(progressAt(elapsed));
  const turnFrames = [{ offset: 0, rotate: `${startAngle}deg` }];
  for (let i = 0, samples = 96; i <= samples; i++) {
    const elapsed = spinStart + i / samples * (spinEnd - spinStart);
    turnFrames.push({ offset: elapsed / resultAt, rotate: `${angleAt(elapsed)}deg` });
  }
  turnFrames.push({ offset: 1, rotate: `${endAngle}deg` });
  // A peg passes the pointer each time the angle crosses the middle of a gap between two segments.
  const ticks = [];
  for (let peg = Math.floor(startAngle / segment + .5); (peg + .5) * segment <= endAngle; peg++) {
    const eased = ((peg + .5) * segment - startAngle) / (endAngle - startAngle);
    ticks.push(spinStart + (1 - (1 - eased) ** (1 / 2.72)) * (spinEnd - spinStart));
  }
  // Each kick springs back over 105 ms, or until the next peg kicks it again.
  const kick = x => -20 * Math.sin(x * Math.PI) * (1 - x * .35);
  const kickFrames = [{ offset: 0, rotate: '0deg' }];
  ticks.forEach((at, i) => {
    const next = ticks[i + 1] ?? Infinity;
    kickFrames.push({ offset: at / resultAt, rotate: '0deg' });
    for (let sample = 1; sample <= 8; sample++) {
      const x = sample / 8, time = at + x * 105;
      if (time >= next) {
        kickFrames.push({ offset: next / resultAt, rotate: `${kick((next - at) / 105)}deg` });
        break;
      }
      kickFrames.push({ offset: time / resultAt, rotate: `${kick(x)}deg` });
    }
  });
  kickFrames.push({ offset: 1, rotate: '0deg' });
  const cues = ticks.map(at => ({ at, sound: () => window.sound?.tick(pointer) }));
  for (let at = drumStart; at < spinEnd; at += 86 - progressAt(at) * 26) cues.push({ at, sound: () => window.sound?.fanDrum(drum) });
  cues.push(
    { at: answerAt - 500, run: () => window.sound?.crowdCue?.('fanType', slide, spin.currentTime >= answerAt ? { skipped:true } : undefined) },
    { at: shineStart, run: () => { slide.dataset.fanPhase = 'shine'; shine(); } },
    { at: answerAt, run: () => {
      slide.dataset.fanPhase = 'landed';
      result.hidden = false;
      window.sound?.land(pointer, 100);
    } },
    { at: resultAt, run: () => revealResult() },
  );
  cues.sort((a, b) => a.at - b.at);

  // ---------- Drawing ----------
  function disk(context, radius, fill) {
    context.beginPath();
    context.arc(0, 0, radius, 0, 2 * Math.PI);
    context.fillStyle = fill;
    context.fill();
  }
  function wedge(context) {
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, faceRadius - 14, -Math.PI / 2 - step / 2, -Math.PI / 2 + step / 2);
    context.closePath();
  }
  // One segment and its name. The viewer's own type, segment 0, reads "???" until the wheel has landed on it, then
  // its name on the accent color.
  function drawFace(context, index, scale, revealed = false) {
    context.save();
    context.rotate(index * step);
    const face = context.createLinearGradient(0, -faceRadius, 0, -center * .15);
    face.addColorStop(0, index === 0 && revealed ? colors.accent : index % 2 ? '#2b2938' : colors.red);
    face.addColorStop(1, index % 2 ? '#10111a' : colors.deep);
    wedge(context);
    context.fillStyle = face;
    context.fill();
    context.strokeStyle = '#19161d';
    context.lineWidth = 4;
    context.stroke();
    const words = index === 0 && !revealed ? ['???'] : types[index].toUpperCase().split(/ (?=[^ ]+$)/);
    context.fillStyle = colors.paper;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `italic 900 ${words.length === 1 ? 68 : 46}px Barlow, sans-serif`;
    context.shadowColor = '#000a';
    context.shadowBlur = 5 * scale;   // shadows ignore the drawing scale
    words.forEach((word, line) => context.fillText(word, 0, -center * .65 + (line - (words.length - 1) / 2) * 45, center * .46));
    context.restore();
  }
  function drawPegsAndHub(context) {
    for (let i = 0; i < types.length; i++) {
      context.save();
      context.rotate((i + .5) * step);
      context.translate(0, -faceRadius + 19);
      disk(context, 11, '#19161d');
      disk(context, 7, '#9b7b59');
      context.restore();
    }
    disk(context, center * .175, '#19161d');
    disk(context, center * .156, '#6d5745');
    disk(context, center * .143, '#24202a');
  }

  // The answer's glint and reveal are drawn on a small canvas over the top segment, where the wheel has stopped,
  // from three pieces made ahead: that segment before and after the reveal, and what lies over it (its neighbours'
  // edges, the pegs and the hub). Each frame of the glint is then two copies, a gradient and a cut to the segment's
  // shape, and the wheel itself is never redrawn.
  const glint = document.createElement('canvas');
  glint.className = 'fan-wheel-shine';
  glint.hidden = true;
  canvas.after(glint);
  const glintCtx = glint.getContext('2d');
  let pieces = null;   // { scale, x, y, before, after, over } in backing-store pixels
  function makePiece(width, height, draw) {
    const piece = document.createElement('canvas');
    piece.width = width;
    piece.height = height;
    draw(piece.getContext('2d'));
    return piece;
  }

  // Everything is drawn in steps, in quiet moments while the chapter before this one is up, so arriving here doesn't
  // wait for it; each canvas is as sharp as it is shown on this phone at this drawing level (perf.js).
  const wheelWindow = slide.querySelector('.fan-wheel-window');
  let shownWidth = 0, fontsSettled = false;
  let built = '', building = null;
  const quiet = window.requestIdleCallback ? fn => requestIdleCallback(fn, { timeout: 1500 }) : fn => setTimeout(fn, 50);
  // From the spin on, the wheel is on screen and is never drawn over in steps.
  const wheelShowing = () => shown && !!slide.dataset.fanPhase && slide.dataset.fanPhase !== 'waiting';
  function paintSteps(size) {
    const scale = size / DESIGN;
    const place = context => context.setTransform(scale, 0, 0, scale, center * scale, center * scale);
    const steps = [() => {
      canvas.width = canvas.height = size;
      place(ctx);
      disk(ctx, faceRadius + 2, '#19161d');
    }];
    types.forEach((type, index) => steps.push(() => {
      place(ctx);
      drawFace(ctx, index, scale);
    }));
    steps.push(() => {
      place(ctx);
      drawPegsAndHub(ctx);
    }, () => {
      // Only the top half of the rim shows above the frame's edge.
      rim.width = size;
      rim.height = Math.ceil(size / 2);
      if (!rimCtx) return;
      rimCtx.setTransform(scale, 0, 0, scale, 0, 0);
      const brass = rimCtx.createLinearGradient(0, 0, 0, DESIGN);
      brass.addColorStop(0, '#ae8a5e');
      brass.addColorStop(1, '#5e4734');
      rimCtx.beginPath();
      rimCtx.arc(center, center, center * .956, 0, 2 * Math.PI);
      rimCtx.lineWidth = center * .08;
      rimCtx.strokeStyle = '#211a19';
      rimCtx.stroke();
      rimCtx.lineWidth = center * .067;
      rimCtx.strokeStyle = brass;
      rimCtx.stroke();
    }, () => {
      // The top segment's bounds, on the backing store's pixel grid so the glint lines up with the wheel exactly
      const reach = faceRadius - 14 + 3;
      const side = step / 2 < Math.PI / 2 ? reach * Math.sin(step / 2) : reach;
      const x = Math.floor((center - side) * scale), y = Math.floor((center - reach) * scale);
      const width = Math.ceil((center + side) * scale) - x, height = Math.ceil(center * scale) - y;
      const local = context => context.setTransform(scale, 0, 0, scale, center * scale - x, center * scale - y);
      pieces = { scale, x, y, width, height,
        before: makePiece(width, height, context => { local(context); drawFace(context, 0, scale); }),
        after: makePiece(width, height, context => { local(context); drawFace(context, 0, scale, true); }),
        over: makePiece(width, height, context => {
          local(context);
          context.strokeStyle = '#19161d';
          context.lineWidth = 4;
          for (let index = 1; index < types.length; index++) {
            context.save();
            context.rotate(index * step);
            wedge(context);
            context.stroke();
            context.restore();
          }
          drawPegsAndHub(context);
        }),
      };
      glint.width = width;
      glint.height = height;
      glint.style.left = `${x / size * 100}%`;
      glint.style.top = `${y / (size / 2) * 100}%`;
      glint.style.width = `${width / size * 100}%`;
    });
    return steps;
  }
  // now: finish at once, for a visit that came before a quiet moment did (a jump straight here), or for lettering
  // that arrived while the wheel shows.
  function prepare(now = false) {
    if (!ctx) return;
    shownWidth ||= now ? wheelWindow.offsetWidth : 0;
    const size = Math.round(shownWidth * (perf?.ratio() ?? Math.min(2, devicePixelRatio || 1)));
    if (!size || (!now && !fontsSettled)) return;
    const key = size + (fontsSettled ? '' : ' before the lettering');
    if (built === key) return;
    if (!now && wheelShowing()) return;   // a new size waits for the next visit
    if (building?.key !== key) building = { key, steps: paintSteps(size), queued: false };
    const job = building;
    if (now) {
      while (job.steps.length) job.steps.shift()();
    } else if (!job.queued) {
      job.queued = true;
      const next = deadline => {
        if (building !== job) return;
        if (wheelShowing()) { job.queued = false; return; }
        do job.steps.shift()();
        while (job.steps.length && deadline?.timeRemaining?.() > 8);
        if (job.steps.length) quiet(next);
        else prepare();
      };
      quiet(next);
      return;
    }
    if (!job.steps.length) {
      building = null;
      built = key;
    }
  }
  new ResizeObserver(([entry]) => {
    shownWidth = entry.contentRect.width;
    if (built) prepare();
  }).observe(wheelWindow);
  perf?.onChange(() => { if (built) prepare(); });
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail === slide) prepare();
  });
  frame.addEventListener('slidehidden', ({detail}) => {
    if (detail !== slide || slide.classList.contains('active')) return;
    // Held at its end, the spin kept the wheel a layer of its own after the chapter. A visit back starts it over or
    // shows the result (slideenter), and lets both animations go either way.
    spin?.cancel();
    kicks?.cancel();
    spin = kicks = null;
    building = null;
    built = '';
    for (const surface of [canvas, rim, glint, pieces?.before, pieces?.after, pieces?.over]) {
      if (surface) surface.width = surface.height = 0;
    }
    pieces = null;
  });
  document.fonts.load('italic 900 46px Barlow').catch(() => {}).then(() => {
    fontsSettled = true;
    if (!built) return;
    if (wheelShowing()) prepare(true);   // drawn before the lettering arrived: again, with it
    else prepare();
  });

  // The glint crosses the answer's segment after the wheel stops; halfway across, the segment turns to the answer.
  // It is drawn at the level's frame rate, and the page is asked only for the frames it is drawn on (perf.js, loop).
  const frames = perf.loop('action');
  function drawGlint(elapsed) {
    const { scale, x, y, width, height, before, after, over } = pieces;
    const glow = (elapsed - shineStart) / shineDuration;
    glintCtx.setTransform(1, 0, 0, 1, 0, 0);
    glintCtx.clearRect(0, 0, width, height);
    glintCtx.drawImage(elapsed >= answerAt ? after : before, 0, 0);
    if (glow >= 0 && glow < 1) {
      glintCtx.save();
      glintCtx.setTransform(scale, 0, 0, scale, center * scale - x, center * scale - y);
      wedge(glintCtx);
      glintCtx.clip();
      glintCtx.globalCompositeOperation = 'screen';
      const offset = (glow - .5) * center * 1.6;
      const strip = glintCtx.createLinearGradient(offset * .8 - 96, -center * .65 + offset * .6 - 72,
        offset * .8 + 96, -center * .65 + offset * .6 + 72);
      strip.addColorStop(0, '#f6a15300');
      strip.addColorStop(.3, '#ffba6850');
      strip.addColorStop(.47, '#fff0c9ed');
      strip.addColorStop(.54, '#fffff6');
      strip.addColorStop(.65, '#ffd592a0');
      strip.addColorStop(1, '#f6a15300');
      glintCtx.fillStyle = strip;
      glintCtx.fillRect(-center, -center, center * 2, center);
      glintCtx.restore();
    }
    glintCtx.drawImage(over, 0, 0);
    // Cut once to the segment, so its edges blend with the wheel below as the wheel's own drawing did.
    glintCtx.save();
    glintCtx.setTransform(scale, 0, 0, scale, center * scale - x, center * scale - y);
    glintCtx.globalCompositeOperation = 'destination-in';
    wedge(glintCtx);
    glintCtx.fill();
    glintCtx.restore();
  }
  function shine() {
    if (!pieces || !spin || !playing || !visible()) return;
    const elapsed = spin.currentTime;
    if (elapsed < shineStart) return;
    glint.hidden = false;
    if (elapsed >= shineStart + shineDuration) {
      drawGlint(Math.max(elapsed, answerAt));
      return;
    }
    drawGlint(elapsed);
    frames.next(shine);
  }

  // ---------- The chapter ----------
  let playing = false, spin = null, kicks = null, timer = 0, nextCue = 0;
  function stopSpin() {
    clearTimeout(timer);
    frames.stop();
    timer = 0;
  }
  // What the spin sets off, when its time on the wheel's clock comes. A sound that comes up late (the phone was busy)
  // is left out rather than played in a bunch with the next ones.
  function runCues() {
    timer = 0;
    if (!spin || !playing || !visible()) return;
    const elapsed = spin.currentTime;
    while (playing && nextCue < cues.length && cues[nextCue].at <= elapsed + 2) {
      const cue = cues[nextCue++];
      if (cue.run) cue.run();
      else if (elapsed - cue.at < 60) cue.sound();
    }
    if (playing && nextCue < cues.length) timer = setTimeout(runCues, cues[nextCue].at - elapsed);
  }

  function revealResult(returning = false) {
    if (!returning && slide.dataset.fanPhase !== 'landed') window.sound?.crowdCue?.('fanType', slide, { skipped:true });
    const from = !returning && slide.dataset.fanPhase === 'landed' && !reduced.matches ? title.getBoundingClientRect() : null;
    playing = false;
    stopSpin();
    if (returning) {
      spin?.cancel();
      kicks?.cancel();
      spin = kicks = null;
    }
    slide.classList.toggle('is-fan-returning', returning);
    slide.dataset.fanPhase = 'result';
    stage.setAttribute('aria-hidden', 'true');
    result.hidden = false;
    if (returning) {
      titleMove?.cancel();
    } else if (from) {
      const to = title.getBoundingClientRect();
      const dx = (from.left + from.right - to.left - to.right) / 2;
      const dy = (from.top + from.bottom - to.top - to.bottom) / 2;
      titleMove = title.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` },
        { transform: 'none' },
      ], { duration: 580, easing: 'cubic-bezier(.22,.7,.22,1)' });
    } else if (!reduced.matches) {
      titleMove = title.animate([{ opacity:0 }, { opacity:1 }], { duration:360, easing:'ease-out' });
    }
    if (slide.classList.contains('active')) {
      announcement.textContent = `Your fan type is ${name}`;
      slide.dispatchEvent(new CustomEvent('chapterreveal', { bubbles:true, detail:.65 }));
    }
  }

  const visible = () => shown && slide.classList.contains('active') && !frame.classList.contains('paused') && !document.hidden;
  const cutReady = () => !slide.classList.contains('has-current-cut') || slide.style.getPropertyValue('--cut-content-visibility') === 'visible';

  function begin() {
    if (reduced.matches || !ctx) { revealResult(); return; }
    prepare(true);
    slide.dataset.fanPhase = 'spinning';
    spin = canvas.animate(turnFrames, { duration: resultAt, fill: 'forwards' });
    kicks = pointer.animate(kickFrames, { duration: resultAt });
    nextCue = 0;
    runCues();
  }

  function sync() {
    // The drum beats only while the wheel turns: left beating, it went on under the chapters after this one.
    drum.classList.toggle('is-held', !(playing && visible()));
    if (playing && visible()) {
      if (slide.dataset.fanPhase === 'waiting') {
        if (cutReady()) begin();
        return;
      }
      if (!spin) return;
      spin.play();
      kicks.play();
      if (!timer) runCues();
      if (!frames.pending && slide.dataset.fanPhase !== 'spinning') shine();
    } else {
      spin?.pause();
      kicks?.pause();
      stopSpin();
    }
  }
  // The story's clock lets the chapter's own picture in once the cut into it has played this far.
  new MutationObserver(() => {
    if (slide.dataset.fanPhase === 'waiting') sync();
  }).observe(slide, { attributeFilter:['style'] });

  function startSpin() {
    stopSpin();
    spin?.cancel();
    kicks?.cancel();
    spin = kicks = null;
    playing = true;
    titleMove?.cancel();
    slide.dataset.fanPhase = 'waiting';
    stage.removeAttribute('aria-hidden');
    result.hidden = true;
    glint.hidden = true;
    announcement.textContent = '';
    canvas.style.rotate = `${startAngle}deg`;
  }
  window.storyTheme.watchSceneVisibility(slide, visible => {
    if (!visible && shown) {
      titleMove?.cancel();
      playing = false;
    }
    shown = visible;
    sync();
  });
  frame.addEventListener('slideenter', ({ detail }) => {
    const arriving = detail === slide && !onFanChapter;
    onFanChapter = detail === slide;
    if (!arriving) return;
    // The winning name first appears at 'landed'. Until then a new visit gets
    // a full spin, even if the outgoing slide was still visible when it reversed.
    if (slide.dataset.fanPhase === 'landed' || slide.dataset.fanPhase === 'result') revealResult(true);
    else startSpin();
    sync();
  });
  new MutationObserver(() => {
    if (!frame.classList.contains('is-picking') || !slide.dataset.fanPhase) return;
    onFanChapter = playing = false;
    stopSpin();
    titleMove?.cancel();
    delete slide.dataset.fanPhase;
    slide.classList.remove('is-fan-returning');
    stage.removeAttribute('aria-hidden');
    result.hidden = true;
    announcement.textContent = '';
  }).observe(frame, { attributeFilter:['class'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => {
    if (playing && reduced.matches && visible()) revealResult();
    sync();
  });
})();
