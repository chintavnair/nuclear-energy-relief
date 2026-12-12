import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTerrain } from '../src/pick.js';

const W = 360;
const H = 180;
const flat = { W, H, z: new Float32Array(W * H) };

// A 10-unit-tall block covering lon 0..20, all latitudes.
const block = { W, H, z: new Float32Array(W * H) };
for (let j = 0; j < H; j++) for (let i = 180; i < 200; i++) block.z[j * W + i] = 10;

test('a ray straight down hits the cell beneath it', () => {
  const hit = pickTerrain({ x: 10.2, y: 20.2, z: 100 }, { x: 0, y: 0, z: -1 }, flat);
  assert.ok(Math.abs(hit.x - 10.2) < 0.6 && Math.abs(hit.y - 20.2) < 0.6);
});

test('an oblique ray lands on the top of a tall block, not on the ground behind it', () => {
  // Ray heading east and down; at x=0 it is 5 high, below the 10-unit block top, so it must hit the block face.
  const dir = { x: 1, y: 0, z: -0.5 };
  const hit = pickTerrain({ x: -30, y: 0.2, z: 20 }, dir, block);
  assert.ok(hit.x >= -1 && hit.x <= 2, `hit.x was ${hit.x}`);
});

test('a ray pointing away from the map returns null', () => {
  assert.equal(pickTerrain({ x: 0, y: 0, z: 50 }, { x: 0, y: 0, z: 1 }, flat), null);
});

test('a ray that only passes outside the map bounds returns null', () => {
  assert.equal(pickTerrain({ x: 500, y: 0, z: 50 }, { x: 0, y: 0, z: -1 }, flat), null);
});
