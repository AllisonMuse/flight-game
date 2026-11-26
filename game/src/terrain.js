// Terrain: an island chain over a sea, with a deterministic height function and a
// perspective projector used by the renderer. World axes: x east, z north, y up (metres).
import { fbm, clamp } from './random.js';

// Island centres along the chain (x, z, radius, peak height).
export const ISLANDS = [
  { x: 0, z: 0, r: 5200, h: 210 },
  { x: 300, z: 7000, r: 4800, h: 320 },
  { x: -200, z: 12000, r: 5200, h: 430 },
  { x: 400, z: 16500, r: 4600, h: 560 },
  { x: -300, z: 21000, r: 5000, h: 380 },
  { x: 200, z: 26000, r: 5400, h: 480 },
  { x: -400, z: 31200, r: 5200, h: 260 },
];

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x, z) {
  let h = -12; // seabed
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d >= 1.15) continue;
    const fall = 1 - smoothstep(0.55, 1.05, d);
    const ridge = 0.55 + 0.45 * fbm(x * 0.00045 + 7.3, z * 0.00045 + 2.1, 3);
    const detail = 14 * fbm(x * 0.004 + 1.7, z * 0.004 + 9.2, 2);
    h = Math.max(h, isl.h * fall * ridge + detail * fall - 4);
  }
  return h;
}

// Colour of terrain at height h with a slope estimate, as [r, g, b].
export function terrainColor(x, z, h) {
  const slope = Math.abs(terrainHeight(x + 24, z) - h) + Math.abs(terrainHeight(x, z + 24) - h);
  const steep = clamp(slope / 26, 0, 1);
  let base;
  if (h < 2) base = [224, 196, 132]; // sand
  else if (h < 55) base = [86, 158, 74]; // meadow
  else if (h < 120) base = [52, 122, 62]; // forest
  else if (h < 210) base = [110, 104, 92]; // rock
  else base = [232, 236, 240]; // snow
  const shade = 1 - steep * 0.38;
  const n = 0.97 + 0.06 * fbm(x * 0.01, z * 0.01, 2);
  return [Math.round(base[0] * shade * n), Math.round(base[1] * shade * n), Math.round(base[2] * shade * n)];
}

export function rgb(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

// Perspective camera: position, heading (rad, 0 = north/+z), pitch (rad, + = looking up),
// roll (rad). Projects a world point to screen space; returns null when behind the camera.
export function makeCamera(px, py, pz, heading, pitch, roll, width, height, fovDeg = 72) {
  const f = (height / 2) / Math.tan((fovDeg * Math.PI) / 360);
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cx = width / 2, cy = height / 2;
  return {
    project(x, y, z) {
      let dx = x - px, dy = y - py, dz = z - pz;
      // Rotate by -heading around Y (forward = +z when heading = 0).
      let rx = dx * ch - dz * sh;
      let rz = dx * sh + dz * ch;
      let ry = dy;
      // Rotate by -pitch around X.
      const ty = ry * cp - rz * sp;
      const tz = ry * sp + rz * cp;
      ry = ty; rz = tz;
      // Rotate by -roll around Z.
      const ux = rx * cr - ry * sr;
      const uy = rx * sr + ry * cr;
      rx = ux; ry = uy;
      if (rz < 6) return null; // behind or too close
      const s = f / rz;
      return { x: cx + rx * s, y: cy - ry * s, d: rz, s };
    },
  };
}
