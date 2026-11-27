// Skyline Courier 3D — boot, state machine and game loop.
// States: title → hangar → briefing → flying → debrief → (hangar | endless).
// The 3D view renders in every state so the title and hangar sit over a live
// island scene; screenshots use ?shot= to jump straight to a scene.

import { Renderer, mat4Perspective, mat4LookAt, mat4FromPose, mat4Multiply, mat4Translate, mat4RotateY, mat4RotateX, mat4RotateZ, mat4Identity } from './webgl.js';
import { World, groundHeight, ringMesh, ringMeshPassed } from './world.js';
import { buildAircraftMesh } from './aircraft.js';
import { Flight } from './flight.js';
import { Mission, EndlessMission, sortieById, RING_RADIUS } from './missions.js';
import { Hud, fmtTime } from './hud.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Autopilot } from './autopilot.js';
import { makeRng, clamp, lerp, degToRad, radToDeg } from './random.js';
import { WORLD, TIME_OF_DAY, SORTIES, REGULARS, RUNWAYS, ISLANDS, FEATS, REFITS } from './config.js';
import { loadSave, storeSave, buyRefit, awardFeat, recordSortie, starsAvailable } from './upgrades.js';
import { parseShot, playShotPose, startShotPose } from './shots.js';

const $ = (id) => document.getElementById(id);

