import * as THREE from 'three';
import { clamp, mix, surfaceHeight } from './routes.js';
import { collide } from './driving.js';
import { createVehicle } from './traffic.js';

// [type, direction, cruising speed in m/s]
const fleet = [
  ['bus amarillo', -1, 14.5], ['camioneta', 1, 16], ['sedán', -1, 18], ['camión de baranda', 1, 11.5], ['moto', -1, 15], ['rastra', -1, 13.5],
  ['taxi', -1, 15.5], ['bus azul', 1, 13], ['mototaxi', -1, 8], ['camioneta blanca', -1, 17], ['camión de reparto', -1, 13], ['bus rojo', -1, 14],
  ['sedán rojo', 1, 17.5], ['mototaxi', 1, 7.5], ['moto', 1, 14],
];

export function createTraffic(scene) {
  const vehicles = [];
  let seed = 71;
  const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const ends = (v, s = v.s) => v.side > 0 ? [s - v.rear, s + v.nose] : [s - v.nose, s + v.rear];

  function addNext() {
    if (vehicles.length >= fleet.length) return false;
    const [type, side, cruise] = fleet[vehicles.length];
    const v = Object.assign(createVehicle(scene, type), { side, cruise, v: cruise, s: 0, active: false, slide: 0, stun: 0, braking: false, push: 0, bob: 0, bobSpeed: 0, trailerYaw: null });
    v.lane = v.width > 2 ? 2.25 : v.width < 1 ? 3.1 : 2.4;
    v.body.visible = false;
    if (v.trailer) v.trailer.visible = false;
    vehicles.push(v);
    return true;
  }
  function spawn(v, t, route, opening) {
    const s = opening ? t.s + 45 + chance() * 480 : v.side > 0 && chance() < .35 ? t.s - 170 - chance() * 90 : t.s + 330 + chance() * 260;
    if (s < 20 || s > route.finish + 30 || v.type === 'mototaxi' && route.town(s) < .35) return;
    if (v.side > 0 && s > route.finish - 160) return;
    const [a, b] = ends(v, s);
    if (v.side > 0 && b > t.s - 30 && a < t.s + 26) return;
    if (vehicles.some(o => o.active && o !== v && o.side === v.side && ends(o)[0] < b + 14 && ends(o)[1] > a - 14)) return;
    Object.assign(v, { s, active: true, v: Math.min(v.cruise, route.advisory(s)), slide: 0, stun: 0, push: 0, trailerYaw: null });
  }
  function drive(v, t, route, dt) {
    let gap = Infinity, lead = v.cruise;
    for (const o of vehicles) {
      if (o === v || !o.active || o.side !== v.side) continue;
      const along = v.side * (o.s - v.s);
      if (along <= 0) continue;
      const g = along - v.nose - o.rear;
      if (g < gap) { gap = g; lead = o.v; }
    }
    // The driver ahead of you, or you in the way of oncoming traffic.
    const lateral = v.side * v.lane, sharing = Math.abs(t.x - lateral) < 1.15 + v.width / 2, along = v.side * (t.s - v.s);
    if (sharing && along > 0) {
      const g = along - v.nose - (v.side > 0 ? 11.5 : 3.5);
      if (g < gap) { gap = g; lead = v.side > 0 ? t.v : 0; }
    }
    let limit = Math.min(v.cruise, route.advisory(v.s + v.side * v.v * 1.2), route.advisory(v.s + v.side * 4));
    if (route.town(v.s + v.side * 20) > .5) limit = Math.min(limit, 11);
    for (const bump of route.bumps) { const d = v.side * (bump - v.s); if (d > -5 && d < 32) limit = Math.min(limit, 4.6 + Math.max(0, d) * .24); }
    // Intelligent-driver following: smooth pull-away and stronger, progressive braking.
    const pull = v.heavy ? .75 : v.type === 'moto' ? 2.2 : 1.6, comfort = v.heavy ? 1.8 : 2.5;
    const desired = 3.5 + v.v * 1.25 + v.v * (v.v - lead) / (2 * Math.sqrt(pull * comfort));
    let a = pull * (1 - (v.v / Math.max(.5, limit)) ** 4 - (gap < 200 ? (Math.max(1, desired) / Math.max(.6, gap)) ** 2 : 0));
    a = clamp(a, v.heavy ? -5 : -7, pull);
    if (v.stun > 0) { v.stun -= dt; a = -6; }
    v.v = Math.max(0, v.v + a * dt);
    v.braking = a < -.7 || v.stun > 0;
    v.accel = a;
    v.s += (v.side * v.v + v.slide) * dt * Math.cos(route.heading(v.s));
    v.slide = Math.sign(v.slide) * Math.max(0, Math.abs(v.slide) - 6.2 * dt);
  }
  function contact(v, t, route, dt) {
    const [a, b] = ends(v), front = t.s + 3.5, back = t.s - 11.4;
    const side = v.side * v.lane + v.push, across = 1.2 + v.width / 2 - Math.abs(t.x - side);
    if (b < back || a > front || across <= 0) return;
    const depth = Math.min(front - a, b - back);
    if (depth < 2.4 || across > .8) {
      if (v.stun < 2.6) { collide(t, route, v); v.stun = 3.2; }
      if (front - a < b - back) v.s += Math.min(.5, front - a);
    } else {
      // A glancing touch pushes both apart and scrubs a little speed.
      const away = Math.sign(t.x - side) || 1, share = v.mass / (v.mass + route.mass);
      t.w += away * across * 7 * share * dt * 10;
      v.push = clamp(v.push - away * across * (1 - share) * dt * 8, -2.6, 2.6);
      t.v = Math.max(0, t.v - 1.1 * share * dt * 6);
      if (t.hit <= 0) { t.damage = Math.min(100, t.damage + 3); t.hit = 1.4; t.shake = .4; }
    }
  }
  const hitch = new THREE.Vector3();
  function pose(v, t, route, dt) {
    const visible = v.active && Math.abs(v.s - t.s) < 620;
    v.body.visible = visible;
    if (v.trailer) v.trailer.visible = visible;
    if (!visible) return;
    const close = Math.abs(v.s - t.s) < 240;
    for (const { rotor } of v.wheels) rotor.visible = close;
    const d = v.side * v.lane + v.push, p = route.place(v.s, d), wheelbase = v.trailer ? 4.2 : v.length * .58;
    const nose = surfaceHeight(route, v.s + v.side * wheelbase / 2, d), tail = surfaceHeight(route, v.s - v.side * wheelbase / 2, d);
    const rate = v.heavy ? 8.6 : 11.5;
    v.bobSpeed += (((nose + tail) / 2 - v.bob) * rate * rate - v.bobSpeed * rate * .6) * Math.min(dt, .033);
    v.bob += v.bobSpeed * Math.min(dt, .033);
    const slope = Math.atan(route.gradient(v.s) * Math.cos(p.h)) * v.side;
    v.lean = THREE.MathUtils.damp(v.lean ?? 0, clamp(route.curvature(v.s) * v.v * v.v * .012, -.05, .05) * v.side, 4, dt);
    v.dive = THREE.MathUtils.damp(v.dive ?? 0, clamp((v.accel ?? 0) * .006, -.03, .016), 5, dt);
    const yaw = -p.h + (v.side < 0 ? Math.PI : 0) + clamp(v.push * .06, -.2, .2), y = route.grade(v.s) - .018 * Math.abs(d);
    v.body.position.set(p.x, y + clamp(v.bob, -.05, .12), p.z);
    v.body.rotation.set(slope + clamp((nose - tail) / wheelbase, -.06, .06) + v.dive, yaw, v.lean, 'YXZ');
    for (const wheel of v.wheels) wheel.rotor.rotation.x -= v.v * dt / wheel.radius;
    v.tail.emissiveIntensity = v.braking ? 2.1 : .22;
    if (v.trailer) {
      hitch.set(0, 0, v.trailer.userData.hitch);
      v.body.updateMatrixWorld();
      v.body.localToWorld(hitch);
      const back = route.place(v.s - v.side * 9.6, d), bx = hitch.x - back.x, bz = hitch.z - back.z;
      const rise = route.grade(-hitch.z) - route.grade(-back.z);
      v.trailer.position.set(hitch.x, route.grade(-hitch.z) - .04 + v.bob * .5, hitch.z);
      v.trailer.rotation.set(Math.atan2(rise, Math.hypot(bx, bz)), Math.atan2(-bx, -bz), v.lean * 1.2, 'YXZ');
    }
  }

  return {
    vehicles,
    addNext,
    reset() { for (const v of vehicles) v.active = false; },
    populate(t, route) { for (const v of vehicles) for (let i = 0; i < 6 && !v.active; i++) spawn(v, t, route, true); },
    update(t, route, dt) {
      let nearest = null;
      for (const v of vehicles) {
        if (!v.active) { if (dt && chance() < dt * 1.4) spawn(v, t, route, false); }
        else if (dt) {
          drive(v, t, route, dt);
          if (!t.complete) contact(v, t, route, dt);
          if (v.s < t.s - 300 || v.s > t.s + 640 || v.s < -90 || v.s > route.finish + 75 || v.type === 'mototaxi' && route.town(v.s) < .1) v.active = false;
        }
        pose(v, t, route, dt);
        if (!v.active) continue;
        const gap = v.s - t.s, distance = Math.hypot(gap, 3);
        if (!nearest || distance < nearest.distance) nearest = { distance, size: v.heavy ? 1 : v.type === 'moto' ? .15 : .45, approach: (gap > 0 ? 1 : -1) * (t.v - v.side * v.v), type: v.type };
      }
      return nearest;
    },
    lineUp(t) {
      const kinds = ['bus amarillo', 'camión de baranda', 'camioneta', 'rastra', 'sedán', 'bus azul', 'mototaxi', 'camión de reparto', 'moto'];
      const next = { 1: t.s + 24, '-1': t.s + 13 };
      for (const v of vehicles) v.active = false;
      for (const kind of kinds) {
        const v = vehicles.find(item => item.type === kind && !item.active);
        if (!v) continue;
        next[v.side] += v.side > 0 ? v.rear : v.nose;
        Object.assign(v, { s: next[v.side], active: true, v: 0, stun: 9, slide: 0, push: 0 });
        next[v.side] += (v.side > 0 ? v.nose : v.rear) + 3;
      }
    },
  };
}
export { mix };
