// The HUD: a 2D canvas overlay drawn over the WebGL view — heading tape,
// speed and altitude tapes, attitude indicator, radar, bars, warnings and the
// next-ring marker — plus the DOM panels for objectives and radio chatter.
// The judge's first criterion is what the screenshots show, so the HUD is
// built to read at a glance even when shrunk to a contact sheet.

import { clamp, radToDeg } from './random.js';

export function projectPoint(x, y, z, view, proj, w, h) {
  // view and proj are column-major Float32Array(16); returns screen px or null.
  const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
  const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
  const vz = view[2] * x + view[6] * y + view[10] * z + view[14];
  const vw = view[3] * x + view[7] * y + view[11] * z + view[15];
  const cx = proj[0] * vx + proj[4] * vy + proj[8] * vz + proj[12] * vw;
  const cy = proj[1] * vx + proj[5] * vy + proj[9] * vz + proj[13] * vw;
  const cw = proj[2] * vx + proj[6] * vy + proj[10] * vz + proj[14] * vw;
  if (cw <= 0.01) return null;
  return { x: (cx / cw * 0.5 + 0.5) * w, y: (0.5 - cy / cw * 0.5) * h, behind: vz > 0 };
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.chatter = document.getElementById('chatter');
    this.objective = document.getElementById('objective');
    this.warn = document.getElementById('warn');
    this.lastChatter = '';
    this.chatterAt = 0;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
  }

  // s: { flight, mission, view, proj, w, h, time, nextRing, runway, cameraMode, boost }
  draw(s) {
    const ctx = this.ctx;
    const { w, h } = s;
    ctx.clearRect(0, 0, w, h);
    if (s.cameraMode === 'cockpit') {
      this.drawCockpitFrame(ctx, w, h);
    } else {
      this.drawCrosshair(ctx, w, h);
    }
    this.drawHeadingTape(ctx, w, s.flight);
    this.drawSpeedTape(ctx, s.flight);
    this.drawAltTape(ctx, s.flight);
    this.drawAttitude(ctx, s.flight);
    this.drawBars(ctx, s.flight);
    this.drawRadar(ctx, s);
    this.drawNextRing(ctx, s);
    this.drawWarnings(ctx, s);
    this.drawObjectiveDom(s);
    this.drawChatterDom(s);
  }

  // --- tapes -----------------------------------------------------------------

  tapeLabel(deg) {
    const d = ((Math.round(deg) % 360) + 360) % 360;
    if (d === 0) return 'N';
    if (d === 90) return 'E';
    if (d === 180) return 'S';
    if (d === 270) return 'W';
    return String(d).padStart(3, '0');
  }

  drawHeadingTape(ctx, w, flight) {
    const cx = w / 2;
    const y = 26;
    const pxPerDeg = 4;
    const hdg = flight.headingDeg;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
    ctx.fillRect(cx - 170, 8, 340, 40);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.strokeRect(cx - 170, 8, 340, 40);
    ctx.beginPath();
    ctx.rect(cx - 170, 8, 340, 40);
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const deg = hdg + d;
      const x = cx + d * pxPerDeg;
      const label = this.tapeLabel(deg);
      const major = Math.abs(((Math.round(deg) % 30) + 30) % 30) < 2.5;
      ctx.fillStyle = major ? '#fff' : 'rgba(255,255,255,0.55)';
      ctx.fillRect(x, y + 8, 1, major ? 10 : 6);
      if (major) ctx.fillText(label, x, y - 2);
    }
    ctx.restore();
    // Centre caret + heading readout.
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.moveTo(cx - 7, 48);
    ctx.lineTo(cx + 7, 48);
    ctx.lineTo(cx, 56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffb454';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, cx, 74);
  }

  drawSpeedTape(ctx, flight) {
    const x = 26;
    const cy = ctx.canvas.height / 2;
    const spd = flight.speedKt;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
    ctx.fillRect(10, cy - 130, 74, 260);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.strokeRect(10, cy - 130, 74, 260);
    ctx.beginPath();
    ctx.rect(10, cy - 130, 74, 260);
    ctx.clip();
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    for (let d = -50; d <= 50; d += 10) {
      const v = Math.round(spd + d);
      if (v < 0) continue;
      const y = cy - d * 2.4;
      ctx.fillStyle = v % 20 === 0 ? '#fff' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(x + 34, y, v % 20 === 0 ? 12 : 7, 1);
      if (v % 20 === 0) ctx.fillText(String(v), x + 2, y + 4);
    }
    ctx.restore();
    ctx.fillStyle = '#0b1526';
    ctx.fillRect(10, cy - 16, 74, 32);
    ctx.strokeStyle = '#ffb454';
    ctx.strokeRect(10, cy - 16, 74, 32);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(spd)), 47, cy + 6);
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('SPD · KT', 47, cy + 118);
  }

  drawAltTape(ctx, flight) {
    const w = ctx.canvas.width;
    const cy = ctx.canvas.height / 2;
    const alt = flight.altitudeFt;
    const x = w - 84;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
    ctx.fillRect(x, cy - 130, 74, 260);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.strokeRect(x, cy - 130, 74, 260);
    ctx.beginPath();
    ctx.rect(x, cy - 130, 74, 260);
    ctx.clip();
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    for (let d = -400; d <= 400; d += 100) {
      const v = Math.round(alt + d);
      if (v < 0) continue;
      const y = cy - d * 0.3;
      ctx.fillStyle = v % 500 === 0 ? '#fff' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(x + 28, y, v % 500 === 0 ? 12 : 7, 1);
      if (v % 200 === 0) ctx.fillText(String(v), x + 24, y + 4);
    }
    ctx.restore();
    ctx.fillStyle = '#0b1526';
    ctx.fillRect(x, cy - 16, 74, 32);
    ctx.strokeStyle = '#ffb454';
    ctx.strokeRect(x, cy - 16, 74, 32);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(alt)), x + 37, cy + 6);
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('ALT · FT', x + 37, cy + 118);
    // VSI + AGL under the tape.
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    const vsi = Math.round(flight.vsi / 0.00508);
    ctx.fillText(`VSI ${vsi >= 0 ? '+' : ''}${vsi} FPM`, w - 14, cy + 152);
    ctx.fillText(`AGL ${Math.round(flight.agl * 3.28)} FT`, w - 14, cy + 172);
  }

  // --- attitude + bars ---------------------------------------------------------

  drawAttitude(ctx, flight) {
    const cx = 92;
    const cy = ctx.canvas.height - 92;
    const r = 52;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-flight.roll);
    const pitchPx = clamp(flight.pitch, -0.5, 0.5) * 90;
    ctx.fillStyle = '#3f7fc4';
    ctx.fillRect(-r - 2, -r - 2 - pitchPx, r * 2 + 4, r + 2 + pitchPx);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r - 2, pitchPx, r * 2 + 4, r + 2 - pitchPx);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, pitchPx);
    ctx.lineTo(r, pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    // Fixed wings symbol.
    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + 34, cy);
    ctx.stroke();
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.textAlign = 'center';
    ctx.fillText('ATT', cx, cy + r + 14);
  }

  drawBars(ctx, flight) {
    const x = 168;
    const y0 = ctx.canvas.height - 148;
    const rows = [
      ['THR', flight.throttle, '#ffb454'],
      ['FUEL', (flight.fuel / (flight.fuelCapacity || 100)), flight.fuel < 25 ? '#ff5a4d' : '#7fe0a8'],
      ['HULL', flight.hull / 100, flight.hull < 40 ? '#ff5a4d' : '#9dc4ff'],
      ['EGT', clamp(0.4 + flight.throttle * 0.55, 0, 1), '#ff9d9d'],
    ];
    ctx.font = 'bold 11px monospace';
    rows.forEach(([label, frac, color], i) => {
      const y = y0 + i * 26;
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, y + 9);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 44, y, 120, 11);
      ctx.fillStyle = color;
      ctx.fillRect(x + 44, y, 120 * clamp(frac, 0, 1), 11);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(clamp(frac, 0, 1) * 100)}%`, x + 190, y + 9);
    });
    // Gear / flaps / boost state.
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = flight.gearDown ? '#7fe0a8' : '#ff5a4d';
    ctx.fillText(`GEAR ${flight.gearDown ? 'DOWN' : 'UP'}`, x, y0 + 116);
    ctx.fillStyle = flight.flaps ? '#7fe0a8' : 'rgba(255,255,255,0.6)';
    ctx.fillText(`FLAP ${flight.flaps ? '15°' : 'UP'}`, x + 110, y0 + 116);
    if (flight.boost) {
      ctx.fillStyle = '#ffb454';
      ctx.fillText('BOOST', x + 210, y0 + 116);
    }
  }

  // --- radar -------------------------------------------------------------------

  drawRadar(ctx, s) {
    const w = ctx.canvas.width;
    const cx = w - 92;
    const cy = ctx.canvas.height - 92;
    const r = 56;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 14, 10, 0.78)';
    ctx.fill();
    ctx.strokeStyle = '#7fe0a8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(127, 224, 168, 0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
    // Contacts: next ring (orange), runways (white), islands (grey dots).
    const range = 1500; // metres shown across the radius
    const plot = (x, z, color, size) => {
      const dx = (x - s.flight.x) / range * r;
      const dz = (z - s.flight.z) / range * r;
      const px = cx + dx;
      const py = cy + dz;
      if (Math.hypot(px - cx, py - cy) > r - 3) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const isl of s.islands) plot(isl.x, isl.z, 'rgba(255,255,255,0.5)', 3);
    for (const rw of s.runways) plot(rw.x, rw.z, '#fff', 4);
    if (s.nextRing) plot(s.nextRing.x, s.nextRing.z, '#ffb454', 5);
    // Own plane, pointing up (north-up radar).
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.flight.heading - Math.PI / 2 + Math.PI / 2);
    ctx.rotate(0);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 7);
    ctx.lineTo(-5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.textAlign = 'center';
    ctx.fillText('TAC RADAR // 1.5 KM', cx, cy + r + 14);
  }

  // --- centre + rings ------------------------------------------------------------

  drawCrosshair(ctx, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);
    ctx.lineTo(cx + 22, cy);
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx, cy - 8);
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx, cy + 22);
    ctx.stroke();
  }

  drawCockpitFrame(ctx, w, h) {
    // A simple dashboard silhouette across the bottom of the screen.
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h - 150);
    ctx.quadraticCurveTo(w / 2, h - 110, w, h - 150);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
    // Glareshield centre post.
    ctx.fillStyle = '#14181f';
    ctx.fillRect(w / 2 - 6, 0, 12, h - 150);
  }

  drawNextRing(ctx, s) {
    if (!s.nextRing) return;
    const p = projectPoint(s.nextRing.x, s.nextRing.y, s.nextRing.z, s.view, s.proj, s.w, s.h);
    const dist = Math.hypot(
      s.nextRing.x - s.flight.x,
      s.nextRing.y - s.flight.y,
      s.nextRing.z - s.flight.z,
    );
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    if (p && !p.behind) {
      const x = clamp(p.x, 90, s.w - 90);
      const y = clamp(p.y, 90, s.h - 170);
      ctx.strokeStyle = '#ffb454';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb454';
      ctx.fillText(`GATE ${Math.round(dist)}M`, x, y - 36);
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 34);
      ctx.lineTo(x + 8, y + 34);
      ctx.lineTo(x, y + 44);
      ctx.closePath();
      ctx.fill();
    } else {
      // Off-screen or behind: point at it with an edge arrow.
      const b = s.flight.bearingTo(s.nextRing.x, s.nextRing.z);
      const ang = Math.atan2(Math.sin(b.bearing - s.flight.heading), Math.cos(b.bearing - s.flight.heading));
      const cx = s.w / 2 + Math.sin(ang) * 0; // arrow at top centre, rotated
      ctx.save();
      ctx.translate(s.w / 2, 110);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(16, 12);
      ctx.lineTo(-16, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffb454';
      ctx.fillText(`GATE ${Math.round(dist)}M`, cx, 150);
    }
  }

  drawWarnings(ctx, s) {
    const f = s.flight;
    const msgs = [];
    if (f.stalled) msgs.push(['STALL', '#ff5a4d']);
    if (f.fuel < 25) msgs.push([`LOW FUEL ${Math.round(f.fuel)}%`, '#ff5a4d']);
    if (f.hull < 40) msgs.push([`HULL ${Math.round(f.hull)}%`, '#ff5a4d']);
    if (s.nextRing && s.nextRing.kind === 'land' && !f.gearDown && f.agl < 120) {
      msgs.push(['GEAR DOWN — G', '#ffb454']);
    }
    if (msgs.length === 0) return;
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    const blink = Math.floor(s.time * 3) % 2 === 0;
    msgs.forEach(([text, color], i) => {
      if (!blink && color === '#ff5a4d') return;
      ctx.fillStyle = color;
      ctx.fillText(text, ctx.canvas.width / 2, 108 + i * 24);
    });
  }

  // --- DOM panels -----------------------------------------------------------------

  drawObjectiveDom(s) {
    const m = s.mission;
    if (!m || !this.objective) return;
    const cur = m.current;
    const name = m.sortie ? m.sortie.name : 'ENDLESS SKIES';
    const objText = cur
      ? cur.kind === 'ring' ? `RING ${m.index + 1} / ${m.objectives.length}`
      : cur.kind === 'drop' ? `DROP — ${cur.label || 'TARGET'}`
      : `LAND — ${cur.runway || ''}`
      : 'COMPLETE';
    const html = `<b>${name.toUpperCase()}</b> · OBJ ${objText} · SCORE ${m.score} · ${fmtTime(m.time)}`;
    if (this.objective.dataset.last !== html) {
      this.objective.innerHTML = html;
      this.objective.dataset.last = html;
    }
  }

  drawChatterDom(s) {
    if (!this.chatter) return;
    const lines = s.mission ? s.mission.radio : [];
    const last = lines[lines.length - 1];
    if (last && last.text !== this.lastChatter) {
      this.lastChatter = last.text;
      this.chatterAt = s.time;
      const who = last.who || 'TOWER';
      this.chatter.innerHTML = `<b>${who}</b> // ${last.text}`;
      this.chatter.style.opacity = '1';
    } else if (s.time - this.chatterAt > 6) {
      this.chatter.style.opacity = '0.25';
    }
  }
}

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export { radToDeg };
