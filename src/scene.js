// Renderer, camera, lights, ocean and orbit controls. Z is "up"; the map lies in the XY plane.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { OCEAN_COLOR } from './scale.js';

const HOME_POSITION = new THREE.Vector3(0, -170, 260);

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3f5a72);

  const camera = new THREE.PerspectiveCamera(40, 1, 1, 2000);
  camera.up.set(0, 0, 1);

  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(380, 200),
    new THREE.MeshStandardMaterial({ color: OCEAN_COLOR, roughness: 1 }),
  );
  ocean.receiveShadow = true;
  scene.add(ocean);

  scene.add(new THREE.HemisphereLight(0xdfe9f2, 0x4a5a4a, 0.85));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.set(-90, -70, 130);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 120, bottom: -120, near: 10, far: 500 });
  sun.shadow.radius = 4;
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.42;
  controls.minDistance = 40;
  controls.maxDistance = 420;

  function resetView() {
    // Back off on narrow windows so the whole 360-unit-wide map stays in frame.
    camera.position.copy(HOME_POSITION).multiplyScalar(Math.max(1, 1.8 / camera.aspect));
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

  return { scene, camera, renderer, controls, resetView, onFrame: (cb) => callbacks.push(cb) };
}
