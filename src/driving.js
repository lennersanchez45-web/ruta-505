import { clamp, smooth, surfaceHeight } from './routes.js';

const approach = (x, target, rate, dt) => target + (x - target) * Math.exp(-rate * dt);
const GRAVITY = 9.81, STEP = 1 / 120;
export const TIRE_RADIUS = .52;
export const AXLES = { front: 2.05, drive: -2.56, hitch: -2.78, trailer: -9.41 };
const WHEELBASE = AXLES.front - AXLES.drive;
const TRAILER_BASE = AXLES.hitch - AXLES.trailer;
const FINAL_DRIVE = 3.9;
const ratios = [12.8, 9.25, 6.76, 4.9, 3.58, 2.61, 1.89, 1.38, 1, .73].map(ratio => ratio * FINAL_DRIVE);
const rpmFor = (speed, gear) => speed * ratios[gear - 1] * 60 / (2 * Math.PI * TIRE_RADIUS);
const STEER_LOAD = 5400;

export function initialDriveState(s = 0) {
  return { s, x: 2.15, v: 0, w: 0, psi: 0, yawRate: 0, trailerPsi: 0, wheelAngle: 0, steer: 0, damage: 0, time: 0,
    complete: false, moving: false, hit: 0, shake: 0, gear: 3, shift: 0, shiftTo: 0, rpm: 650, load: 0, boost: 0,
    valve: 0, brakePressure: 0, brakeTemp: 45, grip: .75, retarder: 0, jake: 0, coast: 0, accel: 0, sideAccel: 0, slip: 0,
    pitch: 0, roll: 0, heave: 0, pitchSpeed: 0, rollSpeed: 0, heaveSpeed: 0, trailerRoll: 0, trailerRollSpeed: 0,
    trailerHeave: 0, trailerHeaveSpeed: 0, trailerPitch: 0, trailerPitchSpeed: 0, cabPitch: 0, cabPitchSpeed: 0,
    cabRoll: 0, cabRollSpeed: 0, thump: 0, laneTarget: 2.15, cargoShift: false, scrape: 0 };
}

function spring(t, axis, hertz, damping, target, dt) {
  const rate = 2 * Math.PI * hertz, speed = axis + 'Speed';
  t[speed] += ((target - t[axis]) * rate * rate - 2 * damping * rate * t[speed]) * dt;
  t[axis] += t[speed] * dt;
}

// Diesel torque at full load, in N·m (about 500 hp).
const torqueAt = rpm => 2450 * smooth(rpm, 500, 1020) * (1 - .32 * smooth(rpm, 1420, 2100));

function changeGear(t, route, controls, slope) {
  const rpm = rpmFor(t.v, t.gear), power = controls.throttle && !controls.brake;
  let wanted = t.gear;
  if (power) {
    const top = slope > .025 ? 1820 : 1610;
    if (rpm > top && t.gear < ratios.length) {
      wanted++;
      if (slope < .02 && wanted < ratios.length && rpmFor(t.v, wanted + 1) > 1180) wanted++;
    } else if (rpm < (slope > .03 ? 1160 : 940) && t.gear > 3) wanted--;
  } else if (t.jake > .05) {
    if (t.gear > 3 && rpmFor(t.v, t.gear - 1) < 2060 && rpm < 1640) wanted--;
    else if (rpm > 2160 && t.gear < ratios.length) wanted++;
  } else {
    if (rpm > 1980 && t.gear < ratios.length) wanted++;
    else if (rpm < 860) while (wanted > 3 && rpmFor(t.v, wanted) < 960) wanted--;
  }
  if (wanted !== t.gear) { t.shift = .62; t.shiftTo = wanted; }
}

