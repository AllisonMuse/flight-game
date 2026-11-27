// Sim test: flies every sortie with the autopilot and proves it is
// completable, with no crash and no fuel-out, in a deterministic run.
// Node 22, stdlib only. Run: node sim-test.mjs
// Exits 0 when every sortie finishes, 1 otherwise.

import { Flight } from './game/src/flight.js';
import { Mission, sortieById } from './game/src/missions.js';
import { Autopilot } from './game/src/autopilot.js';
import { RUNWAYS } from './game/src/config.js';

const REFITS = { engine: 0, tank: 0, airframe: 0, nav: 0, stol: 0 };
const DT = 1 / 60;
const MAX_TIME = 900; // seconds of sim time per sortie

function flySortie(id) {
  const sortie = sortieById(id);
  const flight = new Flight();
  flight.setRefits(REFITS);
  const mission = new Mission(sortie, REFITS);
  const pose = mission.startPose();
  flight.reset(pose.x, pose.y, pose.z, pose.heading, 0);
  flight.setRefits(REFITS);
  flight.windX = sortie.wind[0];
  flight.windZ = sortie.wind[1];
  flight.gust = sortie.windGust;
  const ap = new Autopilot();
  ap.enabled = true;

  let t = 0;
  let lastObjective = 0;
  const log = [];
  while (t < MAX_TIME) {
    const cur = mission.current;
    if (!cur) break;
    if (cur.kind === 'land') {
      const rw = RUNWAYS.find((r) => r.id === cur.runway);
      if (ap.mode !== 'land' || ap.target !== rw) ap.landOn(rw);
    } else if (cur.kind === 'drop') {
      if (ap.mode !== 'drop') ap.dropTo(cur.x, cur.y, cur.z);
      ap.target = { x: cur.x, y: cur.y, z: cur.z };
    } else {
      if (ap.mode !== 'fly') ap.mode = 'fly';
      ap.target = { x: cur.x, y: cur.y, z: cur.z };
    }
    const controls = ap.controls(flight);
    flight.flaps = controls.flaps;
    flight.gearDown = controls.gear;
    flight.step(DT, controls);
    mission.update(DT, flight);
    if (mission.index !== lastObjective) {
      log.push(`  t=${t.toFixed(0)}s objective ${mission.index}/${mission.objectives.length} done (score ${mission.score})`);
      lastObjective = mission.index;
    }
    if (mission.finished || mission.failed) break;
    t += DT;
  }
  const ok = mission.finished;
  return {
    id,
    name: sortie.name,
    ok,
    time: mission.time,
    score: mission.score,
    stars: mission.stars,
    fuel: Math.round(flight.fuel),
    hull: Math.round(flight.hull),
    reason: mission.failReason || (ok ? '' : `timed out after ${MAX_TIME}s at objective ${mission.index}/${mission.objectives.length}`),
    log,
  };
}

let failures = 0;
for (let id = 1; id <= 7; id++) {
  const r = flySortie(id);
  const mark = r.ok ? 'PASS' : 'FAIL';
  if (!r.ok) failures++;
  console.log(`${mark} sortie ${r.id} ${r.name}: ${r.ok ? `${r.stars} stars, ${r.time.toFixed(0)}s, score ${r.score}, fuel ${r.fuel}%, hull ${r.hull}%` : r.reason}`);
  for (const line of r.log) console.log(line);
}
console.log(failures === 0 ? 'ALL 7 SORTIES COMPLETABLE' : `${failures} SORTIE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
