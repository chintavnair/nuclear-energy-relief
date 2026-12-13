// Renderer, camera, lights, ocean and orbit controls. Z is "up"; the map lies in the XY plane.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { BG_COLOR, OCEAN_COLOR, GRATICULE_COLOR } from './scale.js';

// About 23 degrees off vertical and a few degrees of bearing: enough relief to read depth,
// not enough for the US tower to bury Mexico.
const HOME_POSITION = new THREE.Vector3(-18, -125, 300);
const FIT_WIDTH = 0.9;
const FIT_HEIGHT = 0.74;
const GRATICULE_STEP = 30; // degrees
const GRATICULE_OPACITY = 0.1;
const HOME_FOV = 40;
// Top view: a narrow lens far above the map is almost orthographic, so a tall country
// hardly shifts on screen and cannot hide a small neighbour (Belgium behind France).
const TOP_FOV = 12;
const TOP_MIN_DISTANCE = 950;

/** Faint lat/long lines on the water, so empty ocean and zero-output land do not merge into the void. */
function buildGraticule() {
  const pts = [];
  for (let lon = -180; lon <= 180; lon += GRATICULE_STEP) pts.push(lon, -90, 0, lon, 90, 0);
  for (let lat = -90; lat <= 90; lat += GRATICULE_STEP) pts.push(-180, lat, 0, 180, lat, 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: GRATICULE_COLOR, transparent: true, opacity: GRATICULE_OPACITY, depthWrite: false,
  }));
  lines.position.z = 0.25; // above the ocean plane, below the 0.6 land slab
  return lines;
}

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_COLOR);

  const camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 1, 6000);
  camera.up.set(0, 0, 1);

  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 200),
    new THREE.MeshStandardMaterial({ color: OCEAN_COLOR, roughness: 1 }),
  );
  ocean.receiveShadow = true;
  scene.add(ocean);
  scene.add(buildGraticule());

  scene.add(new THREE.HemisphereLight(0xe4e8ee, 0x1a1d22, 0.55));
  // A faint fill from the opposite side so walls facing away from the key light are not black.
  const fill = new THREE.DirectionalLight(0xdfe6f0, 0.35);
  fill.position.set(110, 70, 60);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.4);
  sun.position.set(-90, -70, 130);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 120, bottom: -120, near: 10, far: 500 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false; // rotate and zoom in place; never slide the camera across the world
  controls.maxPolarAngle = Math.PI * 0.42;
  controls.minDistance = 40;
  controls.maxDistance = 2500;

  function topView() {
    camera.fov = TOP_FOV;
    camera.updateProjectionMatrix();
    const fit = 380 / (2 * Math.tan((TOP_FOV / 2) * (Math.PI / 180)) * camera.aspect);
    camera.position.set(0, -1, Math.max(TOP_MIN_DISTANCE, fit));
    controls.target.set(0, 0, 0);
    controls.update();
  }

  function resetView() {
    camera.fov = HOME_FOV;
    camera.updateProjectionMatrix();
    // Fit the 360 x 180 map to the window: as close as the width or height fraction allows.
    const k = 2 * Math.tan((HOME_FOV / 2) * (Math.PI / 180));
    const distance = Math.max(360 / (FIT_WIDTH * k * camera.aspect), 180 / (FIT_HEIGHT * k));
    camera.position.copy(HOME_POSITION).setLength(distance);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  resetView();

  const callbacks = [];
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(now - last, 100);
    last = now;
    for (const cb of callbacks) cb(dt);
    controls.update();
    renderer.render(scene, camera);
  });

  return { scene, camera, renderer, controls, resetView, topView, onFrame: (cb) => callbacks.push(cb) };
}
