import { FORM,COLUMNS,SETTINGS,OPERATIONS } from '/workspace/schema.js';

const base = location.pathname.replace(/\/$/,'');
const panel = document.querySelector('#panel');
const steps = document.querySelector('#steps');
const notice = document.querySelector('#error');
const statusLine = document.querySelector('#save-status');
const saveButton = document.querySelector('#save');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const names = ['Team & brand','Media library','Season results','Story chapters','Review & submit'];
const labels = { ...FORM,...OPERATIONS };
const defaults = { primary:'#2155a8',accent:'#94bcff',deep:'#172847',background:'#0c1019',paper:'#f3f6ff' };
const fieldTitles = {
  id:'Game or athlete ID', date:'Game date', opponent:'Opponent', site:'Venue type', points:'Team points', allowed:'Opponent points',
  kickoffAt:'Kickoff with UTC offset (e.g. 2026-10-17T17:30-06:00)', endedAt:'Final whistle with UTC offset',
  completed:'Final score?', action:'Action photo', portrait:'Roster portrait', url:'Destination URL', source:'Source URL',
  walkoutSong:'Walkout song and artist', walkoutReason:'Why did you choose this song?', numberReason:'Why do you wear this number?',
  image:'Image', logo:'Logo', title:'Display title', shortTeam:'Short school name', ticketsUrl:'Ticket or renewal URL',
  opponentLogo:'Opponent logo', opponentHelmetLogo:'Opponent helmet mark', highlightsUrl:'Highlights URL',
  highlightsPoster:'Highlights poster', label:'Display label',
  'artwork.emblem':'Primary emblem', 'artwork.openingStadium':'Opening stadium photo',
  'artwork.openingEmblem':'Opening emblem', 'artwork.recapField':'Attendance backdrop',
  'artwork.loadingMark':'Loading screen mark', 'artwork.favicon':'Browser icon',
  'colors.redOnDark':'Primary text on dark', 'colors.fireworks':'Fireworks palette (RGB)',
  'introTeamVideo':'Video to play', 'introVideo':'Aether-prepared film', 'introStartsWithFilm':'Play film first', 'introTextOnly':'Play opening titles without footage', 'introMotionImage':'Animated film fallback', 'introFrames.image':'Film frame sheet',
  'introFrames.count':'Film frame count', 'introFrames.resumeImage':'Post-title frame sheet (optional)', 'introTitleCue':'Opening title cue (seconds)', 'introMusicCue':'Music entry (seconds)',
  'introCalls.film.audio':'First play call', 'introCalls.film.at':'First play start (film seconds)',
  'introCalls.gamesClip.audio':'Games insert call', 'introCalls.gamesClip.at':'Games insert start (clip seconds)',
  'introCalls.moments.audio':'Moments lead-in call', 'introCalls.moments.at':'Moments lead-in start (title seconds)',
  'introCalls.moments.titleSeconds':'Moments title length (seconds)',
  'introCalls.resume.audio':'Closing play call', 'introCalls.resume.at':'Closing play start (film seconds)',
  'socialPost.platform':'Platform', 'socialPost.handle':'Official account handle', 'socialPost.url':'Direct link to post',
  'socialPost.caption':'Full approved post caption', 'socialPost.image':'Approved post image or video still',
  'socialPost.video':'Approved autoplay video (optional)',
  'socialPost.likes':'Likes or reactions', 'socialPost.comments':'Comments or replies',
  'fanQuestion.prompt':'Question wording (optional)',
  'gamedayHeroes.fog':'Optional fog texture', cutout:'Transparent studio cutout', playerId:'Roster ID matched to game stats',
  'highlight.id':'Featured game', 'coachMessage.name':'Coach name', 'coachMessage.video':'Coach video',
  'coachMessage.preview':'Sample coach call',
  'coachMessage.headshot':'Coach headshot', 'coachMessage.headshotFocus':'Coach mouth position (e.g. 51% 37%)',
  'coachMessage.poster':'Coach video poster', 'coachMessage.captions':'Captions (WebVTT)',
  'gamedayLoadout.replaceStadium':'Replace the shared Stadium option', 'finale.style':'Finale style', 'merch.storeUrl':'Shop URL', 'gamedayLoadout.fanCaveScreen':'Fan Cave TV still',
  'gamedayLoadout.fanCaveVideo':'Fan Cave and donor clubhouse TV clip', 'gamedayLoadout.fanCaveMascotPlush':'Approved mascot plush cutout',
  'donorClub.name':'Club name', 'donorClub.shortName':'Short club name', 'donorClub.logo':'Optional club emblem',
  'donorClub.locker.name':'Room name', 'donorClub.locker.image':'Optional custom room photograph',
  'donorClub.locker.gifts.events':'Event position on custom photo (x,y %)', 'donorClub.locker.gifts.messages':'Message position on custom photo (x,y %)',
  'donorClub.locker.gifts.footage':'Film position on custom photo (x,y %)',
  'gamedayLoadout.stadiumLightMap':'Stadium lighting map', 'gamedayLoadout.tailgatePlateText':'Tailgate vanity plate text',
};
const assetTypes = new Set(['image','cutout','icon','video','audio','captions','webm','apple-video']);
const assetColumns = {
  Games:['opponentLogo','opponentHelmetLogo','highlightsPoster'], Athletes:['action','portrait'],
  Loadout:['image'], Honors:['photo'], DonorMessages:['video','poster'], Partners:['logo'], HeroMedia:['portrait','cutout'],
};
const selects = { site:['Home','Away','Neutral'], completed:['Yes','No'], rivalry:['Yes','No'], bowl:['Yes','No'],
  majorWin:['Yes','No'], group:['locations','snacks','gear'], theme:['foam','blanket'],
  type:['rank','national','conference','bowl'] };
