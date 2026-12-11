import test from 'node:test';
import assert from 'node:assert/strict';
import { nextYear, playStart } from '../src/timeline.js';

test('nextYear advances by one', () => {
  assert.equal(nextYear(2024, 1955, 2025), 2025);
});

test('nextYear returns null at the last year so Play stops', () => {
  assert.equal(nextYear(2025, 1955, 2025), null);
});

test('playStart restarts from the first year when already at the end', () => {
  assert.equal(playStart(2025, 1955, 2025), 1955);
});

test('playStart continues from the current year otherwise', () => {
  assert.equal(playStart(1990, 1955, 2025), 1990);
});
