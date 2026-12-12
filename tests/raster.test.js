import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { countryPolygons } from '../src/geo.js';
import { rasterizeCountries, cellIndex } from '../src/raster.js';

const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];

test('cellIndex maps lon/lat to a row-major cell, row 0 = south', () => {
  assert.equal(cellIndex(-179.9, -89.9, 360, 180), 0);
  assert.equal(cellIndex(0.4, 0.4, 360, 180), 90 * 360 + 180);
  assert.equal(cellIndex(500, 500, 360, 180), 360 * 180 - 1); // clamped
});

test('rasterizeCountries fills polygons with 1-based ids and leaves holes empty', () => {
  const countries = [
    { code: 'A', polygons: [[square(0, 0, 40), square(10, 10, 10)]] }, // square with a hole
    { code: 'B', polygons: [[square(-60, -30, 20)]] },
  ];
  const ids = rasterizeCountries(countries, 360, 180);
  assert.equal(ids[cellIndex(5, 5, 360, 180)], 1);
  assert.equal(ids[cellIndex(15, 15, 360, 180)], 0); // hole
  assert.equal(ids[cellIndex(-50, -20, 360, 180)], 2);
  assert.equal(ids[cellIndex(100, 60, 360, 180)], 0);
});

test('rasterizing the real map puts known places in the right country', () => {
  const geojson = JSON.parse(fs.readFileSync(new URL('../data/countries.geojson', import.meta.url), 'utf8'));
  const countries = countryPolygons(geojson);
  const W = 720;
  const H = 360;
  const ids = rasterizeCountries(countries, W, H);
  const at = (lon, lat) => countries[ids[cellIndex(lon, lat, W, H)] - 1]?.code ?? 'OCEAN';
  assert.equal(at(-100, 40), 'USA');
  assert.equal(at(2.5, 47), 'FRA');
  assert.equal(at(34, 45), 'UKR'); // Crimea
  assert.equal(at(28.2, -29.6), 'LSO'); // Lesotho sits in a hole of South Africa
  assert.equal(at(-40, 0), 'OCEAN');
});
