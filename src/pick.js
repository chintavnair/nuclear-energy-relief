// Ray-march a ray against the terrain height grid. Replaces mesh raycasting, which would be
// far too slow against a quarter-million-vertex surface on every pointer move.
// Map units are degrees: x = lon, y = lat. The grid is W x H, row 0 = south.

function heightAt(surface, x, y) {
  const { W, H, z } = surface;
  const i = Math.floor(((x + 180) / 360) * W);
  const j = Math.floor(((y + 90) / 180) * H);
  if (i < 0 || i >= W || j < 0 || j >= H) return null; // off the map
  return z[j * W + i];
}

/** First point where the ray goes below the terrain, or null. Returns {x, y, i, j}. */
export function pickTerrain(origin, dir, surface, maxDist = 1800, step = 0.5) {
  const len = Math.hypot(dir.x, dir.y, dir.z);
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
  const at = (t) => ({ x: origin.x + d.x * t, y: origin.y + d.y * t, z: origin.z + d.z * t });
  const hits = (t) => {
    const p = at(t);
    const h = heightAt(surface, p.x, p.y);
    return h !== null && p.z <= h;
  };
  let prev = 0;
  for (let t = 0; t <= maxDist; t += step) {
    if (hits(t)) {
      // Refine between the last miss and this hit.
      let lo = prev;
      let hi = t;
      for (let n = 0; n < 8; n++) {
        const mid = (lo + hi) / 2;
        if (hits(mid)) hi = mid; else lo = mid;
      }
      const p = at(hi);
      return {
        x: p.x,
        y: p.y,
        i: Math.floor(((p.x + 180) / 360) * surface.W),
        j: Math.floor(((p.y + 90) / 180) * surface.H),
      };
    }
    prev = t;
  }
  return null;
}
