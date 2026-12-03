function initializePricing() {
  const calculator = document.querySelector('.price-calculator');
  if (!calculator || calculator.dataset.initialized) return;
  calculator.dataset.initialized = 'true';
  const priceDetails = calculator.querySelector('.price-details');
  const sportGrid = calculator.querySelector('.price-teams');
  const buttons = [...sportGrid.querySelectorAll('button[role="checkbox"]')];
  const addButton = sportGrid.querySelector('.add-sport');
  const dialog = document.querySelector('.add-sport-dialog');
  const sportInput = document.querySelector('#custom-sport');
  const viewport = window.visualViewport;
  let dialogFullHeight;
  const example = dialog.querySelector('.sport-example');
  const examples = ['Track & Field', 'Theme Park Pass', 'Movie Theater Membership', 'Streaming Subscription'];
  let exampleTimer;
  let exampleIndex = 0;
  function setScrawlText(element, text) {
    element.replaceChildren(...Array.from(text, (character, index) => {
      if (character === ' ') return document.createTextNode(' ');
      const letter = document.createElement('span');
      letter.style.setProperty('--char-index', index);
      letter.textContent = character;
      return letter;
    }));
  }
  function showExample() {
    if (!dialog.open || sportInput.value) return;
    setScrawlText(example, examples[exampleIndex]);
    exampleIndex = (exampleIndex + 1) % examples.length;
    exampleTimer = setTimeout(showExample, 3000);
  }
  const selection = calculator.querySelector('.selected-teams');
  const selectionCount = selection.querySelector('.number-reel');
  const selectionLabel = selection.querySelector('.selected-teams-label');
  let selectedCount = Number(selectionCount.textContent);
  const experienceTotal = calculator.querySelector('.experience-total');
  const experienceTotalNumber = experienceTotal.querySelector('.number-reel');
  let experienceCount = Number(experienceTotalNumber.textContent);
  const recipientCount = calculator.querySelector('#recipient-count');
  const recipientTotal = calculator.querySelector('.recipient-total');
  const recipientTotalLabel = recipientTotal.querySelector('.recipient-total-label');
  const recipientRail = calculator.querySelector('.recipient-rail');
  const recipientTooltip = recipientRail.querySelector('.recipient-tooltip');
  const recipientHeaderWheel = createRecipientWheel(recipientTotalLabel);
  const recipientTooltipWheel = createRecipientWheel(recipientTooltip);
  const recipientRanges = ['Under 1,000', '1,000–9,999', '10,000–24,999', '25,000–49,999', '50,000–100,000', 'Over 100,000'];
  let displayedRecipientIndex = Number(recipientCount.defaultValue);
  let recipientDrag;
  let recipientPulse;
  const total = calculator.querySelector('#season-estimate');
  const basis = calculator.querySelector('#price-basis');
  const contact = calculator.querySelector('.price-contact');
  const email = contact.getAttribute('href');
  const dollars = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  });
  const packagePrices = { 1: 18000, 2: 32500 };
  const combine = calculator.querySelector('#combine-sports');
  const list = calculator.querySelector('.experience-list');
  const counts = new Map();
  const updateRows = new Map();
  const experienceSlots = new Map();
  const emptyMessage = document.createElement('p');
  emptyMessage.textContent = 'Select a sport to get started.';
  const emptySlot = createExperienceSlot(emptyMessage);
  emptySlot.classList.add('experience-empty');
  const experienceRows = document.createElement('div');
  experienceRows.className = 'experience-rows';
  list.append(emptySlot, experienceRows);

  function selectedTeams() {
    return buttons.filter(button => button.getAttribute('aria-checked') === 'true')
      .map(button => button.querySelector('.sport-name').textContent.trim());
  }

  function createExperienceSlot(content) {
    const slot = document.createElement('div');
    const inner = document.createElement('div');
    slot.className = 'experience-slot';
    slot.inert = true;
    inner.className = 'experience-slot-inner';
    inner.append(content);
    slot.append(inner);
    return slot;
  }

  function renderExperiences(animate = true) {
    let hasSelection = false;
    for (const button of buttons) {
      const selected = button.getAttribute('aria-checked') === 'true';
      let slot = experienceSlots.get(button);
      if (!slot) {
        slot = createExperienceRow(button);
        experienceSlots.set(button, slot);
        experienceRows.append(slot);
        if (animate && selected) slot.getBoundingClientRect();
      }
      slot.inert = !selected;
      hasSelection ||= selected;
    }
    emptySlot.inert = hasSelection;
  }

  function rollNumber(count, previous, next, direction, animate = true) {
    const length = Math.max(String(previous).length, String(next).length);
    count.style.setProperty('--count-digits', length);
    count.textContent = next;
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const oldDigits = String(previous).padStart(length, ' ');
    const newDigits = String(next).padStart(length, ' ');
    count.replaceChildren();
    for (let index = 0; index < length; index++) {
      const slot = document.createElement('span');
      const oldNumber = document.createElement('span');
      const newNumber = document.createElement('span');
      slot.className = 'experience-digit-slot';
      slot.setAttribute('aria-hidden', 'true');
      oldNumber.className = 'experience-digit experience-digit-old';
      newNumber.className = 'experience-digit';
      oldNumber.textContent = oldDigits[index] === ' ' ? '\u00a0' : oldDigits[index];
      newNumber.textContent = newDigits[index] === ' ' ? '\u00a0' : newDigits[index];
      slot.append(oldNumber, newNumber);
      count.append(slot);
      const options = { duration: 500, delay: index * 60, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' };
      oldNumber.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-direction * 100}%)` }], options);
      const animation = newNumber.animate([
        { transform: `translateY(${direction * 100}%)`, color: 'var(--school-on-dark)', textShadow: '0 0 9px var(--school-on-dark)' },
        { transform: `translateY(${-direction * 7}%)`, color: 'var(--school-on-dark)', textShadow: '0 0 9px var(--school-on-dark)', offset: .6 },
        { transform: 'translateY(0)', color: '#fff', textShadow: 'none' },
      ], options);
      if (index === length - 1) animation.onfinish = () => {
        if (count.contains(newNumber)) count.textContent = next;
      };
    }
  }

  function createExperienceRow(button) {
    const team = button.querySelector('.sport-name').textContent.trim();
    if (!counts.has(team)) counts.set(team, 1);
    const row = document.createElement('div');
    const slot = createExperienceSlot(row);
    row.className = 'experience-row';
    row.classList.toggle('is-combined', combine.checked);
    const name = document.createElement('span');
    name.className = 'experience-name';
    const emoji = document.createElement('span');
    emoji.setAttribute('aria-hidden', 'true');
    emoji.textContent = button.querySelector('.sport-label > span').textContent;
    name.append(emoji, document.createTextNode(team));
    const controls = document.createElement('div');
    controls.className = 'experience-counter';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>';
    minus.setAttribute('aria-label', `Remove one ${team} experience`);
    const count = document.createElement('output');
    count.className = 'number-reel';
    count.textContent = combine.checked ? '−' : counts.get(team);
    count.style.setProperty('--count-digits', Math.max(2, String(counts.get(team)).length));
    count.setAttribute('aria-label', combine.checked ? `${team}: included in combined experience` : `${team} experiences: ${counts.get(team)}`);
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
    plus.setAttribute('aria-label', `Add one ${team} experience`);
    minus.disabled = combine.checked || counts.get(team) === 1;
    plus.disabled = combine.checked;
    const animateCount = (previous, next, direction) => {
      count.setAttribute('aria-label', next === '−' ? `${team}: included in combined experience` : `${team} experiences: ${next}`);
      rollNumber(count, previous, next, direction, !slot.inert);
    };
    updateRows.set(team, () => {
      const value = counts.get(team);
      row.classList.toggle('is-combined', combine.checked);
      animateCount(combine.checked ? value : '−', combine.checked ? '−' : value, combine.checked ? -1 : 1);
      minus.disabled = combine.checked || value === 1;
      plus.disabled = combine.checked;
    });
    const change = amount => {
      const previous = counts.get(team);
      const next = Math.max(1, previous + amount);
      counts.set(team, next);
      animateCount(previous, next, amount > 0 ? 1 : -1);
      minus.disabled = next === 1;
      updateEstimate();
    };
    minus.addEventListener('click', () => change(-1));
    plus.addEventListener('click', () => change(1));
    controls.append(minus, count, plus);
    row.append(name, controls);
    return slot;
  }

  function updateEstimate() {
    const teams = selectedTeams();
    priceDetails.inert = teams.length === 0;
    if (selectedCount !== teams.length) {
      selectionLabel.textContent = teams.length === 1 ? 'team selected' : 'teams selected';
      selection.setAttribute('aria-label', `${teams.length} ${selectionLabel.textContent}`);
      rollNumber(selectionCount, selectedCount, teams.length, Math.sign(teams.length - selectedCount));
      selectedCount = teams.length;
    }
    const experiences = teams.length ? (combine.checked ? 1 : teams.reduce((sum, team) => sum + (counts.get(team) || 1), 0)) : 0;
    if (experienceCount !== experiences) {
      experienceTotal.setAttribute('aria-label', `${experiences} total ${experiences === 1 ? 'experience' : 'experiences'}`);
      rollNumber(experienceTotalNumber, experienceCount, experiences, Math.sign(experiences - experienceCount));
      experienceCount = experiences;
    }
    const price = packagePrices[experiences] ? dollars.format(packagePrices[experiences]) : null;
    const experienceLabel = `${experiences} ${experiences === 1 ? 'experience' : 'experiences'}`;
    const estimate = teams.length ? (price || 'Request a quote') : '—';
    const pricingBasis = teams.length
      ? `${experienceLabel} · ${teams.length} ${teams.length === 1 ? 'sport' : 'sports'}`
      : 'Select a team to see your estimate.';
    if (total.textContent !== estimate) total.textContent = estimate;
    if (basis.textContent !== pricingBasis) basis.textContent = pricingBasis;
    const details = combine.checked ? 'one combined experience' : teams.map(team => `${team}: ${counts.get(team) || 1}`).join(', ');
    const inquiry = teams.length
      ? `I’d like a Season Wrapped quote for ${teams.join(', ')}. Experiences: ${details}.${price ? ` The estimated project total was ${price}.` : ''}`
      : 'I’d like to learn more about Season Wrapped pricing.';
    const message = `${inquiry} Estimated recipient range: ${recipientRanges[recipientCount.valueAsNumber]} people.`;
    contact.href = `${email}?subject=Season%20Wrapped%20inquiry&body=${encodeURIComponent(message)}`;
  }

  function renderRecipientCount() {
    const index = recipientCount.valueAsNumber;
    const range = `${recipientRanges[index]} people`;
    if (!recipientDrag) recipientRail.style.setProperty('--recipient-progress', index / (recipientRanges.length - 1));
    if (displayedRecipientIndex === index) return;

    displayedRecipientIndex = index;
    recipientCount.setAttribute('aria-valuetext', range);
    recipientTotal.setAttribute('aria-label', range);
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    recipientHeaderWheel.update(range, animate);
    recipientTooltipWheel.update(range, animate && !!recipientDrag);

    if (animate && recipientDrag) {
      const scale = getComputedStyle(recipientTooltip).scale;
      recipientPulse?.cancel();
      recipientPulse = recipientTooltip.animate([
        { scale },
        { scale: '1.1', offset: .35 },
        { scale: '1' },
      ], { duration: 240, easing: 'ease-out' });
    }
  }

  function bindSportButton(button) {
    const name = button.querySelector('.sport-name');
    const text = name.textContent.trim();
    button.setAttribute('aria-label', text);
    bindPressFeedback(button);
    button.addEventListener('click', () => {
      const selected = button.getAttribute('aria-checked') !== 'true';
      button.setAttribute('aria-checked', String(selected));
      button.classList.add('sport-changed');
      if (selected && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        name.style.setProperty('--scrawl-duration', `${Math.max(420, text.length * 30 + 140)}ms`);
        name.replaceChildren(...Array.from(text, (character, index) => {
          if (character === ' ') return document.createTextNode(character);
          const letter = document.createElement('span');
          letter.className = 'sport-character';
          letter.style.setProperty('--char-index', index);
          letter.textContent = character;
          return letter;
        }));
      } else {
        name.textContent = text;
      }
      renderExperiences();
      updateEstimate();
    });
  }
  for (const button of buttons) bindSportButton(button);
  bindPressFeedback(addButton);
  for (const button of dialog.querySelectorAll('.add-sport-actions button')) bindPressFeedback(button);

  async function closeDialog(destination = null, previousGridHeight) {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    clearTimeout(exampleTimer);
    dialog.classList.add('is-closing');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const field = dialog.querySelector('.add-sport-input');
    const addedSport = destination && destination !== addButton ? destination : null;
    const finish = () => {
      dialog.close();
      field.getAnimations().forEach(animation => animation.cancel());
      dialog.classList.remove('is-closing', 'is-returning', 'is-adding');
      const button = addedSport || addButton;
      button.classList.remove('is-morphing');
      button.focus({ preventScroll: true });
    };
    if (!destination || reduced) {
      sportInput.blur();
      setTimeout(finish, reduced ? 0 : 200);
      return;
    }

    const expandedHeight = sportGrid.getBoundingClientRect().height;
    if (addedSport) {
      sportGrid.style.height = `${previousGridHeight}px`;
      sportGrid.classList.add('is-expanding');
      dialog.classList.add('is-adding');
    }
    dialog.classList.add('is-returning');
    const textFades = [example, sportInput].map(element =>
      element.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: addedSport ? 70 : 120, easing: 'ease-out', fill: 'forwards',
      })
    );
    await Promise.all(textFades.map(animation => animation.finished));
    const source = field.getBoundingClientRect();
    sportInput.blur();
    const target = destination.getBoundingClientRect();
    const controlsExits = [...dialog.querySelectorAll('#add-sport-title, .add-sport-actions')].map(element => {
      const bounds = element.getBoundingClientRect();
      const { opacity, transform } = getComputedStyle(element);
      const x = (target.left + target.width / 2 - bounds.left - bounds.width / 2) * .35;
      const y = (target.top + target.height / 2 - bounds.top - bounds.height / 2) * .35;
      return element.animate([
        { opacity, transform },
        { opacity: 0, transform: `translate(${x}px, ${y}px) scale(.7)` },
      ], { duration: 160, easing: 'ease-out', fill: 'forwards' });
    });
    const returningChip = document.createElement('div');
    returningChip.className = 'add-sport-return';
    returningChip.setAttribute('aria-hidden', 'true');
    returningChip.append(...Array.from(destination.children, child => child.cloneNode(true)));
    if (addedSport) {
      returningChip.classList.add('custom-sport', 'is-selected');
    } else {
      const returningName = returningChip.querySelector('.sport-name');
      setScrawlText(returningName, returningName.textContent);
    }
    dialog.append(returningChip);
    textFades.forEach(animation => animation.cancel());

    // Resize the chip itself so its text, icon, and border stay at their native scale.
    const chipFrame = ({ left, top, width, height }) => ({
      transform: `translate(${left}px, ${top}px)`,
      width: `${width}px`,
      height: `${height}px`,
    });
    const animation = returningChip.animate([
      { ...chipFrame(source), backgroundColor: '#000', borderColor: '#fff', paddingLeft: '14px' },
      chipFrame(target),
    ], { duration: addedSport ? 300 : 420, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });

    const gridAnimations = [];
    if (addedSport) {
      const addedHeight = expandedHeight - previousGridHeight;
      const expansionTiming = { duration: 270, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' };
      if (addedHeight > 0) {
        gridAnimations.push(sportGrid.animate(
          [{ height: `${previousGridHeight}px` }, { height: `${expandedHeight}px` }],
          expansionTiming
        ));
      }
      // Move Other by the same distance that the grid grows, keeping its bottom inside the new space.
      gridAnimations.push(addButton.animate(
        [{ transform: `translateY(${-Math.max(addedHeight, 4)}px)` }, { transform: 'translateY(0)' }],
        expansionTiming
      ));
      gridAnimations.push(addButton.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { delay: 50, duration: 225, easing: 'ease-out', fill: 'both' }
      ));
      addButton.classList.remove('is-morphing');
    }

    await animation.finished;
    if (addedSport) {
      sportGrid.style.removeProperty('height');
      sportGrid.classList.remove('is-expanding');
      gridAnimations.forEach(effect => effect.cancel());
      renderExperiences();
      updateEstimate();
    }
    returningChip.remove();
    finish();
    controlsExits.forEach(exit => exit.cancel());
  }
  function positionSportDialog() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportTop = viewport?.offsetTop ?? 0;
    // Safari can float browser controls just above the keyboard.
    const toolbarClearance = dialogFullHeight - viewportHeight > 100 ? 56 : 0;
    const visibleHeight = Math.max(32, viewportHeight - toolbarClearance);
    dialog.style.setProperty('--add-sport-visible-height', `${visibleHeight}px`);
    const top = viewportTop + Math.max(16, (visibleHeight - dialog.offsetHeight) / 2);
    dialog.style.setProperty('--add-sport-top', `${top}px`);
  }

  viewport?.addEventListener('resize', positionSportDialog);
  viewport?.addEventListener('scroll', positionSportDialog);
  window.addEventListener('resize', positionSportDialog);
  addButton.addEventListener('click', () => {
    const source = addButton.getBoundingClientRect();
    dialogFullHeight = viewport?.height ?? window.innerHeight;
    addButton.classList.add('is-morphing');
    sportInput.value = '';
    exampleIndex = 0;
    example.replaceChildren();
    dialog.showModal();
    positionSportDialog();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const field = dialog.querySelector('.add-sport-input');
      const target = field.getBoundingClientRect();
      field.animate([
        { transform: `translate(${source.left - target.left}px, ${source.top - target.top}px) scale(${source.width / target.width}, ${source.height / target.height})` },
        { transform: 'translate(0, 0) scale(1)' },
      ], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    sportInput.focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.classList.add('has-examples');
      showExample();
    } else {
      dialog.classList.remove('has-examples');
    }
  });
  dialog.querySelector('.cancel-sport').addEventListener('click', () => closeDialog(addButton));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeDialog(addButton);
  });
  dialog.addEventListener('close', () => {
    clearTimeout(exampleTimer);
    addButton.classList.remove('is-morphing');
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog(addButton);
  });
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (dialog.classList.contains('is-closing')) return;
    const name = sportInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      sportInput.setCustomValidity('Enter an experience.');
      sportInput.reportValidity();
      return;
    }
    const existing = buttons.find(button => button.querySelector('.sport-name').textContent.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing) {
      if (existing.getAttribute('aria-checked') !== 'true') existing.click();
      closeDialog();
      return;
    }

    const previousGridHeight = sportGrid.getBoundingClientRect().height;
    const button = buttons[0].cloneNode(true);
    button.className = 'custom-sport';
    button.setAttribute('aria-checked', 'true');
    button.querySelector('.sport-label > span').textContent = '🏅';
    button.querySelector('.sport-name').textContent = name;
    buttons.push(button);
    addButton.before(button);
    bindSportButton(button);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      renderExperiences();
      updateEstimate();
      closeDialog();
    } else {
      button.classList.add('is-morphing');
      closeDialog(button, previousGridHeight);
    }
  });
  sportInput.addEventListener('input', () => {
    sportInput.setCustomValidity('');
    clearTimeout(exampleTimer);
    example.replaceChildren();
    if (!sportInput.value && dialog.classList.contains('has-examples')) showExample();
  });
  combine.addEventListener('change', () => {
    combine.closest('.combine-option').classList.add('is-changed');
    for (const updateRow of updateRows.values()) updateRow();
    updateEstimate();
  });
  recipientCount.addEventListener('input', () => {
    renderRecipientCount();
    updateEstimate();
  });
  function followRecipientPointer(event) {
    if (recipientDrag?.pointerId !== event.pointerId) return;
    const progress = Math.max(0, Math.min(1, (event.clientX - recipientDrag.start) / recipientDrag.width));
    recipientRail.style.setProperty('--recipient-progress', progress);
    const index = Math.round(progress * (recipientRanges.length - 1));
    if (index !== recipientCount.valueAsNumber) {
      recipientCount.valueAsNumber = index;
      renderRecipientCount();
      updateEstimate();
    }
  }
  recipientCount.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    recipientCount.focus({ preventScroll: true });
    const { left, width } = recipientRail.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(recipientRail).getPropertyValue('--recipient-thumb-radius'));
    recipientDrag = { pointerId: event.pointerId, start: left + radius, width: width - 2 * radius };
    recipientCount.setPointerCapture(event.pointerId);
    recipientRail.classList.add('is-scrubbing');
    followRecipientPointer(event);
  });
  recipientCount.addEventListener('pointermove', followRecipientPointer);
  function endRecipientDrag(event) {
    if (recipientDrag?.pointerId !== event.pointerId) return;
    recipientDrag = null;
    recipientRail.classList.remove('is-scrubbing');
    renderRecipientCount();
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    recipientCount.addEventListener(event, endRecipientDrag);
  }
  renderExperiences(false);
  renderRecipientCount();
  updateEstimate();
}
document.addEventListener('school-content-changed', initializePricing);
initializePricing();