function advance(t, route, dt, controls, assistance) {
  const { steer, throttle, brake, engineBrake } = controls;
  t.time += t.moving ? dt : 0;
  t.hit = Math.max(0, t.hit - dt);
  t.shake = approach(t.shake, 0, 5, dt);
  t.thump = approach(t.thump, 0, 9, dt);
  const mass = route.mass, h = route.heading(t.s), curve = route.curvature(t.s);
  const slope = route.gradient(t.s) * Math.cos(h), pitchAngle = Math.atan(slope);

  // Air has to fill the chambers before the drums bite, and leaves more slowly.
  t.valve = approach(t.valve, brake ? 1 : 0, brake ? 13 : 9, dt);
  t.brakePressure = approach(t.brakePressure, t.valve, brake ? 6.2 : 4.4, dt);
  const depot = t.s >= route.depotEntrance && t.s < route.depotRetry && t.x > 0;
  const paved = Math.abs(t.x) < 4.5 || depot;
  t.grip = approach(t.grip, paved ? .75 : .43, 7, dt);

  t.shift = Math.max(0, t.shift - dt);
  if (t.shift < .3 && t.shiftTo) { t.gear = t.shiftTo; t.shiftTo = 0; }
  if (!t.shift) changeGear(t, route, controls, slope);
  const clutch = t.shift > .1 ? 0 : 1;
  const launching = throttle && rpmFor(t.v, t.gear) < 980;
  const engineTarget = t.shift > .3 ? Math.max(700, rpmFor(t.v, t.shiftTo || t.gear)) : Math.max(launching ? 980 : 650, rpmFor(t.v, t.gear));
  t.rpm = approach(t.rpm, clamp(engineTarget, 620, 2300), clutch ? 9 : 5, dt);
  t.load = approach(t.load, throttle && !brake && clutch ? 1 : 0, throttle ? 2.3 : 8, dt);
  t.boost = approach(t.boost, t.load * smooth(t.rpm, 850, 1550), t.load > t.boost ? 1.3 : 2.6, dt);
  t.coast = throttle ? 0 : t.coast + dt;
  const jakeStage = engineBrake && !throttle && t.coast > .22 && t.v > 3.2 && clutch ? (brake || slope < -.018 ? 1 : .42) : 0;
  t.jake = approach(t.jake, jakeStage, jakeStage > t.jake ? 6 : 11, dt);

  const wheelPower = torqueAt(t.rpm) * (.58 + .42 * t.boost) * t.load * clutch * ratios[t.gear - 1] * .87 / TIRE_RADIUS;
  const driveLoad = (mass - STEER_LOAD) * .51 * GRAVITY;
  const drive = Math.min(wheelPower, 1.45 * mass, t.grip * driveLoad * .86);
  // Compression-release braking: 430 kW at 2100 rpm, falling with engine speed.
  const retardPower = (26000 + 404000 * t.jake) * (Math.max(0, t.rpm - 500) / 1600) ** 1.7;
  const retard = throttle || t.v < .7 ? 0 : Math.min(clutch * retardPower / Math.max(t.v, 3), t.grip * driveLoad * .52);
  t.retarder = retard / mass;
  const fade = 1 - .58 * smooth(t.brakeTemp, 290, 540);
  const service = Math.min(t.brakePressure * fade * 4.8 * mass * (32500 / mass) ** .35, t.grip * .92 * mass * GRAVITY);
  const rolling = mass * GRAVITY * (paved ? .0068 : .034) + 3.9 * t.v * t.v;
  t.brakeTemp += service * t.v * dt / 220000 - (t.brakeTemp - 32) * (.0016 + t.v * .00017) * dt;

  const grade = -mass * GRAVITY * Math.sin(pitchAngle);
  const stopping = service + retard + (t.v > .02 || Math.abs(grade + drive) > rolling ? rolling : Math.abs(grade + drive));
  const before = t.v;
  let force = drive + grade - stopping;
  if (t.v < .05 && !throttle) force = 0;
  t.v = Math.max(0, t.v + (force / mass + t.w * t.yawRate) * dt);
  if (t.v < .05 && !throttle) t.v = 0;
  t.accel = approach(t.accel, (t.v - before) / dt, 16, dt);

  // The driver's hands: steering has a rate limit and follows the road by the chosen assistance.
  const help = clamp(assistance * 1.6, 0, 1), speed = Math.max(t.v, 1);
  t.steer = approach(t.steer, steer, steer ? 3.2 : 4.6, dt);
  if (steer) t.laneTarget = t.x + (t.v * Math.sin(t.psi) + t.w) * .75;
  const across = t.v * Math.sin(t.psi) + t.w * Math.cos(t.psi);
  const drift = Math.min(2.5, .34 * speed) * t.steer;
  const settle = clamp((t.laneTarget - t.x) * .62 - across * .12, -1.15, 1.15);
  const wantedPsi = Math.asin(clamp((Math.abs(t.steer) > .06 ? drift : settle) / Math.max(speed, 2.2), -.44, .44)) - t.w / Math.max(speed, 4);
  const understeer = .0031 * t.v * t.v;
  const guided = curve * (WHEELBASE + understeer) + 1.02 * (wantedPsi - t.psi) - .34 * (t.yawRate - curve * t.v);
  const lock = Math.min(.56, (2.9 * (WHEELBASE + understeer)) / Math.max(4, t.v * t.v));
  const aim = clamp(guided * help + t.steer * lock * (1 - help), -.56, .56);
  const handSpeed = .52 / (1 + t.v * .035);
  t.wheelAngle += clamp(aim - t.wheelAngle, -handSpeed * dt, handSpeed * dt);

  // Slip angles make the side force. It saturates at the friction left over from braking.
  const tractorMass = 8200 + (mass - 15200) * .46, frontLoad = STEER_LOAD * GRAVITY + tractorMass * -t.accel * .16;
  const rearLoad = tractorMass * GRAVITY - frontLoad;
  const toFront = WHEELBASE * rearLoad / (rearLoad + frontLoad), toRear = WHEELBASE - toFront;
  const usedFront = clamp(service / (t.grip * mass * GRAVITY), 0, .94);
  const usedRear = clamp((service / mass + Math.abs(drive - retard) / (driveLoad / GRAVITY)) / (t.grip * GRAVITY), 0, .95);
  const limitFront = t.grip * frontLoad * Math.sqrt(1 - usedFront ** 2), limitRear = t.grip * rearLoad * Math.sqrt(1 - usedRear ** 2);
  if (t.v > .15) {
    const safe = Math.max(t.v, 3.4);
    const slipFront = t.wheelAngle - Math.atan2(t.w + toFront * t.yawRate, safe), slipRear = -Math.atan2(t.w - toRear * t.yawRate, safe);
    const sideFront = limitFront * Math.tanh(5.9 * frontLoad * slipFront / limitFront);
    const sideRear = limitRear * Math.tanh(7.2 * rearLoad * slipRear / limitRear);
    const blend = smooth(t.v, 2.2, 5.2);
    const inertia = tractorMass * 2.25;
    const dynamicRate = t.yawRate + (toFront * sideFront - toRear * sideRear) / inertia * dt;
    const dynamicSide = t.w + ((sideFront + sideRear) / tractorMass - t.v * t.yawRate) * dt;
    const rollingRate = t.v * Math.tan(t.wheelAngle) / WHEELBASE;
    t.yawRate = blend * dynamicRate + (1 - blend) * rollingRate;
    t.w = blend * dynamicSide + (1 - blend) * rollingRate * toRear;
    t.sideAccel = approach(t.sideAccel, blend * (sideFront + sideRear) / tractorMass + (1 - blend) * t.v * rollingRate, 14, dt);
    t.slip = Math.max(Math.abs(slipFront) * blend, Math.abs(slipRear) * blend);
  } else {
    t.yawRate = 0; t.w = 0; t.slip = 0;
    t.sideAccel = approach(t.sideAccel, 0, 8, dt);
  }
  const along = (t.v * Math.cos(t.psi) - t.w * Math.sin(t.psi)) / clamp(1 - curve * t.x, .7, 1.3);
  const oldStation = t.s;
  t.s += along * Math.cos(h) * dt;
  t.x += across * dt;
  t.psi = clamp(t.psi + (t.yawRate - curve * along) * dt, -.85, .85);
  const fold = t.psi - t.trailerPsi;
  t.trailerPsi += (t.v * Math.sin(fold) / TRAILER_BASE - curve * along) * dt;
  t.trailerPsi = clamp(t.trailerPsi, t.psi - 1.1, t.psi + 1.1);

  suspend(t, route, dt);
  const roll = Math.abs(t.sideAccel);
  t.cargoShift = roll > 3.3;
  if (t.cargoShift) t.damage = Math.min(100, t.damage + (roll - 3.3) * dt * 5);
  barriers(t, route, dt);
  if (t.v < .3 && !throttle && t.x >= 4.7 && t.x <= 8.3 && Math.abs(t.s - route.finish) <= 11 && t.moving) {
    t.v = 0;
    t.complete = true;
  } else if (oldStation < route.depotRetry && t.s >= route.depotRetry) {
    Object.assign(t, initialDriveState(route.depotEntrance - 25), { damage: t.damage, time: t.time, brakeTemp: t.brakeTemp, moving: true });
    return true;
  }
  return false;
}

