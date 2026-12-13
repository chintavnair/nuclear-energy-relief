import test from 'node:test';
import assert from 'node:assert/strict';
import { yearX, seriesPoints, linePath, areaPath, ordinal, pointAt } from '../src/chart.js';

const world = new Map([[1965, 10], [1966, 20], [1968, 40], [1970, 30], [1960, 999]]);

test('yearX spans the full width', () => {
  assert.equal(yearX(1965, 1965, 1970, 500), 0);
  assert.equal(yearX(1970, 1965, 1970, 500), 500);
  assert.equal(yearX(1967.5, 1965, 1970, 500), 250);
});

test('seriesPoints keeps the year range, skips missing years and puts the max at the top', () => {
  const pts = seriesPoints(world, 1965, 1970, 500, 100);
  assert.deepEqual(pts.map((p) => p.year), [1965, 1966, 1968, 1970]);
  assert.equal(pts[0].x, 0);
  assert.equal(pts.at(-1).x, 500);
  assert.equal(pts.find((p) => p.year === 1968).y, 0);
  assert.equal(pts[0].y, 75);
});

test('seriesPoints with an empty series returns no points', () => {
  assert.deepEqual(seriesPoints(new Map(), 1965, 1970, 500, 100), []);
});

test('areaPath closes along the baseline', () => {
  const pts = seriesPoints(world, 1965, 1970, 500, 100);
  const d = areaPath(pts, 100);
  assert.ok(d.startsWith(linePath(pts)));
  assert.ok(d.endsWith('L500,100L0,100Z'));
  assert.equal(areaPath([], 100), '');
});

test('ordinal suffixes', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
});

test('pointAt finds the point of a year, or null', () => {
  const pts = seriesPoints(world, 1965, 1970, 500, 100);
  assert.equal(pointAt(pts, 1966).x, 100);
  assert.equal(pointAt(pts, 1967), null);
});
