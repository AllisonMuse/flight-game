// Missions: sortie state, objectives, rings, scoring, stars, feats and endless mode.
import { SORTIES, ENDLESS, CHARACTERS } from './config.js';
import { clamp } from './random.js';
import { newAircraft, passedRing, ringAccuracy } from './aircraft.js';
import { terrainHeight } from './terrain.js';

export function startSortie(sortieId, upgrades = {}) {
  const s = SORTIES.find((x) => x.id === sortieId);
  const r1 = s.rings[0];
  const r2 = s.rings[1] || [r1[0], r1[1], r1[2] + 1000];
  // Start ~1200 m before the first ring, on the ground, facing it — every sortie
  // begins close to the action instead of a long transit from the home strip.
  let dx = r1[0] - r2[0], dz = r1[2] - r2[2];
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  const startX = r1[0] + dx * 1200, startZ = r1[2] + dz * 1200;
  const heading = Math.atan2(r1[0] - startX, r1[2] - startZ) * 180 / Math.PI;
  const a = newAircraft(startX, terrainHeight(startX, startZ) + 2, startZ, heading, upgrades);
  a.speed = 0; a.throttle = 0; a.grounded = true;
  return {
    kind: 'sortie', sortie: s, aircraft: a,
    ringIndex: 0, ringsHit: 0, ringsTotal: s.rings.length,
    deadCentre: 0, score: 0, time: 0, landed: false, finished: false,
    chatterIndex: 0, chatterTimer: 6, message: '', messageTimer: 0,
    damageAtStart: 0,
  };
}

export function startEndless(upgrades = {}) {
  const a = newAircraft(ENDLESS.start[0], ENDLESS.start[1], ENDLESS.start[2], 0, upgrades);
  return {
    kind: 'endless', sortie: null, aircraft: a,
    ringIndex: 0, ringsHit: 0, ringsTotal: Infinity,
    deadCentre: 0, score: 0, time: 0, landed: false, finished: false,
    chatterIndex: 0, chatterTimer: 8, message: '', messageTimer: 0,
    nextRing: nextEndlessRing(0),
    speedBonus: 0,
  };
}

export function nextEndlessRing(n) {
  // Rings march north with a sideways weave; y varies with the terrain ahead.
  const z = ENDLESS.start[2] + (n + 1) * ENDLESS.ringGap;
  const x = ENDLESS.start[0] + Math.sin(n * 1.7) * 1100;
  const y = Math.max(terrainHeight(x, z) + 180, 320 + 40 * Math.sin(n * 0.9));
  return [x, y, z, 55];
}

export function currentRing(m) {
  if (m.kind === 'endless') return m.nextRing;
  return m.sortie.rings[m.ringIndex] || null;
}

export function ringCatchRadius(m) {
  const base = (currentRing(m) || [0, 0, 0, 55])[3];
  const nav = (m.aircraft.upgrades || {}).ringRadius || 1;
  return base * nav;
}

