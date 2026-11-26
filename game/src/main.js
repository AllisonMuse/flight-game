// Skyline Courier — game loop, screens, menus, shot staging.
// Title -> Hangar -> Briefing -> Flying -> Debrief / Crashed; Endless mode included.
import { SORTIES, REFITS, FEATS, CHARACTERS, WORLD } from './config.js';
import { Input } from './input.js';
import { stepAircraft, newAircraft } from './aircraft.js';
import { startSortie, startEndless, stepMission, currentRing, computeStars, checkFeats, newProfile, totalStars, applySortieResult, clientOf } from './missions.js';
import { terrainHeight, makeCamera } from './terrain.js';
import { paletteFor, windAt, rainStreaks } from './world.js';
import * as render from './render.js';
import * as audio from './audio.js';
import { clamp, lerp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

const input = new Input(canvas);
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot') || null;
const SEED = Number(params.get('seed') || 1);

let profile = loadProfile();
function loadProfile() {
  try {
    const raw = window.localStorage.getItem('skyline-courier-profile');
    if (raw) return JSON.parse(raw);
  } catch (e) { /* offline play still works */ }
  return newProfile();
}
function saveProfile() {
  try { window.localStorage.setItem('skyline-courier-profile', JSON.stringify(profile)); } catch (e) { /* ignore */ }
}

let screen = 'title'; // title | hangar | briefing | flying | paused | debrief | crashed
let mission = null;
let selectedSortie = 1;
let debriefData = null;
let crashReason = '';
let time = 0;
let lastTs = 0;
let frozen = false; // shot mode: render one frozen frame
let buttons = [];
let menuTime = 0;

function setStatus(text) { if (statusEl) statusEl.textContent = text; }

function startFlying(sortieId) {
  mission = startSortie(sortieId, refitEffects());
  screen = 'flying';
  audio.ensureAudio();
  setStatus(`Sortie ${sortieId}: ${SORTIES[sortieId - 1].name}. Throttle up with Shift, steer with the arrow keys.`);
}

function startEndlessRun() {
  mission = startEndless(refitEffects());
  screen = 'flying';
  audio.ensureAudio();
  setStatus('Endless Skies. Fly the rings, keep the fuel, see how far you get.');
}

function refitEffects() {
  const eff = {};
  for (const r of profile.refits) Object.assign(eff, r.effect);
  return eff;
}

function finishMission(kind) {
  const stars = computeStars(mission);
  const feats = checkFeats(mission, profile);
  if (mission.kind === 'sortie') {
    applySortieResult(profile, mission.sortie.id, stars, feats);
    if (totalStars(profile) >= 15 && !profile.feats.includes('veteran')) profile.feats.push('veteran');
    if (Object.keys(profile.stars).length >= 7) profile.feats.push('ace');
  } else {
    for (const f of feats) if (!profile.feats.includes(f)) profile.feats.push(f);
  }
  profile.bestScore = Math.max(profile.bestScore, mission.score);
  saveProfile();
  debriefData = { kind, stars, feats, score: mission.score, ringsHit: mission.ringsHit, ringsTotal: mission.ringsTotal, time: mission.time, fuelLeft: Math.round((mission.aircraft.fuel / mission.aircraft.fuelCapacity) * 100) };
  screen = 'debrief';
  audio.successSound();
}

// ---------- Shot staging (deterministic screenshots) ----------
function stageShot() {
  frozen = true;
  time = 12.4;
  if (SHOT === 'start') {
    screen = 'title';
  } else if (SHOT === 'play') {
    mission = startSortie(1, {});
    // Mid-flight: airborne, heading for ring 3, throttle up.
    const a = mission.aircraft;
    a.grounded = false; mission.airborne = true;
    a.x = 1150; a.y = 330; a.z = 1900;
    a.heading = Math.atan2(900 - 1150, 2400 - 1900);
    a.pitch = 0.05; a.roll = -0.18; a.speed = 118; a.throttle = 0.8;
    mission.ringIndex = 2; mission.ringsHit = 2; mission.score = 420; mission.time = 64;
    screen = 'flying';
  } else if (SHOT === 'landing') {
    mission = startSortie(1, {});
    const a = mission.aircraft;
    a.grounded = false; mission.airborne = true;
    // Slightly right of the centreline so the runway shows ahead, left of the aircraft.
    a.x = -780; a.y = terrainHeight(-780, 4150) + 80; a.z = 4150;
    a.heading = -0.12; // easing left toward the strip at z 4600
    a.pitch = -0.06; a.roll = 0.08; a.speed = 88; a.throttle = 0.35;
    a.gearDown = true; a.flaps = true;
    mission.ringIndex = 5; mission.ringsHit = 5; mission.score = 1180; mission.time = 138;
    screen = 'flying';
  } else if (SHOT === 'end') {
    mission = startSortie(1, {});
    mission.ringsHit = 5; mission.ringsTotal = 5; mission.landed = true; mission.finished = true;
    mission.score = 1640; mission.time = 142;
    mission.aircraft.fuel = 62;
    debriefData = { kind: 'landed', stars: 3, feats: ['needle', 'feather'], score: 1640, ringsHit: 5, ringsTotal: 5, time: 142, fuelLeft: 62 };
    screen = 'debrief';
  }
}

// ---------- Buttons ----------
function button(x, y, w, h, label, action, opts = {}) {
  buttons.push({ x, y, w, h, label, action, ...opts });
  const hot = input.isTouching(x, y, w, h);
  ctx.fillStyle = hot ? (opts.color || '#ff9f1c') : (opts.color || '#2b6cb0');
  ctx.globalAlpha = opts.dim ? 0.55 : 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${opts.fontSize || 17}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  ctx.textAlign = 'left';
}

// ---------- Screens ----------
function drawTitle() {
  const w = canvas.width, h = canvas.height;
  drawBackdrop(0.15);
  ctx.fillStyle = 'rgba(5, 12, 24, 0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('SKYLINE COURIER', w / 2, 118);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Island Airlift — seven sorties, one little plane, the whole chain', w / 2, 156);
  // Campaign map: 7 sortie nodes.
  ctx.font = 'bold 15px system-ui, sans-serif';
  const mapY = 250;
  for (let i = 0; i < 7; i++) {
    const x = w / 2 - 360 + i * 120;
    const done = (profile.stars[i + 1] || 0) > 0;
    const locked = i > 0 && !(profile.stars[i] > 0);
    ctx.fillStyle = done ? '#1dd1a1' : locked ? '#5a6b7d' : '#ff9f1c';
    ctx.beginPath(); ctx.arc(x, mapY, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b1526';
    ctx.fillText(String(i + 1), x, mapY + 5);
    ctx.fillStyle = '#e8f2fb';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(SORTIES[i].name, x, mapY + 52);
    ctx.fillStyle = '#ffd76a';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('★'.repeat(profile.stars[i + 1] || 0) || '—', x, mapY + 72);
    ctx.font = 'bold 15px system-ui, sans-serif';
    if (i < 6) {
      ctx.strokeStyle = 'rgba(232,242,251,0.5)';
      ctx.beginPath(); ctx.moveTo(x + 32, mapY); ctx.lineTo(x + 88, mapY); ctx.stroke();
    }
  }
  ctx.textAlign = 'left';
  button(w / 2 - 260, 380, 240, 52, '▶  FLY NEXT SORTIE', () => startFlying(nextSortieId()));
  button(w / 2 + 20, 380, 240, 52, 'HANGAR — REFITS', () => { screen = 'hangar'; });
  button(w / 2 - 260, 448, 240, 52, 'ENDLESS SKIES', () => startEndlessRun());
  button(w / 2 + 20, 448, 240, 52, 'HOW TO FLY', () => { screen = 'howto'; });
  ctx.fillStyle = '#b8c9db';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Stars ${totalStars(profile)}  •  Parts ${profile.parts}  •  Feats ${profile.feats.length}/${FEATS.length}  •  Best score ${profile.bestScore}`, w / 2, 530);
  ctx.fillText('Arrow keys steer • Shift / Ctrl throttle • F flaps • G gear • P pause • M mute', w / 2, 556);
  ctx.textAlign = 'left';
}

function nextSortieId() {
  for (let i = 1; i <= 7; i++) if (!(profile.stars[i] > 0)) return i;
  return 7;
}

function drawHangar() {
  const w = canvas.width, h = canvas.height;
  drawBackdrop(0.3);
  ctx.fillStyle = 'rgba(5, 12, 24, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HANGAR — REFITS', 60, 80);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Parts: ${profile.parts}  (one part per star earned — spend them on the Kestrel)`, 60, 112);
  let y = 150;
  for (const r of REFITS) {
    const owned = profile.refits.some((x) => x.id === r.id);
    const afford = profile.parts >= r.cost;
    ctx.fillStyle = 'rgba(20, 36, 58, 0.85)';
    ctx.beginPath(); ctx.roundRect(60, y, w - 120, 64, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(r.name, 80, y + 28);
    ctx.fillStyle = '#b8c9db';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(r.desc, 80, y + 50);
    button(w - 260, y + 12, 180, 40, owned ? 'INSTALLED ✓' : `BUY — ${r.cost} parts`, () => {
      if (owned) return;
      if (profile.parts < r.cost) return;
      profile.parts -= r.cost;
      profile.refits.push(r);
      saveProfile();
      audio.clickSound();
    }, { dim: owned || !afford, color: owned ? '#1dd1a1' : '#2b6cb0' });
    y += 80;
  }
  button(60, y + 10, 220, 48, '← BACK', () => { screen = 'title'; });
}

function drawHowTo() {
  const w = canvas.width, h = canvas.height;
  drawBackdrop(0.3);
  ctx.fillStyle = 'rgba(5, 12, 24, 0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HOW TO FLY', 60, 80);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Throttle up with Shift (down with Ctrl), then pull up on ↑ to rotate and take off.',
    'Steer with ← → to bank; the plane turns where it banks. Watch your speed — below 52 knots you stall.',
    'Fly through the orange rings, then land on the runway: gear down (G), flaps (F), slow and gentle.',
    'Fuel burns with throttle and damage comes from hard landings and rough terrain.',
    'Stars: land safely, hit every ring, and beat the par time with fuel to spare.',
    'Spend stars on hangar refits. Fly Endless Skies for as many rings as you can.',
    'Your regulars — Auntie Mara, Old Tano, Dr. Lila and Postmaster Ibo — are counting on you.',
  ];
  let y = 130;
  for (const line of lines) { ctx.fillText('•  ' + line, 60, y); y += 34; }
  button(60, y + 20, 220, 48, '← BACK', () => { screen = 'title'; });
}

