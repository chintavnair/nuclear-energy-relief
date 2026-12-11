import test from 'node:test';
import assert from 'node:assert/strict';
import { heightFor, colorForFraction, legendTicks } from '../src/scale.js';

test('heightFor is zero for zero and negative input', () => {
  assert.equal(heightFor(0, 800, 40), 0);
  assert.equal(heightFor(-5, 800, 40), 0);
});

test('heightFor reaches maxHeight at maxTwh', () => {
  assert.equal(heightFor(800, 800, 40), 40);
});

test('heightFor uses a square-root scale, not linear', () => {
  assert.ok(Math.abs(heightFor(200, 800, 40) - 20) < 1e-9);
});

test('colorForFraction differs at the ends and clamps out-of-range input', () => {
  assert.notEqual(colorForFraction(0), colorForFraction(1));
  assert.equal(colorForFraction(-1), colorForFraction(0));
  assert.equal(colorForFraction(2), colorForFraction(1));
});

test('legendTicks starts at 0, ascends strictly and stays within maxTwh', () => {
  const ticks = legendTicks(784.78);
  assert.equal(ticks[0], 0);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] > ticks[i - 1]);
  assert.ok(ticks.every((t) => t <= 784.78));
});
