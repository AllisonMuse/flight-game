// Screenshot scenes (?shot=start|play|hangar|end&seed=N): deterministic
// setups so the entry's four screenshots are reproducible. The game itself
// reads these in main.js; this module only parses the query and describes
// each scene.

import { groundHeight } from './world.js';

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  const seed = Number(q.get('seed') || '1');
  if (!shot) return null;
  return { shot, seed };
}

// Where the plane starts for the play shot: already airborne, lined up on
// the first ring of sortie 2 (Medicine Run, day — blue sky, green islands,
// blue sea, the most readable light), so the cover shows a chase view with
// a ring ahead and the full HUD lit. Ring 1 is at (400, 120, 300); from
// (100, 130, 100) the bearing is atan2(200, 300) ≈ 34°.
export function playShotPose() {
  return {
    x: 100, y: 130, z: 100,
    heading: 34, // degrees, toward ring 1 at (400, 120, 300)
    speed: 140,
    throttle: 0.75,
  };
}

export function startShotPose() {
  return {
    x: -260, y: groundHeight(-260, 60) + 0.5, z: 60,
    heading: 0,
    speed: 0,
    throttle: 0,
  };
}
