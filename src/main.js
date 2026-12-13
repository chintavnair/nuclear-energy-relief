import * as THREE from '../vendor/three.module.js';
import { parseCsv, buildDataset, valueAt, USSR_SUCCESSORS } from './data.js';
import { buildCountryMeshes } from './geo.js';
import { createScene } from './scene.js';
import { initUi } from './ui.js';
import {
  heightFor, colorForFraction, NO_DATA_COLOR, ANTARCTICA_COLOR, LAND_COLOR, WALL_SHADE,
  OUTLINE_COLOR, HIGHLIGHT_COLOR,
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
    mesh.material[0].color.setHex(NO_DATA_COLOR);
    mesh.material[1].color.setHex(NO_DATA_COLOR).multiplyScalar(WALL_SHADE);
  }
  let currentYear = INITIAL_YEAR;

  /** Set the target height and colour of every country for `year`. */
  function applyYear(year, { animate = true } = {}) {
    for (const [code, mesh] of meshes) {
      const t = targets.get(code);
      const twh = valueAt(dataset, code, year);
      if (code === 'ATA') {
        t.height = BASE;
        t.color.setHex(ANTARCTICA_COLOR);
      } else if (twh === 0) { // a real zero is flat land, not "no data"
        t.height = BASE;
        t.color.setHex(LAND_COLOR);
      } else if (twh === null) {
        t.height = BASE;
        t.color.setHex(NO_DATA_COLOR);
      } else {
        t.height = BASE + heightFor(twh, dataset.maxTwh, MAX_HEIGHT);
        t.color.setHex(colorForFraction(Math.sqrt(twh / dataset.maxTwh)));
      }
      if (!animate) {
        mesh.scale.z = t.height;
        mesh.material[0].color.copy(t.color);
      }
    }
    currentYear = year;
    paintHighlight(); // the set of meshes a code stands for depends on the year (USSR)
  }

  // Highlight changes only emissive and outline colour: nothing is rebuilt, nothing moves.
  const HOVER_GLOW = 0x2b2924;
  const SELECT_GLOW = 0x4a463d;
  let hoverCode = null;
  let selectedCode = null;

  /** Map codes a highlighted code covers: the whole USSR in its years. */
  function codesFor(code) {
    if (!code) return [];
    const ussr = dataset.ussr.has(currentYear) && USSR_SUCCESSORS.includes(code);
    return ussr ? USSR_SUCCESSORS : [code];
  }

  function paintHighlight() {
    const hover = new Set(codesFor(hoverCode));
    const selected = new Set(codesFor(selectedCode));
    for (const [code, mesh] of meshes) {
      const glow = selected.has(code) ? SELECT_GLOW : hover.has(code) ? HOVER_GLOW : 0x000000;
      for (const m of mesh.material) m.emissive.setHex(glow);
      mesh.userData.outline.color.setHex(selected.has(code) || hover.has(code) ? HIGHLIGHT_COLOR : OUTLINE_COLOR);
    }
  }
  function highlight(hover, selected) {
    if (hover === hoverCode && selected === selectedCode) return;
    hoverCode = hover;
    selectedCode = selected;
    paintHighlight();
  }

  view.onFrame((dt) => {
    const k = 1 - Math.exp(-dt / SETTLE_MS);
    for (const [code, mesh] of meshes) {
      const t = targets.get(code);
      mesh.scale.z += (t.height - mesh.scale.z) * k;
      mesh.material[0].color.lerp(t.color, k);
      mesh.material[1].color.copy(mesh.material[0].color).multiplyScalar(WALL_SHADE);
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
    highlight,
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