// Advance mission state by dt seconds. Returns events: [{type: 'ring'|'landed'|'crashed'|'fuel'|'chatter', ...}]
export function stepMission(m, dt) {
  const events = [];
  const a = m.aircraft;
  m.time += dt;
  if (m.messageTimer > 0) { m.messageTimer -= dt; if (m.messageTimer <= 0) m.message = ''; }

  // Radio chatter on a timer.
  m.chatterTimer -= dt;
  const lines = m.kind === 'sortie' ? m.sortie.chatter : ['Endless Skies: rings keep coming. How far can you go?', 'Tower: You are clear of traffic. The sky is yours.'];
  if (m.chatterTimer <= 0 && m.chatterIndex < lines.length) {
    m.message = lines[m.chatterIndex]; m.messageTimer = 6; m.chatterIndex++; m.chatterTimer = 14;
    events.push({ type: 'chatter', text: m.message });
  }

  // Take-off: once airborne, the sortie clock and scoring start for real.
  // airborneTime gives a grace window so a bounce on the take-off roll
  // does not end the sortie.
  if (!a.grounded) {
    if (!m.airborne) m.airborne = true;
    m.airborneTime = (m.airborneTime || 0) + dt;
  }

  const ring = currentRing(m);
  if (ring && !a.crashed && !a.grounded) {
    if (passedRing(a, ring, ringCatchRadius(m))) {
      const acc = ringAccuracy(a, ring);
      if (acc > 0.92) m.deadCentre++;
      const points = 100 + Math.round(acc * 100) + (m.kind === 'endless' ? Math.round(m.speedBonus) : 0);
      m.score += points;
      m.ringsHit++;
      m.ringIndex++;
      if (m.kind === 'endless') {
        m.nextRing = nextEndlessRing(m.ringsHit);
        m.speedBonus += ENDLESS.speedRamp;
        a.fuel = Math.min(a.fuelCapacity, a.fuel + 6); // a sip of fuel per ring
      }
      events.push({ type: 'ring', accuracy: acc, points });
    }
  }

  if (a.crashed && !m.finished) {
    m.finished = true;
    events.push({ type: 'crashed' });
  }
  if (a.fuel <= 0 && !m.finished) {
    // Out of fuel: glide to the ground; the sortie ends when the plane stops.
    if (a.y <= terrainHeight(a.x, a.z) + 1) {
      m.finished = true;
      events.push({ type: 'outoffuel' });
    }
  }

  // Landing: on the runway rectangle, slow, gear down, gentle descent.
  // Only counts after the aircraft has actually been airborne for a while.
  if (m.kind === 'sortie' && !m.finished && m.airborne && (m.airborneTime || 0) > 8 && a.grounded && m.ringIndex >= m.sortie.rings.length) {
    const L = m.sortie.landing;
    const dx = a.x - L.x, dz = a.z - L.z;
    if (Math.abs(dx) < 500 && Math.abs(dz) < 500) {
      m.landed = true; m.finished = true;
      m.score += 300 + Math.round((a.fuel / a.fuelCapacity) * 200);
      events.push({ type: 'landed' });
    } else {
      // Landed in a field: the sortie ends, no landing bonus.
      m.finished = true;
      events.push({ type: 'fieldlanding' });
    }
  } else if (m.kind === 'sortie' && !m.finished && m.airborne && (m.airborneTime || 0) > 8 && a.grounded && m.ringIndex < m.sortie.rings.length) {
    // Landed before finishing the rings: sortie over.
    m.finished = true;
    events.push({ type: 'fieldlanding' });
  }
  return events;
}

export function computeStars(m) {
  if (m.kind !== 'sortie') return 0;
  let stars = 0;
  if (m.landed) stars += 1;
  if (m.ringsHit === m.ringsTotal) stars += 1;
  const fuelLeft = m.aircraft.fuel / m.aircraft.fuelCapacity;
  if (m.landed && fuelLeft > 0.25 && m.time <= m.sortie.parTime) stars += 1;
  return stars;
}

export function checkFeats(m, profile) {
  const earned = [];
  const a = m.aircraft;
  const has = (id) => profile.feats.includes(id);
  const give = (id) => { if (!has(id) && !earned.includes(id)) earned.push(id); };
  if (m.deadCentre >= 3) give('needle');
  if (m.landed && a.speed < 60) give('gentle');
  if (m.finished && m.kind === 'sortie' && a.fuel / a.fuelCapacity > 0.5) give('feather');
  if (m.kind === 'sortie' && m.sortie.id === 5 && m.landed) give('nightowl');
  if (m.kind === 'sortie' && m.sortie.id === 4 && m.landed && a.damage < 1) give('canyon');
  if (computeStars(m) >= 3) give('fullhouse');
  if (m.kind === 'endless' && m.ringsHit >= 20) give('endless20');
  if (m.kind === 'sortie' && m.landed && m.time <= m.sortie.parTime - 20) give('speedy');
  if (m.kind === 'sortie' && m.ringsHit === m.ringsTotal && m.landed) give('perfect');
  if (m.kind === 'sortie' && m.sortie.id === 3 && m.landed) give('stormrider');
  return earned;
}

export function newProfile() {
  return { stars: {}, parts: 0, refits: [], feats: [], bestScore: 0 };
}

export function totalStars(profile) {
  return Object.values(profile.stars).reduce((s, v) => s + v, 0);
}

export function applySortieResult(profile, sortieId, stars, feats) {
  profile.stars[sortieId] = Math.max(profile.stars[sortieId] || 0, stars);
  profile.parts = totalStars(profile) - profile.refits.reduce((s, r) => s + (r.cost || 0), 0);
  for (const f of feats) if (!profile.feats.includes(f)) profile.feats.push(f);
  if (totalStars(profile) >= 15) { /* veteran feat handled by caller */ }
  return profile;
}

export function clientOf(sortie) { return CHARACTERS[sortie.client]; }
