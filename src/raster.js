// Rasterise country polygons onto a lon/lat grid. Row 0 is the SOUTH edge (lat -90).

/** Row-major cell index for a lon/lat, clamped to the grid. */
export function cellIndex(lon, lat, W, H) {
  const i = Math.min(W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * W)));
  const j = Math.min(H - 1, Math.max(0, Math.floor(((lat + 90) / 180) * H)));
  return j * W + i;
}

/** Even-odd scanline fill of one polygon (outer ring + holes) into `ids`. */
function fillPolygon(rings, id, ids, W, H) {
  const edges = [];
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const ring of rings) {
    for (let k = 0; k < ring.length - 1; k++) {
      const [x0, y0] = ring[k];
      const [x1, y1] = ring[k + 1];
      if (y0 === y1) continue;
      edges.push(y0 < y1 ? [x0, y0, x1, y1] : [x1, y1, x0, y0]);
      minLat = Math.min(minLat, y0, y1);
      maxLat = Math.max(maxLat, y0, y1);
    }
  }
  const cellH = 180 / H;
  const cellW = 360 / W;
  const j0 = Math.max(0, Math.ceil((minLat + 90) / cellH - 0.5));
  const j1 = Math.min(H - 1, Math.floor((maxLat + 90) / cellH - 0.5));
  for (let j = j0; j <= j1; j++) {
    const lat = -90 + (j + 0.5) * cellH;
    const xs = [];
    for (const [x0, y0, x1, y1] of edges) {
      if (lat >= y0 && lat < y1) xs.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] + 180) / cellW - 0.5));
      const i1 = Math.min(W - 1, Math.ceil((xs[k + 1] + 180) / cellW - 0.5) - 1);
      for (let i = i0; i <= i1; i++) ids[j * W + i] = id;
    }
  }
}

/** Country i gets id i + 1; 0 means ocean. */
export function rasterizeCountries(countries, W, H) {
  const ids = new Uint16Array(W * H);
  countries.forEach((country, n) => {
    for (const rings of country.polygons) fillPolygon(rings, n + 1, ids, W, H);
  });
  return ids;
}
