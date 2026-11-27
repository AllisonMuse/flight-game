// Arcade flight model for the Kestrel: throttle, pitch, bank, lift, drag,
// stall, fuel, damage, wind and landings. Pure math — no DOM, no WebGL —
// so the same code flies the game, the autopilot and the Node test harness.
// Units: metres, seconds, radians, knots (1 kt = 0.51444 m/s).

import { FLIGHT, RUNWAYS } from './config.js';
import { clamp, angleDiff, degToRad } from './random.js';
import { terrainHeight, groundHeight } from './world.js';

const KT = 0.51444;

export class Flight {
  constructor() {
    this.reset(0, 60, 0, 90, 60);
  }

  reset(x, y, z, headingDeg, speedKt) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = degToRad(headingDeg); // 0 = +X east, grows toward +Z south
    this.pitch = 0;
    this.roll = 0;
    this.speed = speedKt * KT;           // m/s
    this.throttle = 0.55;
    this.flaps = false;
    this.gearDown = true;
    this.boost = false;
    this.fuel = 100;
    this.hull = 100;
    this.gLoad = 1;
    this.vsi = 0;                        // m/s vertical speed
    this.agl = y - terrainHeight(x, z);
    this.stalled = false;
    this.onGround = speedKt < 10; // starts parked on the strip
    this.crashed = false;
    this.landed = false;
    this.windX = 0;
    this.windZ = 0;
    this.gust = 0;
    this.gustTime = 0; // accumulated sim time, so gusts are deterministic
    // Defaults in case setRefits has not run yet.
    this.maxSpeed = FLIGHT.maxSpeed;
    this.fuelCapacity = 100;
    this.damageFactor = 1;
    this.stallSpeed = FLIGHT.minSpeed;
  }

  // refits: { engine: 0-3, tank: 0-3, airframe: 0-3, nav: 0-3, stol: 0-3 }
  setRefits(refits) {
    this.refits = refits;
    this.maxSpeed = FLIGHT.maxSpeed * (1 + 0.12 * refits.engine);
    this.fuelCapacity = 100 * (1 + 0.25 * refits.tank);
    this.fuel = Math.min(this.fuel, this.fuelCapacity);
    this.damageFactor = 1 - 0.3 * refits.airframe;
    this.stallSpeed = FLIGHT.minSpeed * (1 - 0.05 * refits.stol);
  }

  // controls: { pitch: -1..1 (up positive), roll: -1..1 (right positive),
  // throttle: -1..1, boost: bool, flaps: bool, gear: bool }
  step(dt, controls) {
    if (this.crashed || this.landed) return;
    const r = this.refits || { engine: 0, tank: 0, airframe: 0, nav: 0, stol: 0 };

    // Throttle.
    this.throttle = clamp(this.throttle + controls.throttle * FLIGHT.throttleAccel * dt, 0, 1);
    this.boost = !!controls.boost && this.fuel > 1;
    this.flaps = !!controls.flaps;
    this.gearDown = !!controls.gear;

    // Target speed from throttle; boost multiplies it.
    let target = (FLIGHT.minSpeed + this.throttle * (this.maxSpeed - FLIGHT.minSpeed)) * KT;
    if (this.boost) target *= FLIGHT.boostSpeed;
    if (this.flaps) target *= 0.82;
    const accel = 6 * KT;
    this.speed += clamp(target - this.speed, -accel * dt * 2, accel * dt);

    // Bank and turn: the plane turns where it banks. Banking right (positive
    // roll) swings the nose toward +Z, which is increasing heading.
    const targetRoll = controls.roll * FLIGHT.maxBank;
    this.roll += clamp(targetRoll - this.roll, -1.8 * dt, 1.8 * dt);
    const turnRate = Math.sin(this.roll) * FLIGHT.turnRate * (this.speed / (120 * KT));
    this.heading += turnRate * dt;

    // Pitch: pull up climbs if there is speed, otherwise the nose drops.
    const targetPitch = controls.pitch * FLIGHT.maxPitch;
    this.pitch += clamp(targetPitch - this.pitch, -1.2 * dt, 1.2 * dt);
    // Flaps lower the stall speed (that is what they are for): with flaps
    // down the Kestrel can fly 15% slower before it stops flying.
    this.stalled = this.speed < this.effStallSpeed * KT;
    const effectivePitch = this.stalled ? -0.25 : this.pitch;
    const climb = Math.sin(effectivePitch) * this.speed * 0.9
      + (this.throttle - 0.5) * FLIGHT.climbRate * 0.4;
    this.vsi = climb;
    this.gLoad = 1 + Math.abs(Math.sin(this.roll)) * 0.9 + Math.abs(this.pitch) * 0.6;

    // Wind + gusts push the plane sideways. Gusts follow accumulated sim
    // time (not the wall clock) so a scripted flight is reproducible.
    this.gustTime += dt;
    const gustX = Math.sin(this.gustTime * 0.4) * this.gust;
    const gustZ = Math.cos(this.gustTime * 0.31) * this.gust;
    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);
    const vx = fx * this.speed + this.windX + gustX;
    const vz = fz * this.speed + this.windZ + gustZ;
    this.x += vx * dt;
    this.z += vz * dt;

    // Fuel burn.
    const burn = (FLIGHT.fuelBurn * this.throttle + (this.boost ? FLIGHT.boostBurn : 0)) * dt;
    this.fuel -= burn;
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.throttle = 0; // flameout: glide only
    }

    // Ground / sea. groundHeight is the terrain, or the carrier deck when
    // the plane is over it — so a carrier landing is a landing, not a swim.
    const ground = groundHeight(this.x, this.z);
    this.agl = this.y - ground;
    if (this.onGround) {
      // Rolling: the wheels hold the plane down until it is fast enough and
      // the pilot is pulling up. Then it lifts off and climbs normally.
      this.y = ground + 0.5;
      this.vsi = 0;
      if (this.speed > this.effStallSpeed * KT * 1.1 && this.pitch > 0.05) {
        this.onGround = false;
        this.y += climb * dt;
      }
    } else {
      this.y += climb * dt;
      this.agl = this.y - ground;
      if (this.y <= ground + 0.5) {
        this.y = ground + 0.5;
        const rw = this.runwayUnder();
        this.touchdown(!rw && ground <= 0.5);
      }
    }
  }

  // Called when the wheels (or belly) meet something.
  touchdown(inSea = false) {
    if (this.crashed || this.landed) return;
    const runway = this.runwayUnder();
    if (inSea) {
      this.damage(60);
      this.crashed = this.hull <= 0;
      if (!this.crashed) this.bounce();
      return;
    }
    if (runway && this.gearDown && this.speed < 100 * KT && Math.abs(this.vsi) < 12) {
      // A landing. Soft ones are free; hard ones cost hull.
      this.landed = true;
      this.onGround = true;
      const fpm = this.vsi / 0.00508;
      if (fpm < FLIGHT.hardLandingFpm) {
        this.damage((Math.abs(fpm) - 650) / 12);
      }
      return;
    }
    // Rough ground: damage scales with vertical speed.
    const fpm = Math.abs(this.vsi) / 0.00508;
    if (fpm > 300) {
      this.damage(fpm / 18);
      if (this.hull <= 0) {
        this.crashed = true;
      } else {
        this.bounce();
      }
    } else {
      this.bounce();
    }
  }

  bounce() {
    this.y += 2;
    this.vsi = 2;
    this.speed *= 0.85;
  }

  damage(amount) {
    const r = this.refits || { airframe: 0 };
    this.hull = Math.max(0, this.hull - amount * (1 - 0.3 * r.airframe));
    if (this.hull <= 0) this.crashed = true;
  }

  // The runway (if any) directly beneath the plane, or null.
  runwayUnder() {
    for (const rw of RUNWAYS) {
      const rad = (rw.heading * Math.PI) / 180;
      const dx = Math.cos(rad), dz = Math.sin(rad);
      const px = -Math.sin(rad), pz = Math.cos(rad);
      const along = (this.x - rw.x) * dx + (this.z - rw.z) * dz;
      const across = (this.x - rw.x) * px + (this.z - rw.z) * pz;
      if (Math.abs(along) < rw.length / 2 && Math.abs(across) < rw.width / 2 + 4) {
        return rw;
      }
    }
    return null;
  }

  // Distance and bearing to a point, for the HUD and autopilot.
  bearingTo(x, z) {
    const dx = x - this.x;
    const dz = z - this.z;
    const dist = Math.hypot(dx, dz);
    const bearing = Math.atan2(dz, dx);
    return { dist, bearing, diff: angleDiff(this.heading, bearing) };
  }

  // Effective stall speed in knots, with flaps down.
  get effStallSpeed() {
    return this.stallSpeed * (this.flaps ? 0.85 : 1);
  }

  get speedKt() {
    return this.speed / KT;
  }

  get altitudeFt() {
    return this.y * 3.28084;
  }

  get headingDeg() {
    return ((this.heading * 180) / Math.PI + 360) % 360;
  }
}
