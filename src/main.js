import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createInput, createScene, panel } from 'aura-kit';
import { asset } from 'aura-kit/media.js';
import { canvasTexture } from './shapes.js';
import { createScenery, createWorld } from './world.js';
import { clamp, routeFor, surfaceHeight } from './routes.js';
import { AXLES, initialDriveState, stepDrive, TIRE_RADIUS } from './driving.js';
import { createDrivingAudio } from './driving-audio.js';
import { createTruck } from './truck.js';
import { createTraffic } from './flow.js';
import { createSky } from './sky.js';

const stage = document.getElementById('stage');
const { scene, camera, renderer, onFrame } = createScene({ container: stage, controls: 'none', lights: false, background: '#b9d2df' });
const { damp } = THREE.MathUtils;
const coarse = matchMedia('(pointer: coarse)').matches;
const sunDirection = new THREE.Vector3(-.60, .66, .28).normalize();
let route = routeFor('apoyo');
const cameraModes = ['exterior', 'cabina', 'giratoria'];
const cameraLabels = { exterior: 'Exterior', cabina: 'Cabina', giratoria: 'Giratoria' };
const orbitRig = new THREE.PerspectiveCamera(), orbit = new OrbitControls(orbitRig, renderer.domElement);
Object.assign(orbit, { enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: .16, minPolarAngle: .48, maxPolarAngle: 1.45, rotateSpeed: .52, enabled: false });
orbitRig.position.set(-9.2, 3.6, -11.5);
orbit.update();
orbit.saveState();

const input = createInput({
  left: { keys: ['KeyA', 'ArrowLeft'], gamepadButtons: [14] }, right: { keys: ['KeyD', 'ArrowRight'], gamepadButtons: [15] },
  throttle: { keys: ['KeyW', 'ArrowUp'], gamepadButtons: [7] }, brake: { keys: ['KeyS', 'ArrowDown', 'Space'], gamepadButtons: [6] },
  horn: { keys: ['KeyH'], gamepadButtons: [0] }, jake: { keys: ['KeyJ'], gamepadButtons: [2] },
  camera: { keys: ['KeyC'], gamepadButtons: [3] }, sound: { keys: ['KeyM'] }, restart: { keys: ['KeyR'] }, routes: { keys: ['KeyT', 'Escape'] },
}, { touch: false, focusHint: false });

const touch = () => document.body.classList.add('touch-controls');
if (coarse) touch();
window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touch(); }, { capture: true });
const heldPointers = new Map();
for (const button of document.querySelectorAll('button[data-action]')) {
  const { action, hold } = button.dataset;
  button.addEventListener('click', () => {
    if (hold !== undefined && !ui['route-picker'].hidden) showRoutes(false, false);
    input.simulate(action, 1, hold === undefined ? 140 : 105);
  });
  if (hold === undefined) continue;
  button.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (!ui['route-picker'].hidden) showRoutes(false, false);
    button.setPointerCapture(e.pointerId);
    heldPointers.set(e.pointerId, { action, button });
    button.classList.add('is-down');
    input.simulate(action, 1, 260);
  });
  const release = e => {
    if (!heldPointers.delete(e.pointerId) || [...heldPointers.values()].some(pointer => pointer.action === action)) return;
    button.classList.remove('is-down');
    input.simulate(action, 0);
  };
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, release);
}
window.addEventListener('blur', () => {
  for (const { action, button } of heldPointers.values()) { button.classList.remove('is-down'); input.simulate(action, 0); }
  heldPointers.clear();
});

const truckState = { ...initialDriveState(), view: 'exterior' };
const ui = Object.fromEntries(['camera', 'camera-mode', 'orbit-hint', 'sound', 'jake', 'speed', 'gear', 'rpm', 'cargo', 'heat', 'slope', 'progress', 'distance', 'area',
  'message', 'result', 'receipt', 'route-from', 'route-to', 'delivery-town', 'routes', 'route-picker', 'close-routes'].map(id => [id, document.getElementById(id)]));
const routeButtons = [...ui['route-picker'].querySelectorAll('button[data-route]')];
const audio = createDrivingAudio();
let muted = false, engineBrake = true, cameraSnap = true, nearest = null, started = false;
const glance = { yaw: 0, pitch: 0, pointer: null, x: 0, y: 0, idle: 0 };
const targetEye = new THREE.Vector3(), targetView = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3();