class Game {
  constructor() {
    this.canvas = $('gl');
    this.hudCanvas = $('hud');
    this.renderer = new Renderer(this.canvas);
    this.hud = new Hud(this.hudCanvas);
    this.input = new Input();
    this.audio = new AudioEngine();
    this.rng = makeRng(20261126);
    this.world = new World(this.renderer, this.rng);
    buildAircraftMesh(this.renderer);
    ringMesh(this.renderer, 'ring');
    ringMeshPassed(this.renderer, 'ringDone');
    this.save = loadSave();
    this.audio.setMuted(this.save.muted);
    this.flight = new Flight();
    this.flight.setRefits(this.save.refits);
    this.autopilot = new Autopilot();
    this.state = 'title';
    this.sortieId = 2; // day light behind the title and hangar screens
    this.mission = null;
    this.endless = false;
    this.cameraMode = 'chase';
    this.camPos = [0, 80, 0];
    this.camTarget = [0, 60, 0];
    this.time = 0;
    this.propAngle = 0;
    this.shot = parseShot();
    this.featToasts = [];
    this.lastRingIndex = -1;
    this.view = mat4Identity();
    this.proj = mat4Identity();
    this.paused = false;
    this.sortieStartFuel = 100;
    this.setupDom();
    if (this.shot) this.applyShot();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  setupDom() {
    this.screens = {
      title: $('screen-title'),
      hangar: $('screen-hangar'),
      briefing: $('screen-briefing'),
      debrief: $('screen-debrief'),
      pause: $('screen-pause'),
    };
    // Title screen buttons.
    $('btn-fly').addEventListener('click', () => this.toHangar());
    $('btn-endless').addEventListener('click', () => this.startEndless());
    $('btn-mute').addEventListener('click', () => this.toggleMute());
    $('btn-hangar-back').addEventListener('click', () => this.toTitle());
    $('btn-brief-go').addEventListener('click', () => this.startFlying());
    $('btn-brief-back').addEventListener('click', () => this.toHangar());
    $('btn-debrief-again').addEventListener('click', () => this.toBriefing(this.sortieId));
    $('btn-debrief-hangar').addEventListener('click', () => this.toHangar());
    $('btn-debrief-next').addEventListener('click', () => {
      const next = Math.min(7, this.sortieId + 1);
      this.toBriefing(next);
    });
    $('btn-pause-resume').addEventListener('click', () => this.togglePause());
    $('btn-pause-quit').addEventListener('click', () => this.toHangar());
    this.input.onAnyKey = () => {
      if (this.state === 'title') this.toHangar();
    };
  }

  showScreen(name) {
    for (const [k, el] of Object.entries(this.screens)) {
      el.style.display = k === name ? 'flex' : 'none';
    }
    $('hud-ui').style.display = this.state === 'flying' ? 'block' : 'none';
  }

  toTitle() {
    this.state = 'title';
    this.mission = null;
    this.autopilot.off();
    this.showScreen('title');
    this.renderTitleStats();
  }

  renderTitleStats() {
    const done = Object.keys(this.save.completed).length;
    $('title-stats').textContent =
      `${done}/7 sorties flown · ${this.save.stars} stars · ${Object.values(this.save.feats).filter(Boolean).length}/12 feats`;
  }

  toHangar() {
    this.state = 'hangar';
    this.showScreen('hangar');
    this.renderHangar();
  }

  renderHangar() {
    $('hangar-stars').textContent = `★ ${starsAvailable(this.save)} stars to spend`;
    const list = $('sortie-list');
    list.innerHTML = '';
    for (const s of SORTIES) {
      const stars = this.save.completed[s.id] || 0;
      const btn = document.createElement('button');
      btn.className = 'sortie-btn';
      btn.innerHTML = `<b>${s.id}. ${s.name}</b><span>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span><small>${s.brief.slice(0, 60)}…</small>`;
      btn.addEventListener('click', () => this.toBriefing(s.id));
      list.appendChild(btn);
    }
    const refits = $('refit-list');
    refits.innerHTML = '';
    for (const r of REFITS) {
      const lvl = this.save.refits[r.id];
      const div = document.createElement('div');
      div.className = 'refit';
      const next = lvl < 3 ? r.levels[lvl] : null;
      div.innerHTML = `<b>${r.name}</b><span>Lv ${lvl}/3</span><small>${r.desc}</small>` +
        (next !== null
          ? `<button data-refit="${r.id}">Upgrade — ${next}★</button>`
          : '<button disabled>MAX</button>');
      const b = div.querySelector('button[data-refit]');
      if (b) {
        b.addEventListener('click', () => {
          if (buyRefit(this.save, r.id)) {
            this.audio.click();
            this.flight.setRefits(this.save.refits);
            this.renderHangar();
          }
        });
      }
      refits.appendChild(div);
    }
    const feats = $('feat-list');
    feats.innerHTML = '';
    for (const f of FEATS) {
      const got = this.save.feats[f.id];
      const div = document.createElement('div');
      div.className = 'feat' + (got ? ' got' : '');
      div.innerHTML = `<b>${got ? '★' : '☆'} ${f.name}</b><small>${f.desc}</small>`;
      feats.appendChild(div);
    }
  }

  toBriefing(id) {
    this.sortieId = id;
    this.state = 'briefing';
    const s = sortieById(id);
    const reg = REGULARS[s.regular];
    $('brief-title').textContent = `SORTIE ${s.id} — ${s.name.toUpperCase()}`;
    $('brief-text').textContent = s.brief;
    $('brief-meta').textContent = `${reg.name} · ${reg.call} · ${s.tod.toUpperCase()} · ${s.objectives.length} objectives`;
    this.showScreen('briefing');
  }

  startFlying() {
    const s = sortieById(this.sortieId);
    this.endless = false;
    this.mission = new Mission(s, this.save.refits);
    this.startSortieFlight(s);
  }

  startEndless() {
    this.endless = true;
    this.sortieId = 0;
    this.mission = new EndlessMission(this.save.refits, makeRng(777 + Date.now() % 1000));
    this.state = 'flying';
    const pose = this.mission.startPose ? this.mission.startPose() : { x: -220, y: 60, z: 60, heading: 90, speed: 0 };
    this.flight.reset(pose.x, pose.y, pose.z, pose.heading, 0);
    this.flight.setRefits(this.save.refits);
    this.applyWind(sortieById(1));
    this.showScreen(null);
    this.mission.say('TOWER', 'Endless skies, Courier. Rings keep coming — how far can you fly?');
  }

  startSortieFlight(s) {
    this.state = 'flying';
    const pose = this.mission.startPose();
    this.flight.reset(pose.x, pose.y, pose.z, pose.heading, 0);
    this.flight.setRefits(this.save.refits);
    this.applyWind(s);
    this.sortieStartFuel = this.flight.fuel;
    this.lastRingIndex = -1;
    this.showScreen(null);
    const reg = REGULARS[s.regular];
    this.mission.say(reg.call, s.brief);
    this.audio.ensure();
  }

  applyWind(sortie) {
    const w = sortie.wind;
    this.flight.windX = w[0];
    this.flight.windZ = w[1];
    this.flight.gust = sortie.windGust;
  }

  toDebrief() {
    this.state = 'debrief';
    const m = this.mission;
    const ok = m.finished;
    $('debrief-title').textContent = ok ? (this.endless ? 'ENDLESS SKIES' : 'SORTIE COMPLETE') : 'SORTIE FAILED';
    $('debrief-stars').textContent = ok && !this.endless ? '★'.repeat(m.stars) + '☆'.repeat(3 - m.stars) : '';
    $('debrief-stats').textContent = ok
      ? `Score ${m.score} · Time ${fmtTime(m.time)} · Rings ${m.ringsHit}${this.endless ? '' : ` · Fuel ${Math.round(this.flight.fuel)}%`}`
      : (m.failReason || 'The Kestrel did not make it.');
    $('btn-debrief-next').style.display = ok && !this.endless && this.sortieId < 7 ? 'inline-block' : 'none';
    this.showScreen('debrief');
    if (ok && !this.endless) {
      recordSortie(this.save, this.sortieId, m.stars, m.score);
      this.checkFeats(m);
    }
    if (ok && this.endless) {
      if (m.ringsHit > this.save.endlessBest) {
        this.save.endlessBest = m.ringsHit;
        storeSave(this.save);
      }
      if (m.ringsHit >= 20) this.grantFeat('endless');
    }
  }

  checkFeats(m) {
    if (m.ringsCentre >= 3) this.grantFeat('needle');
    if (m.stars >= 3) this.grantFeat('ace');
    if (this.sortieId === 1) this.grantFeat('first');
    if (this.sortieId === 4) this.grantFeat('storm');
    if (this.sortieId === 6) this.grantFeat('night');
    if (this.sortieId === 7) this.grantFeat('long');
    if (m.objectives.some((o) => o.kind === 'land' && o.runway === 'CVN' && o.done)) this.grantFeat('carrier');
    if (this.flight.fuel >= 40) this.grantFeat('thrifty');
    if (this.save.refits && Object.values(this.save.refits).every((v) => v >= 3)) this.grantFeat('full');
  }

  grantFeat(id) {
    if (awardFeat(this.save, id)) {
      const f = FEATS.find((x) => x.id === id);
      if (f) this.toast(`FEAT — ${f.name}: ${f.desc}`);
    }
  }

  toast(text) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  togglePause() {
    if (this.state !== 'flying') return;
    this.paused = !this.paused;
    this.showScreen(this.paused ? 'pause' : null);
    if (!this.paused) this.showScreen(null);
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    storeSave(this.save);
    this.audio.setMuted(this.save.muted);
    $('btn-mute').textContent = this.save.muted ? 'SOUND OFF' : 'SOUND ON';
  }

  applyShot() {
    const { shot, seed } = this.shot;
    this.rng = makeRng(seed * 7919 + 13);
    if (shot === 'start') {
      this.state = 'title';
      const p = startShotPose();
      this.flight.reset(p.x, p.y, p.z, p.heading, p.speed);
      this.flight.setRefits(this.save.refits);
      this.showScreen('title');
    } else if (shot === 'play') {
      const s = sortieById(2);
      this.sortieId = 2;
      this.endless = false;
      this.mission = new Mission(s, this.save.refits);
      this.state = 'flying';
      const p = playShotPose();
      this.flight.reset(p.x, p.y, p.z, p.heading, p.speed);
      this.flight.throttle = p.throttle;
      this.flight.gearDown = false; // clean flight shot, gear tucked away
      this.flight.setRefits(this.save.refits);
      this.applyWind(s);
      this.autopilot.enabled = true;
      this.autopilot.mode = 'fly';
      const first = this.mission.current;
      this.autopilot.target = { x: first.x, y: first.y, z: first.z };
      this.showScreen(null);
    } else if (shot === 'hangar') {
      this.state = 'hangar';
      this.showScreen('hangar');
      this.renderHangar();
    } else if (shot === 'end') {
      const s = sortieById(2);
      this.sortieId = 2;
      this.mission = new Mission(s, this.save.refits);
      this.mission.finished = true;
      this.mission.stars = 3;
      this.mission.score = 2450;
      this.mission.time = 168;
      this.mission.ringsHit = 5;
      this.mission.ringsCentre = 3;
      this.flight.reset(-40, groundHeight(-40, 60) + 0.5, 60, 0, 0);
      this.state = 'debrief';
      $('debrief-title').textContent = 'SORTIE COMPLETE';
      $('debrief-stars').textContent = '★★★';
      $('debrief-stats').textContent = 'Score 2450 · Time 02:48 · Rings 5 · Fuel 62%';
      $('btn-debrief-next').style.display = 'inline-block';
      this.showScreen('debrief');
    }
  }

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    this.frameDt = dt;
    this.time += dt;
    this.update(dt);
    this.render();
    this.input.endFrame();
  }

