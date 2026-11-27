// The Kestrel: a little red twin-turboprop bush plane, built from boxes and
// wedges in the same vertex-colour style as the world. Local space: nose
// toward +X, right wing toward +Z (green nav light), up +Y. Parts that move
// (one prop, one flap, one boost cone) are single centred meshes drawn once
// per side by main.js, so each spins about its own axis.

import { Geometry } from './webgl.js';

const RED = [0.82, 0.16, 0.12];
const RED_DARK = [0.6, 0.1, 0.08];
const WHITE = [0.93, 0.92, 0.88];
const GREY = [0.55, 0.56, 0.58];
const DARK = [0.15, 0.15, 0.17];
const GLASS = [0.35, 0.6, 0.75];
const YELLOW = [1.0, 0.75, 0.15];

export function buildAircraftMesh(renderer) {
  const g = new Geometry();
  // Fuselage: a long box, tapered nose wedge and tail wedge.
  g.box(0, 0, 0, 7.2, 1.7, 1.7, RED);
  g.wedge(4.4, -0.85, 0, 1.5, 1.7, 0.5, 2.6, RED);       // nose taper
  g.wedge(-4.4, -0.85, 0, 1.4, 1.7, 0.4, 2.6, RED_DARK); // tail taper
  // Cockpit glass.
  g.box(2.6, 0.55, 0, 2.2, 0.8, 1.5, GLASS);
  // Main wing: wide, thin, slightly swept — one box each side.
  g.box(0.4, -0.1, 0, 2.6, 0.22, 13.5, WHITE);
  g.box(0.4, -0.05, 0, 1.1, 0.1, 13.5, RED);             // red wing stripe
  // Wingtip nav lights: green starboard (+Z), red port (-Z).
  g.box(0.4, 0, 6.9, 0.5, 0.3, 0.4, [0.2, 1.0, 0.3]);
  g.box(0.4, 0, -6.9, 0.5, 0.3, 0.4, [1.0, 0.2, 0.2]);
  // Tail: horizontal stabiliser + vertical fin.
  g.box(-3.9, 0.1, 0, 1.6, 0.16, 5.2, WHITE);
  g.box(-4.2, 0.9, 0, 1.8, 1.8, 0.2, RED);
  // Twin engine nacelles under the wings.
  for (const s of [1, -1]) {
    g.box(1.2, -0.55, s * 3.4, 3.4, 1.0, 1.1, GREY);
    g.box(2.9, -0.55, s * 3.4, 0.5, 0.9, 1.0, DARK);     // intake
  }
  // Tail number plate.
  g.box(-4.3, 0.2, 0, 0.9, 0.7, 1.8, WHITE);
  renderer.upload('plane', g);

  // One propeller, centred at the origin in the YZ plane (blades along Y and Z).
  // main.js draws it twice, once per nacelle, spinning about the X axis.
  const p = new Geometry();
  p.box(0, 0, 0, 0.18, 3.4, 0.22, DARK);
  p.box(0, 0, 0, 0.18, 0.22, 3.4, DARK);
  renderer.upload('prop', p);

  // Landing gear: three legs with wheels (static mesh, drawn with the plane).
  const lg = new Geometry();
  for (const s of [1, -1]) {
    lg.box(1.6, -1.5, s * 1.1, 0.3, 1.4, 0.3, GREY);
    lg.cylinder(1.6, -2.2, s * 1.1, 0.45, 0.35, 8, DARK);
  }
  lg.box(-2.6, -1.5, 0, 0.3, 1.4, 0.3, GREY);
  lg.cylinder(-2.6, -2.2, 0, 0.4, 0.3, 8, DARK);
  renderer.upload('gear', lg);

  // One flap panel, centred at the origin. main.js draws it twice, hinged down.
  const f = new Geometry();
  f.box(0, 0, 0, 1.0, 0.1, 4.6, RED_DARK);
  renderer.upload('flap', f);

  // One boost cone, base at the origin pointing +Y. main.js rotates it to
  // point backward (-X) and draws it behind each nacelle.
  const b = new Geometry();
  b.cone(0, 0, 0, 0.55, 3.4, 8, YELLOW);
  renderer.upload('boost', b);
}
