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

test('buildCountryMeshes on the real file has key countries with non-empty geometry', () => {
  const meshes = buildCountryMeshes(geojson);
  for (const code of ['USA', 'FRA', 'OWID_KOS', 'SVN', 'BEL']) assert.ok(meshes.has(code), code);
  for (const [code, mesh] of meshes) {
    assert.ok(mesh.geometry.attributes.position.count > 0, code);
    assert.equal(mesh.userData.code, code);
  }
});
