(() => {
  const slide = document.querySelector('.s-fan');
  if (!slide) return;
  const frame = slide.closest('.frame');
  const season = window.footballSeason;
  const title = slide.querySelector('.fan-result h2');
  const name = title.textContent;
  const colors = season.colors;
  const canvas = slide.querySelector('.fan-wheel');
  const ctx = canvas.getContext('2d');
  const rim = slide.querySelector('.fan-wheel-rim');
  const rimCtx = rim.getContext('2d');
  const center = canvas.width / 2;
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
  const startAngle = -segment * .65;
  const endAngle = 4 * 360;
  const spinStart = 180;
  const drumStart = 550;
  const spinEnd = 4080;
  const shineStart = spinEnd + 110;
  const shineDuration = 540;
  const answerAt = shineStart + shineDuration / 2;
  const resultAt = 5340;
  let raf = 0, previous = null, elapsed = 0, playing = false;
  let lastPeg = -1, lastTickAt = -1000, nextDrum = drumStart;
  let titleMove;
  let onFanChapter = false;

  if (rimCtx) {
    const brass = rimCtx.createLinearGradient(0, 0, 0, rim.height);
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
  }

  function drawWheel() {
    if (!ctx) return;
    const step = Math.PI * 2 / types.length;
    const revealed = elapsed >= answerAt;
    const shine = (elapsed - shineStart) / shineDuration;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(center, center);
    function disk(radius, fill) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    disk(faceRadius + 2, '#19161d');

    types.forEach((type, index) => {
      ctx.save();
      ctx.rotate(index * step);
      const face = ctx.createLinearGradient(0, -faceRadius, 0, -center * .15);
      face.addColorStop(0, index === 0 && revealed ? colors.accent : index % 2 ? '#2b2938' : colors.red);
      face.addColorStop(1, index % 2 ? '#10111a' : colors.deep);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, faceRadius - 14, -Math.PI / 2 - step / 2, -Math.PI / 2 + step / 2);
      ctx.closePath();
      ctx.fillStyle = face;
      ctx.fill();
      ctx.strokeStyle = '#19161d';
      ctx.lineWidth = 4;
      ctx.stroke();

      const words = index === 0 && !revealed ? ['???'] : type.toUpperCase().split(/ (?=[^ ]+$)/);
      ctx.fillStyle = colors.paper;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `italic 900 ${words.length === 1 ? 68 : 46}px Barlow, sans-serif`;
      ctx.shadowColor = '#000a';
      ctx.shadowBlur = 5;
      words.forEach((word, line) => ctx.fillText(word, 0, -center * .65 + (line - (words.length - 1) / 2) * 45, center * .46));
      if (index === 0 && shine >= 0 && shine < 1) {
        ctx.clip();
        ctx.shadowBlur = 0;
        ctx.globalCompositeOperation = 'screen';
        const offset = (shine - .5) * center * 1.6;
        const strip = ctx.createLinearGradient(offset * .8 - 96, -center * .65 + offset * .6 - 72,
          offset * .8 + 96, -center * .65 + offset * .6 + 72);
        strip.addColorStop(0, '#f6a15300');
        strip.addColorStop(.3, '#ffba6850');
        strip.addColorStop(.47, '#fff0c9ed');
        strip.addColorStop(.54, '#fffff6');
        strip.addColorStop(.65, '#ffd592a0');
        strip.addColorStop(1, '#f6a15300');
        ctx.fillStyle = strip;
        ctx.fillRect(-center, -center, center * 2, center);
      }
      ctx.restore();
    });

    for (let i = 0; i < types.length; i++) {
      ctx.save();
      ctx.rotate((i + .5) * step);
      ctx.translate(0, -faceRadius + 19);
      disk(11, '#19161d');
      disk(7, '#9b7b59');
      ctx.restore();
    }
    disk(center * .175, '#19161d');
    disk(center * .156, '#6d5745');
    disk(center * .143, '#24202a');
    ctx.restore();
  }

  function revealResult(returning = false) {
    const from = !returning && slide.dataset.fanPhase === 'landed' && !reduced.matches ? title.getBoundingClientRect() : null;
    playing = false;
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

  let shown = false;
  const visible = () => shown && slide.classList.contains('active') && !frame.classList.contains('paused') && !document.hidden;
  const cutReady = () => !slide.classList.contains('has-current-cut') || slide.style.getPropertyValue('--cut-content-visibility') === 'visible';

  function advance(now) {
    raf = 0;
    if (!playing || !visible()) { previous = null; return; }
    if (slide.dataset.fanPhase === 'waiting' && !cutReady()) { raf = requestAnimationFrame(advance); return; }
    if (reduced.matches || !ctx) { revealResult(); return; }
    if (slide.dataset.fanPhase === 'waiting') slide.dataset.fanPhase = 'spinning';
    if (previous !== null) elapsed += Math.min(now - previous, 50);
    previous = now;

    const progress = Math.max(0, Math.min(1, (elapsed - spinStart) / (spinEnd - spinStart)));
    const eased = 1 - (1 - progress) ** 2.72;
    const angle = startAngle + (endAngle - startAngle) * eased;
    canvas.style.rotate = `${angle}deg`;
    const peg = Math.floor(angle / segment + .5);
    if (peg !== lastPeg) {
      lastPeg = peg;
      if (progress > 0) {
        lastTickAt = elapsed;
        window.sound?.tick(pointer);
      }
    }
    const recoil = (elapsed - lastTickAt) / 105;
    pointer.style.rotate = `${recoil < 1 ? -20 * Math.sin(recoil * Math.PI) * (1 - recoil * .35) : 0}deg`;

    if (elapsed >= nextDrum && elapsed < spinEnd) {
      window.sound?.fanDrum(drum);
      nextDrum = elapsed + 86 - progress * 26;
    }
    if (elapsed >= shineStart && slide.dataset.fanPhase === 'spinning') {
      slide.dataset.fanPhase = 'shine';
    }
    if (elapsed >= answerAt && slide.dataset.fanPhase === 'shine') {
      slide.dataset.fanPhase = 'landed';
      result.hidden = false;
      window.sound?.land(pointer, 100);
    }
    if (elapsed >= shineStart && elapsed < shineStart + shineDuration + 50) drawWheel();
    if (elapsed >= resultAt) revealResult();
    else raf = requestAnimationFrame(advance);
  }

  function sync() {
    if (playing && visible()) {
      if (!raf) raf = requestAnimationFrame(advance);
    } else {
      cancelAnimationFrame(raf);
      raf = 0;
      previous = null;
    }
  }

  function startSpin() {
    playing = true;
    elapsed = 0;
    previous = null;
    lastPeg = -1;
    lastTickAt = -1000;
    nextDrum = drumStart;
    titleMove?.cancel();
    slide.dataset.fanPhase = 'waiting';
    stage.removeAttribute('aria-hidden');
    result.hidden = true;
    announcement.textContent = '';
    canvas.style.rotate = `${startAngle}deg`;
    pointer.style.rotate = '0deg';
    drawWheel();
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
  document.fonts.load('italic 900 46px Barlow').then(() => {
    if (playing) drawWheel();
  }).catch(() => {});
})();
