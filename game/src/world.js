// The island chain: terrain height, palettes, and every static mesh the
// renderer draws — terrain, ocean, sky, runway, bridge, village, trees,
// volcano, carrier, lighthouse and clouds. All geometry is built once at load
// from the seeded island data in config.js.

import { ISLANDS, RUNWAYS, WORLD } from './config.js';
import { fbm, clamp } from './random.js';
import { Geometry } from './webgl.js';

// Terrain height in metres at world (x, z). The same function shapes the mesh
// and answers the flight model's ground queries, so the two can never disagree.
export function terrainHeight(x, z) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d = Math.hypot(dx, dz) / isl.r;
    if (d < 1.6) {
      const bump = Math.exp(-d * d * 2.2);
      h += isl.h * bump;
    }
  }
  // Rolling detail, strongest on the bigger islands.
  const detail = (fbm(x * 0.004 + 7, z * 0.004 + 3, 3) - 0.5) * 22;
  const mask = clamp(h / 40, 0, 1);
  h += detail * mask;
  // The Sero canyon: a low cut through the high island, wide enough that
  // the canyon rings and the flight between them stay over the valley floor
  // instead of over the peaks beside it.
  const cd = Math.abs(z - 1000) < 200 && x > 1000 && x < 1500 ? 1 : 0;
  if (cd) h = Math.min(h, 34);
  return Math.max(h, -6);
}

// The ground under a point: terrain, or the carrier deck when the point is
// over it. The deck top sits at y = 10, so a carrier landing touches the
// deck instead of ditching in the sea beside it.
export function groundHeight(x, z) {
  const cvn = RUNWAYS.find((r) => r.carrier);
  if (cvn) {
    const rad = (cvn.heading * Math.PI) / 180;
    const dx = Math.cos(rad), dz = Math.sin(rad);
    const px = -Math.sin(rad), pz = Math.cos(rad);
    const along = (x - cvn.x) * dx + (z - cvn.z) * dz;
    const across = (x - cvn.x) * px + (z - cvn.z) * pz;
    if (Math.abs(along) < cvn.length / 2 && Math.abs(across) < cvn.width / 2 + 2) {
      return 10;
    }
  }
  return terrainHeight(x, z);
}

function terrainColor(x, z, h) {
  if (h < 2.5) return [0.87, 0.8, 0.6];      // sand
  if (h < 14) return [0.42, 0.62, 0.3];      // low grass
  if (h < 60) return [0.3, 0.52, 0.24];      // high grass / forest floor
  if (h < 120) return [0.45, 0.42, 0.36];    // rock
  if (h < 200) return [0.55, 0.52, 0.5];     // pale rock
  return [0.95, 0.95, 0.98];                 // snow
}

// Palette per time of day for the ocean and fog.
export function skyFor(tod) {
  return tod;
}

export class World {
  constructor(renderer, rng) {
    this.renderer = renderer;
    this.rng = rng;
    this.buildTerrain();
    this.buildOcean();
    this.buildSky();
    this.buildRunway();
    this.buildTown();
    this.buildVolcano();
    this.buildCarrier();
    this.buildClouds();
    this.buildLighthouse();
  }

  buildTerrain() {
    const g = new Geometry();
    const s = WORLD.size / 2;
    g.terrain(-s, -s, s, s, 120, terrainHeight, terrainColor);
    this.renderer.upload('terrain', g);
  }

  buildOcean() {
    const g = new Geometry();
    const s = WORLD.size;
    // A big flat sea at y = 0.2, coloured deep blue; the terrain rises out of it.
    g.quad([-s, 0.2, -s], [s, 0.2, -s], [s, 0.2, s], [-s, 0.2, s], [0.09, 0.35, 0.55]);
    this.renderer.upload('ocean', g);
  }

  buildSky() {
    // Sun disc: a bright quad that always faces the camera is fiddly; instead a
    // large flat-topped pyramid far away catches the light like a low sun.
    const g = new Geometry();
    g.cone(0, 0, 0, 60, 120, 12, [1.0, 0.9, 0.55]);
    this.renderer.upload('sun', g);
  }

