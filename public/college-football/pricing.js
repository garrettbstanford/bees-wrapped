function initializePricing() {
  const calculator = document.querySelector('.price-calculator');
  if (!calculator || calculator.dataset.initialized) return;
  calculator.dataset.initialized = 'true';
  const pricingSection = calculator.closest('.pricing-section');
  const priceDetails = calculator.querySelector('.price-details');
  const dataOptions = calculator.querySelector('.data-options');
  const dataPrepSlot = dataOptions.querySelector('.data-prep-slot');
  const dataPrepQuestion = dataPrepSlot.querySelector('.data-preparation');
  const recapLocationQuestion = priceDetails.querySelector('[data-requires-prep]');
  const locationDependentSections = priceDetails.querySelectorAll('[data-requires-location]');
  const showMoreAddOns = priceDetails.querySelector('.show-more-add-ons');
  const moreAddOns = priceDetails.querySelector('#more-add-ons');
  let lastQuestion;
  const sportGrid = calculator.querySelector('.price-teams');
  const sportQuestion = sportGrid.closest('fieldset');
  const scrollTooltip = pricingSection.querySelector('.price-scroll-tooltip');
  const scrollTooltipText = scrollTooltip.querySelector('span');
  let tooltipQuestion;
  let previousScrollTop = window.scrollY;
  let touchStartY;
  const buttons = [...sportGrid.querySelectorAll('button[role="checkbox"]')];
  const sportEntry = {
    grid: sportGrid,
    trigger: sportGrid.querySelector('.add-sport'),
    title: 'Add another experience',
    examples: ['Track & Field', 'Theme Park Pass', 'Movie Theater Membership', 'Streaming Subscription'],
  };
  const dataEntry = {
    grid: dataOptions.querySelector('.data-choices'),
    trigger: dataOptions.querySelector('.add-data'),
    title: 'Add another data source',
    examples: ['Loyalty points', 'Event check-ins', 'Concession orders'],
  };
  let activeEntry = sportEntry;
  const customDataChoice = dataOptions.querySelector('.custom-data-choice');
  const dialog = document.querySelector('.add-sport-dialog');
  const dialogTitle = dialog.querySelector('#add-sport-title');
  const sportInput = document.querySelector('#custom-sport');
  const dialogField = dialog.querySelector('.add-sport-input');
  const viewport = window.visualViewport;
  const keyboardHeightThreshold = 100;
  let dialogFullHeight;
  let dialogScrollY;
  const example = dialog.querySelector('.sport-example');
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
    const { examples } = activeEntry;
    setScrawlText(example, examples[exampleIndex]);
    exampleIndex = (exampleIndex + 1) % examples.length;
    exampleTimer = setTimeout(showExample, 3000);
  }
  const selection = calculator.querySelector('.selected-teams');
  const selectionCount = selection.querySelector('.number-reel');
  let selectedCount = Number(selectionCount.textContent);
  const experienceTotal = calculator.querySelector('.experience-total');
  const experienceTotalNumber = experienceTotal.querySelector('.number-reel');
  let experienceCount = Number(experienceTotalNumber.textContent);
  const recipientCount = calculator.querySelector('#recipient-count');
  const recipientTotal = calculator.querySelector('.recipient-total');
  const recipientTotalLabel = recipientTotal.querySelector('.recipient-total-label');
  const recipientControl = calculator.querySelector('.recipient-control');
  const recipientRail = recipientControl.querySelector('.recipient-rail');
  const recipientTooltip = recipientRail.querySelector('.recipient-tooltip');
  const recipientHeaderWheel = createRecipientWheel(recipientTotalLabel);
  const recipientTooltipWheel = createRecipientWheel(recipientTooltip);
  const recipientRanges = [
    { label: 'Under 1,000', shortLabel: '<1k' },
    { label: '1,000–9,999', shortLabel: '1k–10k' },
    { label: '10,000–24,999', shortLabel: '10k–25k' },
    { label: '25,000–49,999', shortLabel: '25k–50k' },
    { label: '50,000–100,000', shortLabel: '50k–100k' },
    { label: 'Over 100,000', shortLabel: '>100k' },
  ];
  const recipientSegmentCount = recipientRanges.length;
  recipientControl.style.setProperty('--recipient-segment-count', recipientSegmentCount);
  const recipientLabels = recipientControl.querySelector('.recipient-labels');
  recipientLabels.replaceChildren(...recipientRanges.map(({ shortLabel }) => {
    const label = document.createElement('span');
    label.textContent = shortLabel.replace('k–', '–');
    return label;
  }));
  let displayedRecipientIndex = Number(recipientCount.defaultValue);
  let recipientDrag;
  let recipientPulse;
  const breakdown = calculator.querySelector('.price-breakdown');
  const addOnEstimate = calculator.querySelector('.price-estimate-add-ons');
  const addOnBreakdown = addOnEstimate.querySelector('.price-breakdown');
  const quoteForm = calculator.querySelector('.quote-form');
  const quoteEmail = quoteForm.querySelector('#quote-email');
  // Set by the deployment script after the private quote API is provisioned.
  const quoteEndpoint = 'https://8914pcaju3.execute-api.us-east-2.amazonaws.com/live/quotes';
  const quoteStatus = quoteForm.querySelector('.quote-form-note');
  const quoteSubmit = quoteForm.querySelector('button[type="submit"]');
  let quoteAnswers = null;
  let lastSubmission = null;
  const distinctExperiences = calculator.querySelector('input[name="distinct-experiences"]');
  const experienceDesignOption = calculator.querySelector('#experience-design-option');
  const sourceCount = calculator.querySelector('input[name="source-count"]');
  const screenWheel = priceDetails.querySelector('.screen-wheel');
  // Screens come and go as the school adds its own (screen-wheel.js), so read them fresh each time.
  const screenInputs = () => [...screenWheel.querySelectorAll('input[name="screen"]')];
  const screenTotal = calculator.querySelector('.screen-total');
  const screenTotalNumber = screenTotal.querySelector('.number-reel');
  const screenTotalUnit = screenTotal.querySelector('.screen-total-unit');
  let screenCount = Number(screenTotalNumber.textContent);
  // A chapter add-on is selected when any of its screens is. The campaign services are checkboxes of their own.
  const addOnInputs = [...screenInputs().filter(input => input.dataset.addOn), ...priceDetails.querySelectorAll('input[name="add-on"]')];
  const addOnName = input => input.dataset.addOn || input.value;
  const addOnOptions = [...new Set(addOnInputs.map(addOnName))].map(name => {
    const line = createPriceLine(name, '');
    line.classList.add('add-on-estimate-line');
    line.inert = true;
    addOnBreakdown.append(line);
    return { name, line, inputs: addOnInputs.filter(input => addOnName(input) === name) };
  });
  const combine = calculator.querySelector('#combine-sports');
  const combineSlot = combine.closest('.combine-slot');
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

  function waitingQuestion() {
    return priceDetails.inert ? sportQuestion : lastQuestion;
  }

  function atScrollEnd() {
    const { scrollTop, scrollHeight, clientHeight } = document.scrollingElement;
    return scrollHeight - scrollTop - clientHeight <= 2;
  }

  function hideScrollTooltip() {
    if (!tooltipQuestion) return;
    tooltipQuestion = null;
    scrollTooltip.classList.remove('is-visible');
  }

  function showScrollTooltip() {
    if (!calculator.isConnected || dialog.open || document.documentElement.classList.contains('is-loading')) return;
    const question = waitingQuestion();
    if (!question || question === tooltipQuestion || !atScrollEnd()) return;
    tooltipQuestion = question;
    scrollTooltipText.textContent = question.dataset.scrollInstruction;
    scrollTooltip.classList.add('is-visible');
  }

  function updateScrollEnd() {
    if (!lastQuestion || !calculator.isConnected) {
      pricingSection.style.removeProperty('--pricing-question-tail');
    } else {
      // Count the existing space below the question's center before adding bottom padding.
      const question = lastQuestion.getBoundingClientRect();
      const tail = calculator.getBoundingClientRect().bottom - question.top - question.height / 2;
      pricingSection.style.setProperty('--pricing-question-tail', `${tail}px`);
    }
    if (tooltipQuestion && (tooltipQuestion !== waitingQuestion() || !atScrollEnd())) {
      hideScrollTooltip();
    }
  }

  if ('ResizeObserver' in window) {
    const scrollEndObserver = new ResizeObserver(updateScrollEnd);
    scrollEndObserver.observe(calculator);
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
      const highlight = 'var(--price-number-highlight, var(--school-on-dark))';
      const glow = '0 0 9px var(--price-number-glow, var(--school-on-dark))';
      oldNumber.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-direction * 100}%)` }], options);
      // The movement is its own animation, so the browser can run it off the main thread: with the
      // colour and glow in the same one it can't, and a phone in Low Power Mode then draws it at half the frame rate.
      const animation = newNumber.animate([
        { transform: `translateY(${direction * 100}%)` },
        { transform: `translateY(${-direction * 7}%)`, offset: .6 },
        { transform: 'translateY(0)' },
      ], options);
      newNumber.animate([
        { color: highlight, textShadow: glow },
        { color: highlight, textShadow: glow, offset: .6 },
        { color: '#fff', textShadow: 'none' },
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

  function createPriceLine(label, detail) {
    const row = document.createElement('div');
    row.className = 'price-line';
    const name = document.createElement('dt');
    const value = document.createElement('dd');
    const title = document.createElement('span');
    const text = document.createElement('span');
    title.textContent = label;
    text.textContent = detail;
    name.append(title);
    value.append(text);
    row.append(name, value);
    return row;
  }

  function updateEstimate() {
    quoteAnswers = null;
    const teams = selectedTeams();
    priceDetails.inert = teams.length === 0;
    const canCombine = teams.length >= 2;
    combineSlot.inert = !canCombine;
    combine.disabled = !canCombine;
    if (!canCombine && combine.checked) {
      combine.checked = false;
      for (const updateRow of updateRows.values()) updateRow();
    }
    if (selectedCount !== teams.length) {
      if (teams.length === 0) window.scrollTo(0, 0);
      selection.setAttribute('aria-label', `${teams.length} ${teams.length === 1 ? 'team' : 'teams'} selected`);
      rollNumber(selectionCount, selectedCount, teams.length, Math.sign(teams.length - selectedCount));
      selectedCount = teams.length;
    }
    const experiences = teams.length ? (combine.checked ? 1 : teams.reduce((sum, team) => sum + (counts.get(team) || 1), 0)) : 0;
    experienceDesignOption.hidden = combine.checked || experiences <= 1;
    if (experienceCount !== experiences) {
      experienceTotal.setAttribute('aria-label', `${experiences} total ${experiences === 1 ? 'experience' : 'experiences'}`);
      rollNumber(experienceTotalNumber, experienceCount, experiences, Math.sign(experiences - experienceCount));
      experienceCount = experiences;
    }
    const screens = screenInputs().filter(input => input.checked).map(input => input.value);
    const screensLeftOut = screenInputs().filter(input => !input.checked && !input.dataset.addOn && !('custom' in input.dataset)).map(input => input.value);
    if (screenCount !== screens.length) {
      screenTotal.setAttribute('aria-label', `${screens.length} ${screens.length === 1 ? 'screen' : 'screens'} selected`);
      screenTotalUnit.textContent = screens.length === 1 ? 'screen' : 'screens';
      rollNumber(screenTotalNumber, screenCount, screens.length, Math.sign(screens.length - screenCount));
      screenCount = screens.length;
    }
    const dataSources = Array.from(dataOptions.querySelectorAll('input[name="data-source"]:checked'), input => input.value);
    const dataPrep = dataOptions.querySelector('input[name="data-prep"]:checked');
    const dataConnection = dataOptions.querySelector('input[name="data-connection"]:checked');
    const recapLocation = recapLocationQuestion.querySelector('input:checked');
    const hasData = dataSources.length > 0;
    const hasPrep = hasData && Boolean(dataPrep);
    const hasLocation = hasPrep && Boolean(recapLocation);
    dataPrepSlot.inert = !hasData;
    recapLocationQuestion.hidden = !hasPrep;
    for (const section of locationDependentSections) section.hidden = !hasLocation;
    lastQuestion = null;
    if (teams.length) {
      if (!hasData) lastQuestion = dataOptions;
      else if (!hasPrep) lastQuestion = dataPrepQuestion;
      else if (!hasLocation) lastQuestion = recapLocationQuestion;
    }
    updateScrollEnd();
    if (!teams.length || !hasLocation) return;

    // Keep each screen choice, including the two donor screens that share one price.
    const screenRequests = screenInputs().map(input => {
      const request = input.closest('.screen-card').querySelector('.screen-note').value.trim();
      const custom = 'custom' in input.dataset;
      return { screen: input.value, request, selected: input.checked, ...(custom && { custom }) };
    });
    const customScreens = screenRequests.filter(entry => entry.custom && entry.selected);
    const notedScreens = screenRequests.filter(entry => !entry.custom && entry.request);
    const sourceTotal = Math.max(1, Math.min(99, Math.trunc(Number(sourceCount.value) || 1)));
    const recipientRange = recipientRanges[recipientCount.valueAsNumber];
    const addOnNames = [];
    for (const { name, line, inputs } of addOnOptions) {
      const selected = inputs.some(input => input.checked);
      line.inert = !selected;
      if (selected) addOnNames.push(name);
    }
    addOnEstimate.inert = addOnNames.length === 0;
    const experienceDetails = combine.checked
      ? 'One combined experience for all selected sports'
      : teams.map(team => {
        const count = counts.get(team) || 1;
        return `${team} (${count} ${count === 1 ? 'experience' : 'experiences'})`;
      }).join(', ');
    const items = [
      ['Teams', teams.join(', ')],
      ['Experiences', experienceDetails],
      ['Screens', `${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}${customScreens.length ? ` (${customScreens.length} custom)` : ''}${screensLeftOut.length ? `, without ${screensLeftOut.join(', ')}` : ''}`],
      ['Audience', `${recipientRange.shortLabel} people`],
      ['Fan data', dataSources.join(', ')],
      ['Data sources', `${sourceTotal}`],
      ['Data connection', dataConnection.value],
      ['Data prep', dataPrep.value],
      ['Where fans open it', recapLocation.labels[0].textContent.trim()],
    ];
    if (notedScreens.length) items.splice(3, 0, ['Screen requests', notedScreens.map(entry => entry.screen).join(', ')]);
    if (!combine.checked && experiences > 1) {
      items.splice(2, 0, ['Additional experience design', distinctExperiences.checked ? 'Distinct setup' : 'Shared setup']);
    }
    breakdown.replaceChildren(...items.map(([label, detail]) => createPriceLine(label, detail)));
    quoteAnswers = {
      teams,
      experienceCounts: Object.fromEntries(teams.map(team => [team, counts.get(team) || 1])),
      combinedExperience: combine.checked,
      totalExperiences: experiences,
      distinctExperienceDesign: !combine.checked && experiences > 1 ? distinctExperiences.checked : null,
      audienceRange: recipientRange.label,
      dataSources,
      numberOfDataSources: sourceTotal,
      dataConnection: dataConnection.value,
      dataPrep: dataPrep.value,
      openingMethod: recapLocation.labels[0].textContent.trim(),
      screenRequests,
      // A standard screen left out travels as "Without <screen>", and a custom screen as "Custom screen: <description>",
      // so tools/quote-pricing.mjs prices or flags them from the add-ons alone.
      addOns: [
        ...addOnNames,
        ...screensLeftOut.map(screen => `Without ${screen}`),
        ...customScreens.map(entry => entry.request ? `Custom screen: ${clip(entry.request, 135)}` : entry.screen),
      ].slice(0, 100),
    };
  }

  function clip(text, length) {
    const line = text.replace(/\s+/g, ' ');
    return line.length > length ? `${line.slice(0, length - 1).trimEnd()}…` : line;
  }

  quoteForm.addEventListener('submit', async event => {
    event.preventDefault();
    updateEstimate();
    if (!quoteAnswers || !quoteForm.reportValidity()) return;
    const data = { email: quoteEmail.value.trim(), answers: quoteAnswers };
    const fingerprint = JSON.stringify(data);
    if (!lastSubmission || lastSubmission.fingerprint !== fingerprint) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      lastSubmission = { fingerprint, id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` };
    }
    quoteSubmit.disabled = true;
    quoteStatus.textContent = 'Sending your request…';
    try {
      if (!quoteEndpoint) throw new Error('Quote service is not configured');
      const response = await fetch(quoteEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, id: lastSubmission.id }),
      });
      if (!response.ok) throw new Error('Quote request failed');
      quoteStatus.textContent = 'Thanks! Your request has been received. We’ll email your quote.';
      quoteSubmit.querySelector('span').textContent = 'Request received';
    } catch (error) {
      quoteStatus.textContent = 'We couldn’t send your request. Please try again or email support@builtbyaether.com.';
    } finally {
      quoteSubmit.disabled = false;
    }
  });

  function renderRecipientCount() {
    const index = recipientCount.valueAsNumber;
    const { label, shortLabel } = recipientRanges[index];
    const range = `${label} people`;
    if (!recipientDrag) {
      const progress = (index + .5) / recipientSegmentCount;
      recipientRail.style.setProperty('--recipient-progress', progress);
    }
    if (displayedRecipientIndex === index) return;

    displayedRecipientIndex = index;
    recipientCount.setAttribute('aria-valuetext', range);
    recipientTotal.setAttribute('aria-label', range);
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    recipientHeaderWheel.update(`${shortLabel} people`, animate);
    recipientTooltipWheel.update(`${shortLabel} people`, animate && !!recipientDrag);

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

  function waitForKeyboardDismissal() {
    if (!viewport || dialogFullHeight - viewport.height <= keyboardHeightThreshold) return Promise.resolve();

    return new Promise(resolve => {
      const deadline = performance.now() + 500;
      let lastChange = performance.now();
      let height = viewport.height;
      let top = viewport.offsetTop;
      const waitForSettle = now => {
        if (Math.abs(viewport.height - height) > 1 || Math.abs(viewport.offsetTop - top) > 1) {
          height = viewport.height;
          top = viewport.offsetTop;
          lastChange = now;
        }
        const keyboardClosed = dialogFullHeight - height <= keyboardHeightThreshold;
        if (!dialog.open || now >= deadline || (keyboardClosed && now - lastChange >= 50)) {
          resolve();
        } else {
          requestAnimationFrame(waitForSettle);
        }
      };
      requestAnimationFrame(waitForSettle);
    });
  }

  async function closeDialog(destination = activeEntry.trigger, previousGridHeight) {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    clearTimeout(exampleTimer);
    dialog.classList.add('is-closing');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { grid, trigger } = activeEntry;
    const addingData = activeEntry === dataEntry;
    const addedOption = destination !== trigger ? destination : null;
    const finish = () => {
      dialog.close();
      dialogField.getAnimations().forEach(animation => animation.cancel());
      dialog.classList.remove('is-closing', 'is-adding', 'follows-keyboard');
      const option = addedOption || trigger;
      option.classList.remove('is-morphing');
      (option.querySelector('input') || option).focus({ preventScroll: true });
    };
    if (reduced) {
      sportInput.blur();
      finish();
      return;
    }

    // Hold the form at its current position on screen while the keyboard retracts.
    const offset = dialog.getBoundingClientRect().top - (viewport?.offsetTop ?? 0);
    dialog.classList.remove('follows-keyboard');
    dialog.style.setProperty('--add-sport-offset', `${offset}px`);
    dialogField.getAnimations().forEach(animation => animation.cancel());

    const expandedHeight = grid.getBoundingClientRect().height;
    if (addedOption) {
      grid.style.height = `${previousGridHeight}px`;
      grid.classList.add('is-expanding');
      dialog.classList.add('is-adding');
    }
    const textFades = [example, sportInput].map(element =>
      element.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: addedOption ? 70 : 120, easing: 'ease-out', fill: 'forwards',
      })
    );
    const keyboardDismissed = waitForKeyboardDismissal();
    sportInput.blur();
    const exitTarget = destination.getBoundingClientRect();
    const controlsExits = [...dialog.querySelectorAll('#add-sport-title, .add-sport-actions')].map(element => {
      const bounds = element.getBoundingClientRect();
      const { opacity, transform } = getComputedStyle(element);
      const x = (exitTarget.left + exitTarget.width / 2 - bounds.left - bounds.width / 2) * .35;
      const y = (exitTarget.top + exitTarget.height / 2 - bounds.top - bounds.height / 2) * .35;
      return element.animate([
        { opacity, transform },
        { opacity: 0, transform: `translate(${x}px, ${y}px) scale(.7)` },
      ], { duration: 160, easing: 'ease-out', fill: 'forwards' });
    });

    await Promise.all([keyboardDismissed, ...textFades.map(animation => animation.finished)]);
    window.scrollTo(0, dialogScrollY);
    positionSportDialog();
    const source = dialogField.getBoundingClientRect();
    const target = destination.getBoundingClientRect();
    const returningChip = document.createElement('div');
    returningChip.className = 'add-sport-return';
    returningChip.setAttribute('aria-hidden', 'true');
    const contents = [...destination.children].filter(child => !child.matches('input'));
    returningChip.append(...contents.map(child => child.cloneNode(true)));
    if (addingData) returningChip.classList.add('data-choice');
    if (addedOption) {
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
      { ...chipFrame(source), paddingLeft: '14px' },
      chipFrame(target),
    ], { duration: addedOption ? 300 : 420, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });

    const gridAnimations = [];
    if (addedOption) {
      const addedHeight = expandedHeight - previousGridHeight;
      const expansionTiming = { duration: 270, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' };
      if (addedHeight > 0) {
        gridAnimations.push(grid.animate(
          [{ height: `${previousGridHeight}px` }, { height: `${expandedHeight}px` }],
          expansionTiming
        ));
      }
      // Move Other by the same distance that the grid grows, keeping its bottom inside the new space.
      gridAnimations.push(trigger.animate(
        [{ transform: `translateY(${-Math.max(addedHeight, 4)}px)` }, { transform: 'translateY(0)' }],
        expansionTiming
      ));
      gridAnimations.push(trigger.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { delay: 50, duration: 225, easing: 'ease-out', fill: 'both' }
      ));
      trigger.classList.remove('is-morphing');
    }

    await animation.finished;
    if (addedOption) {
      grid.style.removeProperty('height');
      grid.classList.remove('is-expanding');
      gridAnimations.forEach(effect => effect.cancel());
      if (!addingData) renderExperiences();
      updateEstimate();
    }
    returningChip.remove();
    finish();
    controlsExits.forEach(exit => exit.cancel());
  }
  function positionSportDialog() {
    if (!dialog.open) return;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportTop = viewport?.offsetTop ?? 0;
    dialog.style.setProperty('--add-sport-viewport-top', `${viewportTop}px`);
    if (dialog.classList.contains('is-closing')) return;
    // Safari can float browser controls just above the keyboard.
    const toolbarClearance = dialogFullHeight - viewportHeight > keyboardHeightThreshold ? 56 : 0;
    const visibleHeight = Math.max(32, viewportHeight - toolbarClearance);
    dialog.style.setProperty('--add-sport-visible-height', `${visibleHeight}px`);
    const offset = Math.max(16, (visibleHeight - dialog.offsetHeight) / 2);
    dialog.style.setProperty('--add-sport-offset', `${offset}px`);
  }

  viewport?.addEventListener('resize', positionSportDialog);
  viewport?.addEventListener('scroll', positionSportDialog);
  window.addEventListener('resize', positionSportDialog);
  function openEntry(entry) {
    hideScrollTooltip();
    activeEntry = entry;
    const { trigger, title, examples } = entry;
    const source = trigger.getBoundingClientRect();
    dialogFullHeight = viewport?.height ?? window.innerHeight;
    dialogScrollY = window.scrollY;
    trigger.classList.add('is-morphing');
    dialogTitle.textContent = title;
    sportInput.placeholder = examples[0];
    sportInput.value = '';
    sportInput.setCustomValidity('');
    exampleIndex = 0;
    example.replaceChildren();
    dialog.showModal();
    positionSportDialog();
    sportInput.focus({ preventScroll: true });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const target = dialogField.getBoundingClientRect();
      dialog.classList.add('follows-keyboard');
      dialogField.animate([
        { transform: `translate(${source.left - target.left}px, ${source.top - target.top}px) scale(${source.width / target.width}, ${source.height / target.height})` },
        { transform: 'translate(0, 0) scale(1)' },
      ], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.classList.add('has-examples');
      showExample();
    } else {
      dialog.classList.remove('has-examples');
    }
  }
  for (const entry of [sportEntry, dataEntry]) {
    entry.trigger.addEventListener('click', () => openEntry(entry));
  }
  dialog.querySelector('.cancel-sport').addEventListener('click', () => closeDialog(activeEntry.trigger));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeDialog(activeEntry.trigger);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearTimeout(exampleTimer);
    dialog.classList.remove('follows-keyboard');
    activeEntry.trigger.classList.remove('is-morphing');
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeDialog(activeEntry.trigger);
  });
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (dialog.classList.contains('is-closing')) return;
    const name = sportInput.value.trim().replace(/\s+/g, ' ');
    const addingData = activeEntry === dataEntry;
    if (!name) {
      sportInput.setCustomValidity(addingData ? 'Enter a data source.' : 'Enter an experience.');
      sportInput.reportValidity();
      return;
    }

    const { grid, trigger } = activeEntry;
    const previousGridHeight = grid.getBoundingClientRect().height;
    const normalized = name.toLocaleLowerCase();
    let option;
    if (addingData) {
      const sources = [...grid.querySelectorAll('input[name="data-source"]')];
      const existing = sources.find(input => input.value.toLocaleLowerCase() === normalized);
      if (existing) {
        existing.checked = true;
        updateEstimate();
        closeDialog();
        return;
      }
      option = customDataChoice.content.firstElementChild.cloneNode(true);
      const input = option.querySelector('input');
      option.querySelector('.sport-name').textContent = name;
      input.value = name;
      input.checked = true;
    } else {
      const existing = buttons.find(button => button.getAttribute('aria-label').toLocaleLowerCase() === normalized);
      if (existing) {
        if (existing.getAttribute('aria-checked') !== 'true') existing.click();
        closeDialog();
        return;
      }
      option = buttons[0].cloneNode(true);
      option.className = 'custom-sport';
      option.setAttribute('aria-checked', 'true');
      option.querySelector('.sport-label > span').textContent = '🏅';
      option.querySelector('.sport-name').textContent = name;
      buttons.push(option);
      bindSportButton(option);
    }
    trigger.before(option);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (!addingData) renderExperiences();
      updateEstimate();
    } else {
      option.classList.add('is-morphing');
    }
    closeDialog(option, previousGridHeight);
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
  sourceCount.addEventListener('input', updateEstimate);
  priceDetails.addEventListener('change', event => {
    if (event.target.matches('input[name], textarea.screen-note')) updateEstimate();
  });
  priceDetails.addEventListener('screens-changed', updateEstimate);
  showMoreAddOns.addEventListener('click', () => {
    const opening = moreAddOns.inert;
    moreAddOns.inert = !opening;
    showMoreAddOns.setAttribute('aria-expanded', String(opening));
    showMoreAddOns.querySelector('span').textContent = opening ? 'Show less' : 'Show more';
  });
  window.addEventListener('scroll', () => {
    if (!calculator.isConnected) return;
    const scrollTop = Math.max(0, window.scrollY);
    if (!atScrollEnd()) {
      hideScrollTooltip();
    } else if (scrollTop > previousScrollTop) {
      showScrollTooltip();
    }
    previousScrollTop = scrollTop;
  }, { passive: true });
  window.addEventListener('wheel', event => {
    if (event.deltaY > 0 && !event.ctrlKey) showScrollTooltip();
  }, { passive: true });
  window.addEventListener('touchstart', event => {
    touchStartY = event.touches.length === 1 ? event.touches[0].clientY : null;
  }, { passive: true });
  window.addEventListener('touchmove', event => {
    if (touchStartY != null && event.touches.length === 1 && touchStartY - event.touches[0].clientY > 24) {
      showScrollTooltip();
    }
  }, { passive: true });
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const isScrollKey = ['ArrowDown', 'PageDown', 'End'].includes(event.key)
      || (event.key === ' ' && !event.shiftKey && !event.target.closest?.('button,a[href]'));
    if (isScrollKey) showScrollTooltip();
  });
  function followRecipientPointer(event) {
    if (recipientDrag?.pointerId !== event.pointerId) return;
    const progress = Math.max(0, Math.min(1, (event.clientX - recipientDrag.start) / recipientDrag.width));
    recipientRail.style.setProperty('--recipient-progress', progress);
    const index = Math.min(recipientSegmentCount - 1, Math.floor(progress * recipientSegmentCount));
    if (index !== recipientCount.valueAsNumber) {
      recipientCount.valueAsNumber = index;
      renderRecipientCount();
      updateEstimate();
    }
  }
  recipientCount.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    recipientRail.classList.add('is-pointer-focused');
    recipientCount.focus({ preventScroll: true });
    const { left, width } = recipientRail.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(recipientRail).getPropertyValue('--recipient-thumb-radius'));
    recipientDrag = { pointerId: event.pointerId, start: left + radius, width: width - 2 * radius };
    recipientCount.setPointerCapture(event.pointerId);
    recipientRail.classList.add('is-scrubbing');
    followRecipientPointer(event);
  });
  recipientCount.addEventListener('pointermove', followRecipientPointer);
  for (const event of ['blur', 'keydown']) {
    recipientCount.addEventListener(event, () => recipientRail.classList.remove('is-pointer-focused'));
  }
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
