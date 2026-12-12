// Terrain surface from per-country heights. Pure typed-array maths (no three.js, no DOM).
//
// The map is a W x H grid of lon/lat cells (row 0 = south). Each cell stores up to K
// neighbouring countries with blur weights, so a country's height is a smooth blend that
// slopes down to its neighbours and the sea. Per frame a cell is just K multiply-adds.

const K = 4;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** Blur weights: for every cell the K strongest country ids nearby and their weights (sum 1). */
export function buildField(ids, W, H, radius) {
  const N = W * H;
  const idx = new Uint16Array(N * K);
  const w = new Float32Array(N * K);
  const kernel = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d = Math.hypot(dx, dy);
      if (d <= radius) kernel.push([dx, dy, 1 - d / (radius + 1)]);
    }
  }
  const cid = new Uint16Array(16);
  const cw = new Float32Array(16);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let n = 0;
      for (const [dx, dy, wk] of kernel) {
        const id = ids[clamp(j + dy, 0, H - 1) * W + clamp(i + dx, 0, W - 1)];
        let s = 0;
        while (s < n && cid[s] !== id) s++;
        if (s === n) {
          if (n === 16) continue;
          cid[n] = id;
          cw[n] = 0;
          n++;
        }
        cw[s] += wk;
      }
      const c = j * W + i;
      let kept = 0;
      for (let k = 0; k < K && k < n; k++) {
        let best = k;
        for (let m = k + 1; m < n; m++) if (cw[m] > cw[best]) best = m;
        [cid[k], cid[best]] = [cid[best], cid[k]];
        [cw[k], cw[best]] = [cw[best], cw[k]];
        kept += cw[k];
      }
      for (let k = 0; k < K && k < n; k++) {
        idx[c * K + k] = cid[k];
        w[c * K + k] = cw[k] / kept;
      }
    }
  }
  return { idx, w, ids, K };
}

function hash(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy, seed) * (1 - fx) + hash(ix + 1, iy, seed) * fx;
  const b = hash(ix, iy + 1, seed) * (1 - fx) + hash(ix + 1, iy + 1, seed) * fx;
  return a * (1 - fy) + b * fy;
}

/** Fractal value noise per cell in [-1, 1]; deterministic for a given seed. */
export function makeNoise(W, H, seed) {
  const out = new Float32Array(W * H);
  const octaves = 5;
  const baseFreq = 36 / W; // ~36 bumps across the globe at the lowest octave
  let total = 0;
  for (let o = 0; o < octaves; o++) total += 0.5 ** o;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let sum = 0;
      for (let o = 0; o < octaves; o++) {
        const f = baseFreq * 2 ** o;
        sum += (0.5 ** o) * valueNoise(i * f, j * f, seed + o * 101);
      }
      out[j * W + i] = clamp(sum / total, -1, 1);
    }
  }
  return out;
}

export function createSurface(N) {
  return {
    z: new Float32Array(N),
    h: new Float32Array(N),
    colors: new Float32Array(N * 3),
    normals: new Float32Array(N * 3),
  };
}

// Per-cell values that never change between years: sharp land/ocean mask and country borders
// (from the raw ids), ocean colour with a narrow shallow-water halo, brightness variation.
// Cached per field; rebuilt only if a different style or noise array is passed.
const statics = new WeakMap();

