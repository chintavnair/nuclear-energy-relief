import * as THREE from '../vendor/three.module.js';
import { parseCsv, buildDataset, valueAt } from './data.js';
import { buildCountryMeshes } from './geo.js';
import { createScene } from './scene.js';
import { initUi } from './ui.js';
import {
  heightFor, colorForFraction, NO_DATA_COLOR, ANTARCTICA_COLOR,
} from './scale.js';

const BASE = 0.6; // thin slab so land reads as raised above the ocean
const MAX_HEIGHT = 24; // map units (degrees) for the tallest possible country
const SETTLE_MS = 100; // exponential time constant: ~98% settled in 400 ms
const INITIAL_YEAR = 2024;

const status = document.getElementById('status');

async function loadText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

async function main() {
  const [csv, geo] = await Promise.all([
    loadText('data/electricity-generation-from-nuclear.csv'),
    loadText('data/countries.geojson'),
  ]);
  const dataset = buildDataset(parseCsv(csv));
  const meshes = buildCountryMeshes(JSON.parse(geo));

  const view = createScene(document.getElementById('app'));
  const targets = new Map(); // code -> {height, color: THREE.Color}
  for (const [code, mesh] of meshes) {
    mesh.scale.z = BASE;
    view.scene.add(mesh);
    targets.set(code, { height: BASE, color: new THREE.Color(NO_DATA_COLOR) });
    mesh.material.color.setHex(NO_DATA_COLOR);
  }

  /** Set the target height and colour of every country for `year`. */
  function applyYear(year, { animate = true } = {}) {
    for (const [code, mesh] of meshes) {
      const t = targets.get(code);
      const twh = valueAt(dataset, code, year);
      if (code === 'ATA') {
        t.height = BASE;
        t.color.setHex(ANTARCTICA_COLOR);
      } else if (twh === null) {
        t.height = BASE;
        t.color.setHex(NO_DATA_COLOR);
      } else {
        t.height = BASE + heightFor(twh, dataset.maxTwh, MAX_HEIGHT);
        t.color.setHex(colorForFraction(Math.sqrt(twh / dataset.maxTwh)));
      }
      if (!animate) {
        mesh.scale.z = t.height;
        mesh.material.color.copy(t.color);
      }
    }
  }

  view.onFrame((dt) => {
    const k = 1 - Math.exp(-dt / SETTLE_MS);
    for (const [code, mesh] of meshes) {
      const t = targets.get(code);
      mesh.scale.z += (t.height - mesh.scale.z) * k;
      mesh.material.color.lerp(t.color, k);
    }
  });

  // Hover: raycast against the country meshes on pointer move.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = view.renderer.domElement;
  const pickable = [...meshes.values()];
  function getHover(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, view.camera);
    const [hit] = raycaster.intersectObjects(pickable, false);
    if (!hit || hit.object.userData.code === 'ATA') return null;
    return hit.object.userData;
  }

  const ui = initUi({
    dataset,
    onYear: (y) => applyYear(y),
    getHover,
    resetView: view.resetView,
    topView: view.topView,
  });
  ui.setYear(INITIAL_YEAR);
  // One orchestrated moment: the countries rise out of the pool on first load.
  applyYear(INITIAL_YEAR, { animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
  status.classList.add('hidden');
  return { dataset, meshes, view, applyYear };
}

main().catch((err) => {
  console.error(err);
  status.textContent = `Could not load the map: ${err.message}`;
});
