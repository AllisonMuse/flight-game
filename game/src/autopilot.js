// Autopilot: flies the Kestrel toward a target point, and lands it on a
// runway. Used by the screenshot scenes (so the cover shows the plane
// mid-flight through the rings) and by the Node simulation that proves every
// sortie is completable. It only reads the flight state and returns the same
// control object a human player would produce.

import { angleDiff, clamp, degToRad } from './random.js';
import { terrainHeight, groundHeight } from './world.js';

export class Autopilot {
  constructor() {
    this.mode = 'fly'; // 'fly' | 'land'
    this.target = null; // {x, y, z} or a runway object
    this.enabled = false;
    this.goAround = false;
  }

  flyTo(x, y, z) {
    this.mode = 'fly';
    this.target = { x, y, z };
    this.enabled = true;
  }

  // A cargo drop: like flyTo, but the plane must arrive slow (under 130 kt)
  // and level, so it starts braking early — from 220 kt to 80 kt takes
  // about 1.5 km of deceleration.
  dropTo(x, y, z) {
    this.mode = 'drop';
    this.target = { x, y, z };
    this.enabled = true;
  }

  landOn(runway) {
    this.mode = 'land';
    this.target = runway;
    this.enabled = true;
    this.goAround = false;
  }

  off() {
    this.enabled = false;
  }

  controls(flight) {
    if (!this.enabled || !this.target) {
      return { pitch: 0, roll: 0, throttle: 0, boost: false, flaps: flight.flaps, gear: flight.gearDown };
    }
    if (this.mode === 'land') return this.landingControls(flight);
    if (this.mode === 'drop') return this.dropControls(flight);
    const t = this.target;
    const dx = t.x - flight.x;
    const dz = t.z - flight.z;
    const dist = Math.hypot(dx, dz);
    const desiredHeading = Math.atan2(dz, dx);
    const hErr = angleDiff(flight.heading, desiredHeading);
    const desiredAlt = t.y;
    const altErr = desiredAlt - flight.y;
    // Bank toward the target heading: positive roll turns the nose toward
    // increasing heading, and hErr is (desired - current), so the roll takes
    // the same sign as the heading error.
    const roll = clamp(hErr * 1.6, -1, 1);
    // Pitch toward the target altitude, eased by distance — but never below
    // 20 m over the ground under the plane, so the Kestrel climbs over a
    // hill between rings instead of through it.
    const safeAlt = Math.max(desiredAlt, terrainHeight(flight.x, flight.z) + 20);
    const pitch = clamp((safeAlt - flight.y) / 60, -0.6, 0.7);
    // Throttle: cruise when far, ease off when close and high.
    let throttle = 0;
    if (dist > 300) throttle = 1;
    else if (dist > 120) throttle = 0.3;
    else throttle = -0.4;
    return {
      pitch,
      roll,
      throttle,
      boost: false,
      flaps: flight.flaps,
      gear: flight.gearDown,
    };
  }

  // Drop run: steer at the point, but brake early so the plane crosses it
  // at about 80 kt, level. The desired speed falls with distance to the
  // point (80 kt at the point, 220 kt 1.4 km out), so the plane sheds its
  // cruise speed on the way in instead of screaming past the clinic.
  dropControls(flight) {
    const t = this.target;
    const dx = t.x - flight.x;
    const dz = t.z - flight.z;
    const dist = Math.hypot(dx, dz);
    const desiredHeading = Math.atan2(dz, dx);
    const hErr = angleDiff(flight.heading, desiredHeading);
    const roll = clamp(hErr * 1.6, -1, 1);
    const safeAlt = Math.max(t.y, terrainHeight(flight.x, flight.z) + 20);
    const pitch = clamp((safeAlt - flight.y) / 60, -0.6, 0.7);
    const wantSpeed = Math.min(220, Math.max(80, 80 + dist * 0.1));
    const speedKt = flight.speedKt;
    let throttle = 0;
    if (speedKt > wantSpeed + 5) throttle = -1;
    else if (speedKt > wantSpeed) throttle = -0.3;
    else if (speedKt > wantSpeed - 10) throttle = 0;
    else throttle = 0.6;
    return {
      pitch,
      roll,
      throttle,
      boost: false,
      flaps: false,
      gear: flight.gearDown,
    };
  }