function staticsFor(field, style, noise, W, H) {
  const hit = statics.get(field);
  if (hit && hit.style === style && hit.noise === noise) return hit;
  const { idx, w, ids } = field;
  const N = W * H;
  const rugged = new Float32Array(N); // noise scaled by how much this cell is land
  const shade = new Float32Array(N); // static brightness variation + border lines
  const ocean = new Float32Array(N * 3);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const c = j * W + i;
      const id = ids[c];
      let land = 0;
      for (let k = 0; k < K; k++) if (idx[c * K + k] > 0) land += w[c * K + k];
      rugged[c] = clamp((land - 0.3) / 0.4, 0, 1) * noise[c];
      let edge = 0;
      if (id > 0) {
        const nb = [
          i > 0 ? ids[c - 1] : id, i < W - 1 ? ids[c + 1] : id,
          j > 0 ? ids[c - W] : id, j < H - 1 ? ids[c + W] : id,
        ];
        edge = nb.some((o) => o > 0 && o !== id) ? 1 : 0; // a border between two countries
      }
      shade[c] = id > 0 ? 1 + 0.1 * noise[c] - 0.28 * edge : 1;
      const t = clamp(land / 0.5, 0, 1) ** 3; // narrow shallow-water band along coasts
      for (let ch = 0; ch < 3; ch++) ocean[c * 3 + ch] = style.deep[ch] + (style.shallow[ch] - style.deep[ch]) * t;
    }
  }
  const made = { style, noise, rugged, shade, ocean };
  statics.set(field, made);
  return made;
}

/**
 * state: { height[id], nodata[id], ice[id] } indexed by country id (0 = ocean).
 * style: { base, maxHeight, lut (256 linear RGB triples), deep, shallow, noData, ice } (RGB 0..1).
 * The surface HEIGHT is blurred so countries slope into their neighbours; the COLOUR is not:
 * every cell takes the tint of its own country, so coasts and borders stay crisp.
 * Keep `style` and `noise` the same objects between calls for a given field (they are cached).
 */
export function computeSurface(field, state, style, noise, W, H, out) {
  const { idx, w, ids } = field;
  const { height, nodata, ice } = state;
  const st = staticsFor(field, style, noise, W, H);
  const N = W * H;
  const { base, maxHeight, lut } = style;
  const rugBase = 0.25;
  const rugSlope = 0.18;

  for (let c = 0; c < N; c++) {
    let h = 0;
    for (let k = 0; k < K; k++) h += w[c * K + k] * height[idx[c * K + k]];
    out.h[c] = h;
    // Rugged detail that grows with elevation, so high plateaus read as mountains.
    out.z[c] = h + st.rugged[c] * (rugBase + rugSlope * (h > base ? h - base : 0));
  }

  const dx = 360 / W;
  const dy = 180 / H;
  const [ndR, ndG, ndB] = style.noData;
  const [icR, icG, icB] = style.ice;
  for (let j = 0; j < H; j++) {
    const jD = j > 0 ? j - 1 : 0;
    const jU = j < H - 1 ? j + 1 : H - 1;
    const spanY = (jU - jD) * dy;
    for (let i = 0; i < W; i++) {
      const c = j * W + i;
      const iL = i > 0 ? i - 1 : 0;
      const iR = i < W - 1 ? i + 1 : W - 1;
      const gx = (out.z[j * W + iR] - out.z[j * W + iL]) / ((iR - iL) * dx);
      const gy = (out.z[jU * W + i] - out.z[jD * W + i]) / spanY;
      const inv = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      out.normals[c * 3] = -gx * inv;
      out.normals[c * 3 + 1] = -gy * inv;
      out.normals[c * 3 + 2] = inv;

      const o = c * 3;
      const id = ids[c];
      if (id === 0) { // sea: static colour
        out.colors[o] = st.ocean[o];
        out.colors[o + 1] = st.ocean[o + 1];
        out.colors[o + 2] = st.ocean[o + 2];
        continue;
      }
      let frac = (height[id] - base) / maxHeight;
      frac = frac < 0 ? 0 : frac > 1 ? 1 : frac;
      const li = Math.round(frac * 255) * 3;
      const nd = nodata[id] > 1 ? 1 : nodata[id];
      const ic = ice[id] > 1 ? 1 : ice[id];
      const sh = st.shade[c];
      let r = lut[li];
      let g = lut[li + 1];
      let b = lut[li + 2];
      r += (ndR - r) * nd; g += (ndG - g) * nd; b += (ndB - b) * nd;
      r += (icR - r) * ic; g += (icG - g) * ic; b += (icB - b) * ic;
      out.colors[o] = clamp(r * sh, 0, 1);
      out.colors[o + 1] = clamp(g * sh, 0, 1);
      out.colors[o + 2] = clamp(b * sh, 0, 1);
    }
  }
}