window.AuraSlice?.expose('truck', () => {
  const t = truckState;
  return { distance: t.s, totalDistance: route.totalDistance, sector: route.sectorAt(t.s), route: route.id, grade: route.gradient(t.s), mass: route.mass,
    lateral: t.x, speed: t.v * 3.6, camera: t.view, rpm: t.rpm, gear: t.gear, shift: t.shift, pitch: t.pitch, roll: t.roll, heave: t.heave, yaw: t.psi, slip: t.slip,
    sideAccel: t.sideAccel, brakePressure: t.brakePressure, brakeTemp: t.brakeTemp, engineBrake, jake: t.jake, retarder: t.retarder, grip: t.grip,
    orbitAngle: orbit.getAzimuthalAngle(), orbitElevation: orbit.getPolarAngle(), glance: glance.yaw, delivered: t.complete, damage: t.damage, chunks: world.chunks };
});
window.AuraSlice?.expose('audioFiles', () => audio.loaded);
window.AuraSlice?.expose('traffic', () => traffic.vehicles.filter(v => v.active).map(v => ({ type: v.type, distance: v.s, speed: v.v, side: v.side, braking: v.braking, moved: v.slide })));
window.AuraSlice?.exposeAction('placeTruck', (s, speed = 0, x = 2.15, view = truckState.view) => {
  Object.assign(truckState, initialDriveState(s < 0 ? route.finish + s : s), { x, laneTarget: x, v: speed, moving: speed > 0, view });
  truckState.gear = speed > 14 ? 9 : speed > 9 ? 7 : speed > 4 ? 5 : 3;
  orbit.enabled = view === 'giratoria';
  traffic.reset();
  settle();
});
window.AuraSlice?.exposeAction('selectRoute', id => { chooseRoute(id); });
window.AuraSlice?.exposeAction('lineUpTraffic', () => { while (traffic.addNext()); traffic.lineUp(truckState); });
window.AuraSlice?.exposeAction('crashInto', (speed, gap = 7) => {
  while (traffic.addNext());
  traffic.reset();
  const v = traffic.vehicles.find(item => item.type === 'camioneta');
  Object.assign(v, { active: true, s: truckState.s + 3.5 + v.rear + gap, v: speed, stun: 5, slide: 0, push: 0 });
});

renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = .94;
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
Object.assign(camera, { near: .09, far: 1300 });
const settings = panel([
  { key: 'laneHelp', label: 'Asistencia de carril', type: 'range', default: 55, min: 0, max: 100, step: 5 },
  { key: 'engineLevel', label: 'Volumen del motor', type: 'range', default: 70, min: 0, max: 100, step: 5 },
], { title: 'Ajustes', collapsed: true });

scene.fog = new THREE.FogExp2('#c3d6e0', .00150);
scene.add(new THREE.HemisphereLight('#cfe3f5', '#8d8062', .85));
const sun = new THREE.DirectionalLight('#fff1d8', 3.5);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(coarse ? 1536 : 2048);
Object.assign(sun.shadow, { normalBias: .05, bias: -.00016, radius: 1.6 });
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 150 });
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);
const shadowBasis = new THREE.Matrix4().lookAt(new THREE.Vector3(), sunDirection.clone().negate(), sun.shadow.camera.up);
const lightSpace = shadowBasis.clone().transpose(), shadowTexel = 64 / sun.shadow.mapSize.x;
const sky = createSky(scene.fog.color, sunDirection);
scene.add(sky.mesh);

// One small sky picture lights paint, chrome, glass and water.
const reflection = canvasTexture(256, 128, (ctx, w, h) => {
  const light = ctx.createLinearGradient(0, 0, 0, h);
  for (const [stop, colour] of [[0, '#5f97d6'], [.26, '#93bbe0'], [.47, '#e6eeee'], [.505, '#9aa99a'], [.60, '#5d6b52'], [1, '#3c3a2e']]) light.addColorStop(stop, colour);
  ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
  for (const [x, y, radius, a] of [[48, 40, 27, .95], [120, 30, 22, .8], [166, 25, 38, .7], [216, 42, 21, .75]]) {
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, radius);
    cloud.addColorStop(0, `rgba(255,252,242,${a})`); cloud.addColorStop(1, '#f7f7f000');
    ctx.fillStyle = cloud; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
});
reflection.mapping = THREE.EquirectangularReflectionMapping;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(reflection).texture;
scene.environmentIntensity = .62;
pmrem.dispose();
reflection.dispose();

