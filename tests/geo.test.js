import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { featureCode, countryPolygons } from '../src/geo.js';

const geojson = JSON.parse(fs.readFileSync(new URL('../data/countries.geojson', import.meta.url), 'utf8'));
const countries = countryPolygons(geojson);
const byCode = new Map(countries.map((c) => [c.code, c]));
const points = (country) => country.polygons.flatMap((rings) => rings.flat());

test('featureCode falls back to ADM0_A3 and maps Kosovo to OWID_KOS', () => {
  assert.equal(featureCode({ properties: { ISO_A3: '-99', ADM0_A3: 'FRA' } }), 'FRA');
  assert.equal(featureCode({ properties: { ISO_A3: '-99', ADM0_A3: 'KOS' } }), 'OWID_KOS');
  assert.equal(featureCode({ properties: { ISO_A3: 'USA', ADM0_A3: 'USA' } }), 'USA');
});

test('countryPolygons normalises Polygon and MultiPolygon (with holes) to polygon lists', () => {
  const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
  const out = countryPolygons({
    features: [
      { properties: { ISO_A3: 'AAA', ADM0_A3: 'AAA', NAME: 'A' }, geometry: { type: 'Polygon', coordinates: [square(0, 0, 4)] } },
      {
        properties: { ISO_A3: 'BBB', ADM0_A3: 'BBB', NAME: 'B' },
        geometry: { type: 'MultiPolygon', coordinates: [[square(0, 0, 10), square(2, 2, 3)], [square(20, 20, 5)]] },
      },
    ],
  });
  assert.equal(out[0].polygons.length, 1);
  assert.equal(out[1].polygons.length, 2);
  assert.equal(out[1].polygons[0].length, 2); // outer ring + one hole
  assert.equal(out[1].name, 'B');
});

test('France excludes overseas territories (French Guiana)', () => {
  assert.ok(Math.min(...points(byCode.get('FRA')).map(([x]) => x)) > -20);
});

test('Crimea belongs to Ukraine, not Russia (data attributes it to UKR)', () => {
  assert.ok(Math.min(...points(byCode.get('UKR')).map(([, y]) => y)) < 44.5);
  for (const [x, y] of points(byCode.get('RUS'))) {
    assert.ok(!(x > 32.4 && x < 36.6 && y > 44.3 && y < 46.3), `RUS vertex in Crimea at ${x},${y}`);
  }
});

test('real file has key countries including Kosovo and Slovenia, with no duplicate codes', () => {
  for (const code of ['USA', 'FRA', 'OWID_KOS', 'SVN', 'BEL']) assert.ok(byCode.has(code), code);
  assert.equal(byCode.size, countries.length);
});
