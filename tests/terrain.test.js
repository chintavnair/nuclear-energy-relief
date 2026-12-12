import test from 'node:test';
import assert from 'node:assert/strict';
import { buildField, makeNoise, createSurface, computeSurface } from '../src/terrain.js';

// 32 x 16 grid: left half = country 1, right half = ocean (0).
const W = 32;
const H = 16;
const ids = new Uint16Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W / 2; i++) ids[j * W + i] = 1;

const lut = new Float32Array(256 * 3).fill(0.5);
const style = {
  base: 0.6, maxHeight: 24, lut,
  deep: [0, 0, 0.4], shallow: [0, 0.4, 0.6], noData: [0.8, 0.8, 0.8], ice: [1, 1, 1],
};
const zeroNoise = new Float32Array(W * H);

function surfaceFor(height, nodata = [0, 0]) {
  const field = buildField(ids, W, H, 3);
  const surface = createSurface(W * H);
  computeSurface(field, { height: Float32Array.from(height), nodata: Float32Array.from(nodata), ice: new Float32Array(2) }, style, zeroNoise, W, H, surface);
  return { field, surface };
}

test('buildField weights sum to 1 in every cell, interior cells belong to one country', () => {
  const { idx, w } = buildField(ids, W, H, 3);
  const K = idx.length / (W * H);
  for (let c = 0; c < W * H; c++) {
    let sum = 0;
    for (let k = 0; k < K; k++) sum += w[c * K + k];
    assert.ok(Math.abs(sum - 1) < 1e-4, `cell ${c} sums to ${sum}`);
  }
  const deep = 8 * W + 3; // far from the coast
  assert.equal(idx[deep * K], 1);
  assert.ok(w[deep * K] > 0.999);
});

test('computeSurface: country borders are drawn as a thin darker line, interiors are not', () => {
  const two = new Uint16Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) two[j * W + i] = i < W / 2 ? 1 : 2;
  const field = buildField(two, W, H, 3);
  const surface = createSurface(W * H);
  const state = { height: Float32Array.from([0, 5, 5]), nodata: new Float32Array(3), ice: new Float32Array(3) };
  computeSurface(field, state, style, zeroNoise, W, H, surface);
  const row = 8 * W;
  const at = (i) => surface.colors[(row + i) * 3];
  assert.ok(at(W / 2) < at(4) - 0.05, 'border cell is darker');
  assert.ok(Math.abs(at(W / 2 - 3) - at(4)) < 0.01, 'the line is thin: 3 cells away is back to normal');
});

test("computeSurface: each cell is tinted by its own country's height, not blended with its neighbour's", () => {
  const two = new Uint16Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) two[j * W + i] = i < W / 2 ? 1 : 2;
  const ramp = new Float32Array(256 * 3);
  for (let n = 0; n < 256; n++) ramp.set([n / 255, n / 255, n / 255], n * 3);
  const rampStyle = { ...style, lut: ramp };
  const field = buildField(two, W, H, 3);
  const surface = createSurface(W * H);
  // country 1 is flat lowland (frac 0 -> black), country 2 is the tallest possible (frac 1 -> white)
  const state = { height: Float32Array.from([0, 0.6, 24.6]), nodata: new Float32Array(3), ice: new Float32Array(3) };
  computeSurface(field, state, rampStyle, zeroNoise, W, H, surface);
  const row = 8 * W;
  assert.ok(surface.colors[(row + W / 2 - 2) * 3] < 0.03, 'low country stays dark right up to its border');
  assert.ok(surface.colors[(row + W / 2 + 2) * 3] > 0.95, 'tall country stays bright right up to its border');
});

test('computeSurface: plateau height inland, sea level offshore, smooth slope at the coast', () => {
  const { surface } = surfaceFor([0, 10.6]);
  const row = 8 * W;
  assert.ok(Math.abs(surface.z[row + 3] - 10.6) < 1e-3, `inland ${surface.z[row + 3]}`);
  assert.ok(Math.abs(surface.z[row + 28]) < 1e-3, `ocean ${surface.z[row + 28]}`);
  for (let i = 12; i < 20; i++) assert.ok(surface.z[row + i] >= surface.z[row + i + 1] - 1e-6, `monotonic at ${i}`);
});

test('computeSurface: colours are in 0..1 and normals are unit length', () => {
  const { surface } = surfaceFor([0, 10.6]);
  for (const v of surface.colors) assert.ok(v >= 0 && v <= 1);
  for (let c = 0; c < W * H; c++) {
    const len = Math.hypot(surface.normals[c * 3], surface.normals[c * 3 + 1], surface.normals[c * 3 + 2]);
    assert.ok(Math.abs(len - 1) < 1e-4);
  }
});

test('computeSurface: a no-data country is tinted grey, not green', () => {
  const normal = surfaceFor([0, 10.6], [0, 0]).surface.colors;
  const grey = surfaceFor([0, 10.6], [0, 1]).surface.colors;
  const c = (8 * W + 3) * 3;
  assert.notEqual(normal[c], grey[c]);
  assert.ok(Math.abs(grey[c] - 0.8) < 0.01);
});

test('makeNoise is deterministic and stays within -1..1', () => {
  const a = makeNoise(64, 32, 7);
  const b = makeNoise(64, 32, 7);
  assert.deepEqual(a, b);
  for (const v of a) assert.ok(v >= -1 && v <= 1);
  assert.notDeepEqual(a, makeNoise(64, 32, 8));
});