const scenery = createScenery();
const textureLoader = new THREE.TextureLoader();
async function loadTextures() {
  const load = async (path, repeat, apply) => {
    try {
      const texture = await textureLoader.loadAsync(asset(path));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      apply(texture);
    } catch { /* The procedural materials stay when an image is unavailable. */ }
  };
  await Promise.all([
    load('assets/cielo-del-pacifico.jpg', false, texture => { sky.uniforms.cloudPhoto.value = texture; sky.uniforms.photoReady.value = 1; }),
    load('assets/suelo-tropical.jpg', true, texture => { scenery.ground.map = texture; scenery.ground.color.setRGB(1.95, 2.15, 1.75); }),
    load('assets/asfalto-rural.jpg', true, texture => { Object.assign(scenery.asphalt, { map: texture, bumpMap: texture, bumpScale: .5, needsUpdate: true }); scenery.asphalt.color.set('#c3c0ba'); }),
    load('assets/follaje-rama.png', false, texture => { scenery.leaves.map = texture; }),
  ]);
}
const truck = createTruck(scene), traffic = createTraffic(scene);
let world = createWorld(scene, route, scenery);

function dressRoute() {
  const { biome } = route;
  sky.uniforms.ridge.value = { tropical: .042, dry: .115, cloud: .15 }[biome];
  sky.uniforms.ridgeColor.value.set({ tropical: '#6d919b', dry: '#7d8f86', cloud: '#5d8580' }[biome]);
  scene.fog.color.set({ tropical: '#c3d8e2', dry: '#d0d9d8', cloud: '#c9d8d9' }[biome]);
  scene.fog.density = { tropical: .00145, dry: .00150, cloud: .00235 }[biome];
}
function settle() {
  cameraSnap = true;
  world.update(truckState.s, 6);
  traffic.populate(truckState, route);
}
function reset() {
  Object.assign(truckState, initialDriveState());
  traffic.reset();
  orbit.reset();
  settle();
  saveTrip();
}
function chooseRoute(id) {
  const selected = routeFor(id);
  if (selected === route) return;
  world.dispose();
  route = selected;
  world = createWorld(scene, route, scenery);
  dressRoute();
  reset();
}
function saveTrip() {
  void window.AuraSlice?.state.set('viaje', { route: route.id, s: truckState.complete ? 0 : Math.round(truckState.s), damage: truckState.damage, time: truckState.time }).catch(() => {});
}
function showRoutes(open, returnFocus = true) {
  ui['route-picker'].hidden = !open;
  ui.routes.setAttribute('aria-expanded', String(open));
  if (open) {
    for (const button of routeButtons) button.setAttribute('aria-current', String(button.dataset.route === route.id));
    routeButtons.find(button => button.dataset.route === route.id)?.focus();
  } else if (returnFocus) ui.routes.focus();
}
for (const button of routeButtons) {
  const { totalDistance } = routeFor(button.dataset.route);
  button.querySelector('b').textContent = `${(totalDistance / 1000).toFixed(1).replace('.', ',')} km`;
  button.addEventListener('click', () => { chooseRoute(button.dataset.route); showRoutes(false); });
}
ui['close-routes'].addEventListener('click', () => showRoutes(false));
const unlock = event => { if (event.isTrusted) audio.unlock(); };
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('keydown', unlock, { passive: true });

// In the cab a drag turns the driver's head.
renderer.domElement.addEventListener('pointerdown', e => {
  if (truckState.view !== 'cabina') return;
  Object.assign(glance, { pointer: e.pointerId, x: e.clientX, y: e.clientY });
});
window.addEventListener('pointermove', e => {
  if (glance.pointer !== e.pointerId) return;
  glance.yaw = clamp(glance.yaw - (e.clientX - glance.x) * .0062, -2.3, 2.3);
  glance.pitch = clamp(glance.pitch - (e.clientY - glance.y) * .0045, -.75, .5);
  Object.assign(glance, { x: e.clientX, y: e.clientY, idle: 0 });
});
for (const event of ['pointerup', 'pointercancel']) window.addEventListener(event, e => { if (glance.pointer === e.pointerId) glance.pointer = null; });

