function createRecipientWheel(element) {
  let requested = element.textContent.trim();
  let bounds = [];
  let frame = 0;

  function digitSlot(digit) {
    const slot = document.createElement('span');
    slot.className = 'recipient-reel';
    slot.textContent = digit;
    return slot;
  }

  function renderStillDigits() {
    element.replaceChildren(...Array.from(requested, character => /[0-9]/.test(character) ? digitSlot(character) : character));
  }
  renderStillDigits();

  function update(text, animate) {
    if (text === requested) return;
    cancelAnimationFrame(frame);
    const previous = bounds.length ? bounds : requested.match(/[\d,]+/g).map(text => ({
      value: Number(text.replaceAll(',', '')),
      reels: [],
    }));
    requested = text;
    bounds = [];
    if (!animate) {
      renderStillDigits();
      return;
    }

    let rollingPlaces = 0;
    const output = document.createDocumentFragment();
    for (const part of text.split(/([\d,]+)/)) {
      if (!/^\d/.test(part)) {
        output.append(part);
        continue;
      }

      const target = Number(part.replaceAll(',', ''));
      const prior = previous[bounds.length];
      const from = prior?.reels.length
        ? Number(prior.reels.map(reel => reel.shown).join(''))
        : prior?.value ?? target;
      const priorPlaces = new Map(prior?.reels.map(reel => [reel.place, reel]));
      const width = String(target).length;
      const steps = Math.min(Math.abs(target - from), 16);
      const values = Array.from({ length: steps + 1 }, (_, index) =>
        String(steps ? Math.round(from + (target - from) * index / steps) : target).slice(-width).padStart(width, ' ')
      );
      const reels = [];
      bounds.push({ value: target, reels });

      for (let index = 0; index < width; index++) {
        const place = width - index - 1;
        const oldReel = priorPlaces.get(place);
        const digits = values.map(value => value[index]);
        const direction = Math.sign(target - from) || -(oldReel?.direction || -1);
        let strip = digits[0] === digits.at(-1) ? [digits[0]] : digits;
        let start = 0;
        // Resume from the glyphs already on screen when scrubbing changes or reverses direction.
        if (oldReel?.fraction > 0 && oldReel.strip[oldReel.index + 1] !== undefined) {
          const pair = [oldReel.shown, oldReel.strip[oldReel.index + 1]];
          const sameDirection = direction === oldReel.direction;
          if (!sameDirection) pair.reverse();
          start = sameDirection ? oldReel.fraction : 1 - oldReel.fraction;
          strip = [...pair, ...strip.slice(pair.includes(strip[0]) ? 1 : 0)];
          if (strip.at(-1) !== digits.at(-1)) strip.push(digits.at(-1));
        }
        strip = strip.filter((digit, cell) => !cell || digit !== strip[cell - 1]);

        if (index && (width - index) % 3 === 0) output.append(',');
        const slot = digitSlot(strip.length === 1 ? strip[0] : '');
        output.append(slot);
        if (strip.length === 1) {
          reels.push({ place, shown: strip[0] });
          continue;
        }

        const track = document.createElement('span');
        track.className = 'recipient-reel-track';
        const duration = 230 + rollingPlaces++ * 24;
        track.style.setProperty('--recipient-reel-time', `${duration}ms`);
        const glyphs = Array.from({ length: 3 }, () => document.createElement('span'));
        track.append(...glyphs);
        slot.append(track);
        reels.push({ place, strip, track, glyphs, direction, start, duration });
      }
    }
    element.replaceChildren(output);
    const moving = bounds.flatMap(bound => bound.reels).filter(reel => reel.track);
    if (!moving.length) {
      bounds = [];
      return;
    }

    const began = performance.now();
    function tick(now) {
      let complete = true;
      for (const reel of moving) {
        const progress = Math.min(1, (now - began) / reel.duration);
        const destination = reel.strip.length - 1;
        // As in the Block Party score wheel, each reel overshoots by a fraction of a digit.
        const travel = progress < .65
          ? reel.start + (destination + .07 - reel.start) * (1 - (1 - progress / .65) ** 3)
          : destination + .07 * (1 - (progress - .65) / .35) ** 2;
        reel.index = Math.floor(travel);
        reel.shown = reel.strip[reel.index];
        reel.fraction = travel - reel.index;
        reel.glyphs.forEach((glyph, i) => {
          const character = reel.strip[reel.index + (i - 1) * reel.direction] ?? ' ';
          if (glyph.textContent !== character) glyph.textContent = character;
        });
        reel.track.style.transform = `translateY(${-(1 + reel.fraction * reel.direction) * 100 / 3}%)`;
        if (progress < 1) complete = false;
      }
      if (complete) {
        for (const reel of moving) reel.track.replaceWith(reel.strip.at(-1));
        bounds = [];
      } else {
        frame = requestAnimationFrame(tick);
      }
    }
    tick(began);
  }

  return { update };
}
