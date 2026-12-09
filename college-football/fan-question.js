// One question (fan-question.css): an optional question after the fan type, asking which of the school's
// other teams the fan would like to see at home next. The choices are the team's (fanQuestion.choices), with
// "None right now" and Skip always offered, so an explicit no reads apart from a question passed over.
//
// The preview keeps the answer on the page. Each answer or skip is also announced as a fanquestionanswer event,
// carrying the wording and the choices shown with the time, for a release to record against the recipient's ID.
(() => {
  const slide = document.querySelector('.s-question');
  if (!slide) return;
  const season = window.footballSeason;
  const fan = window.footballFan ?? {};
  const choices = (Array.isArray(season.fanQuestion?.choices) ? season.fanQuestion.choices : [])
    .filter(choice => typeof choice?.id === 'string' && choice.id && !['none', 'skipped'].includes(choice.id) &&
      typeof choice.label === 'string' && choice.label.trim())
    .slice(0, 3);
  // A shared link shows someone else's recap. The question, and its answer, belong to the recipient.
  const sharedLink = new URLSearchParams(location.search).has('s');
  if (!choices.length || sharedLink) {
    slide.remove();
    return;
  }

  const frame = slide.closest('.frame');
  const base = document.currentScript.src;
  const team = season.shortTeam || season.team;
  const name = season.mascot || team;   // the rows and the crossing name: Cougars, Thunderbirds
  const prompt = season.fanQuestion.prompt?.trim() || `Which ${team} team’s home games would you like to see next?`;
  const shown = [...choices.map(({ id, label }) => ({ id, label: label.trim() })), { id: 'none', label: 'None right now' }];

  slide.querySelector('.question-sweep').textContent = name;
  slide.querySelector('.question-prompt').textContent = prompt;
  const emblem = season.artwork?.openingEmblem || season.artwork?.emblem;
  const mark = slide.querySelector('.question-front-mark');
  if (emblem) {
    const image = document.createElement('img');
    image.alt = '';
    image.decoding = 'async';
    image.src = new URL(emblem, base).href;
    image.addEventListener('error', () => { mark.textContent = team; }, { once:true });
    mark.append(image);
  } else mark.textContent = team;

  const check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const list = slide.querySelector('.question-choices');
  const buttons = shown.map(({ id, label }, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'question-choice';
    button.dataset.choice = id;
    button.setAttribute('aria-pressed', 'false');
    button.style.setProperty('--choice', index);
    button.innerHTML = check;
    button.append(label);
    return button;
  });
  list.append(...buttons);

  // ---------- The rows ----------
  // Nine rows of the name, each a strip of copies long enough to drift one copy's width without showing an end.
  // The drift keeps one pace across the screen, whatever the name's length.
  const ROWS = 9, PACE = 7;   // the drift, in hundredths of the screen's width a second (cqw/s)
  const rows = slide.querySelector('.question-rows');
  const strips = Array.from({ length: ROWS }, (_, row) => {
    const line = document.createElement('div');
    const dir = row % 2 ? 1 : -1;   // the top row scrawls in from the right and drifts left, the next the other way
    line.className = 'question-row';
    line.dataset.dir = dir;
    line.style.cssText = `--row:${row};--dir:${dir}`;
    const strip = document.createElement('div');
    strip.className = 'question-strip';
    line.append(strip);
    rows.append(line);
    return strip;
  });
  let copies = 0;
  function layRows() {
    const width = slide.clientWidth;
    if (!width) return;
    const unit = strips[0].firstElementChild.offsetWidth;
    if (!unit) return;
    // The strip covers the screen, the edge past it, and one more copy for the drift
    const needed = Math.max(2, Math.ceil(width * 1.3 / unit) + 1);
    if (needed !== copies) fillRows(needed);
    slide.style.setProperty('--q-drift', `${(unit / width * 100 / PACE).toFixed(2)}s`);
  }
  // Each row starts the name at a different letter, so the words don't line up down the screen. Turning the text
  // rather than offsetting the drift keeps each row's end where its scrawl begins.
  const phrase = name + ' ';
  function fillRows(count) {
    copies = count;
    slide.style.setProperty('--q-copies', count);
    strips.forEach((strip, row) => {
      const at = Math.round((row * .618) % 1 * phrase.length);
      const text = phrase.slice(at) + phrase.slice(0, at);
      strip.replaceChildren(...Array.from({ length: count }, () => {
        const copy = document.createElement('span');
        copy.textContent = text;
        return copy;
      }));
    });
  }
  fillRows(3);
  new ResizeObserver(layRows).observe(slide);
  document.fonts?.load('900 100px Barlow').then(layRows, layRows);

  // ---------- The answer ----------
  const card = slide.querySelector('.question-card');
  const thanks = slide.querySelector('.question-thanks');
  const skip = slide.querySelector('.question-skip');
  let answered = null;
  function report(answer) {
    slide.dispatchEvent(new CustomEvent('fanquestionanswer', { bubbles:true, detail: {
      school: season.slug,
      season: season.season,
      recipient: fan.id ?? null,
      prompt,
      choices: shown.map(({ id, label }) => ({ id, label })),
      answer,
      at: new Date().toISOString(),
    } }));
  }
  list.addEventListener('click', event => {
    const button = event.target.closest('.question-choice');
    if (!button || button.dataset.choice === answered) return;
    answered = button.dataset.choice;
    buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    card.classList.add('is-answered');
    const choice = choices.find(({ id }) => id === answered);
    const parts = ['Thanks for letting us know.'];
    if (choice?.url) {
      const offer = document.createElement('a');
      offer.className = 'question-offer';
      offer.href = choice.url;
      offer.target = '_blank';
      offer.rel = 'noopener';
      offer.textContent = 'See home games';
      offer.setAttribute('aria-label', `See ${choice.label.trim()} home games`);
      parts.push(offer);
    }
    thanks.replaceChildren(...parts);
    skip.textContent = 'Continue';
    window.sound?.effect?.('pop', button);
    report(answered);
    slide.dispatchEvent(new CustomEvent('chapterreveal', { bubbles:true, detail:.9 }));   // app.js: point the way on
  });
  skip.addEventListener('click', () => {
    if (!answered) report('skipped');
    frame.querySelector('.chapter-next')?.click();
  });
})();
