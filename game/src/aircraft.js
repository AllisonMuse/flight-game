// Flight model: an arcade plane with throttle, pitch, bank and stall behaviour.
// Speeds in knots, angles in radians, positions in metres. Pure functions where possible
// so the rules can be unit-tested in Node.
import { PLANE } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { terrainHeight } from './terrain.js';

export const KNOT_TO_MS = 0.514444;
export const MS_TO_KNOT = 1 / KNOT_TO_MS;

export function newAircraft(x, y, z, headingDeg, upgrades = {}) {
  return {
    x, y, z,
    heading: (headingDeg * Math.PI) / 180,
    pitch: 0, // rad, + = nose up
    roll: 0, // rad, + = bank right
    speed: 90, // knots
    throttle: 0.65,
    fuel: 100 * (upgrades.fuel || 1),
    fuelCapacity: 100 * (upgrades.fuel || 1),
    damage: 0,
    gearDown: true,
    flaps: false,
    verticalSpeed: 0, // m/s, for landing judgement
    grounded: false,
    crashed: false,
    upgrades,
  };
}

// One physics step. input: {pitch: -1..1 (pull up positive), roll: -1..1 (right positive),
// throttleDelta: -1..1, flaps, gear}. dt in seconds.
export function stepAircraft(a, input, dt) {
  if (a.crashed) return a;
  const up = a.upgrades || {};
  const thrust = up.thrust || 1;
  const stall = PLANE.stallSpeed * (up.stall || 1);

  a.throttle = clamp(a.throttle + (input.throttleDelta || 0) * dt * 0.7, 0, 1);
  if (typeof input.flaps === 'boolean') a.flaps = input.flaps;
  if (typeof input.gear === 'boolean') a.gearDown = input.gear;

  // On the ground: roll along the strip, steer gently, rotate at speed.
  if (a.grounded) {
    const accel = a.throttle * 14 * thrust - (a.flaps ? 2 : 0) - a.speed * 0.03;
    a.speed = clamp(a.speed + accel * dt, 0, PLANE.maxSpeed);
    a.heading = wrapAngle(a.heading + (input.roll || 0) * 0.12 * dt * (a.speed / 60));
    const v = a.speed * KNOT_TO_MS;
    a.x += Math.sin(a.heading) * v * dt;
    a.z += Math.cos(a.heading) * v * dt;
    a.y = terrainHeight(a.x, a.z) + 0.4;
    a.verticalSpeed = 0;
    const rotateSpeed = 72 * (up.stall || 1);
    if (a.speed > rotateSpeed && (input.pitch || 0) >= 0.2) {
      a.grounded = false;
      a.pitch = 0.25; // rotate firmly so the climb out-runs rising ground
      a.y += 2;
    }
    a.fuel = Math.max(0, a.fuel - PLANE.fuelBurn * (0.25 + a.throttle) * dt * 0.5);
    return a;
  }

  // Pitch and roll follow the stick with smoothing.
  const targetPitch = clamp((input.pitch || 0) * 0.42, -0.42, 0.42);
  const targetRoll = clamp((input.roll || 0) * 1.15, -1.15, 1.15);
  a.pitch += clamp(targetPitch - a.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt);
  a.roll += clamp(targetRoll - a.roll, -PLANE.rollRate * dt, PLANE.rollRate * dt);

  // Speed: throttle pushes toward cruise; climbing bleeds speed, diving gains it;
  // drag grows with the square of speed; flaps add drag and lift.
  const cruise = PLANE.cruiseSpeed * thrust * (0.55 + 0.45 * a.throttle);
  const accel = (cruise - a.speed) * 0.22 - Math.sin(a.pitch) * 26 - (a.flaps ? 9 : 0);
  a.speed = clamp(a.speed + accel * dt, 0, PLANE.maxSpeed);
  const stalling = a.speed < stall;
  const effectivePitch = a.pitch - (stalling ? 0.25 : 0);

  // Heading follows bank; turn rate rises with bank and falls with speed.
  const turn = Math.sin(a.roll) * PLANE.turnRate * (90 / Math.max(a.speed, 40));
  a.heading = wrapAngle(a.heading + turn * dt);

  // Velocity in world space.
  const v = a.speed * KNOT_TO_MS;
  const vy = v * Math.sin(effectivePitch) - (stalling ? 8 : 0);
  a.verticalSpeed = vy;
  const vh = v * Math.cos(effectivePitch);
  a.x += Math.sin(a.heading) * vh * dt;
  a.z += Math.cos(a.heading) * vh * dt;
  a.y += vy * dt;

  // Fuel burn scales with throttle; low fuel is a warning, empty fuel glides.
  const burn = PLANE.fuelBurn * (0.25 + a.throttle) * dt;
  a.fuel = Math.max(0, a.fuel - burn);
  if (a.fuel <= 0) a.throttle = Math.max(a.throttle - dt * 0.2, 0.12);

  // Terrain contact.
  const ground = terrainHeight(a.x, a.z);
  if (a.y <= ground + 0.4) {
    a.y = ground + 0.4;
    landOrCrash(a, ground);
  }
  return a;
}

function landOrCrash(a, ground) {
  const hard = a.verticalSpeed < -6 || a.speed > 150;
  const inWater = ground < 1;
  if (inWater || hard || a.speed > 165) {
    a.crashed = true;
    a.damage = 100;
    return;
  }
  // Touchdown: gentle enough to count as landed only if slow and gear down.
  if (a.gearDown && a.speed < 105 && a.verticalSpeed > -5) {
    a.grounded = true;
    a.speed = Math.max(0, a.speed - 25);
  } else {
    // Bounce off a rough touchdown: damage, keep flying low.
    const armor = (a.upgrades || {}).armor || 1;
    a.damage = Math.min(100, a.damage + 22 * armor);
    a.y = ground + 6;
    a.speed = Math.max(45, a.speed * 0.8);
    if (a.damage >= 100) a.crashed = true;
  }
}

// Distance from the aircraft to a ring centre, and whether the aircraft passed
// through the ring (within catch radius, roughly in the ring's plane).
export function ringDistance(a, ring) {
  const dx = a.x - ring[0], dy = a.y - ring[1], dz = a.z - ring[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function passedRing(a, ring, catchRadius) {
  return ringDistance(a, ring) < catchRadius;
}

// Dead-centre quality: 0..1, 1 = through the exact middle.
export function ringAccuracy(a, ring) {
  const d = ringDistance(a, ring);
  return clamp(1 - d / ring[3], 0, 1);
}

export function formatAltFt(y) { return Math.round(y * 3.28084); }
export function formatSpeedKt(speed) { return Math.round(speed); }
export function formatHeadingDeg(heading) {
  let d = Math.round((heading * 180) / Math.PI) % 360;
  if (d < 0) d += 360;
  return d;
}