function drawBriefing() {
  const w = canvas.width, h = canvas.height;
  const s = SORTIES[selectedSortie - 1];
  const c = clientOf(s);
  drawBackdrop(0.3);
  ctx.fillStyle = 'rgba(5, 12, 24, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`SORTIE ${s.id} — ${s.name.toUpperCase()}`, 60, 80);
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(96, 150, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b1526';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(c.initials, 96, 156);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`${c.name} — ${c.role}`, 146, 146);
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'italic 17px system-ui, sans-serif';
  ctx.fillText(`“${c.line}”`, 146, 176);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(`Mission: ${s.brief}`, 60, 230);
  ctx.fillText(`Rings: ${s.rings.length}   •   Land at: ${s.landing.name}   •   Par time: ${Math.floor(s.parTime / 60)}:${String(s.parTime % 60).padStart(2, '0')}`, 60, 262);
  ctx.fillText(`Weather: ${s.weather}   •   Wind: ${s.wind} kt   •   Time: ${s.timeOfDay}`, 60, 292);
  button(60, 340, 260, 54, '▶  TAKE OFF', () => startFlying(s.id));
  button(340, 340, 200, 54, '← BACK', () => { screen = 'title'; });
}

function drawDebrief() {
  const w = canvas.width, h = canvas.height;
  drawBackdrop(0.35);
  ctx.fillStyle = 'rgba(5, 12, 24, 0.78)';
  ctx.fillRect(0, 0, w, h);
  const d = debriefData;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(d.kind === 'landed' ? 'SORTIE COMPLETE' : d.kind === 'crashed' ? 'CRASHED' : 'SORTIE OVER', w / 2, 110);
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillStyle = d.stars === 3 ? '#ffd76a' : '#e8f2fb';
  ctx.fillText('★'.repeat(d.stars) + '☆'.repeat(3 - d.stars), w / 2, 180);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(`Score ${d.score}   •   Rings ${d.ringsHit}/${d.ringsTotal}   •   Time ${Math.floor(d.time / 60)}:${String(Math.floor(d.time % 60)).padStart(2, '0')}   •   Fuel left ${d.fuelLeft}%`, w / 2, 224);
  if (d.feats.length) {
    ctx.fillStyle = '#1dd1a1';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`Feats earned: ${d.feats.map((f) => FEATS.find((x) => x.id === f)?.name || f).join('  •  ')}`, w / 2, 262);
  }
  ctx.fillStyle = '#b8c9db';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Next time: fly the rings dead-centre, keep fuel in the tank, and land gently for the third star.', w / 2, 300);
  ctx.textAlign = 'left';
  button(w / 2 - 260, 350, 240, 52, '↻  FLY AGAIN', () => startFlying(mission.sortie ? mission.sortie.id : 1));
  button(w / 2 + 20, 350, 240, 52, 'HANGAR', () => { screen = 'hangar'; });
  button(w / 2 - 110, 420, 220, 48, '← TITLE', () => { screen = 'title'; });
}

