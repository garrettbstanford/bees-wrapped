// The donor series at the end of the recap: a short thank-you, the recipient's club card, then a members-only
// locker room to look around, by turning the phone or swiping, with three gifts in it.
(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const frame = document.getElementById('frame');
  const note = frame.querySelector('.supporter-note');
  const cardSlide = frame.querySelector('.s-club');
  const locker = frame.querySelector('.s-locker');
  if (!note || !cardSlide || !locker) return;
  const club = season.donorClub;
  const member = fan.donorClub;
  // Temporary: the opening's "Donor screens" button starts the story at the series, for review.
  const previewButton = frame.querySelector('.donor-preview');
  // Only a recipient the team's records show in its club sees the series.
  if (!club?.name || !member) {
    for (const slide of [note, cardSlide, locker, previewButton]) slide?.remove();
    return;
  }
  // The chapter dots start the story from the opening at their slide (app.js), so the button presses the note's.
  previewButton?.addEventListener('click', () => {
    const index = [...frame.querySelectorAll('.slide')].indexOf(note);
    frame.querySelectorAll('.seg')[index]?.click();
  });
  const base = document.currentScript.src;
  const asset = path => path ? new URL(path, base).href : '';
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

  // ---------- The thank-you ----------
  // Past the "Psst!", the lines scrawl in a word at a time, each word's letters rising in one after another, lit in
  // the team accent, and settling (donor-club.css). A card's lines share one clock, so its second line follows the
  // first. A screen reader reads each line whole, from a hidden copy.
  const LETTER = 22, WORD = 55, LINE = 180;   // ms from one letter, word or line to the next
  for (const beat of note.querySelectorAll('.supporter-beat')) {
    let at = 0;
    for (const line of beat.querySelectorAll('[data-words]')) {
      const said = document.createElement('span');
      said.className = 'supporter-said';
      said.textContent = line.textContent.replace(/\s+/g, ' ').trim();
      (function split(node) {
        for (const child of [...node.childNodes]) {
          if (child.nodeType !== Node.TEXT_NODE) { split(child); continue; }
          const words = document.createDocumentFragment();
          for (const part of child.textContent.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) { words.append(' '); continue; }
            const word = document.createElement('span');
            word.className = 'supporter-word';
            word.setAttribute('aria-hidden', 'true');
            for (const character of part) {
              const letter = document.createElement('span');
              letter.className = 'supporter-char';
              letter.style.setProperty('--at', `${at}ms`);
              letter.textContent = character;
              word.append(letter);
              at += LETTER;
            }
            at += WORD;
            words.append(word);
          }
          child.replaceWith(words);
        }
      })(line);
      line.prepend(said);
      at += LINE;
    }
  }
  let noteLength = 0, currentBeat = null;
  const beats = [...note.querySelectorAll('.supporter-beat')].map(element => {
    const startsAt = noteLength;
    noteLength += Number(element.dataset.duration);
    return { element, startsAt, endsAt:noteLength };
  });
  note.dataset.duration = noteLength;
  // app.js paints the note as its clock runs.
  window.storyTheme.paintSupporterNote = elapsed => {
    const beat = beats.find(item => elapsed < item.endsAt) ?? beats.at(-1);
    if (beat === currentBeat) return;
    for (const item of beats) {
      item.element.classList.toggle('is-leaving', item === currentBeat);
      item.element.classList.toggle('is-showing', item === beat);
      item.element.setAttribute('aria-hidden', String(item !== beat));
    }
    currentBeat = beat;
  };

  // ---------- The club card ----------
  const level = club.levels?.find(item => item.id === member.level) ?? { label: member.level };
  const holder = fan.recipientType === 'company' ? fan.name?.trim() :
    fan.name?.trim() || [fan.firstName, fan.lastName].filter(Boolean).join(' ').trim();
  const shortName = club.shortName || club.name;
  const fill = {
    name: club.name,
    shortName,
    member: holder,
    level: level.label,
    since: member.since,
    membersOnly: `${shortName} members only`,
  };
  frame.querySelectorAll('[data-club]').forEach(el => { el.textContent = fill[el.dataset.club] ?? ''; });
  cardSlide.querySelector('.club-card-holder').hidden = !holder;
  if (level.color) cardSlide.style.setProperty('--club-metal', level.color);
  if (club.logo) frame.style.setProperty('--club-logo', `url("${asset(club.logo)}")`);
  // A long club name steps down a size so it still sets on two lines.
  cardSlide.querySelector('.club-card-name').classList.toggle('is-long', club.name.length > 22);

  // ---------- The locker room ----------
  const room = club.locker ?? {};
  const view = locker.querySelector('.locker-view');
  const pan = locker.querySelector('.locker-pan');
  const photo = locker.querySelector('.locker-photo');
  const gifts = [...locker.querySelectorAll('.locker-gift')];
  const edges = { left: locker.querySelector('.locker-edge-left'), right: locker.querySelector('.locker-edge-right') };
  const hint = locker.querySelector('.locker-hint');
  const hintText = hint.querySelector('span');
  const count = locker.querySelector('.locker-count');
  const sheet = locker.querySelector('.locker-sheet');
  const sheetTitle = sheet.querySelector('#locker-sheet-title');
  const closeButton = sheet.querySelector('.locker-sheet-close');
  const placement = { events:[14, 51], messages:[46.5, 46], footage:[84.5, 52], ...room.gifts };
  const titles = { messages:'From the team', events:'Member events', footage:'Game film' };

  // Any gift without content stays out of the room.
  const messages = buildMessages();
  const events = (club.events ?? []).filter(event => event.title && parseLocal(event.start));
  const footage = club.footage?.url || club.footage?.video ? club.footage : null;
  const available = { messages:messages.length > 0, events:events.length > 0, footage:Boolean(footage) };
  for (const gift of gifts) {
    const name = gift.dataset.gift;
    gift.hidden = !available[name];
    gift.style.setProperty('--x', placement[name][0]);
    gift.style.setProperty('--y', placement[name][1]);
  }
  const shownGifts = gifts.filter(gift => !gift.hidden);
  // The messages gift shows the first few faces in the stack.
  const faces = messages.filter(message => message.photo || message.poster).slice(0, 3);
  locker.querySelector('.locker-gift-stack').append(...faces.map((message, index) => {
    const face = document.createElement('i');
    face.style.setProperty('--photo', `url("${asset(message.poster || message.photo)}")`);
    face.style.setProperty('--n', index - (faces.length - 1) / 2);
    face.style.zIndex = index === Math.floor(faces.length / 2) ? 2 : 1;
    return face;
  }));
  const opened = new Set();
  const countWords = ['No', 'One', 'Two', 'Three', 'Four'];
  function updateCount() {
    const total = shownGifts.length;
    if (!opened.size) count.textContent = `${countWords[total] ?? total} ${total === 1 ? 'gift' : 'gifts'} inside`;
    else if (opened.size < total) count.textContent = `${opened.size} of ${total} opened`;
    else count.textContent = 'All opened';
  }
  updateCount();

  // The photo is fetched once the series begins.
  let photoRequested = false;
  function requestPhoto() {
    if (photoRequested || !room.image) return;
    photoRequested = true;
    photo.src = asset(room.image);
  }

  // `look` runs from 0, the photo's left edge at the screen's left edge, to 1, its right edge at the screen's right.
  // It follows a turn of the phone, a drag and the drag's glide, and the picture eases after it.
  const LOOK_RANGE = 70;   // degrees of turn from one end of the room to the other
  let aspect = 2200 / 1534, viewW = 1, viewH = 1, panW = 1, panH = 1;
  let look = .5, lookY = .5, shown = .5, shownY = .5, velocity = 0, explored = 0;
  let drag = null, dragged = false, loop = 0, lastTime = 0;
  const mainGift = shownGifts.find(gift => gift.classList.contains('is-main')) ?? shownGifts[0];
  const centerOn = gift => gift ? clamp((placement[gift.dataset.gift][0] / 100 * panW - viewW / 2) / Math.max(1, panW - viewW)) : .5;

  function layout() {
    viewW = view.clientWidth || 1;
    viewH = view.clientHeight || 1;
    panH = viewH * 1.08;   // a little over the screen's height, to tilt up and down into
    panW = Math.max(viewW * 1.4, panH * aspect);
    pan.style.width = `${panW}px`;
    pan.style.height = `${panH}px`;
    paint();
  }
  photo.addEventListener('load', () => {
    if (photo.naturalWidth) aspect = photo.naturalWidth / photo.naturalHeight;
    layout();
    locker.classList.add('is-photo-ready');
  });
  new ResizeObserver(layout).observe(view);

  function paint() {
    const x = -shown * (panW - viewW), y = -shownY * (panH - viewH);
    pan.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    let left = false, right = false;
    for (const gift of shownGifts) {
      const at = placement[gift.dataset.gift][0] / 100 * panW + x;
      if (at < viewW * .06) left = true;
      if (at > viewW * .94) right = true;
    }
    edges.left.classList.toggle('is-on', left);
    edges.right.classList.toggle('is-on', right);
  }

  function wake() {
    if (!loop && locker.classList.contains('active')) loop = requestAnimationFrame(step);
  }
  function step(now) {
    loop = 0;
    const dt = Math.min(64, lastTime ? now - lastTime : 16);
    lastTime = now;
    if (!drag && velocity) {
      look += velocity * dt;
      velocity *= Math.exp(-dt / 260);
      if (look <= 0 || look >= 1 || Math.abs(velocity) < 2e-6) velocity = 0;
      look = clamp(look);
    }
    const ease = drag ? 1 : 1 - Math.exp(-dt / (motion.matches ? 90 : 40));
    shown += (look - shown) * ease;
    shownY += (lookY - shownY) * (1 - Math.exp(-dt / 140));
    paint();
    const settled = Math.abs(look - shown) < 1e-4 && Math.abs(lookY - shownY) < 1e-4 && !velocity;
    if (!settled || drag) loop = requestAnimationFrame(step);
    else lastTime = 0;
  }
  function noteExplored(amount) {
    explored += amount;
    if (explored > .18) locker.classList.add('is-explored');
  }

  // A sideways drag anywhere in the room looks around. The story keeps the press (app.js), so the moves come
  // through the frame; an up or down swipe still changes the chapter.
  view.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !locker.classList.contains('active') || !sheet.hidden) return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, look, axis:null, lastX:event.clientX, lastT:event.timeStamp, v:0 };
    dragged = false;
    velocity = 0;
  });
  frame.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy)) drag.axis = 'x';
      else if (Math.abs(dy) >= 12) drag.axis = 'y';
    }
    if (drag.axis !== 'x') return;
    dragged = true;
    const travel = Math.max(1, panW - viewW);
    const before = look;
    look = clamp(drag.look - dx / travel);
    noteExplored(Math.abs(look - before));
    const dt = event.timeStamp - drag.lastT;
    if (dt > 0) drag.v = drag.v * .4 + (-(event.clientX - drag.lastX) / travel / dt) * .6;
    drag.lastX = event.clientX;
    drag.lastT = event.timeStamp;
    wake();
  });
  function endDrag(event) {
    if (drag?.id !== event.pointerId) return;
    if (drag.axis === 'x' && event.type === 'pointerup' && event.timeStamp - drag.lastT < 80 && motion.matches) velocity = drag.v;
    drag = null;
    wake();
  }
  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);

  // Turning the phone. iOS asks first, from a tap: the hint, a gift, or the first touch in the room.
  const orientation = window.DeviceOrientationEvent;
  const asks = typeof orientation?.requestPermission === 'function';
  let motionState = asks ? 'unasked' : 'listening', sensed = false, lastHeading = null;
  if (orientation && !asks) addEventListener('deviceorientation', turn);
  function askForMotion() {
    if (motionState !== 'unasked') return;
    motionState = 'asking';
    orientation.requestPermission().then(answer => {
      motionState = answer === 'granted' ? 'listening' : 'declined';
      if (motionState === 'listening') addEventListener('deviceorientation', turn);
      updateHint();
    }, () => {
      motionState = 'declined';
      updateHint();
    });
  }
  // The compass direction the back of the phone faces (W3C Device Orientation, example 9), so a turn reads
  // the same however far the phone leans. Held flat it has no direction.
  function heading({ alpha, beta, gamma }) {
    const rad = Math.PI / 180;
    const cX = Math.cos(beta * rad), sX = Math.sin(beta * rad);
    const cY = Math.cos(gamma * rad), sY = Math.sin(gamma * rad);
    const cZ = Math.cos(alpha * rad), sZ = Math.sin(alpha * rad);
    const vx = -cZ * sY - sZ * sX * cY;
    const vy = -sZ * sY + cZ * sX * cY;
    if (Math.hypot(vx, vy) < .35) return null;
    return Math.atan2(vx, vy) / rad;
  }
  function turn(event) {
    if (event.alpha == null || event.beta == null || event.gamma == null) return;
    if (!sensed) {
      sensed = true;
      updateHint();
    }
    if (!locker.classList.contains('active') || !sheet.hidden) {
      lastHeading = null;
      return;
    }
    const now = heading(event);
    if (now == null) {
      lastHeading = null;
      return;
    }
    if (lastHeading != null && !drag) {
      const delta = ((now - lastHeading + 540) % 360) - 180;
      const before = look;
      look = clamp(look + delta / LOOK_RANGE);
      if (look !== before) velocity = 0;
      noteExplored(Math.abs(look - before));
    }
    lastHeading = now;
    // Tipping the top back looks up the walls; tipping it forward looks at the floor.
    lookY = clamp(.5 - (event.beta - 78) / 44);
    wake();
  }
  // WebKit counts the end of a touch as the tap that may ask.
  locker.addEventListener('touchend', askForMotion, { passive:true });

  const coarse = matchMedia('(pointer: coarse)');
  function updateHint() {
    const unasked = motionState === 'unasked' && coarse.matches;
    hintText.textContent = sensed ? 'Move your phone or swipe to look around' :
      unasked ? 'Tap here, then move your phone' :
      coarse.matches ? 'Swipe to look around' : 'Drag to look around';
    hint.classList.toggle('is-motion', sensed || unasked);
  }
  updateHint();
  hint.addEventListener('click', () => {
    if (motionState === 'unasked') {
      askForMotion();
      return;
    }
    // Without the sensor, the hint shows the way by gliding toward the nearest gift off screen.
    if (!sensed && motion.matches) {
      const next = shownGifts.map(centerOn).find(at => Math.abs(at - look) > .12);
      if (next != null) {
        velocity = 0;
        look = next;
        wake();
      }
    }
  });

  // ---------- The gifts ----------
  const bodies = Object.fromEntries([...sheet.querySelectorAll('[data-body]')].map(body => [body.dataset.body, body]));
  let returnFocus = null;
  for (const gift of gifts) gift.addEventListener('click', event => {
    if (dragged && event.detail) return;   // the end of a look around, not a tap
    askForMotion();
    openGift(gift.dataset.gift, gift, !event.detail);
  });
  function openGift(name, from, byKeyboard) {
    returnFocus = from;
    sheetTitle.textContent = titles[name];
    for (const [key, body] of Object.entries(bodies)) body.hidden = key !== name;
    sheet.hidden = false;
    sheet.dataset.gift = name;
    void sheet.offsetWidth;
    sheet.classList.add('is-open');
    frame.classList.add('is-locker-sheet');
    if (!opened.has(name)) {
      opened.add(name);
      from.classList.add('is-opened');
      updateCount();
    }
    locker.classList.add('is-explored');
    if (name === 'messages') showMessage(0, false);
    // From the keyboard, focus moves into the gift. A tap leaves it where it is, so no focus ring appears.
    if (byKeyboard) closeButton.focus({ preventScroll:true });
  }
  function closeSheet(immediately = false) {
    if (sheet.hidden) return;
    stopFootage();
    stopMessageVideo();
    frame.classList.remove('is-locker-sheet');
    sheet.classList.remove('is-open');
    const hide = () => { if (!sheet.classList.contains('is-open')) sheet.hidden = true; };
    if (immediately || !motion.matches) hide();
    else setTimeout(hide, 280);
    if (sheet.contains(document.activeElement)) returnFocus?.focus({ preventScroll:true });
    lastHeading = null;   // pick the turn up again from wherever the phone now faces
  }
  closeButton.addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', event => { if (event.target === sheet) closeSheet(); });
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      closeSheet();
    }
  });

  // Messages: a stack of cards, the top one read first.
  const stack = bodies.messages.querySelector('.locker-messages');
  const nextMessage = bodies.messages.querySelector('.locker-messages-next');
  const messageCount = bodies.messages.querySelector('.locker-messages-count');
  const cards = messages.map((message, index) => {
    const card = document.createElement('article');
    card.className = 'locker-message';
    card.setAttribute('aria-label', `Message ${index + 1} of ${messages.length}, from ${message.name}`);
    const media = document.createElement('div');
    media.className = 'locker-message-media';
    if (message.video) {
      const video = document.createElement('video');
      video.src = asset(message.video);
      video.poster = asset(message.poster || message.photo);
      video.playsInline = true;
      video.preload = 'none';
      video.controls = true;
      media.append(video);
      card.classList.add('has-video');
    } else if (message.photo) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.dataset.src = asset(message.photo);
      if (message.focus) image.style.objectPosition = `${message.focus[0] * 100}% ${message.focus[1] * 100}%`;
      media.append(image);
    }
    card.append(media);
    if (club.sample) {
      const sample = document.createElement('span');
      sample.className = 'locker-message-sample';
      sample.textContent = message.video ? 'Sample video' : 'Sample message';
      card.append(sample);
    }
    if (message.quote && !message.video) {
      const quote = document.createElement('blockquote');
      quote.textContent = `“${message.quote}”`;
      card.append(quote);
    }
    const from = document.createElement('footer');
    const name = document.createElement('strong');
    name.textContent = message.name;
    const role = document.createElement('span');
    role.textContent = message.role;
    from.append(name, role);
    card.append(from);
    stack.append(card);
    return card;
  });
  let topCard = 0;
  function showMessage(index, animate = true) {
    stopMessageVideo();
    const total = cards.length;
    const leaving = cards[topCard];
    topCard = (index + total) % total;
    cards.forEach((card, i) => {
      const depth = (i - topCard + total) % total;
      card.style.setProperty('--depth', depth);
      card.style.zIndex = total - depth;
      card.inert = depth !== 0;
      card.setAttribute('aria-hidden', String(depth !== 0));
      card.classList.toggle('is-back', depth > 2);
      if (depth <= 1) card.querySelector('img[data-src]')?.setAttribute('src', card.querySelector('img').dataset.src);
    });
    if (animate && leaving && motion.matches && total > 1) {
      leaving.classList.remove('is-tossed');
      void leaving.offsetWidth;
      leaving.classList.add('is-tossed');
    }
    messageCount.textContent = `${topCard + 1} of ${total}`;
    nextMessage.hidden = total < 2;
  }
  for (const card of cards) card.addEventListener('animationend', () => card.classList.remove('is-tossed'));
  nextMessage.addEventListener('click', () => showMessage(topCard + 1));
  // A sideways flick on the top card moves it to the back.
  let flick = null;
  stack.addEventListener('pointerdown', event => {
    if (event.isPrimary && !event.target.closest('video')) flick = { id:event.pointerId, x:event.clientX, y:event.clientY };
  });
  frame.addEventListener('pointermove', event => {
    if (flick?.id !== event.pointerId) return;
    const dx = event.clientX - flick.x;
    if (Math.abs(dx) <= Math.abs(event.clientY - flick.y)) return;
    const card = cards[topCard];
    card.classList.add('is-dragging');
    card.style.setProperty('--drag', `${dx}px`);
    card.style.setProperty('--drag-turn', `${dx / 22}deg`);
  });
  function endFlick(event) {
    if (flick?.id !== event.pointerId) return;
    const dx = event.clientX - flick.x, dy = event.clientY - flick.y;
    const card = cards[topCard];
    card.classList.remove('is-dragging');
    card.style.removeProperty('--drag-turn');
    flick = null;
    if (!(event.type === 'pointerup' && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy))) {
      card.style.removeProperty('--drag');
      return;
    }
    card.style.setProperty('--toss', Math.sign(dx));
    showMessage(topCard + 1);
    // The tossed card leaves from where the finger let it go.
    card.addEventListener('animationend', () => {
      card.style.removeProperty('--drag');
      card.style.removeProperty('--toss');
    }, { once:true });
    if (!card.classList.contains('is-tossed')) card.style.removeProperty('--drag');
  }
  frame.addEventListener('pointerup', endFlick);
  frame.addEventListener('pointercancel', endFlick);
  for (const video of stack.querySelectorAll('video')) {
    video.addEventListener('play', () => window.sound?.highlight(locker, true));
    video.addEventListener('pause', () => window.sound?.highlight(locker, false));
  }
  function stopMessageVideo() {
    for (const video of stack.querySelectorAll('video')) if (!video.paused) video.pause();
  }

  // Member events, as a calendar file holding all of them.
  const list = bodies.events.querySelector('.locker-events');
  const dayFormat = new Intl.DateTimeFormat('en-US', { weekday:'short' });
  const monthFormat = new Intl.DateTimeFormat('en-US', { month:'short' });
  const timeFormat = new Intl.DateTimeFormat('en-US', { hour:'numeric', minute:'2-digit' });
  function parseLocal(value) {
    const parts = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value ?? '');
    if (!parts) return null;
    const [, y, m, d, h, min] = parts.map(Number);
    return new Date(y, m - 1, d, h || 0, min || 0);
  }
  for (const event of events) {
    const start = parseLocal(event.start);
    const timed = /T/.test(event.start);
    const item = document.createElement('li');
    const date = document.createElement('time');
    date.className = 'locker-event-date';
    date.dateTime = event.start;
    const month = document.createElement('span');
    month.textContent = monthFormat.format(start);
    const day = document.createElement('b');
    day.textContent = start.getDate();
    date.append(month, day);
    const about = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = event.title;
    const when = document.createElement('span');
    when.textContent = [dayFormat.format(start), timed && timeFormat.format(start), event.location].filter(Boolean).join(' · ');
    about.append(title, when);
    item.append(date, about);
    list.append(item);
  }
  if (club.sample && events.length) {
    const sample = document.createElement('p');
    sample.className = 'locker-sheet-note';
    sample.textContent = 'Sample schedule';
    list.after(sample);
  }
  const calendarButton = bodies.events.querySelector('.locker-calendar');
  calendarButton.addEventListener('click', () => {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const text = value => String(value ?? '').replace(/[\\;,]/g, mark => `\\${mark}`).replace(/\r?\n/g, '\\n');
    // Floating local times: each event keeps the clock time printed on the schedule.
    const when = value => value.length > 10 ? `${value.replace(/[-:]/g, '')}00` : value.replace(/-/g, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Season Wrapped//Member events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${text(`${shortName} member events`)}`];
    events.forEach((event, index) => {
      const allDay = event.start.length <= 10;
      lines.push('BEGIN:VEVENT', `UID:${season.slug}-${season.season}-member-${index}@season-wrapped`, `DTSTAMP:${stamp}`,
        allDay ? `DTSTART;VALUE=DATE:${when(event.start)}` : `DTSTART:${when(event.start)}`);
      if (event.end) lines.push(allDay ? `DTEND;VALUE=DATE:${when(event.end)}` : `DTEND:${when(event.end)}`);
      lines.push(`SUMMARY:${text(event.title)}`);
      if (event.location) lines.push(`LOCATION:${text(event.location)}`);
      lines.push(`DESCRIPTION:${text(event.detail || `For ${club.name} members.`)}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const file = URL.createObjectURL(new Blob([lines.join('\r\n')], { type:'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = file;
    link.download = `${season.slug}-member-events.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(file), 60000);
  });

  // Game film: the poster until it's played.
  const film = bodies.footage.querySelector('.locker-film');
  const filmPlay = film.querySelector('.locker-film-play');
  const filmPlayer = film.querySelector('.locker-film-player');
  if (footage) {
    bodies.footage.querySelector('.locker-film-title').textContent = footage.title ?? '';
    if (footage.poster) film.style.setProperty('--film-poster', `url("${asset(footage.poster)}")`);
    filmPlay.setAttribute('aria-label', `Play ${footage.title || 'game film'}`);
    filmPlay.addEventListener('click', () => {
      let player;
      const youtube = youtubeId(footage.url);
      if (footage.video) {
        player = document.createElement('video');
        player.src = asset(footage.video);
        player.playsInline = true;
        player.controls = true;
        player.autoplay = true;
      } else if (youtube) {
        player = document.createElement('iframe');
        player.title = footage.title || 'Game film';
        player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
        player.allowFullscreen = true;
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        const src = new URL(`https://www.youtube-nocookie.com/embed/${youtube}`);
        src.search = new URLSearchParams({ autoplay:'1', playsinline:'1', enablejsapi:'1', origin:location.origin });
        player.src = src.href;
      } else {
        open(footage.url, '_blank', 'noopener');
        return;
      }
      filmPlayer.replaceChildren(player);
      filmPlayer.hidden = false;
      filmPlay.hidden = true;
      window.sound?.highlight(locker, true);
    });
  }
  function youtubeId(url) {
    try {
      const link = new URL(url);
      if (link.protocol !== 'https:') return '';
      const id = link.hostname === 'youtu.be' ? link.pathname.slice(1) :
        ['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(link.hostname) ?
          link.searchParams.get('v') ?? link.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)$/)?.[1] : '';
      return /^[\w-]{11}$/.test(id ?? '') ? id : '';
    } catch {
      return '';
    }
  }
  function stopFootage() {
    if (filmPlayer.hidden) return;
    filmPlayer.replaceChildren();
    filmPlayer.hidden = true;
    filmPlay.hidden = false;
    if (locker.classList.contains('active')) window.sound?.highlight(locker, false);
  }

  // ---------- Entering and leaving ----------
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail === note || detail === cardSlide || detail === locker) requestPhoto();
    if (detail === note) {
      currentBeat?.element.classList.remove('is-showing');
      currentBeat = null;
      void note.offsetWidth;
      window.storyTheme.paintSupporterNote(0);
    }
    if (detail === locker) {
      layout();
      look = shown = centerOn(mainGift);
      lookY = shownY = .5;
      velocity = 0;
      lastHeading = null;
      lastTime = 0;
      paint();
      wake();
    }
  });
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail !== locker) return;
    filmPlayer.querySelector('video')?.pause();
    window.storyTheme.pauseYouTube(filmPlayer.querySelector('iframe'));
    if (!filmPlayer.hidden) window.sound?.highlight(locker, false);
    stopMessageVideo();
    frame.classList.remove('is-locker-sheet');
    drag = flick = null;
  });
  locker.addEventListener('slidehidden', () => closeSheet(true));

  // The photo's credit joins the stadium's in the media credits.
  const credit = room.credit;
  const stadiumCredit = document.querySelector('#media-credits .photo-credit');
  if (credit?.author && stadiumCredit) {
    const line = stadiumCredit.cloneNode(true);
    line.querySelector('h3').textContent = 'Locker room photo';
    const author = line.querySelector('[data-credit="author"]');
    const license = line.querySelector('[data-credit="license"]');
    author.textContent = credit.author;
    if (credit.source) author.href = credit.source;
    license.textContent = credit.license || '';
    if (credit.licenseUrl) license.href = credit.licenseUrl;
    line.querySelector('[data-credit-license]').hidden = !credit.license;
    line.hidden = false;
    stadiumCredit.after(line);
  }

  function buildMessages() {
    const athletes = new Map((season.athletes ?? []).map(athlete => [athlete.id, athlete]));
    return (club.messages ?? []).map(item => {
      if (item.from === 'coach') {
        return { name:season.coachMessage?.name, role:'Head coach', photo:season.coachMessage?.headshot, ...item };
      }
      const athlete = athletes.get(item.athlete);
      return athlete && { name:athlete.name, role:`#${athlete.number} · ${athlete.position}`, photo:athlete.portrait, ...item };
    }).filter(message => message?.name && (message.quote || message.video));
  }
})();
