// The calendar: months are laid out right, and moving around never skips or invents a day.
import test from 'node:test'; import assert from 'node:assert/strict';
import { month, nice, shift } from '../docs/js/calendar.js';
test('months start on the right weekday and have the right days', () => {
  const dec = month(2026, 11); assert.equal(dec.indexOf('2026-12-01'), 2); assert.equal(dec.at(-1), '2026-12-31');
  assert.equal(month(2024, 1).at(-1), '2024-02-29'); assert.equal(month(2026, 1).at(-1), '2026-02-28');
  for (let y = 2004; y < 2040; y++) for (let m = 0; m < 12; m++) assert.ok(month(y, m).length <= 42);
});
test('moving by day, month and year', () => {
  assert.equal(shift('2026-12-31', 1), '2027-01-01'); assert.equal(shift('2026-03-01', -1), '2026-02-28'); assert.equal(shift('2026-03-08', 1), '2026-03-09');
  assert.equal(shift('2026-01-31', 0, 1), '2026-02-28'); assert.equal(shift('2026-03-31', 0, -1), '2026-02-28'); assert.equal(shift('2024-02-29', 0, 12), '2025-02-28');
});
test('days read well', () => { assert.equal(nice('2026-12-22'), 'Dec 22, 2026'); assert.equal(nice(''), 'Not set'); });
