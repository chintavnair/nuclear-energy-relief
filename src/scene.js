// Renderer, camera, lights, ocean and orbit controls. Z is "up"; the map lies in the XY plane.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { OCEAN_COLOR } from './scale.js';

const HOME_POSITION = new THREE.Vector3(0, -60, 300);
const HOME_FOV = 40;
// Top view: a narrow lens far above the map is almost orthographic, so a tall country
// hardly shifts on screen and cannot hide a small neighbour (Belgium behind France).
const TOP_FOV = 12;
const TOP_MIN_DISTANCE = 950;

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071c2c);

  const camera = new THREE.PerspectiveCamera(HOME_FOV, 1, 1, 6000);
  camera.up.set(0, 0, 1);

  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 200),
    new THREE.MeshStandardMaterial({ color: OCEAN_COLOR, roughness: 1 }),
  );
  ocean.receiveShadow = true;
  scene.add(ocean);

  scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x0d2e45, 0.9));
  const sun = new THREE.DirectionalLight(0xeaf6ff, 2.2);
  sun.position.set(-90, -70, 130);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 120, bottom: -120, near: 10, far: 500 });
  sun.shadow.radius = 4;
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
    // Fit the 360 x 180 map to the window: as close as the width (72%) or height (62%) allows.
    const k = 2 * Math.tan((HOME_FOV / 2) * (Math.PI / 180));
    const distance = Math.max(360 / (0.72 * k * camera.aspect), 180 / (0.62 * k));
    camera.position.copy(HOME_POSITION).setLength(distance);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Nudge the map right so the top-5 list does not sit on North America.
    if (w > 900) camera.setViewOffset(w, h, -Math.round(w * 0.03), 0, w, h);
    else camera.clearViewOffset();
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
