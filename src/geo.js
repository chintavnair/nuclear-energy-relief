// GeoJSON -> three.js country meshes. The map is 360 x 180 units: x = longitude, y = latitude.
import * as THREE from '../vendor/three.module.js';
import { OUTLINE_COLOR } from './scale.js';

export function featureCode(feature) {
  const { ISO_A3, ADM0_A3 } = feature.properties;
  const code = ISO_A3 && ISO_A3 !== '-99' ? ISO_A3 : ADM0_A3;
  return code === 'KOS' ? 'OWID_KOS' : code;
}

const toPoints = (ring) => ring.map(([x, y]) => new THREE.Vector2(x, y));

export function featureToShapes(feature) {
  const { type, coordinates } = feature.geometry;
  const polygons = type === 'Polygon' ? [coordinates] : coordinates;
  return polygons.map(([outer, ...holes]) => {
    const shape = new THREE.Shape(toPoints(outer));
    for (const hole of holes) shape.holes.push(new THREE.Path(toPoints(hole)));
    return shape;
  });
}

// Natural Earth lumps some overseas territories into the parent country. They would rise
// with the parent's height far from the mainland (e.g. French Guiana in South America).
const KEEP_POLYGON = {
  FRA: (x) => x > -20, // mainland France and Corsica only
};

function withoutExclaves(code, feature) {
  const keep = KEEP_POLYGON[code];
  if (!keep || feature.geometry.type !== 'MultiPolygon') return feature;
  const coordinates = feature.geometry.coordinates.filter((poly) => keep(poly[0][0][0]));
  return { ...feature, geometry: { type: 'MultiPolygon', coordinates } };
}

// Natural Earth draws Crimea inside Russia; the data (OWID) counts it with Ukraine.
const TERRITORY_TRANSFERS = [
  { from: 'RUS', to: 'UKR', box: { minX: 32, maxX: 37, minY: 44, maxY: 47 } },
];

function inBox(polygon, { minX, maxX, minY, maxY }) {
  return polygon[0].every(([x, y]) => x > minX && x < maxX && y > minY && y < maxY);
}

/** Returns the features with the polygons listed in TERRITORY_TRANSFERS moved to their data owner. */
function reassignTerritories(features) {
  const byCode = new Map(features.map((f) => [featureCode(f), f]));
  const out = new Map(byCode);
  for (const { from, to, box } of TERRITORY_TRANSFERS) {
    const src = out.get(from);
    const dst = out.get(to);
    if (!src || !dst || src.geometry.type !== 'MultiPolygon') continue;
    const moved = src.geometry.coordinates.filter((p) => inBox(p, box));
    if (!moved.length) continue;
    const kept = src.geometry.coordinates.filter((p) => !inBox(p, box));
    const dstPolys = dst.geometry.type === 'Polygon' ? [dst.geometry.coordinates] : dst.geometry.coordinates;
    out.set(from, { ...src, geometry: { type: 'MultiPolygon', coordinates: kept } });
    out.set(to, { ...dst, geometry: { type: 'MultiPolygon', coordinates: [...dstPolys, ...moved] } });
  }
  return [...out.values()];
}

/** One unit-depth extruded mesh per country, keyed by CSV code. Height is set later via scale.z. */
export function buildCountryMeshes(geojson) {
  const meshes = new Map();
  for (const feature of reassignTerritories(geojson.features)) {
    const code = featureCode(feature);
    const geometry = new THREE.ExtrudeGeometry(featureToShapes(withoutExclaves(code, feature)), {
      depth: 1, bevelEnabled: false,
    });
    // ExtrudeGeometry has two groups: 0 = top and bottom caps, 1 = side walls. Separate materials let
    // main.js keep the walls a darker shade of the top colour.
    const materials = [0, 1].map(() => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }));
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const outline = new THREE.LineBasicMaterial({ color: OUTLINE_COLOR });
    for (const shape of featureToShapes(withoutExclaves(code, feature))) {
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(shape.getPoints()), outline);
      ring.position.z = 1.003; // local top of the unit-depth extrusion; scales with the mesh
      mesh.add(ring);
    }
    mesh.userData = { code, name: feature.properties.NAME, outline };
    meshes.set(code, mesh);
  }
  return meshes;
}
