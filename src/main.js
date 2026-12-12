import * as THREE from '../vendor/three.module.js';
import { parseCsv, buildDataset, valueAt } from './data.js';
import { countryPolygons } from './geo.js';
import { rasterizeCountries } from './raster.js';
import {
  buildField, makeNoise, createSurface, computeSurface,
} from './terrain.js';
import { pickTerrain } from './pick.js';
import { createScene } from './scene.js';
import { initUi } from './ui.js';
import {
  heightFor, colorForFraction, NO_DATA_COLOR, ANTARCTICA_COLOR,
} from './scale.js';

const W = 1080; // terrain grid: 0.33 degree cells
const H = 540;
const BLUR_RADIUS = 3; // cells (= 1 degree); how far a country's height slopes into its neighbours
const BASE = 0.6; // land sits a little above the ocean even with no nuclear output
const MAX_HEIGHT = 28; // map units (degrees) for the tallest possible country
const SETTLE_MS = 100; // exponential time constant: ~98% settled in 400 ms
const INITIAL_YEAR = 2024;

const status = document.getElementById('status');

async function loadText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

const rgb = (hex) => {
  const c = new THREE.Color(hex); // converted to linear, like vertex colours
  return [c.r, c.g, c.b];
};

function buildLut() {
  const lut = new Float32Array(256 * 3);
  for (let n = 0; n < 256; n++) lut.set(rgb(colorForFraction(n / 255)), n * 3);
  return lut;
}

function buildTerrainMesh(positions, surface) {
  const geometry = new THREE.BufferGeometry();
  const index = new Uint32Array((W - 1) * (H - 1) * 6);
  let p = 0;
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      index.set([a, b, d, a, d, c], p);
      p += 6;
    }
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(surface.normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(surface.colors, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // vertices move every frame
  return mesh;
}

async function main() {
  const [csv, geo] = await Promise.all([
    loadText('data/electricity-generation-from-nuclear.csv'),
    loadText('data/countries.geojson'),
  ]);
  const dataset = buildDataset(parseCsv(csv));
  const countries = countryPolygons(JSON.parse(geo));
  const ids = rasterizeCountries(countries, W, H);
  const field = buildField(ids, W, H, BLUR_RADIUS);
  const noise = makeNoise(W, H, 7);

  const nIds = countries.length + 1; // id 0 = ocean
  const codes = ['', ...countries.map((c) => c.code)];
  const names = ['', ...countries.map((c) => c.name)];
  const state = {
    height: new Float32Array(nIds),
    nodata: new Float32Array(nIds),
    ice: new Float32Array(nIds),
  };
  const target = { height: new Float32Array(nIds), nodata: new Float32Array(nIds) };
  state.ice[codes.indexOf('ATA')] = 1;

  const style = {
    base: BASE,
    maxHeight: MAX_HEIGHT,
    lut: buildLut(),
    deep: rgb(0x4a7090),
    shallow: rgb(0x86b0c4),
    noData: rgb(NO_DATA_COLOR),
    ice: rgb(ANTARCTICA_COLOR),
  };

  const surface = createSurface(W * H);
  const positions = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const c = (j * W + i) * 3;
      positions[c] = -180 + ((i + 0.5) * 360) / W;
      positions[c + 1] = -90 + ((j + 0.5) * 180) / H;
    }
  }
  const mesh = buildTerrainMesh(positions, surface);
  const { geometry } = mesh;

  const view = createScene(document.getElementById('app'));
  view.scene.add(mesh);

  function refreshSurface() {
    computeSurface(field, state, style, noise, W, H, surface);
    for (let c = 0; c < W * H; c++) positions[c * 3 + 2] = surface.z[c];
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  let dirty = true;

  /** Set the target height and no-data tint of every country for `year`. */
  function applyYear(year, { animate = true } = {}) {
    for (let id = 1; id < nIds; id++) {
      const code = codes[id];
      const twh = valueAt(dataset, code, year);
      if (code === 'ATA' || twh === null) {
        target.height[id] = BASE;
        target.nodata[id] = code === 'ATA' ? 0 : 1;
      } else {
        target.height[id] = BASE + heightFor(twh, dataset.maxTwh, MAX_HEIGHT);
        target.nodata[id] = 0;
      }
    }
    if (!animate) {
      state.height.set(target.height);
      state.nodata.set(target.nodata);
    }
    dirty = true;
  }

  view.onFrame((dt) => {
    const k = 1 - Math.exp(-dt / SETTLE_MS);
    let moving = false;
    for (let id = 1; id < nIds; id++) {
      for (const key of ['height', 'nodata']) {
        const delta = target[key][id] - state[key][id];
        if (Math.abs(delta) > 0.003) {
          state[key][id] += delta * k;
          moving = true;
        } else if (delta !== 0) {
          state[key][id] = target[key][id];
          moving = true;
        }
      }
    }
    if (moving || dirty) {
      refreshSurface();
      dirty = false;
    }
  });

  // Hover: march the pointer ray against the terrain height grid.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = view.renderer.domElement;
  function getHover(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, view.camera);
    const { origin, direction } = raycaster.ray;
    const hit = pickTerrain(origin, direction, { W, H, z: surface.z });
    if (!hit) return null;
    const id = ids[hit.j * W + hit.i];
    if (id === 0 || codes[id] === 'ATA') return null;
    return { code: codes[id], name: names[id] };
  }

  const ui = initUi({
    dataset,
    onYear: (y) => applyYear(y),
    getHover,
    resetView: view.resetView,
    topView: view.topView,
  });
  ui.setYear(INITIAL_YEAR);
  applyYear(INITIAL_YEAR, { animate: false });
  refreshSurface();
  dirty = false;
  status.classList.add('hidden');
}

main().catch((err) => {
  console.error(err);
  status.textContent = `Could not load the map: ${err.message}`;
});