  update(dt) {
    // Menu keys work even when paused (dt is 0 while paused): without this
    // the P key that pauses the game can never unpause it, because update
    // returns before reading the key.
    if (this.input.hit('p', 'P')) this.togglePause();
    if (this.input.hit('m', 'M')) this.toggleMute();
    if (dt <= 0) return;
    const f = this.flight;
    if (this.input.hit('c', 'C')) {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    }
    if (this.state !== 'flying') {
      // Idle drift on the title screen: the plane sits on the strip, camera orbits.
      this.propAngle += dt * 2;
      return;
    }
    // Toggles (edge-triggered).
    if (this.input.hit('f', 'F')) f.flaps = !f.flaps;
    if (this.input.hit('g', 'G')) f.gearDown = !f.gearDown;

    let controls;
    if (this.autopilot.enabled) {
      controls = this.autopilot.controls(f);
      // Autopilot steers; keep its flaps/gear choices.
      f.flaps = controls.flaps;
      f.gearDown = controls.gear;
    } else {
      controls = this.input.flightControls();
      controls.flaps = f.flaps;
      controls.gear = f.gearDown;
    }
    f.step(dt, controls);

    // Autopilot retargeting.
    if (this.autopilot.enabled && this.mission) {
      const cur = this.mission.current;
      if (cur) {
        if (cur.kind === 'land') {
          const rw = RUNWAYS.find((r) => r.id === cur.runway);
          if (this.autopilot.mode !== 'land' || this.autopilot.target !== rw) {
            this.autopilot.landOn(rw);
          }
        } else if (cur.kind === 'drop') {
          if (this.autopilot.mode !== 'drop') this.autopilot.dropTo(cur.x, cur.y, cur.z);
          this.autopilot.target = { x: cur.x, y: cur.y, z: cur.z };
        } else if (cur.kind === 'ring') {
          if (this.autopilot.mode !== 'fly') this.autopilot.mode = 'fly';
          this.autopilot.target = { x: cur.x, y: cur.y, z: cur.z };
        }
      }
    }

    // Mission progress.
    const prevIndex = this.mission ? this.mission.index : -1;
    if (this.mission) this.mission.update(dt, f);
    if (this.mission && this.mission.index !== prevIndex && this.mission.current) {
      this.audio.ring(this.mission.ringsCentre > 0);
      if (this.mission.current.kind === 'ring') {
        // keep flying
      }
    }
    // Speed feat.
    if (f.speedKt > 220) this.grantFeat('speedy');
    // Gentle landing feat.
    if (f.landed && Math.abs(f.vsi) < 0.76) this.grantFeat('gentle');
    // Audio follows the flight.
    this.audio.setFlight(f.throttle, f.speedKt, f.boost);
    if (f.stalled && Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) {
      this.audio.warn();
    }
    // End of sortie.
    if (this.mission && (this.mission.finished || this.mission.failed)) {
      this.autopilot.off();
      if (f.landed) this.audio.thud();
      this.toDebrief();
    }
    this.propAngle += dt * (4 + f.throttle * 26);
  }