  buildRunway() {
    const g = new Geometry();
    for (const rw of RUNWAYS) {
      if (rw.carrier) continue;
      // Runway heading shares the plane's scale: 0 = +X east, growing
      // toward +Z south, so the axis is (cos, sin) and the across axis is
      // its perpendicular (-sin, cos).
      const rad = (rw.heading * Math.PI) / 180;
      const dx = Math.cos(rad), dz = Math.sin(rad);
      const px = -Math.sin(rad), pz = Math.cos(rad);
      const L = rw.length / 2, W = rw.width / 2;
      const y = terrainHeight(rw.x, rw.z) + 0.4;
      const c = (ax, az) => [rw.x + dx * ax + px * az, y, rw.z + dz * ax + pz * az];
      // Asphalt strip.
      g.quad(c(-L, -W), c(L, -W), c(L, W), c(-L, W), [0.16, 0.16, 0.18]);
      // Centre line dashes.
      for (let t = -L + 20; t < L - 20; t += 40) {
        g.quad(c(t, -1.2), c(t + 18, -1.2), c(t + 18, 1.2), c(t, 1.2), [0.95, 0.95, 0.9]);
      }
      // Threshold bars at both ends.
      for (const end of [-1, 1]) {
        const t0 = end * (L - 12);
        for (let k = -2; k <= 2; k++) {
          g.quad(c(t0 - 6, k * 6 - 1.6), c(t0 + 6, k * 6 - 1.6), c(t0 + 6, k * 6 + 1.6), c(t0 - 6, k * 6 + 1.6), [0.95, 0.95, 0.9]);
        }
      }
      // Runway edge lights (small posts) — lit at night by their colour.
      for (let t = -L + 10; t <= L - 10; t += 60) {
        g.box(rw.x + dx * t + px * (W + 3), y + 1, rw.z + dz * t + pz * (W + 3), 1.2, 2, 1.2, [1.0, 0.8, 0.2]);
        g.box(rw.x + dx * t - px * (W + 3), y + 1, rw.z + dz * t - pz * (W + 3), 1.2, 2, 1.2, [1.0, 0.8, 0.2]);
      }
      // A windsock near the strip.
      g.cylinder(rw.x + px * (W + 14), y + 6, rw.z + pz * (W + 14), 0.5, 12, 6, [0.9, 0.9, 0.9]);
      g.cone(rw.x + px * (W + 14), y + 12, rw.z + pz * (W + 14), 1.4, 5, 6, [1.0, 0.45, 0.2]);
    }
    this.renderer.upload('runway', g);
  }