const chapterGroups = [
  ['Hype Intro','Use the intro Aether prepared for your school, or upload your finished vertical MP4 or WebM, up to 100 MB. The working preview plays the selected intro after Start.',null,'intro'],
  ['Chapter transition clips','Optionally place one approved vertical clip between two neighboring chapters. Supply a 31-frame cut at 24 fps. The clip plays as fans move forward through the recap.',null,'chapterTransitions.'],
  ['Athlete cards','Aether prepares the player cards from the official roster and photo library. Add corrections here if needed.','Athletes'],
  ['Season honors','Leave blank for new campaigns while Season Honors is on hold.','Honors','championship.'],
  ['Featured win','Choose a completed win, with optional highlight and transition media.',null,'highlight','chapters.featuredWin'],
  ['Gameday Heroes','Leave off for new campaigns while Game Day Heroes is on hold.','HeroMedia','gamedayHeroes.','chapters.gamedayHeroes'],
  ['Jersey','Use the shared uniform, or provide your team’s cutout.',null,'jersey.','chapters.jersey'],
  ['Gameday Loadout','Aether researches venues, concession favorites, and fan gear. Use actual food photographs for local picks.','Loadout','gamedayLoadout.','gamedayLoadout.enabled'],
  ['Coach message','Confirm the official head coach photo and upload the vertical coach video. Aether can prepare the poster and captions. The labeled sample call uses the headshot.',null,'coachMessage.'],
  ['Donor clubhouse','Enter a club name to include the member card and clubhouse for eligible donors. The shared room uses your school colors and mark. Its TV reuses the clip from Gameday Loadout, or animates the club film poster or school artwork. You can supply an approved room photo instead. For messages, use coach or an Athletes ID in the From column.', ['DonorLevels','DonorMessages','DonorEvents'],'donorClub.'],
  ['Fan type','Show a fan profile based on their attendance.',null,null,'chapters.fanType'],
  ['Fan question','Ask fans one optional question after Your Fan Type: which of your teams’ home games they would like to see next. List up to three teams with home games you can sell, each with an optional ticket link. “None right now” and Skip are added for you. Leave the choices empty to leave the question out.','FanQuestion','fanQuestion.'],
  ['Post of the Season','Choose one official team post. Include the full caption and capture both engagement counts from the same snapshot. Add a video file if the original post is a clip.',null,'socialPost.'],
  ['Gameday photos','Leave off for new campaigns while Gameday Photos is on hold.',null,null,'chapters.eventPhotos'],
  ['Music','Confirm the school fight song and supply an approved stereo MP3 and recording credit. The shared soundtrack covers a missing track.',null,'music.'],
  ['Finale & partners','Set the closing message and optional sponsor placements.','Partners','finale.'],
  ['Merchandise','Aether finds the school’s official store and selects products. Add any store or product you prefer.','Merch','merch.'],
];
let model, packet, current = 0, dirty = false, busy = false, previewWarnings = [];
const opened = new Set();
const esc = value => String(value ?? '').replace(/[&<>"']/g,char =>
  ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[char]);
const answer = key => packet.answers[labels[key]] ?? '';
const settings = () => Object.fromEntries(packet.tables.Settings.slice(1));
const edit = () => model.status === 'draft';
const cutChapters = { numbers:'Points you saw', pack:'Trading cards', loadout:'Gameday Loadout', moment:'Featured win', fan:'Fan type', social:'Post of the Season' };
const cutFields = { video:'video', poster:'poster', frames:'frame sheet' };
const titleFor = key => {
  const [group, slot, field] = key.split('.');
  if (group === 'introCuts') return `The ${slot} ${cutFields[field]}`;
  if (group === 'chapterTransitions') {
    const [from, to] = slot.split('-to-');
    return `${cutChapters[from] ?? from} → ${cutChapters[to] ?? to} ${cutFields[field]}`;
  }
  return fieldTitles[key] || key.split('.').at(-1).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,char => char.toUpperCase());
};
const mediaUrl = filename => base + '/media/' + encodeURIComponent(filename);
const image = filename => /\.(?:webp|png|jpe?g|ico)$/i.test(filename || '');
const short = value => value || 'School';
const mediaRows = () => packet.tables.Media.slice(1);
function setAnswer(key,value) { packet.answers[labels[key]] = value; changed(); }
function setSetting(key,value) {
  const rows = packet.tables.Settings;
  const index = rows.findIndex((item,i) => i && item[0] === key);
  if (index < 0) { if (value) rows.push([key,value]); }
  else if (!value) rows.splice(index,1);
  else rows[index][1] = value;
  changed();
}
function changed() {
  dirty = true;
  statusLine.textContent = 'Unsaved changes';
  saveButton.disabled = busy || !edit();
  theme();
}
function showError(message = '') {
  notice.textContent = message;
  notice.hidden = !message;
  if (message) notice.scrollIntoView({ block:'nearest' });
}
async function request(action,method = 'GET',data) {
  const response = await fetch(base + '/' + action,{
    method,
    ...(data !== undefined && { headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function setBusy(value) {
  busy = value;
  panel.inert = busy;
  saveButton.disabled = busy || !edit() || !dirty;
  next.disabled = busy;
  previous.disabled = busy;
  for (const element of panel.querySelectorAll('button[data-action]')) element.disabled = busy;
}
function theme() {
  const style = document.documentElement.style;
  for (const [key,fallback] of Object.entries(defaults)) {
    const color = /^#[\da-f]{6}$/i.test(answer(key)) ? answer(key) : fallback;
    style.setProperty(key === 'background' ? '--ground' : '--' + key,color);
  }
  const name = short(answer('team'));
  document.querySelector('#school-name').textContent = name;
  document.querySelector('#school-season').textContent = `${answer('season')} FOOTBALL · SEASON SETUP`;
  document.querySelector('#school-initials').textContent = answer('shortTeam') || name.split(/\s+/).slice(0,3).map(word => word[0]).join('');
  const marks = settings();
  const filename = id => mediaRows().find(row => row[0] === id)?.[1];
  const mark = filename(marks['artwork.emblem']);
  const logo = document.querySelector('#school-logo');
  logo.hidden = !image(mark);
  document.querySelector('#school-initials').hidden = !logo.hidden;
  if (!logo.hidden && logo.getAttribute('src') !== mediaUrl(mark)) logo.src = mediaUrl(mark);
  const icon = filename(marks['artwork.favicon']) || mark;
  const iconLink = document.querySelector('link[rel=icon]');
  const iconUrl = image(icon) ? mediaUrl(icon) : '/workspace/icon.webp';
  if (iconLink.getAttribute('href') !== iconUrl) iconLink.href = iconUrl;
  const hero = document.querySelector('#hero-image');
  const photo = filename(marks['artwork.openingStadium']);
  const url = image(photo) ? mediaUrl(photo) : '/workspace/stadium.webp';
  if (hero.getAttribute('src') !== url) hero.src = url;
}

function selectOptions(values,value,placeholder = 'Select') {
  return `<option value="">${esc(placeholder)}</option>` + values.map(entry => {
    const [key,label] = Array.isArray(entry) ? entry : [entry,entry];
    return `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(label)}</option>`;
  }).join('');
}
function htmlField({ key,label = titleFor(key),value = '',attr,type='text',wide=false,placeholder }) {
  let input;
  if (Array.isArray(type)) input = `<select ${attr}>${selectOptions(type,value,placeholder)}</select>`;
  else if (type === 'color') input = `<div class="color-input"><input aria-label="${esc(label)} picker" type="color" data-pick="${esc(key)}" value="${esc(/^#[\da-f]{6}$/i.test(value) ? value : defaults[key] || '#000000')}" ><input type="text" ${attr} value="${esc(value)}" maxlength="7" placeholder="#000000"></div>`;
  else if (type === 'textarea') input = `<textarea ${attr}>${esc(value)}</textarea>`;
  else input = `<input type="${type}" ${attr} value="${esc(value)}">`;
  return `<label class="field${wide ? ' wide' : ''}"><span>${esc(label)}</span>${input}</label>`;
}
function assetChoices(type='image') {
  const valid = { image:/\.(png|jpe?g|webp)$/, cutout:/\.(png|webp)$/, icon:/\.(png|jpe?g|webp|ico)$/, video:/\.(mp4|webm)$/,
    audio:/\.mp3$/, captions:/\.vtt$/, webm:/\.webm$/, 'apple-video':/\.(mov|mp4)$/ };
  return mediaRows().filter(([,filename]) => valid[type].test(filename)).map(([id,filename,,alt]) =>
    [id,alt || model.assets.find(file => file.filename === filename)?.label || filename]);
}
function settingField(key) {
  const value = settings()[key] ?? '';
  const schema = SETTINGS[key] || (key.startsWith('chapterTransitions.') ? key.endsWith('.video') ? 'video' : 'image' : undefined);
  const type = assetTypes.has(schema) ? assetChoices(schema) : schema === 'boolean' ? ['Yes','No'] :
    schema === 'social-platform' ? ['Instagram','Facebook','X','TikTok'] : schema === 'whole-number' ? 'number' :
    schema === 'coach-preview' ? ['animated'] : schema === 'finale-style' ? ['cinematic','standard'] : schema === 'hex' ? 'color' : schema === 'url' ? 'url' : 'text';
  return htmlField({ key,value,type,attr:`data-setting="${key}"` });
}
const head = (title,copy) => `<div class="section-head"><h2>${title}</h2><p>${copy}</p></div>`;
function team() {
  const inputs = ['team','shortTeam','mascot','slug','season','venue','city','ticketsUrl'];
  return head('Team & brand','Set the school identity and the main ticket destination. Your colors and approved artwork appear in this workspace as you go.') +
    `<div class="fields">${inputs.map(key => htmlField({ key,label:FORM[key],value:answer(key),type:key === 'ticketsUrl' ? 'url' : 'text',
      attr:`data-answer="${key}"${['slug','season'].includes(key) ? ' readonly' : ''}` })).join('')}</div>` +
    `<section class="subsection"><h3>Brand colors</h3><div class="fields">${Object.keys(defaults).map(key => htmlField({
      key,label:FORM[key],value:answer(key),type:'color',attr:`data-answer="${key}"`,
    })).join('')}</div></section>`;
}

function media() {
  return head('Media library','Upload approved artwork and short game clips. Use original MP4 or MOV files, up to 100 MB each, and include any required credits. Assign an emblem and opening stadium photo before submission.') +
    `<div class="section-bar"><h3>Campaign artwork</h3><button class="button primary" data-action="choose-media" type="button">Add files</button></div>
    <input type="file" data-media-upload multiple hidden accept=".png,.jpg,.jpeg,.webp,.ico,.mp4,.webm,.mov,.mp3,.vtt">
    <div class="fields">${['artwork.emblem','artwork.openingStadium','artwork.wordmark','artwork.loadingMark','artwork.favicon','artwork.recapField'].map(settingField).join('')}</div>
    <details class="accordion subsection"><summary>Additional visual settings</summary><div class="fields">${Object.keys(SETTINGS)
      .filter(key => /^(artwork|helmet|colors)\./.test(key) && !['artwork.emblem','artwork.openingStadium','artwork.wordmark','artwork.loadingMark','artwork.favicon','artwork.recapField'].includes(key)).map(settingField).join('')}</div></details>
    <div class="asset-list">${mediaRows().map((row,i) => {
      const [id,filename,approved] = row;
      const label = model.assets.find(file => file.filename === filename)?.label || filename;
      return `<article class="asset"><div class="asset-head">${image(filename)
        ? `<img src="${mediaUrl(filename)}" alt="">` : '<span class="asset-thumb">MEDIA</span>'}<span>${esc(label)}</span></div>
        <label class="check"><input type="checkbox" data-cell="Media:${i+1}:2" ${approved === 'Yes' ? 'checked' : ''}>Approved for the recap</label>
        <details><summary>Alt text and credit</summary><div class="fields">${COLUMNS.Media.slice(3).map((key,j) => htmlField({
          key,value:row[j+3],attr:`data-cell="Media:${i+1}:${j+3}"`,type:/source|Url/.test(key) ? 'url' : 'text',
        })).join('')}</div></details></article>`;
    }).join('')}</div>`;
}

// Column titles that differ from the shared ones in fieldTitles
const tabFieldTitles = {
  FanQuestion:{ id:'Choice ID (e.g. mens-basketball)', label:'Team name fans see', url:'Ticket link (optional)' },
};
const tabTitles = { Games:'Schedule & scores', FanQuestion:'Choices' };
function table(tab) {
  const columns = COLUMNS[tab];
  const rows = packet.tables[tab].slice(1);
  return `<div class="section-bar"><h3>${tabTitles[tab] ?? tab.replace(/^Donor/, 'Member ')}</h3>
    <div><button class="button ghost" data-action="csv" data-tab="${tab}">Import CSV</button>
    <button class="button ghost" data-action="template" data-tab="${tab}">CSV template</button>
    <button class="button ghost" data-action="add" data-tab="${tab}">Add row</button></div></div>
    <input type="file" data-csv="${tab}" accept=".csv,text/csv" hidden>
    ${rows.length ? '' : '<p class="hint">Add a row or import this section from a spreadsheet.</p>'}
    ${rows.map((row,i) => {
      const heading = row[columns.indexOf('opponent')] || row[columns.indexOf('name')] || row[columns.indexOf('label')] || row[columns.indexOf('title')] || `Row ${i+1}`;
      const main = tab === 'Games' ? 7 : tab === 'Athletes' ? 6 : columns.length;
      const render = (key,j) => htmlField({ key,label:tabFieldTitles[tab]?.[key] ?? titleFor(key),value:row[j],attr:`data-cell="${tab}:${i+1}:${j}"`,
        type:assetColumns[tab]?.includes(key) ? assetChoices(key === 'video' ? 'video' : 'image') : selects[key] || (key === 'date' ? 'date' : 'text'),
      });
      return `<article class="row-card"><div class="row-bar"><strong>${esc(heading)}</strong><button class="button ghost" type="button" data-action="remove" data-tab="${tab}" data-row="${i+1}">Remove</button></div>
        <div class="fields">${columns.slice(0,main).map(render).join('')}</div>${main < columns.length ? `<details class="subsection"><summary>Additional details</summary>
        <div class="fields">${columns.slice(main).map((key,j) => render(key,j+main)).join('')}</div></details>` : ''}</article>`;
    }).join('')}`;
}

function hypeIntro(opts, keys) {
  const selected = opts.introTeamVideo || '';
  const media = packet.tables.Media;
  const row = media.findIndex(([id],i) => i > 0 && id === selected);
  const choices = assetChoices('video').filter(([id]) => id !== opts.introVideo || id === selected);
  const choice = htmlField({ key:'introTeamVideo',value:selected,type:choices,
    attr:'data-setting="introTeamVideo"',placeholder:'Use Aether’s prepared intro' });
  return `<div class="section-bar">${choice}<button class="button ghost" data-action="choose-intro" type="button">Upload hype video</button></div>
    <input type="file" data-intro-upload hidden accept=".mp4,.webm">
    ${row > 0 ? `<label class="check"><input type="checkbox" data-cell="Media:${row}:2" ${media[row][2] === 'Yes' ? 'checked' : ''}>Approve this video and its audio for the recap</label>` : ''}
    <details class="subsection"><summary>Aether intro settings</summary><div class="fields">${keys
      .filter(key => key !== 'introTeamVideo').map(settingField).join('')}</div></details>`;
}

function chapters() {
  const opts = settings();
  return head('Story chapters','Set up the parts of the recap you want to include. Chapters with shared artwork provide a starting point.') +
    chapterGroups.map(([name,copy,tab,prefix,toggle]) => {
      const keys = Object.keys(SETTINGS).filter(key => prefix && key.startsWith(prefix) && key !== toggle);
      if (prefix === 'chapterTransitions.') keys.push(...Object.keys(opts).filter(key =>
        key.startsWith(prefix) && !Object.hasOwn(SETTINGS, key)));
      const value = toggle && (toggle === 'chapters.eventPhotos' ? opts[toggle] === 'Yes' : opts[toggle] !== 'No');
      if (!keys.length && !tab && toggle) return `<label class="feature"><input type="checkbox" data-toggle="${toggle}" ${value ? 'checked' : ''}><span><strong>${name}</strong><small class="hint">${copy}</small></span></label>`;
      return `<details class="accordion" data-chapter="${esc(name)}" ${opened.has(name) ? 'open' : ''}><summary>${esc(name)}</summary>
        <p class="hint">${esc(copy)}</p>${toggle ? `<label class="feature"><input type="checkbox" data-toggle="${toggle}" ${value ? 'checked' : ''}>Include this chapter</label>` : ''}
        <div ${toggle && !value ? 'hidden' : ''}>${prefix === 'intro' ? hypeIntro(opts, keys) : keys.length ? `<div class="fields">${keys.map(settingField).join('')}</div>` : ''}
        ${[tab].flat().filter(Boolean).map(name => `<div class="subsection">${table(name)}</div>`).join('')}</div></details>`;
    }).join('');
}
function review() {
  const approved = answer('approved') === 'Yes';
  const { introTeamVideo, introVideo } = settings();
  const introName = introTeamVideo ? assetChoices('video').find(([id]) => id === introTeamVideo)?.[1] : '';
  return head('Review & submit','Open the working recap to check the school branding, media crops, season results, and ticket link. Submit once your team has approved those details.') +
    `<div class="review-block"><h3>${esc(answer('team'))} · ${esc(answer('season'))}</h3><ul class="review-list">
      <li>${packet.tables.Games.length - 1} schedule rows</li><li>${mediaRows().filter(row => row[2] === 'Yes').length} approved media files</li>
      <li>${packet.tables.Athletes.length - 1} athlete cards</li>
      ${introName ? `<li>Hype intro · ${esc(introName)}</li>` : introVideo ? '<li>Aether’s prepared hype intro</li>' : ''}</ul>
      <fieldset class="fields" ${edit() ? '' : 'disabled'}>${Object.keys(OPERATIONS).map(key => htmlField({
        key,label:OPERATIONS[key],value:answer(key),type:{email:'email',launch:'date',notes:'textarea'}[key] || 'text',
        wide:key === 'notes',attr:`data-answer="${key}"`,
      })).join('')}</fieldset>
      ${edit() ? `<label class="check review-approval"><input type="checkbox" data-approved ${approved ? 'checked' : ''}>I approve this season content for Aether to review.</label>` :
        `<p class="hint">${model.status === 'published' ? 'Published' : 'Submitted to Aether'}. Contact Aether to request a change.</p>`}
      <div class="review-actions"><button class="button ghost" type="button" data-action="preview">Build preview</button>
      ${model.preview ? `<a class="button ghost" href="/preview/${esc(model.id)}/" target="_blank" rel="noopener">Open recap ↗</a>` : ''}
      ${edit() ? '<button class="button primary" type="button" data-action="submit">Submit for review</button>' : ''}</div>
      ${previewWarnings.length ? `<ul class="review-list">${previewWarnings.map(warning => `<li>${esc(warning)}</li>`).join('')}</ul>` : ''}
    </div>`;
}
function render() {
  theme();
  steps.innerHTML = names.map((name,index) => `<button class="step" type="button" data-step="${index}" ${index === current ? 'aria-current="step"' : ''}>
    <span class="step-dot" aria-hidden="true"></span><span>${name}</span></button>`).join('');
  const content = [team,media,() => head('Season results','Import or enter the games the recap uses to calculate attendance and results. Use stable game IDs from the schedule.') + table('Games'),chapters,review][current]();
  panel.innerHTML = edit() || current === 4 ? content : `<fieldset disabled>${content}</fieldset>`;
  document.querySelector('.step-footer').hidden = current === 4;
  previous.hidden = current === 0;
  next.innerHTML = current === 3 ? 'Review <span aria-hidden="true">→</span>' : 'Continue <span aria-hidden="true">→</span>';
  statusLine.textContent = !edit() ? model.status === 'published' ? 'Published' : 'In review' :
    dirty ? 'Unsaved changes' : 'Draft saved';
  setBusy(busy);
}
async function save(submit=false) {
  if (!edit() || (!dirty && !submit)) return;
  if (submit && answer('approved') !== 'Yes') throw new Error('Check the approval box before submitting.');
  model = await request(submit ? 'submit' : 'state','PUT',{ packet,revision:model.revision });
  packet = model.packet;
  dirty = false;
  statusLine.textContent = submit ? 'In review' : 'Draft saved';
}
async function perform(task) {
  if (busy) return;
  showError();
  setBusy(true);
  try { await task(); }
  catch (error) { showError(error.message); }
  finally { setBusy(false); }
}
function go(index) {
  if (index < 0 || index >= names.length) return;
  perform(async () => { await save(); current = index; render(); steps.querySelector('[aria-current]').focus(); });
}
function setCell(control,value) {
  const [tab,row,col] = control.dataset.cell.split(':');
  packet.tables[tab][Number(row)][Number(col)] = value;
  changed();
}
panel.addEventListener('input',event => {
  if (busy || !edit()) return;
  const control = event.target;
  if (control.dataset.answer) setAnswer(control.dataset.answer,control.value);
  if (control.dataset.setting) {
    setSetting(control.dataset.setting,control.value);
    if (control.dataset.setting === 'introTeamVideo') {
      opened.add('Hype Intro');
      render();
      panel.querySelector('[data-setting="introTeamVideo"]').focus();
    }
  }
  if (control.dataset.pick) {
    const key = control.dataset.pick;
    const counterpart = control.nextElementSibling;
    counterpart.value = control.value.toUpperCase();
    if (counterpart.dataset.answer) setAnswer(key,counterpart.value); else setSetting(key,counterpart.value);
  }
  if (control.dataset.cell) setCell(control,control.type === 'checkbox' ? control.checked ? 'Yes' : 'No' : control.value);
  if (control.hasAttribute('data-approved')) setAnswer('approved',control.checked ? 'Yes' : 'No');
  if (control.dataset.toggle) { setSetting(control.dataset.toggle,control.checked ? 'Yes' : 'No'); render(); }
});
panel.addEventListener('toggle',event => {
  if (!event.target.dataset.chapter) return;
  if (event.target.open) opened.add(event.target.dataset.chapter); else opened.delete(event.target.dataset.chapter);
},true);
function parseCsv(input) {
  const rows = [];
  let row = [], value = '', inQuote = false;
  input = input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  for (let i=0;i<input.length;i++) {
    const char = input[i];
    if (char === '"') {
      if (inQuote && input[i+1] === '"') { value+='"'; i++; }
      else if (inQuote || !value) inQuote=!inQuote;
      else value+=char;
    } else if (!inQuote && char === ',') { row.push(value); value=''; }
    else if (!inQuote && char === '\n') { row.push(value); rows.push(row); row=[]; value=''; }
    else value+=char;
  }
  if (inQuote) throw new Error('The CSV contains an unclosed quote.');
  if (row.length || value) { row.push(value); rows.push(row); }
  return rows.filter(record => record.some(cell => cell.trim()));
}
panel.addEventListener('change',event => {
  const control = event.target;
  if (control.matches('[data-media-upload],[data-intro-upload]') && control.files.length) {
    const hypeVideo = control.hasAttribute('data-intro-upload');
    const files = [...control.files];
    perform(async () => {
      for (const file of files) {
        statusLine.textContent = 'Uploading ' + file.name;
        const response = await fetch(base + '/media?name=' + encodeURIComponent(file.name),{ method:'POST',body:file });
        const uploaded = await response.json();
        if (!response.ok) { render(); throw new Error(uploaded.error); }
        model.assets.push(uploaded);
        packet.tables.Media.push([uploaded.filename,uploaded.filename,'No','','','','','']);
        dirty = true;
        if (hypeVideo) {
          setSetting('introTeamVideo', uploaded.filename);
          opened.add('Hype Intro');
        }
      }
      await save(); render();
    });
  }
  if (control.dataset.csv && control.files.length) {
    const tab = control.dataset.csv, file=control.files[0];
    perform(async () => {
      if (file.size > 512 * 1024) throw new Error('Choose a CSV under 512 KB.');
      const [header,...rows] = parseCsv(await file.text());
      const columns = COLUMNS[tab];
      if (!header || columns.some(key => !header.includes(key))) throw new Error('Use the CSV template for ' + tab + ' and keep its column labels.');
      if (rows.length + packet.tables[tab].length > 401) throw new Error('Use at most 400 rows per section.');
      packet.tables[tab].push(...rows.map(row => columns.map(key => row[header.indexOf(key)] || '')));
      changed(); render();
    });
  }
});
panel.addEventListener('click',event => {
  const target = event.target.closest('button[data-action]');
  if (!target || busy) return;
  const { action,tab,row } = target.dataset;
  if (action === 'choose-media') panel.querySelector('[data-media-upload]').click();
  if (action === 'choose-intro') panel.querySelector('[data-intro-upload]').click();
  if (action === 'csv') panel.querySelector(`[data-csv="${tab}"]`).click();
  if (action === 'template') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([COLUMNS[tab].join(',')+'\n'],{ type:'text/csv' }));
    link.download = tab + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  }
  if (action === 'add') {
    const columns = COLUMNS[tab];
    packet.tables[tab].push(columns.map(key => key === 'site' ? 'Home' : key === 'completed' ? 'Yes' : ''));
    changed(); render();
  }
  if (action === 'remove') { packet.tables[tab].splice(Number(row),1); changed(); render(); }
  if (action === 'submit') perform(async () => { await save(true); render(); });
  if (action === 'preview') perform(async () => {
    await save();
    statusLine.textContent = 'Building preview…';
    try {
      const result = await request('preview','POST',{});
      model.preview = true; previewWarnings = result.warnings; render();
    } finally { if (!model.preview) statusLine.textContent = edit() ? 'Draft saved' : 'In review'; }
  });
});
steps.addEventListener('click',event => {
  const step = event.target.closest('[data-step]');
  if (step) go(Number(step.dataset.step));
});
saveButton.addEventListener('click',() => perform(async () => { await save(); render(); }));
previous.addEventListener('click',() => go(current - 1));
next.addEventListener('click',() => go(current + 1));
addEventListener('beforeunload',event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
try {
  model = await request('state');
  packet = model.packet;
  for (const [key,value] of Object.entries(defaults)) {
    if (!answer(key) && edit()) { packet.answers[FORM[key]] = value; dirty = true; }
  }
  if (!edit()) current = 4;
  render();
} catch (error) {
  panel.textContent = '';
  showError(error.message);
}