  // Landing, by a moving carrot on the extended centreline. A fixed target
  // point makes the plane orbit it forever when it arrives heading the wrong
  // way, so the autopilot instead chases a lead point on the centreline
  // 300 m ahead of its own projection: the carrot is always ahead, the plane
  // converges onto the centreline, and the glide slope takes it down to the
  // threshold. If it overflies the threshold high, it goes around — climbs,
  // flies away from the runway, and rejoins from 800 m out.
  landingControls(flight) {
    const rw = this.target;
    const rad = degToRad(rw.heading);
    const dx = Math.cos(rad), dz = Math.sin(rad);
    const px = -Math.sin(rad), pz = Math.cos(rad);
    // Threshold: the near end of the strip, 20 m inside it.
    const tx = rw.x - dx * (rw.length / 2 - 20);
    const tz = rw.z - dz * (rw.length / 2 - 20);
    // Plane position in runway coordinates: along is negative before the
    // threshold, across is the lateral offset from the centreline.
    const along = (flight.x - tx) * dx + (flight.z - tz) * dz;
    const across = (flight.x - tx) * px + (flight.z - tz) * pz;

    if (this.goAround) {
      if (along < -800) this.goAround = false;
    } else if (along > 150 && flight.agl > 30) {
      this.goAround = true;
    }

    let desiredHeading;
    let targetAlt;
    let wantSpeed;
    if (this.goAround) {
      desiredHeading = rad + Math.PI; // away from the runway
      targetAlt = Math.max(120, terrainHeight(flight.x, flight.z) + 60);
      wantSpeed = 110;
    } else {
      // Lead point: the plane's projection onto the centreline, shifted
      // toward (and past) the threshold. The lead shrinks as the plane
      // nears the threshold, so the carrot pulls it onto the centreline
      // harder on short final — a fixed 300 m lead converges too slowly
      // and the plane touches down beside the runway instead of on it.
      const leadDist = clamp(-along * 0.5, 60, 300);
      const leadAlong = along + leadDist;
      const lx = tx + dx * leadAlong;
      const lz = tz + dz * leadAlong;
      desiredHeading = Math.atan2(lz - flight.z, lx - flight.x);
      // The glide slope is anchored to the ground at the threshold — a
      // straight line down to the deck — never to the terrain under the
      // plane, which rises steeply at an island's edge and would dive the
      // plane into the slope. The plane holds 120 m until the slope drops
      // below it, then rides the slope down; within 50 m of the threshold
      // it settles onto the deck itself. (The slope must run all the way
      // to the threshold: cutting it off at -50 m once made the plane
      // pitch up and climb away a second before touchdown.)
      const thresholdGround = groundHeight(tx, tz);
      if (along < -50) {
        const slopeAlt = thresholdGround + Math.max(0.5, -along * 0.09);
        targetAlt = Math.min(slopeAlt, 120);
        // Far out, stay 15 m over any hill under the plane.
        if (along < -300) targetAlt = Math.max(targetAlt, terrainHeight(flight.x, flight.z) + 15);
        wantSpeed = 75;
      } else {
        targetAlt = thresholdGround + 0.5;
        wantSpeed = 70;
      }
    }

    const hErr = angleDiff(flight.heading, desiredHeading);
    const roll = clamp(hErr * 1.8, -1, 1);
    const altErr = targetAlt - flight.y;
    // Gentle pitch on landing: a hard dive cannot be arrested before the
    // ground, so the nose comes down at most -0.12 rad (about -5 m/s).
    const pitch = clamp(altErr / 40, -0.12, 0.4);

    // Speed: hold the phase speed. No idle cut on short final: idling lets
    // the speed decay below the stall and the plane drops out of the sky.
    // The glide slope settles the plane onto the deck by itself.
    const speedKt = flight.speedKt;
    let throttle = 0;
    if (speedKt > wantSpeed + 10) {
      throttle = -1;
    } else if (speedKt > wantSpeed) {
      throttle = -0.3;
    } else if (speedKt > wantSpeed - 15) {
      throttle = 0.3;
    } else {
      throttle = 0.6;
    }
    return {
      pitch,
      roll,
      throttle,
      boost: false,
      flaps: true,
      gear: true,
    };
  }
}