  buildTown() {
    const g = new Geometry();
    const rng = this.rng;
    // Tanoa village: small houses with red and ochre roofs around the strip.
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2;
      const r = 120 + rng() * 260;
      const x = 60 + Math.cos(a) * r;
      const z = 220 + Math.sin(a) * r * 0.7;
      if (terrainHeight(x, z) < 3) continue;
      const y = terrainHeight(x, z);
      const w = 8 + rng() * 8;
      const roof = [[0.85, 0.3, 0.2], [0.9, 0.55, 0.2], [0.7, 0.6, 0.45]][i % 3];
      g.box(x, y + 3, z, w, 6, w * 0.8, [0.92, 0.88, 0.78]);
      g.cone(x, y + 6, z, w * 0.75, 4.5, 4, roof);
    }
    // Boro town on the north island, with a red bridge over the inlet.
    for (let i = 0; i < 18; i++) {
      const x = 300 + (rng() - 0.5) * 320;
      const z = -1500 + (rng() - 0.5) * 220;
      const y = terrainHeight(x, z);
      if (y < 3) continue;
      const w = 8 + rng() * 8;
      g.box(x, y + 3, z, w, 6, w * 0.8, [0.88, 0.84, 0.74]);
      g.cone(x, y + 6, z, w * 0.75, 4.5, 4, [0.75, 0.25, 0.2]);
    }
    // The red bridge: an arc of deck segments over the Boro inlet.
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = 180 + t * 240;
      const z = -1420;
      const y = 26 + Math.sin(t * Math.PI) * 26;
      g.box(x, y, z, 26, 2.5, 10, [0.8, 0.2, 0.15]);
      if (i % 2 === 0) g.box(x, y + 6, z, 1.5, 12, 1.5, [0.8, 0.2, 0.15]);
    }
    // Pine forest on Wai and the green islands.
    for (let i = 0; i < 260; i++) {
      const isl = ISLANDS[1 + Math.floor(rng() * 5)];
      const a = rng() * Math.PI * 2;
      const r = rng() * isl.r * 0.85;
      const x = isl.x + Math.cos(a) * r;
      const z = isl.z + Math.sin(a) * r;
      const y = terrainHeight(x, z);
      if (y < 6 || y > 90) continue;
      g.cylinder(x, y + 3, z, 0.8, 6, 5, [0.35, 0.24, 0.14]);
      g.cone(x, y + 6, z, 4.5, 12, 6, [0.16, 0.38, 0.18]);
    }
    this.renderer.upload('town', g);
  }

  buildVolcano() {
    const g = new Geometry();
    // Merapi's cone, with a glowing crater cap and a thin smoke column.
    g.cone(1050, 0, -750, 300, 150, 12, [0.42, 0.4, 0.38]);
    g.cone(1050, 118, -750, 95, 32, 12, [0.95, 0.95, 0.98]);
    g.cylinder(1050, 165, -750, 26, 22, 10, [1.0, 0.55, 0.15]);
    // Karst pinnacles on the rock island.
    for (const [x, z, h] of [[-1150, -650, 90], [-1080, -560, 70], [-1230, -720, 78], [-1180, -760, 62]]) {
      g.cone(x, terrainHeight(x, z) - 4, z, 26, h, 7, [0.5, 0.47, 0.42]);
    }
    // Sero's high peaks.
    for (const [x, z, h] of [[1250, 950, 150], [1330, 880, 120], [1180, 1030, 110]]) {
      g.cone(x, 0, z, 130, h, 9, [0.55, 0.52, 0.5]);
      g.cone(x, h - 30, z, 55, 30, 9, [0.95, 0.95, 0.98]);
    }
    this.renderer.upload('volcano', g);
  }

  buildCarrier() {
    const g = new Geometry();
    // MV Kestrel Carrier: hull, flat deck, island tower, mast.
    const x = 700, z = 1450;
    g.box(x, 4, z, 300, 8, 40, [0.25, 0.27, 0.3]);
    g.box(x, 9, z, 300, 2, 44, [0.3, 0.31, 0.34]);
    g.box(x + 90, 16, z - 14, 34, 14, 10, [0.55, 0.56, 0.58]);
    g.cylinder(x + 90, 28, z - 14, 1.5, 10, 6, [0.7, 0.7, 0.72]);
    // Deck centre line.
    for (let t = -140; t < 140; t += 30) {
      g.box(x + t, 10.2, z, 14, 0.4, 2, [0.95, 0.8, 0.2]);
    }
    this.renderer.upload('carrier', g);
  }

  buildLighthouse() {
    const g = new Geometry();
    // Boro lighthouse: white tower, red top, on the north point.
    const x = 300, z = -1620;
    const y = terrainHeight(x, z);
    g.cylinder(x, y + 14, z, 7, 28, 10, [0.95, 0.94, 0.9]);
    g.cylinder(x, y + 30, z, 8.5, 5, 10, [0.85, 0.2, 0.15]);
    g.box(x, y + 34, z, 6, 4, 6, [1.0, 0.9, 0.5]);
    this.renderer.upload('lighthouse', g);
  }

  buildClouds() {
    const g = new Geometry();
    const rng = this.rng;
    // Puffy white clusters at ~300 m, spread over the whole map. Boxes, not
    // flat quads: a flat quad reads as a grey card from below, a cluster of
    // boxes reads as a cloud.
    for (let i = 0; i < 30; i++) {
      const x = (rng() - 0.5) * 4200;
      const z = (rng() - 0.5) * 4200;
      const y = 280 + rng() * 120;
      const s = 30 + rng() * 55;
      g.box(x, y, z, s, s * 0.32, s * 0.7, [1, 1, 1]);
      g.box(x + s * 0.35, y + s * 0.1, z - s * 0.1, s * 0.65, s * 0.28, s * 0.5, [0.98, 0.98, 1]);
      g.box(x - s * 0.3, y + s * 0.06, z + s * 0.12, s * 0.55, s * 0.24, s * 0.45, [0.96, 0.96, 0.99]);
    }
    this.renderer.upload('clouds', g);
  }
}

// Ring gates: built per sortie from its objectives; the mesh is rebuilt when
// the sortie changes. A ring is a torus standing upright, facing the plane's
// approach direction (we keep them axis-aligned in Z for simplicity of the
// collision check, and yaw them visually by rotating the model matrix).
export function ringMesh(renderer, name, radius = 26, tube = 1.6) {
  const g = new Geometry();
  g.torus(0, 0, 0, radius, tube, 28, [1.0, 0.55, 0.1]);
  renderer.upload(name, g);
}

export function ringMeshPassed(renderer, name, radius = 26, tube = 1.6) {
  const g = new Geometry();
  g.torus(0, 0, 0, radius, tube, 28, [0.35, 0.85, 0.45]);
  renderer.upload(name, g);
}
