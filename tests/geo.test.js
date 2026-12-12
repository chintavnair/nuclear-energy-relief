import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { featureCode, featureToShapes, buildCountryMeshes } from '../src/geo.js';

const geojson = JSON.parse(fs.readFileSync(new URL('../data/countries.geojson', import.meta.url), 'utf8'));

test('featureCode falls back to ADM0_A3 and maps Kosovo to OWID_KOS', () => {
  assert.equal(featureCode({ properties: { ISO_A3: '-99', ADM0_A3: 'FRA' } }), 'FRA');
  assert.equal(featureCode({ properties: { ISO_A3: '-99', ADM0_A3: 'KOS' } }), 'OWID_KOS');
  assert.equal(featureCode({ properties: { ISO_A3: 'USA', ADM0_A3: 'USA' } }), 'USA');
});

test('featureToShapes handles MultiPolygon with holes', () => {
  const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
  const feature = {
    geometry: {
      type: 'MultiPolygon',
      coordinates: [
        [square(0, 0, 10), square(2, 2, 3)],
        [square(20, 20, 5)],
      ],
    },
  };
  const shapes = featureToShapes(feature);
  assert.equal(shapes.length, 2);
  assert.equal(shapes[0].holes.length, 1);
  assert.equal(shapes[1].holes.length, 0);
});

test('featureToShapes handles a plain Polygon', () => {
  const feature = {
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]] },
  };
  assert.equal(featureToShapes(feature).length, 1);
});

test('France mesh excludes overseas territories (French Guiana) so it does not spike in South America', () => {
  const geometry = buildCountryMeshes(geojson).get('FRA').geometry;
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox.min.x > -20, `min lon was ${geometry.boundingBox.min.x}`);
});

test('Crimea belongs to Ukraine, not Russia (data attributes it to UKR)', () => {
  const meshes = buildCountryMeshes(geojson);
  const ukr = meshes.get('UKR').geometry;
  ukr.computeBoundingBox();
  assert.ok(ukr.boundingBox.min.y < 44.5, `UKR min lat was ${ukr.boundingBox.min.y}`);
  const rus = meshes.get('RUS').geometry.attributes.position;
  for (let i = 0; i < rus.count; i++) {
    const inCrimea = rus.getX(i) > 32.4 && rus.getX(i) < 36.6 && rus.getY(i) > 44.3 && rus.getY(i) < 46.3;
    assert.ok(!inCrimea, `RUS still has a vertex in Crimea at ${rus.getX(i)},${rus.getY(i)}`);
  }
});

test('buildCountryMeshes on the real file has key countries with non-empty geometry', () => {
  const meshes = buildCountryMeshes(geojson);
  for (const code of ['USA', 'FRA', 'OWID_KOS', 'SVN', 'BEL']) assert.ok(meshes.has(code), code);
  for (const [code, mesh] of meshes) {
    assert.ok(mesh.geometry.attributes.position.count > 0, code);
    assert.equal(mesh.userData.code, code);
  }
});
