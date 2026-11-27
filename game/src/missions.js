// Sortie state machine: objectives in order (rings, drops, landings),
// scoring, stars, and the Endless Skies generator. Pure logic — no DOM.

import { SORTIES, ENDLESS, RUNWAYS } from './config.js';
import { clamp } from './random.js';
import { groundHeight } from './world.js';

export const RING_RADIUS = 26;

export class Mission {
  constructor(sortie, refits) {
    this.sortie = sortie;
    this.refits = refits || { engine: 0, tank: 0, airframe: 0, nav: 0, stol: 0 };
    this.objectives = sortie.objectives.map((o) => ({ ...o, done: false }));
    this.index = 0;
    this.score = 0;
    this.time = 0;
    this.ringsHit = 0;
    this.ringsCentre = 0;
    this.dropsHit = 0;
    this.finished = false;
    this.failed = false;
    this.failReason = '';
    this.stars = 0;
    this.radio = []; // [time, who, text] lines the HUD shows
    this.radioAt = 0;
    this.dropCooldown = 0;
    this.magnet = 1 + 0.3 * this.refits.nav;
  }

  get current() {
    return this.objectives[this.index] || null;
  }

  get progress() {
    return `${this.index}/${this.objectives.length}`;
  }

  // Start position: on the home strip, heading 000 (east, down the strip).
  startPose() {
    const rw = RUNWAYS[0];
    return { x: rw.x - 220, y: groundHeight(rw.x - 220, rw.z) + 0.5, z: rw.z, heading: 0, speed: 0 };
  }

  say(who, text) {
    this.radio.push({ t: this.time, who, text });
  }

  update(dt, flight) {
    if (this.finished || this.failed) return;
    this.time += dt;
    this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    const obj = this.current;
    if (!obj) {
      this.finish(flight);
      return;
    }
    if (obj.kind === 'ring') {
      const dx = flight.x - obj.x;
      const dy = flight.y - obj.y;
      const dz = flight.z - obj.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < RING_RADIUS * this.magnet) {
        const centre = d < 9;
        if (centre) this.ringsCentre++;
        this.ringsHit++;
        const pts = centre ? 250 : 150;
        this.score += pts;
        flight.fuel = Math.min(flight.fuelCapacity || 100, flight.fuel + 2);
        obj.done = true;
        this.index++;
        this.say('TOWER', centre ? 'Dead centre! Beautiful flying.' : 'Ring clear. Next one is on your nose.');
      }
    } else if (obj.kind === 'drop') {
      const d = Math.hypot(flight.x - obj.x, flight.z - obj.z);
      const level = Math.abs(flight.pitch) < 0.12 && flight.speed < 130 * 0.51444;
      if (d < 40 && level && flight.agl < 120 && flight.agl > 25) {
        obj.done = true;
        this.dropsHit++;
        this.score += 300;
        this.index++;
        this.say('TOWER', 'Drop away — right on the mark. The clinic has it.');
      }
    } else if (obj.kind === 'land') {
      if (flight.landed) {
        const rw = flight.runwayUnder();
        const wanted = obj.runway;
        if (rw && rw.id === wanted) {
          obj.done = true;
          this.index++;
          this.score += 400;
          this.say('TOWER', `Wheels down on ${rw.name}. Welcome home, Courier.`);
        } else if (rw) {
          // Landed on the wrong strip: counts as a finish, but no landing points.
          obj.done = true;
          this.index++;
          this.say('TOWER', `That is ${rw.name}, not the briefed strip — still, you are down safe.`);
        }
      }
    }
    if (flight.landed && this.current && this.current.kind !== 'land') {
      // Put her down early: the sortie is over, and the plane is parked.
      this.failed = true;
      this.failReason = 'You put her down before the last objective. The sortie is over.';
    }
    if (flight.crashed) {
      this.failed = true;
      this.failReason = 'The Kestrel is down. The islanders are already sending a boat.';
    }
    if (flight.fuel <= 0 && flight.agl > 30) {
      this.failed = true;
      this.failReason = 'Out of fuel over open water. The Kestrel went in the drink.';
    }
    if (this.index >= this.objectives.length) this.finish(flight);
  }

  finish(flight) {
    if (this.finished) return;
    this.finished = true;
    // Stars: 1 for finishing, +1 for time (or fuel), +1 for ring accuracy.
    let stars = 1;
    const s = this.sortie;
    if (s.parTime) {
      if (this.time <= s.parTime) stars++;
    } else if (flight.fuel >= 40) {
      stars++;
    }
    const totalRings = this.objectives.filter((o) => o.kind === 'ring').length;
    if (totalRings > 0 && this.ringsCentre >= Math.ceil(totalRings / 2)) stars++;
    this.stars = Math.min(3, stars);
    this.score += Math.round(flight.fuel) * 2 + this.stars * 100;
  }
}

// Endless Skies: rings keep coming, the wind picks up, a sip of fuel per ring.
export class EndlessMission {
  constructor(refits, rng) {
    this.refits = refits;
    this.rng = rng;
    this.objectives = [];
    this.index = 0;
    this.score = 0;
    this.time = 0;
    this.ringsHit = 0;
    this.finished = false;
    this.failed = false;
    this.failReason = '';
    this.windLevel = 0;
    this.radio = [];
    this.spawnRing();
  }

  get current() {
    return this.objectives[this.index] || null;
  }

  startPose() {
    const rw = RUNWAYS[0];
    return { x: rw.x - 220, y: groundHeight(rw.x - 220, rw.z) + 0.5, z: rw.z, heading: 90, speed: 0 };
  }

  spawnRing() {
    const r = this.rng;
    const a = r() * Math.PI * 2;
    const d = 500 + r() * 700;
    const cx = this.index === 0 ? 0 : this.objectives[this.index - 1].x;
    const cz = this.index === 0 ? 0 : this.objectives[this.index - 1].z;
    const x = Math.max(-1900, Math.min(1900, cx + Math.cos(a) * d));
    const z = Math.max(-1900, Math.min(1900, cz + Math.sin(a) * d));
    const y = 70 + r() * 110;
    this.objectives.push({ kind: 'ring', x, y, z, done: false });
  }

  say(who, text) {
    this.radio.push({ t: this.time, who, text });
  }

  update(dt, flight) {
    if (this.failed) return;
    this.time += dt;
    const obj = this.current;
    if (!obj) return;
    const d = Math.hypot(flight.x - obj.x, flight.y - obj.y, flight.z - obj.z);
    if (d < RING_RADIUS * (1 + 0.3 * this.refits.nav)) {
      this.ringsHit++;
      this.score += 150 + this.ringsHit * 5;
      flight.fuel = Math.min(flight.fuelCapacity || 100, flight.fuel + ENDLESS.fuelPerRing);
      obj.done = true;
      this.index++;
      this.windLevel = Math.floor(this.ringsHit / 10);
      if (this.ringsHit % 10 === 0) {
        this.say('TOWER', `${this.ringsHit} rings! The wind is picking up — hold on tight.`);
      }
      this.spawnRing();
    }
    if (flight.crashed) {
      this.failed = true;
      this.failReason = `Down after ${this.ringsHit} rings. The sea keeps the score.`;
    }
    if (flight.fuel <= 0 && flight.agl > 30) {
      this.failed = true;
      this.failReason = `Out of fuel after ${this.ringsHit} rings.`;
    }
  }
}

export function sortieById(id) {
  return SORTIES.find((s) => s.id === id) || SORTIES[0];
}