const hitch = new THREE.Vector3(), wheelContact = new THREE.Vector3(), orbitOffset = new THREE.Vector3(), gaze = new THREE.Euler(0, 0, 0, 'YXZ');
function poseTruck(dt, elapsed) {
  const t = truckState, p = route.place(t.s, t.x), { grade } = route;
  const crossfall = d => -.018 * Math.min(Math.abs(d), 8);
  const front = route.place(t.s + 2, t.x), rear = route.place(t.s - 2.5, t.x);
  const slope = Math.atan2(grade(-front.z) - grade(-rear.z), Math.hypot(front.x - rear.x, front.z - rear.z));
  const yaw = -(p.h + t.psi), y = grade(t.s) + crossfall(t.x);
  truck.tractor.position.set(p.x, y + t.heave, p.z);
  truck.tractor.rotation.set(slope + t.pitch, yaw, t.roll, 'YXZ');
  truck.tractor.updateMatrixWorld();
  hitch.set(0, 0, -AXLES.hitch);
  truck.tractor.localToWorld(hitch);
  const trailerYaw = -(p.h + t.trailerPsi), base = AXLES.hitch - AXLES.trailer;
  const axleX = hitch.x + Math.sin(trailerYaw) * base, axleZ = hitch.z + Math.cos(trailerYaw) * base;
  const hitchHeight = grade(-hitch.z), axleHeight = grade(-axleZ);
  truck.trailer.position.set(hitch.x, hitchHeight + crossfall(t.x) + t.trailerHeave * .7 + t.heave * .3, hitch.z);
  truck.trailer.rotation.set(Math.atan2(hitchHeight - axleHeight, base) + t.trailerPitch, trailerYaw, t.trailerRoll, 'YXZ');
  truck.trailer.updateMatrixWorld();
  for (const { pivot, body, x, z } of truck.suspension) {
    wheelContact.set(x, .535, z);
    body.localToWorld(wheelContact);
    const { s, d } = route.locate(wheelContact.x, wheelContact.z);
    wheelContact.y = grade(s) + crossfall(d) + surfaceHeight(route, s, d) + TIRE_RADIUS + (s > route.depotEntrance && d > 4.6 ? .05 : .004);
    pivot.position.y = damp(pivot.position.y, clamp(body.worldToLocal(wheelContact).y, .34, .76), 34, dt || 1);
  }
  for (const wheel of truck.wheels) wheel.rotation.x -= t.v * dt / TIRE_RADIUS;
  for (const pivot of truck.front) pivot.rotation.y = -t.wheelAngle;
  truck.steering.rotation.z = -t.wheelAngle * 9;
  const { needles } = truck;
  needles.speed(t.v * 3.6 / 120); needles.rpm(t.rpm / 2500); needles.air(.92 - t.brakePressure * .16); needles.heat((t.brakeTemp - 30) / 520);
  truck.shifter.rotation.set((t.gear % 2 ? -.16 : .16) * (t.shift > .15 ? .2 : 1), 0, (Math.floor((t.gear - 1) / 2) - 2) * .07);
  truck.charm.rotation.set(-t.cabPitch * 5 - t.accel * .05, 0, t.cabRoll * 5 + t.sideAccel * .05);
  truck.brakeLight.emissiveIntensity = .26 + 2.1 * t.brakePressure;
  const cabin = t.view === 'cabina', orbiting = t.view === 'giratoria', portrait = stage.clientHeight > stage.clientWidth;
  for (const pane of truck.windshield) pane.visible = !cabin;

  if (cabin) {
    targetEye.set(-.46 + t.cabRoll * .8, 2.60 - Math.abs(t.cabPitch) * .4, .01 + clamp(-t.accel * .012, -.05, .03));
    truck.tractor.localToWorld(targetEye);
    camera.position.copy(targetEye);
    glance.idle += dt;
    if (glance.pointer === null && glance.idle > 1.1 && t.v > 1) { glance.yaw = damp(glance.yaw, 0, 2.2, dt); glance.pitch = damp(glance.pitch, 0, 2.2, dt); }
    const lead = clamp(route.heading(t.s + 6 + t.v * .9) - p.h - t.psi, -.30, .30) * .55;
    gaze.set(slope + t.pitch * .8 + t.cabPitch - (portrait ? .24 : .19) + glance.pitch, yaw - lead + glance.yaw, t.roll * .7 + t.cabRoll);
    camera.quaternion.setFromEuler(gaze);
  } else {
    if (orbiting) {
      orbit.update(dt);
      targetView.set(0, 1.95, portrait ? 2.2 : 3.4).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(truck.tractor.position);
      orbitOffset.copy(orbitRig.position).multiplyScalar(portrait ? 1.5 : .86);
      targetEye.copy(orbitOffset).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).add(targetView);
    } else {
      // The chase camera travels along the road, so hills and bends never swallow it.
      const back = (portrait ? 24.5 : 22) * Math.cos(p.h), at = route.place(t.s - back, t.x * .7 - (portrait ? 2.7 : 4.6)), to = route.place(t.s + 9, t.x + (portrait ? .55 : -.5));
      targetEye.set(at.x, grade(t.s - back) + (portrait ? 6.2 : 5.4), at.z);
      targetView.set(to.x, grade(t.s + 9) + 1.6, to.z);
    }
    targetEye.y = Math.max(targetEye.y, route.landHeight(targetEye.x, -targetEye.z) + 1.4);
    const blend = cameraSnap || orbiting ? 1 : 1 - Math.exp(-6.5 * dt);
    camera.position.lerp(targetEye, blend);
    look.lerp(targetView, cameraSnap || orbiting ? 1 : 1 - Math.exp(-8 * dt));
    camera.lookAt(look);
  }
  if (t.shake > .01) {
    camera.rotateX(Math.sin(elapsed * 71) * t.shake * .012);
    camera.rotateZ(Math.sin(elapsed * 57 + 1) * t.shake * .010);
  }
  const fov = (cabin ? (portrait ? 76 : 66) : portrait ? 54 : 46) + clamp(t.v - 10, 0, 15) * .22;
  if (Math.abs(camera.fov - fov) > .05) { camera.fov = cameraSnap ? fov : damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix(); }
  sky.mesh.position.copy(camera.position);
  sky.aim(route, t.s);
  focus.set(p.x, y, p.z + (orbiting ? 3 : cabin ? -14 : -5)).applyMatrix4(lightSpace);
  focus.x = Math.round(focus.x / shadowTexel) * shadowTexel;
  focus.y = Math.round(focus.y / shadowTexel) * shadowTexel;
  focus.applyMatrix4(shadowBasis);
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(sunDirection, 75);
  cameraSnap = false;
}

