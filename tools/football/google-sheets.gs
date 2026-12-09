// Paste into Extensions > Apps Script in the linked Form response spreadsheet.
const WRAPPED_FORM_FIELDS = [
  'School display name', 'Short school name', 'Mascot or team nickname', 'School slug',
  'Football season year', 'Home venue name', 'Home venue city and state', 'Ticket or renewal URL',
  'Primary color', 'Accent color', 'Deep color', 'Background color', 'Light text color',
  'Campaign workbook link', 'Approved media folder link', 'Approved to build a preview?',
];
const WRAPPED_TABS = ['Games', 'Media', 'Settings', 'Athletes', 'Loadout', 'Merch', 'Honors', 'Partners', 'GameStatSources', 'GameStats', 'HeroMedia', 'DonorLevels', 'DonorMessages', 'DonorEvents', 'FanQuestion'];
const WRAPPED_PACKET_LINK = 'Preview packet link';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Season Wrapped')
    .addItem('Export selected football response', 'exportFootballResponse')
    .addToUi();
}

function exportFootballResponse() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const selected = sheet.getActiveRange();
  if (!selected || selected.getNumRows() !== 1 || selected.getRow() < 2) {
    throw new Error('Select a single response row below the column headings.');
  }
  exportFootballRow(sheet, selected.getRow());
}

// Optional installable trigger: From spreadsheet > On form submit.
function exportFootballOnSubmit(event) {
  exportFootballRow(event.range.getSheet(), event.range.getRow(), true);
}

function exportFootballRow(sheet, row, skipUnapproved = false) {
  const width = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
  const cells = sheet.getRange(row, 1, 1, width).getDisplayValues()[0];
  const answers = Object.fromEntries(WRAPPED_FORM_FIELDS.map(title => [title, responseValue(headers, cells, title)]));
  if (answers['Approved to build a preview?'].toLowerCase() !== 'yes') {
    if (skipUnapproved) return;
    throw new Error('The team must approve the preview before the packet can be exported.');
  }
  const slug = answers['School slug'];
  const year = answers['Football season year'];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^\d{4}$/.test(year)) {
    throw new Error('Use a lowercase hyphenated school slug and a four-digit season year.');
  }

  const workbookRef = wrappedDriveReference(answers['Campaign workbook link'], 'workbook');
  const workbook = SpreadsheetApp.openById(workbookRef.id);
  const tables = {};
  for (const [index, name] of WRAPPED_TABS.entries()) {
    const tab = workbook.getSheetByName(name);
    if (tab) tables[name] = tab.getDataRange().getDisplayValues();
    else if (index < 3) throw new Error('Missing workbook tab: ' + name);
  }
  const mediaRef = wrappedDriveReference(answers['Approved media folder link'], 'folder');
  const folder = mediaRef.key ? DriveApp.getFolderByIdAndResourceKey(mediaRef.id, mediaRef.key) : DriveApp.getFolderById(mediaRef.id);
  const files = wrappedMediaFiles(tables.Media, folder);
  delete answers['Campaign workbook link'];
  delete answers['Approved media folder link'];

  const outputId = PropertiesService.getScriptProperties().getProperty('WRAPPED_PACKET_FOLDER_ID');
  if (!outputId) throw new Error('Set WRAPPED_PACKET_FOLDER_ID to the restricted Aether output folder ID in Apps Script project settings.');
  const output = DriveApp.getFolderById(outputId);
  const file = output.createFile(
    slug + '-' + year + '-packet.json',
    JSON.stringify({ version: 1, answers, tables, files }, null, 2),
    'application/json'
  );
  const lock = LockService.getDocumentLock();
  lock.waitLock(30000);
  try {
    const lastColumn = sheet.getLastColumn();
    const currentHeaders = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
    const linkColumn = currentHeaders.indexOf(WRAPPED_PACKET_LINK) + 1 || lastColumn + 1;
    if (linkColumn > sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns());
    sheet.getRange(1, linkColumn).setValue(WRAPPED_PACKET_LINK);
    sheet.getRange(row, linkColumn).setValue(file.getUrl());
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function responseValue(headers, cells, title) {
  const column = headers.indexOf(title);
  if (column < 0) throw new Error('Missing Form question: ' + title);
  const value = cells[column].trim();
  if (!value) throw new Error('Complete this Form answer: ' + title);
  return value;
}

function wrappedDriveReference(url, type) {
  const match = type === 'workbook'
    ? url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)(?:[/?#]|$)/)
    : url.match(/^https:\/\/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/)([\w-]+)(?:[/?#]|$)/);
  if (!match) throw new Error('Use a Google ' + (type === 'workbook' ? 'Sheets workbook' : 'Drive folder') + ' link.');
  return { id: match[1], key: url.match(/[?&]resourcekey=([\w-]+)/i)?.[1] };
}

function wrappedMediaFiles(rows, folder) {
  const names = rows[0].map(value => value.trim());
  const filename = names.indexOf('filename');
  const approved = names.indexOf('approved');
  if (filename < 0 || approved < 0) throw new Error('Use the Media tab template with filename and approved columns.');
  const files = {};
  for (const row of rows.slice(1)) {
    const name = row[filename].trim();
    if (!name || !/^(yes|true)$/i.test(row[approved].trim()) || files[name]) continue;
    if (!/^[a-z0-9][a-z0-9_.-]*\.(?:png|jpe?g|webp|mp4|webm|mov|mp3|vtt|ico)$/i.test(name)) {
      throw new Error('Use an approved web media filename with no spaces or folders: ' + name);
    }
    const matches = folder.getFilesByName(name);
    if (!matches.hasNext()) throw new Error('Approved media folder is missing: ' + name);
    const file = matches.next();
    if (matches.hasNext()) throw new Error('Approved media filenames must be unique: ' + name);
    files[name] = { id: file.getId(), resourceKey: file.getResourceKey() || undefined };
  }
  return files;
}