function suspend(t, route, dt) {
  // Each axle meets the same bump at its own moment, so the body pitches over it.
  const moving = Math.min(1, t.v / 1.5);
  const road = (offset, side) => surfaceHeight(route, t.s + offset, t.x + side) * moving;
  const fl = road(AXLES.front, -1), fr = road(AXLES.front, 1), rl = road(AXLES.drive, -1), rr = road(AXLES.drive, 1);
  const tl = road(AXLES.trailer, -1), tr = road(AXLES.trailer, 1);
  const front = (fl + fr) / 2, rear = (rl + rr) / 2, last = (tl + tr) / 2;
  t.thump = Math.max(t.thump, clamp(Math.abs(front - rear) * Math.min(t.v, 9) * 1.7, 0, 1));
  spring(t, 'heave', 1.45, .34, front * .42 + rear * .58, dt);
  spring(t, 'pitch', 1.32, .30, (front - rear) / WHEELBASE + clamp(t.accel * .0078, -.05, .022), dt);
  spring(t, 'roll', .92, .27, (fr - fl + rr - rl) * .22 + clamp(t.sideAccel * .0148, -.085, .085), dt);
  spring(t, 'trailerHeave', 1.25, .28, last * .7 + rear * .3, dt);
  spring(t, 'trailerPitch', 1.05, .28, (rear - last) / TRAILER_BASE + clamp(t.accel * .0028, -.018, .009), dt);
  spring(t, 'trailerRoll', .68, .24, (tr - tl) * .4 + clamp(t.sideAccel * .0195, -.11, .11), dt);
  // Cab air springs add a second, looser motion that the driver feels.
  spring(t, 'cabPitch', 1.9, .22, -t.pitchSpeed * .055 + t.accel * .0026, dt);
  spring(t, 'cabRoll', 1.55, .22, t.rollSpeed * .07 + t.sideAccel * .0022, dt);
}

