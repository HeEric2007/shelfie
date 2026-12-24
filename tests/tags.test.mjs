import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, clean, cleanTags } from '../docs/js/db.js';

test('tags are cleaned, empty or tampered', () => {
  for (const x of [null, undefined, 5, 'desk', {}, [null, 5, {}, '', '  ', '#']]) assert.deepEqual(cleanTags(x), []);
  assert.deepEqual(cleanTags([' desk ', 'Desk', 'gift  from\nMia', '#shelf', 'x'.repeat(99)]), ['desk', 'gift from Mia', 'shelf', 'x'.repeat(24)]);
  assert.equal(cleanTags(Array.from({ length: 30 }, (_, i) => `t${i}`)).length, TAGS);
  assert.deepEqual(clean([{ id: 'a', tags: ['desk'] }])[0].tags, ['desk']); assert.equal('tags' in clean([{ id: 'a', tags: 'x' }])[0], false);
});