function updateHud() {
  const t = truckState, travelled = route.distanceAt(t.s), remaining = Math.max(0, route.totalDistance - travelled);
  ui.speed.textContent = String(Math.round(t.v * 3.6)).padStart(2, '0');
  ui.gear.textContent = t.shift > .3 ? 'N' : t.gear;
  ui.rpm.style.width = clamp(t.rpm / 2200, 0, 1) * 100 + '%';
  ui.rpm.classList.toggle('is-high', t.rpm > 2020);
  ui.cargo.textContent = Math.round(100 - t.damage) + '%';
  ui.heat.textContent = Math.round(t.brakeTemp / 5) * 5 + '°';
  ui.heat.classList.toggle('is-hot', t.brakeTemp > 280);
  const slope = Math.round(route.gradient(t.s) * Math.cos(route.heading(t.s)) * 100);
  ui.slope.textContent = slope ? `${slope > 0 ? '↗' : '↘'} ${Math.abs(slope)}%` : 'Plano';
  ui.progress.style.width = `${t.complete ? 100 : travelled / route.totalDistance * 100}%`;
  ui.distance.textContent = t.complete ? 'Llegada' : remaining >= 1000 ? `${(remaining / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(remaining)} m`;
  ui.area.textContent = route.sectorAt(t.s);
  ui['route-from'].textContent = route.from;
  ui['route-to'].textContent = route.to;
  ui['delivery-town'].textContent = route.to.toUpperCase();
  ui['camera-mode'].textContent = cameraLabels[t.view];
  ui['orbit-hint'].hidden = t.view === 'exterior' || t.complete || t.v > 3;
  ui['orbit-hint'].textContent = t.view === 'cabina' ? 'Arrastra para mirar dentro de la cabina' : 'Arrastra para girar alrededor del camión';
  ui.camera.classList.toggle('is-active', t.view !== 'exterior');
  ui.camera.setAttribute('aria-label', 'Cambiar cámara. Vista actual: ' + cameraLabels[t.view]);
  ui.sound.setAttribute('aria-pressed', String(!muted));
  ui.jake.setAttribute('aria-pressed', String(engineBrake));
  ui.jake.classList.toggle('is-working', t.jake > .2);
  const approaching = t.s >= route.depotEntrance - 120, bump = route.bumps.some(b => b - t.s > 0 && b - t.s < 75) && t.v > 7.5;
  const curve = Math.min(route.advisory(t.s + t.v * 2.5), route.advisory(t.s + t.v * 4)), fast = t.v > curve + 2.4 && t.v > 8;
  let message = '';
  if (t.hit > 0) message = 'Golpe · revisa tu carril';
  else if (t.cargoShift) message = 'La carga se mueve: baja la velocidad';
  else if (approaching) message = t.x < 4.8 ? 'Entra a la derecha y frena en el recuadro' : 'Frena dentro de la zona de descarga';
  else if (t.brakeTemp > 330) message = 'Frenos calientes: usa el freno de motor';
  else if (fast) message = `Curva cerrada: baja a ${Math.max(15, Math.round(curve * 3.6 / 5) * 5)} km/h`;
  else if (bump) message = 'Reductor adelante: frena suave';
  else if (t.s < 37) message = 'Lleva el café a ' + route.to;
  ui.message.hidden = t.complete || !message;
  if (message) ui.message.textContent = message;
  ui.result.hidden = !t.complete;
  if (t.complete) ui.receipt.textContent = `${(route.totalDistance / 1000).toFixed(1).replace('.', ',')} km en ${Math.floor(t.time / 60)} min ${Math.round(t.time % 60)} s · Carga al ${Math.round(100 - t.damage)}%`;
}