function drawCrashed() {
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = 'rgba(20, 4, 4, 0.82)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b6b';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('DOWN IN THE DIRT', w / 2, 200);
  ctx.fillStyle = '#e8f2fb';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(crashReason || 'The Kestrel is a write-off. The regulars are already asking when you fly again.', w / 2, 244);
  ctx.fillText(`Score ${mission.score}   •   Rings ${mission.ringsHit}/${mission.ringsTotal}`, w / 2, 278);
  ctx.textAlign = 'left';
  button(w / 2 - 110, 330, 220, 52, '↻  TRY AGAIN', () => startFlying(mission.sortie ? mission.sortie.id : 1));
  button(w / 2 - 110, 398, 220, 48, '← TITLE', () => { screen = 'title'; });
}

// ---------- Backdrop (menu camera over the islands) ----------
function drawBackdrop(dim) {
  const w = canvas.width, h = canvas.height;
  const palette = paletteFor('day');
  render.drawSky(ctx, w, h, palette, menuTime);
  const camX = Math.sin(menuTime * 0.02) * 1500;
  const camZ = 4600 + Math.cos(menuTime * 0.02) * 1500;
  const camera = makeCamera(camX, 420, camZ, Math.atan2(-camX, -camZ), -0.08, 0, w, h);
  render.drawSea(ctx, w, h, camera, palette);
  render.drawTerrain(ctx, camera, camX, camZ, palette);
  ctx.fillStyle = `rgba(5, 12, 24, ${dim})`;
  ctx.fillRect(0, 0, w, h);
}

