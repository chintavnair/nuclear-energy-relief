// GeoJSON -> plain country polygon lists (no three.js). Coordinates stay in (lon, lat) degrees.

export function featureCode(feature) {
  const { ISO_A3, ADM0_A3 } = feature.properties;
  const code = ISO_A3 && ISO_A3 !== '-99' ? ISO_A3 : ADM0_A3;
  return code === 'KOS' ? 'OWID_KOS' : code;
}

// Natural Earth lumps some overseas territories into the parent country. They would rise
// with the parent's height far from the mainland (e.g. French Guiana in South America).
const KEEP_POLYGON = {
  FRA: (x) => x > -20, // mainland France and Corsica only
};

// Natural Earth draws Crimea inside Russia; the data (OWID) counts it with Ukraine.
const TERRITORY_TRANSFERS = [
  { from: 'RUS', to: 'UKR', box: { minX: 32, maxX: 37, minY: 44, maxY: 47 } },
];

const polygonsOf = (feature) => (feature.geometry.type === 'Polygon'
  ? [feature.geometry.coordinates]
  : feature.geometry.coordinates);

function inBox(polygon, { minX, maxX, minY, maxY }) {
  return polygon[0].every(([x, y]) => x > minX && x < maxX && y > minY && y < maxY);
}

/** One entry per country: { code, name, polygons }, each polygon = [outerRing, ...holeRings]. */
export function countryPolygons(geojson) {
  const countries = new Map();
  for (const feature of geojson.features) {
    const code = featureCode(feature);
    let polygons = polygonsOf(feature);
    const keep = KEEP_POLYGON[code];
    if (keep) polygons = polygons.filter((poly) => keep(poly[0][0][0]));
    countries.set(code, { code, name: feature.properties.NAME, polygons });
  }
  for (const { from, to, box } of TERRITORY_TRANSFERS) {
    const src = countries.get(from);
    const dst = countries.get(to);
    if (!src || !dst) continue;
    const moved = src.polygons.filter((p) => inBox(p, box));
    src.polygons = src.polygons.filter((p) => !inBox(p, box));
    dst.polygons = [...dst.polygons, ...moved];
  }
  return [...countries.values()];
}