function barriers(t, route, dt) {
  const depot = t.s >= route.depotEntrance;
  const right = depot ? 8.6 : route.hasGuardRail(t.s) ? 3.95 : 6.7, left = route.hasGuardRail(t.s, false) ? -3.95 : -6.7;
  const depth = t.x > right ? t.x - right : t.x < left ? left - t.x : 0;
  if (!depth) { t.scrape = approach(t.scrape, 0, 8, dt); return; }
  const outward = t.x > 0 ? 1 : -1, across = t.v * Math.sin(t.psi) + t.w * Math.cos(t.psi), closing = across * outward;
  // The barrier gives like steel: a stiff push grows with depth and only drags while it presses.
  const push = Math.min(34, depth * 210 + Math.max(0, closing) * 15);
  if (closing > .55 && t.scrape < .1) {
    t.damage = Math.min(100, t.damage + closing * closing * 3.2);
    t.hit = 1.8;
    t.shake = Math.min(1, closing * .4);
    t.rollSpeed -= outward * closing * .05;
  }
  t.scrape = 1;
  t.w -= outward * push * dt * Math.cos(t.psi);
  t.v = Math.max(0, t.v - push * .17 * dt - outward * push * Math.sin(t.psi) * dt * .5);
  t.psi = approach(t.psi, clamp(t.psi, outward > 0 ? -.5 : -.02, outward > 0 ? .02 : .5), 6, dt);
  t.yawRate -= outward * push * .028 * dt;
  t.x = outward > 0 ? Math.min(t.x, right + .22) : Math.max(t.x, left - .22);
  t.laneTarget = outward > 0 ? right - .7 : left + .7;
}

export function stepDrive(t, route, dt, controls, assistance) {
  if (t.complete) return false;
  t.moving ||= controls.throttle;
  const steps = Math.max(1, Math.ceil(dt / STEP - .001));
  for (let i = 0; i < steps; i++) {
    if (advance(t, route, dt / steps, controls, assistance)) return true;
    if (t.complete) break;
  }
  return false;
}

// Momentum is shared between the two vehicles along their closing direction.
export function collide(t, route, vehicle) {
  const otherSpeed = vehicle.v * vehicle.side, closing = t.v - otherSpeed, ahead = vehicle.s > t.s - 4 ? 1 : -1;
  if (closing * ahead <= 0) return;
  const impulse = 1.08 * closing * route.mass * vehicle.mass / (route.mass + vehicle.mass);
  t.v = Math.max(0, t.v - impulse / route.mass);
  vehicle.v = 0;
  vehicle.slide = clamp(otherSpeed + impulse / vehicle.mass, -22, 22);
  const violence = Math.abs(impulse / route.mass);
  t.pitchSpeed -= Math.min(.28, violence * .07);
  t.shake = Math.min(1, .25 + violence * .22);
  if (Math.abs(closing) > 1.2) {
    t.damage = Math.min(100, t.damage + 3 + violence * 5);
    t.hit = 2.1;
  }
}