// ---------- Flying ----------
function drawFlying(dt) {
  const w = canvas.width, h = canvas.height;
  const a = mission.aircraft;
  const s = mission.sortie;
  const palette = paletteFor(s ? s.timeOfDay : 'day');
  // Chase camera.
  const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
  const camX = a.x - fx * 30, camZ = a.z - fz * 30;
  const camY = a.y + 8 - Math.sin(a.pitch) * 6;
  const camera = makeCamera(camX, camY, camZ, a.heading, a.pitch * 0.4 - 0.05, a.roll * 0.35, w, h);
  render.drawSky(ctx, w, h, palette, time);
  render.drawClouds(ctx, camera, palette, time, a.heading);
  render.drawSea(ctx, w, h, camera, palette);
  render.drawTerrain(ctx, camera, camX, camZ, palette);
  if (s) render.drawRunway(ctx, camera, s.landing, palette);
  const ring = currentRing(mission);
  if (ring) render.drawRing(ctx, camera, ring, time, true);
  // Next ring after the current one, faint.
  if (mission.kind === 'sortie' && mission.ringIndex + 1 < s.rings.length) {
    render.drawRing(ctx, camera, s.rings[mission.ringIndex + 1], time, false);
  }
  render.drawShadow(ctx, camera, a.x, a.y, a.z);
  render.drawAircraft(ctx, w, h, a.roll, time, a.throttle, palette.night);
  render.drawCenterMarker(ctx, w, h, ring, camera, a);
  render.drawHUD(ctx, w, h, mission, profile);
  // Storm rain.
  if (s && s.weather === 'storm') {
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.4)';
    ctx.lineWidth = 1;
    for (const [x, y] of rainStreaks(90, time, w, h)) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 18); ctx.stroke();
    }
  }
}

