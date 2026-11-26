// Renderer: sky, sea, terrain, runway, rings, aircraft sprite, HUD and menus.
// Everything is drawn on one canvas with plain 2D calls; no assets, no network.
import { WORLD } from './config.js';
import { terrainHeight, terrainColor, rgb, makeCamera } from './terrain.js';
import { paletteFor } from './world.js';
import { clamp, lerp, TAU } from './random.js';
import { formatAltFt, formatSpeedKt, formatHeadingDeg } from './aircraft.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8, 18, 34, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 210, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawSky(ctx, w, h, palette, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, palette.skyTop);
  g.addColorStop(0.55, palette.skyMid);
  g.addColorStop(1, palette.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun or moon.
  const sx = palette.sunX * w, sy = palette.sunY * h;
  const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, palette.sunR * 2.4);
  sg.addColorStop(0, palette.sun);
  sg.addColorStop(0.35, palette.sun + 'cc');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(sx, sy, palette.sunR * 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = palette.sun;
  ctx.beginPath(); ctx.arc(sx, sy, palette.sunR * 0.55, 0, TAU); ctx.fill();
  if (palette.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const x = (i * 173.3) % w, y = (i * 97.7) % (h * 0.45);
      const r = 0.6 + ((i * 7) % 3) * 0.5;
      ctx.globalAlpha = 0.35 + ((i * 13) % 10) / 16;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export function drawClouds(ctx, camera, palette, time, heading) {
  ctx.fillStyle = palette.cloud;
  for (let i = 0; i < 16; i++) {
    const wx = ((i * 2600 + 800) % 14000) - 7000;
    const wz = ((i * 3900 + 1500) % 16000) - 8000;
    const wy = 850 + ((i * 131) % 320);
    const p = camera.project(wx, wy, wz);
    if (!p || p.d > 9000) continue;
    const s = clamp(9000 / p.d, 0.25, 2.2);
    const wob = Math.sin(time * 0.11 + i) * 8 * s;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(p.x + wob, p.y, 150 * s, 34 * s, 0, 0, TAU);
    ctx.ellipse(p.x + 90 * s + wob, p.y + 8 * s, 110 * s, 26 * s, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawSea(ctx, w, h, camera, palette) {
  // A big water plane at y = 0, drawn as a projected quad far ahead.
  const pts = [];
  const far = 9000;
  for (const [x, z] of [[-far, -far], [far, -far], [far, far], [-far, far]]) {
    const p = camera.project(x, 0.5, z);
    if (p) pts.push(p);
  }
  if (pts.length < 3) return;
  const g = ctx.createLinearGradient(0, h * 0.45, 0, h);
  g.addColorStop(0, palette.seaFar);
  g.addColorStop(1, palette.sea);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}

export function drawTerrain(ctx, camera, camX, camZ, palette) {
  const cell = WORLD.cellSize;
  const n = WORLD.viewCells;
  const cells = [];
  const baseX = Math.floor(camX / cell), baseZ = Math.floor(camZ / cell);
  for (let gz = -n; gz <= n; gz++) {
    for (let gx = -n; gx <= n; gx++) {
      const x0 = (baseX + gx) * cell, z0 = (baseZ + gz) * cell;
      const cx = x0 + cell / 2, cz = z0 + cell / 2;
      const dx = cx - camX, dz = cz - camZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > WORLD.farDistance * WORLD.farDistance) continue;
      const h = terrainHeight(cx, cz);
      if (h < 0.3) continue;
      cells.push({ x0, z0, h, d2 });
    }
  }
  cells.sort((a, b) => b.d2 - a.d2);
  for (const c of cells) {
    const x0 = c.x0, z0 = c.z0;
    const p1 = camera.project(x0, terrainHeight(x0, z0), z0);
    const p2 = camera.project(x0 + cell, terrainHeight(x0 + cell, z0), z0);
    const p3 = camera.project(x0 + cell, terrainHeight(x0 + cell, z0 + cell), z0 + cell);
    const p4 = camera.project(x0, terrainHeight(x0, z0 + cell), z0 + cell);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.fillStyle = rgb(terrainColor(x0 + cell / 2, z0 + cell / 2, c.h));
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath(); ctx.fill();
  }
  // Haze band at the horizon.
  ctx.fillStyle = palette.haze;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height * 0.5);
}

export function drawRunway(ctx, camera, landing, palette) {
  const { x, z, headingDeg } = landing;
  const hd = (headingDeg * Math.PI) / 180;
  const fx = Math.sin(hd), fz = Math.cos(hd);
  const rx = Math.cos(hd), rz = -Math.sin(hd);
  const L = 420, Wd = 26;
  const gy = terrainHeight(x, z);
  const corner = (along, across) => {
    const wx = x + fx * along + rx * across;
    const wz = z + fz * along + rz * across;
    return camera.project(wx, Math.max(terrainHeight(wx, wz), gy) + 0.6, wz);
  };
  const a = corner(-L / 2, -Wd / 2), b = corner(L / 2, -Wd / 2);
  const c = corner(L / 2, Wd / 2), d = corner(-L / 2, Wd / 2);
  if (!a || !b || !c || !d) return;
  ctx.fillStyle = palette.night ? '#1c1f26' : '#2e3138';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
  // Centre dashes.
  ctx.fillStyle = '#f5f7fa';
  for (let s = -L / 2 + 24; s < L / 2 - 10; s += 48) {
    const p1 = corner(s, -1.2), p2 = corner(s + 22, -1.2);
    const p3 = corner(s + 22, 1.2), p4 = corner(s, 1.2);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath(); ctx.fill();
  }
  // Edge lights.
  for (let s = -L / 2; s <= L / 2; s += 60) {
    for (const side of [-1, 1]) {
      const p = corner(s, side * (Wd / 2 + 3));
      if (!p) continue;
      ctx.fillStyle = palette.night ? '#ffd76a' : '#e8f4ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 900 / p.d), 0, TAU); ctx.fill();
    }
  }
}

export function drawRing(ctx, camera, ring, time, isNext) {
  const [x, y, z, r] = ring;
  const p = camera.project(x, y, z);
  if (!p) return;
  const pr = r * p.s;
  if (pr < 4) return;
  const glow = isNext ? 0.95 : 0.45;
  ctx.save();
  ctx.globalAlpha = glow;
  ctx.strokeStyle = isNext ? '#ff9f1c' : '#8ecae6';
  ctx.lineWidth = Math.max(3, pr * 0.16);
  ctx.shadowColor = isNext ? '#ff9f1c' : '#8ecae6';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, pr, pr * 0.92, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
  // Distance + direction label for the next ring.
  if (isNext) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(p.d)} m`, p.x, p.y - pr - 12);
  }
}

export function drawAircraft(ctx, w, h, roll, time, throttle, night) {
  const cx = w / 2, cy = h * 0.60;
  const S = 1; // scale
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll * 0.85);
  ctx.scale(S, S);
  // Propeller disc (nose, away from camera = up).
  const propSpin = (time * 22) % TAU;
  ctx.save();
  ctx.translate(0, -118);
  ctx.rotate(propSpin);
  ctx.fillStyle = 'rgba(200, 210, 225, 0.35)';
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 10, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(120, 130, 150, 0.5)';
  ctx.beginPath(); ctx.ellipse(0, 0, 10, 74, 0, 0, TAU); ctx.fill();
  ctx.restore();
  // Wings.
  const wingGrad = ctx.createLinearGradient(-150, 0, 150, 0);
  wingGrad.addColorStop(0, '#c0392b');
  wingGrad.addColorStop(0.5, '#e74c3c');
  wingGrad.addColorStop(1, '#c0392b');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-152, -6); ctx.lineTo(-30, -34); ctx.lineTo(30, -34); ctx.lineTo(152, -6);
  ctx.lineTo(140, 14); ctx.lineTo(28, -6); ctx.lineTo(-28, -6); ctx.lineTo(-140, 14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Registration on the left wing.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SK-07', -88, 4);
  // Fuselage (nose up, tail down toward camera).
  const fusGrad = ctx.createLinearGradient(0, -130, 0, 90);
  fusGrad.addColorStop(0, '#f5f6fa');
  fusGrad.addColorStop(0.55, '#dfe6ee');
  fusGrad.addColorStop(1, '#aeb9c6');
  ctx.fillStyle = fusGrad;
  ctx.beginPath();
  ctx.moveTo(0, -132);
  ctx.quadraticCurveTo(26, -90, 24, -30);
  ctx.quadraticCurveTo(23, 30, 30, 78);
  ctx.quadraticCurveTo(16, 96, 0, 96);
  ctx.quadraticCurveTo(-16, 96, -30, 78);
  ctx.quadraticCurveTo(-23, 30, -24, -30);
  ctx.quadraticCurveTo(-26, -90, 0, -132);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
  // Canopy.
  ctx.fillStyle = night ? '#9fd8ff' : '#1e5f8a';
  ctx.beginPath();
  ctx.ellipse(0, -72, 15, 26, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-4, -80, 5, 10, -0.3, 0, TAU); ctx.fill();
  // Tail fin + stabilisers.
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(0, 66); ctx.lineTo(-14, 108); ctx.lineTo(14, 108); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath();
  ctx.moveTo(-44, 84); ctx.lineTo(44, 84); ctx.lineTo(34, 96); ctx.lineTo(-34, 96); ctx.closePath(); ctx.fill();
  // Nav lights.
  ctx.fillStyle = '#ff2d2d';
  ctx.beginPath(); ctx.arc(-152, 2, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2dff7a';
  ctx.beginPath(); ctx.arc(152, 2, 4, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawShadow(ctx, camera, x, y, z) {
  const gy = terrainHeight(x, z);
  const p = camera.project(x, gy + 0.5, z);
  if (!p) return;
  const s = clamp(600 / Math.max(p.d, 60), 0.3, 1.6);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 46 * s, 12 * s, 0, 0, TAU);
  ctx.fill();
}

export function drawHUD(ctx, w, h, m, profile) {
  const a = m.aircraft;
  const s = m.sortie;
  ctx.textAlign = 'left';
  // Mission board, top-left.
  panel(ctx, 16, 14, 300, 118);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(m.kind === 'endless' ? 'ENDLESS SKIES' : `SORTIE ${s.id} — ${s.name.toUpperCase()}`, 30, 40);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '14px system-ui, sans-serif';
  const ring = m.kind === 'endless' ? m.nextRing : s.rings[m.ringIndex];
  const ringLabel = ring ? `Ring ${m.ringsHit + 1} of ${m.kind === 'endless' ? '∞' : m.ringsTotal}` : 'All rings flown — land!';
  ctx.fillText(`◉ ${ringLabel}`, 30, 64);
  ctx.fillText(m.kind === 'endless' ? 'Land when you are done — or fly on' : `▣ Land at ${s.landing.name}`, 30, 86);
  const mm = Math.floor(m.time / 60), ss = Math.floor(m.time % 60);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(`⏱ ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 30, 108);
  // Score, top-right.
  panel(ctx, w - 216, 14, 200, 118);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${m.score}`, w - 32, 46);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 32, 66);
  bar(ctx, w - 200, 78, 140, 10, a.fuel / a.fuelCapacity, '#1dd1a1', 'FUEL');
  bar(ctx, w - 200, 100, 140, 10, 1 - a.damage / 100, '#ff6b6b', 'HULL');
  ctx.textAlign = 'left';
  // Compass strip, top-centre.
  const hdg = formatHeadingDeg(a.heading);
  ctx.fillStyle = 'rgba(8, 18, 34, 0.62)';
  roundRect(ctx, w / 2 - 150, 14, 300, 34, 8); ctx.fill();
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let off = -60; off <= 60; off += 15) {
    let d = (hdg + off + 360) % 360;
    const x = w / 2 + off * 2.2;
    const label = d % 90 === 0 ? ['N', 'E', 'S', 'W'][Math.round(d / 90) % 4] : String(d);
    ctx.fillText(label, x, 36);
  }
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(w / 2 - 6, 14); ctx.lineTo(w / 2 + 6, 14); ctx.lineTo(w / 2, 24); ctx.closePath(); ctx.fill();
  ctx.textAlign = 'left';
  // Artificial horizon, bottom-left.
  const hx = 92, hy = h - 96, hr = 62;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-a.roll);
  ctx.translate(0, clamp(a.pitch, -0.5, 0.5) * 130);
  ctx.fillStyle = '#3d8fd1'; ctx.fillRect(-hr - 4, -hr - 80, hr * 2 + 8, hr + 80);
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(-hr - 4, 0, hr * 2 + 8, hr + 80);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-hr - 4, -1, hr * 2 + 8, 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(220,235,255,0.9)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(hx - 18, hy); ctx.lineTo(hx + 18, hy); ctx.lineTo(hx, hy + 7); ctx.closePath(); ctx.fill();
  // Digital readouts, bottom-right.
  panel(ctx, w - 236, h - 118, 220, 104);
  ctx.fillStyle = '#9fd8ff'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('ALT', w - 220, h - 92);
  ctx.fillText('SPD', w - 220, h - 62);
  ctx.fillText('HDG', w - 220, h - 32);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`${formatAltFt(a.y)} ft`, w - 168, h - 90);
  ctx.fillText(`${formatSpeedKt(a.speed)} kt`, w - 168, h - 60);
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, w - 168, h - 30);
  // Throttle bar, bottom-centre.
  const tx = w / 2 - 110, ty = h - 46;
  ctx.fillStyle = 'rgba(8, 18, 34, 0.62)';
  roundRect(ctx, tx - 8, ty - 8, 236, 30, 8); ctx.fill();
  ctx.fillStyle = '#2c3e50';
  ctx.fillRect(tx, ty, 220, 14);
  ctx.fillStyle = a.throttle > 0.85 ? '#ff9f1c' : '#54a0ff';
  ctx.fillRect(tx, ty, 220 * a.throttle, 14);
  ctx.fillStyle = '#dfe9f5'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('THR', tx + 226, ty + 12);
  ctx.fillText(a.gearDown ? 'GEAR ▼' : 'GEAR ▲', tx - 64, ty + 12);
  ctx.fillText(a.flaps ? 'FLAPS ▼' : 'FLAPS —', tx + 258, ty + 12);
  // Radio chatter line.
  if (m.message) {
    ctx.fillStyle = 'rgba(8, 18, 34, 0.72)';
    const tw = ctx.measureText(m.message).width;
    roundRect(ctx, w / 2 - tw / 2 - 16, h - 92, tw + 32, 28, 8); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.message, w / 2, h - 72);
    ctx.textAlign = 'left';
  }
  // Warnings.
  if (a.fuel < 20 && a.fuel > 0) warnBanner(ctx, w, h, 'LOW FUEL — find a runway');
  if (a.speed < 58 && !a.grounded && a.y > terrainHeight(a.x, a.z) + 5) warnBanner(ctx, w, h - 40, 'STALL — nose down, throttle up');
  if (a.damage > 60) warnBanner(ctx, w, h - 80, 'HULL CRITICAL');
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = '#22303f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText(label, x + w + 6, y + h - 1);
}

function warnBanner(ctx, w, h, text) {
  ctx.fillStyle = 'rgba(200, 40, 40, 0.85)';
  const tw = ctx.measureText(text).width;
  roundRect(ctx, w / 2 - tw / 2 - 14, h - 150, tw + 28, 30, 8); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h - 129);
  ctx.textAlign = 'left';
}

export function drawCenterMarker(ctx, w, h, ring, camera, a) {
  // Flight-path marker + off-screen ring arrow.
  const cx = w / 2, cy = h * 0.52;
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 12, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 8, cy); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 20, cy); ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy - 8); ctx.stroke();
  if (!ring) return;
  const p = camera.project(ring[0], ring[1], ring[2]);
  if (p && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < h - 60) return;
  // Arrow at the screen edge pointing at the ring.
  const dx = ring[0] - a.x, dz = ring[2] - a.z;
  const ang = Math.atan2(dx, dz) - a.heading;
  const ax = cx + Math.sin(ang) * 190, ay = cy - Math.cos(ang) * 150;
  ctx.save();
  ctx.translate(clamp(ax, 50, w - 50), clamp(ay, 70, h - 120));
  ctx.rotate(Math.atan2(Math.sin(ang), Math.cos(ang)));
  ctx.fillStyle = '#ff9f1c';
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(10, 10); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
}