  render() {
    const { w, h } = this.renderer.resize();
    const s = this.sortieId ? sortieById(this.sortieId) : sortieById(1);
    const tod = TIME_OF_DAY[s.tod] || TIME_OF_DAY.day;
    const f = this.flight;
    // Camera.
    const fx = Math.cos(f.heading);
    const fz = Math.sin(f.heading);
    const px = -Math.sin(f.heading);
    const pz = Math.cos(f.heading);
    let eye;
    let target;
    if (this.state === 'title' || this.state === 'hangar' || this.state === 'briefing') {
      // Slow orbit around the parked Kestrel, high enough that the island
      // and the sky share the frame instead of the dirt filling it.
      const a = this.time * 0.08;
      eye = [f.x + Math.cos(a) * 32, f.y + 13, f.z + Math.sin(a) * 32];
      target = [f.x, f.y + 2, f.z];
    } else if (this.cameraMode === 'cockpit') {
      eye = [f.x + fx * 2.4, f.y + 0.9, f.z + fz * 2.4];
      target = [f.x + fx * 40, f.y + Math.sin(f.pitch) * 40, f.z + fz * 40];
    } else {
      const back = 17 + f.speedKt * 0.02;
      const up = 5.5 + f.speedKt * 0.008;
      const want = [f.x - fx * back, f.y + up, f.z - fz * back];
      // Frame-rate independent follow: at 3 fps in a software renderer a
      // per-frame lerp never catches the plane. Screenshot scenes snap the
      // camera straight to the chase position.
      const k = this.shot ? 1 : 1 - Math.exp(-(this.frameDt || 0.016) * 5);
      this.camPos[0] = lerp(this.camPos[0], want[0], k);
      this.camPos[1] = lerp(this.camPos[1], want[1], k);
      this.camPos[2] = lerp(this.camPos[2], want[2], k);
      eye = this.camPos;
      target = [f.x + fx * 24, f.y + Math.sin(f.pitch) * 14, f.z + fz * 24];
    }
    // Camera up vector banks with the plane in chase mode:
    // up = Ry(-heading) * Rx(roll) * (0,1,0).
    const up = this.cameraMode === 'chase' && this.state === 'flying'
      ? [-Math.sin(f.heading) * Math.sin(f.roll), Math.cos(f.roll), Math.cos(f.heading) * Math.sin(f.roll)]
      : [0, 1, 0];
    this.view = mat4LookAt(eye, target, up);
    this.proj = mat4Perspective(degToRad(62), w / h, 0.5, 6000);
    this.renderer.begin(tod.sky, tod.fog, WORLD.fogNear, WORLD.fogFar, tod.sunDir, tod.ambient);
    this.renderer.setCamera(this.proj, this.view);
    const ident = mat4Identity();
    this.renderer.draw('terrain', ident);
    this.renderer.draw('ocean', ident);
    this.renderer.draw('runway', ident);
    this.renderer.draw('town', ident);
    this.renderer.draw('volcano', ident);
    this.renderer.draw('carrier', ident);
    this.renderer.draw('lighthouse', ident);
    this.renderer.draw('clouds', ident);
    // Rings: the next one pulses, finished ones turn green. Each ring is
    // yawed to face the direction the plane approaches from (the previous
    // objective, or the home strip for the first ring), so it reads as a gate
    // to fly through rather than an edge-on hoop.
    if (this.mission && this.state === 'flying') {
      const objs = this.mission.objectives;
      const start = this.mission.startPose ? this.mission.startPose() : { x: this.flight.x, y: this.flight.y, z: this.flight.z };
      objs.forEach((obj, i) => {
        if (obj.kind !== 'ring') return;
        const done = obj.done;
        const next = i === this.mission.index;
        const prev = i > 0 ? objs[i - 1] : start;
        const dx = obj.x - prev.x;
        const dz = obj.z - prev.z;
        const yaw = Math.atan2(dx, dz);
        const m = mat4FromPose(obj.x, obj.y, obj.z, yaw, 0, 0);
        const pulse = next ? 1 + Math.sin(this.time * 4) * 0.06 : 1;
        const scaled = mat4Multiply(m, mat4Identity());
        scaled[0] *= pulse; scaled[5] *= pulse; scaled[10] *= pulse;
        this.renderer.draw(done ? 'ringDone' : 'ring', scaled);
      });
    }
    // The Kestrel. Local space: nose +X, right wing +Z, up +Y.
    // Model = T(pos) * Ry(-heading) * Rz(pitch) * Rx(roll):
    // yaw about Y, then nose-up pitch about the span axis Z, then bank about
    // the forward axis X.
    const yawModel = mat4Multiply(
      mat4Translate(f.x, f.y, f.z),
      mat4Multiply(mat4RotateY(-f.heading), mat4Multiply(mat4RotateZ(f.pitch), mat4RotateX(f.roll))),
    );
    this.renderer.draw('plane', yawModel);
    // Spinning props, one per nacelle, each about its own X axis.
    for (const s of [1, -1]) {
      const propModel = mat4Multiply(yawModel, mat4Multiply(mat4Translate(3.0, -0.55, s * 3.4), mat4RotateX(this.propAngle)));
      this.renderer.draw('prop', propModel);
    }
    if (f.gearDown && !f.landed) this.renderer.draw('gear', yawModel);
    if (f.flaps) {
      for (const s of [1, -1]) {
        const flapModel = mat4Multiply(yawModel, mat4Multiply(mat4Translate(-0.9, -0.18, s * 3.6), mat4RotateZ(-0.5)));
        this.renderer.draw('flap', flapModel);
      }
    }
    if (f.boost) {
      for (const s of [1, -1]) {
        const boostModel = mat4Multiply(yawModel, mat4Multiply(mat4Translate(-1.2, -0.55, s * 3.4), mat4RotateZ(Math.PI / 2)));
        this.renderer.draw('boost', boostModel);
      }
    }
    // HUD (only while flying).
    if (this.state === 'flying' && this.mission) {
      const cur = this.mission.current;
      const nextRing = cur && (cur.kind === 'ring' || cur.kind === 'drop') ? cur : null;
      this.hud.resize(w, h);
      this.hud.draw({
        flight: f,
        mission: this.mission,
        view: this.view,
        proj: this.proj,
        w,
        h,
        time: this.time,
        nextRing,
        runways: RUNWAYS,
        islands: ISLANDS,
        cameraMode: this.cameraMode,
        boost: f.boost,
      });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    new Game();
  } catch (e) {
    const el = document.getElementById('status');
    if (el) el.textContent = 'Could not start the game: ' + e.message;
    console.error(e);
  }
});