dressRoute();
for (let i = 0; i < 4; i++) traffic.addNext();
settle();
poseTruck(0, 0);
updateHud();
void loadTextures();
void (async () => {
  try {
    const trip = (await window.AuraSlice?.state.get('viaje'))?.value;
    if (started || !trip || !(trip.s > 250)) return;
    chooseRoute(trip.route);
    Object.assign(truckState, initialDriveState(Math.min(trip.s, route.depotEntrance - 160)), { damage: trip.damage || 0, time: trip.time || 0 });
    traffic.reset();
    settle();
  } catch { /* A new trip starts when there is no saved one. */ }
})();

let savedAt = 0;
onFrame((dt, elapsed) => {
  dt = Math.min(dt, .05);
  for (const { action } of heldPointers.values()) input.simulate(action, 1, 260);
  if (input.pressed('routes')) showRoutes(ui['route-picker'].hidden);
  const steer = Number(input.held('right')) - Number(input.held('left')), throttle = input.held('throttle'), brake = input.held('brake'), horn = input.held('horn');
  const volume = (settings.values.engineLevel ?? 70) / 100;
  if (!ui['route-picker'].hidden) {
    if (['left', 'right', 'throttle', 'brake'].some(action => input.pressed(action))) showRoutes(false, false);
    else { audio.update(truckState, { brake: false, muted, volume, horn: false, nearest: null }); return; }
  }
  if (input.pressed('camera')) {
    truckState.view = cameraModes[(cameraModes.indexOf(truckState.view) + 1) % cameraModes.length];
    orbit.enabled = truckState.view === 'giratoria';
    Object.assign(glance, { yaw: 0, pitch: 0, pointer: null });
    cameraSnap = true;
  }
  if (input.pressed('sound')) muted = !muted;
  if (input.pressed('jake')) engineBrake = !engineBrake;
  if (input.pressed('restart')) reset();
  started ||= throttle;
  if (dt > 0 && stepDrive(truckState, route, dt, { steer, throttle, brake, engineBrake }, (settings.values.laneHelp ?? 55) / 100)) cameraSnap = true;
  if (Math.abs(elapsed - savedAt) > 8 && truckState.moving) { savedAt = elapsed; saveTrip(); }
  world.update(truckState.s, 1);
  if (traffic.addNext()) traffic.populate(truckState, route);
  nearest = traffic.update(truckState, route, dt);
  poseTruck(dt, elapsed);
  updateHud();
  scenery.time.value = elapsed;
  audio.update(truckState, { brake, muted, volume, horn, nearest });
});
