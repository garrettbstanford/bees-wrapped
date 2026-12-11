import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function collectFields(record, prefix, fields) {
  for (const [key, value] of Object.entries(record)) {
    const field = prefix + key;
    if (Array.isArray(value) && value.some(item => item && typeof item === 'object' && !Array.isArray(item))) {
      for (const item of value) collectFields(item, `${field}[].`, fields);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      collectFields(value, `${field}.`, fields);
    } else {
      fields.add(field);
    }
  }
}

test('SUU team configuration fields are covered by the intake checklist', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  const window = {};
  runInNewContext(read('../public/college-football/southern-utah.js'), { window });
  const checklist = read('../docs/team-intake.md');
  const fields = new Set();
  collectFields(window.footballSeason, '', fields);
  const missing = [...fields].filter(field => !checklist.includes(`\`${field}\``));
  assert.deepEqual(missing, [], 'Document each team configuration field in docs/team-intake.md');
});

test('the SUU demo includes its fictional member on ordinary and named previews', () => {
  const config = readFileSync(new URL('../public/college-football/southern-utah.js', import.meta.url), 'utf8');
  const review = readFileSync(new URL('../public/college-football/demo-review.js', import.meta.url), 'utf8');
  function preview(hash, search = '') {
    const window = { location: { hash, search } };
    runInNewContext(config + review, { window, URLSearchParams });
    return window.footballFan;
  }
  assert.equal(preview('').donorClub.level, 'level-3');
  assert.equal(preview('#demo=fan').donorClub, undefined);
  assert.equal(preview('#demo=donor', '?s=next').donorClub, undefined);
  const namedFan = preview('#previewName=Sample%20Fan');
  assert.equal(namedFan.name, 'Sample Fan');
  assert.equal(namedFan.donorClub.level, 'level-3');
  assert.equal(preview('#demo=donor').donorClub.level, 'level-3');
  const namedMember = preview('#demo=donor&previewName=Sample%20Member');
  assert.equal(namedMember.name, 'Sample Member');
  assert.equal(namedMember.donorClub.level, 'level-3');
});