// ---------- Main loop ----------
function frame(ts) {
  const dt = frozen ? 0 : Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  time += dt;
  menuTime += dt;
  buttons = [];
  const click = input.takeClick();
  if (input.pressed('m')) audio.toggleMute();

  if (screen === 'flying') {
    if (input.pressed('p')) screen = 'paused';
    const ctrl = input.flight();
    if (input.pressed('f')) ctrl.flaps = !mission.aircraft.flaps;
    if (input.pressed('g')) ctrl.gear = !mission.aircraft.gearDown;
    // Wind drift.
    const wind = mission.sortie ? windAt(mission.sortie.weather, mission.sortie.wind, time) : { x: 0, z: 0 };
    stepAircraft(mission.aircraft, ctrl, dt);
    if (!mission.aircraft.grounded) {
      mission.aircraft.x += wind.x * dt;
      mission.aircraft.z += wind.z * dt;
    }
    audio.setEngine(mission.aircraft.throttle, mission.aircraft.speed);
    const events = stepMission(mission, dt);
    for (const ev of events) {
      if (ev.type === 'ring') audio.ringChime();
      if (ev.type === 'landed') finishMission('landed');
      if (ev.type === 'fieldlanding') finishMission('field');
      if (ev.type === 'crashed') {
        audio.crashSound();
        crashReason = 'You hit the ground too hard. The Kestrel is a write-off.';
        screen = 'crashed';
      }
      if (ev.type === 'outoffuel') {
        crashReason = 'Out of fuel — the Kestrel glided down wherever she could.';
        screen = 'crashed';
      }
    }
    if (mission.aircraft.fuel < 20 && mission.aircraft.fuel > 0 && Math.floor(time) % 5 === 0 && dt > 0) audio.warnSound();
    drawFlying(dt);
    setStatus(`Flying: ${mission.kind === 'endless' ? 'Endless Skies' : mission.sortie.name}. Speed ${Math.round(mission.aircraft.speed)} knots, altitude ${Math.round(mission.aircraft.y * 3.28)} feet, fuel ${Math.round(mission.aircraft.fuel)} percent.`);
  } else if (screen === 'paused') {
    drawFlying(0);
    ctx.fillStyle = 'rgba(5, 12, 24, 0.6)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 20);
    ctx.textAlign = 'left';
    button(canvas.width / 2 - 110, canvas.height / 2 + 10, 220, 50, 'RESUME', () => { screen = 'flying'; });
    if (input.pressed('p')) screen = 'flying';
  } else if (screen === 'title') {
    drawTitle();
  } else if (screen === 'hangar') {
    drawHangar();
  } else if (screen === 'howto') {
    drawHowTo();
  } else if (screen === 'briefing') {
    drawBriefing();
  } else if (screen === 'debrief') {
    drawDebrief();
  } else if (screen === 'crashed') {
    drawCrashed();
  }

  // Click handling for the current screen's buttons.
  if (click) {
    audio.ensureAudio();
    for (const b of buttons) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        audio.clickSound();
        b.action();
        break;
      }
    }
  }
  // Title screen: clicking a sortie node opens its briefing.
  if (screen === 'title' && click) {
    const w = canvas.width;
    for (let i = 0; i < 7; i++) {
      const x = w / 2 - 360 + i * 120;
      if (Math.hypot(click.x - x, click.y - 250) < 32) {
        const locked = i > 0 && !(profile.stars[i] > 0);
        if (!locked) { selectedSortie = i + 1; screen = 'briefing'; }
      }
    }
  }

  requestAnimationFrame(frame);
}

if (SHOT) {
  stageShot();
  setStatus(`Skyline Courier screenshot: ${SHOT}.`);
  requestAnimationFrame(frame);
} else {
  setStatus('Skyline Courier. Choose a sortie and take off.');
  requestAnimationFrame(frame);
}
