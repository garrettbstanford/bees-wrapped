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
