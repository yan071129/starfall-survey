// render.js — every pixel of STARFALL SURVEY is drawn here.
// It reads state and draws it; it never changes game state.
// view: { w, h, scale } — canvas size in CSS pixels and world→screen scale.
// ui: { mouseX, mouseY, hoverButton, muted } for button highlights.
import { CONFIG } from './config.js';
import { surveyCount, surveyTotal } from './world.js';

const C = CONFIG;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Small drawing helpers
// ---------------------------------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, colour, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, r = 10) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = C.ui.panel;
  ctx.fill();
  ctx.strokeStyle = C.ui.panelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, label, valueText) {
  rr(ctx, x, y, w, h, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x + 1, y + 1, Math.max(4, (w - 2) * frac), h - 2, 4);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, label, x, y - 6, '600 11px system-ui, sans-serif', C.ui.textDim);
  text(ctx, valueText, x + w, y - 6, '600 11px system-ui, sans-serif', C.ui.text, 'right');
}

function wrapText(ctx, str, maxW) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// Buttons drawn on the HUD; main.js hit-tests them with the same layout.
export function getButtons(view) {
  const y = view.h - 46;
  const defs = [
    { id: 'pause', label: '❚❚ Pause' },
    { id: 'mute', label: '♪ Sound' },
    { id: 'restart', label: '↻ Restart' },
  ];
  const w = 92;
  const gap = 10;
  const total = defs.length * w + (defs.length - 1) * gap;
  let x = view.w - total - 16;
  return defs.map((d) => {
    const b = { ...d, x, y, w, h: 30 };
    x += w + gap;
    return b;
  });
}

export function screenToWorld(view, state, sx, sy) {
  const cam = state.camera;
  return {
    x: cam.x + (sx - view.w / 2) / view.scale,
    y: cam.y + (sy - view.h / 2) / view.scale,
  };
}

// ---------------------------------------------------------------------------
// World-space drawing
// ---------------------------------------------------------------------------

function drawBackground(ctx, state, view) {
  const g = ctx.createLinearGradient(0, 0, 0, view.h);
  g.addColorStop(0, '#04060f');
  g.addColorStop(0.5, '#081026');
  g.addColorStop(1, '#0a0d24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
}

function drawNebulae(ctx, state, view) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of C.nebulae) {
    const p = worldToScreen(view, state, n.x, n.y);
    const r = n.r * view.scale;
    if (p.x < -r || p.x > view.w + r || p.y < -r || p.y > view.h + r) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(${n.colour}, 0.20)`);
    g.addColorStop(0.6, `rgba(${n.colour}, 0.08)`);
    g.addColorStop(1, `rgba(${n.colour}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function worldToScreen(view, state, wx, wy) {
  const cam = state.camera;
  return {
    x: (wx - cam.x) * view.scale + view.w / 2,
    y: (wy - cam.y) * view.scale + view.h / 2,
  };
}

function drawStarfield(ctx, state, view) {
  const cam = state.camera;
  for (const layer of state.starfield) {
    for (const s of layer.stars) {
      // Wrap the tile around the camera, scaled by the parallax factor.
      const px = (((s.x - cam.x * layer.parallax) % 2400) + 2400) % 2400;
      const py = (((s.y - cam.y * layer.parallax) % 1600) + 1600) % 1600;
      // Map the tile onto the screen.
      const sx = (px / 2400) * view.w;
      const sy = (py / 1600) * view.h;
      const tw = 0.6 + 0.4 * Math.sin(state.time * s.twSpeed + s.tw);
      ctx.globalAlpha = layer.alpha * tw;
      ctx.fillStyle = '#cfe8ff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawOrbitRings(ctx, state, view) {
  ctx.save();
  ctx.strokeStyle = 'rgba(140, 190, 220, 0.10)';
  ctx.lineWidth = 1;
  for (const p of state.planets) {
    const c = worldToScreen(view, state, C.world.cx, C.world.cy);
    ctx.beginPath();
    ctx.arc(c.x, c.y, p.orbitRadius * view.scale, 0, TAU);
    ctx.stroke();
  }
  // The asteroid belt as a faint band.
  const c = worldToScreen(view, state, C.world.cx, C.world.cy);
  ctx.strokeStyle = 'rgba(200, 180, 140, 0.10)';
  ctx.lineWidth = (C.belt.outer - C.belt.inner) * view.scale;
  ctx.beginPath();
  ctx.arc(c.x, c.y, ((C.belt.inner + C.belt.outer) / 2) * view.scale, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawStar(ctx, state, view) {
  const p = worldToScreen(view, state, C.world.cx, C.world.cy);
  const r = C.star.radius * view.scale;
  const pulse = 1 + 0.03 * Math.sin(state.time * 1.4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2 * pulse);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
  glow.addColorStop(0.35, 'rgba(255, 160, 70, 0.18)');
  glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.2 * pulse, 0, TAU);
  ctx.fill();
  ctx.restore();
  const core = ctx.createRadialGradient(p.x - r * 0.2, p.y - r * 0.2, 0, p.x, p.y, r);
  core.addColorStop(0, '#fff8e0');
  core.addColorStop(0.55, '#ffd76a');
  core.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, TAU);
  ctx.fill();
  // Danger ring: the heat zone.
  ctx.strokeStyle = 'rgba(255, 120, 60, 0.18)';
  ctx.setLineDash([6, 10]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, C.star.dangerRadius * view.scale, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPlanet(ctx, state, view, p) {
  const pos = worldToScreen(view, state, p.x, p.y);
  const r = p.radius * view.scale;
  if (pos.x < -r * 2.5 || pos.x > view.w + r * 2.5 || pos.y < -r * 2.5 || pos.y > view.h + r * 2.5) return;
  const col = p.colours;

  // Atmosphere glow.
  const atm = ctx.createRadialGradient(pos.x, pos.y, r * 0.85, pos.x, pos.y, r * 1.45);
  atm.addColorStop(0, hexA(col.light, 0.22));
  atm.addColorStop(1, hexA(col.light, 0));
  ctx.fillStyle = atm;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r * 1.45, 0, TAU);
  ctx.fill();

  // Light comes from the star.
  const lx = (C.world.cx - p.x) / (p.orbitRadius || 1);
  const ly = (C.world.cy - p.y) / (p.orbitRadius || 1);
  const gx = pos.x - lx * r * 0.35;
  const gy = pos.y - ly * r * 0.35;
  const body = ctx.createRadialGradient(gx, gy, r * 0.1, pos.x, pos.y, r);
  body.addColorStop(0, col.light);
  body.addColorStop(0.45, col.mid);
  body.addColorStop(0.8, col.base);
  body.addColorStop(1, col.dark);

  // Ringed gas giant: the far half of the ring goes behind the planet.
  if (p.ring) drawRing(ctx, pos, r, -0.38, false);

  ctx.save();
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = body;
  ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
  drawSurfaceDetail(ctx, pos, r, p);
  // Terminator shadow on the dark side.
  const sh = ctx.createRadialGradient(pos.x + lx * r * 0.7, pos.y + ly * r * 0.7, r * 0.2, pos.x, pos.y, r * 1.15);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,10,0.45)');
  ctx.fillStyle = sh;
  ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
  ctx.restore();

  if (p.ring) drawRing(ctx, pos, r, -0.38, true);

  // Rim.
  ctx.strokeStyle = hexA(col.light, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, TAU);
  ctx.stroke();

  // Name label.
  text(ctx, p.name, pos.x, pos.y - r - 12, '600 12px system-ui, sans-serif', p.scanned ? C.ui.green : C.ui.text, 'center');
  if (p.scanned) {
    text(ctx, '✓ SURVEYED', pos.x, pos.y - r - 26, '600 10px system-ui, sans-serif', C.ui.green, 'center');
  }
}

function drawRing(ctx, pos, r, tilt, front) {
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(tilt);
  ctx.scale(1, 0.32);
  const inner = r * 1.3;
  const outer = r * 1.95;
  ctx.lineWidth = outer - inner;
  const start = front ? 0 : Math.PI;
  const end = front ? Math.PI : TAU;
  ctx.strokeStyle = 'rgba(226, 196, 138, 0.55)';
  ctx.beginPath();
  ctx.arc(0, 0, (inner + outer) / 2, start, end);
  ctx.stroke();
  ctx.lineWidth = (outer - inner) * 0.4;
  ctx.strokeStyle = 'rgba(242, 223, 174, 0.7)';
  ctx.beginPath();
  ctx.arc(0, 0, inner + (outer - inner) * 0.3, start, end);
  ctx.stroke();
  ctx.restore();
}

function drawSurfaceDetail(ctx, pos, r, p) {
  const d = p.detail;
  if (!d) return;
  // Craters (ember / ruins): darker bowls with a light rim.
  for (const cr of d.craters) {
    const x = pos.x + cr.x * r;
    const y = pos.y + cr.y * r;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.arc(x, y, cr.r * r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, cr.r * r, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  // Continents / land blobs (jungle / ocean).
  for (const b of d.blobs) {
    ctx.fillStyle = p.kind === 'jungle' ? 'rgba(20, 90, 40, 0.5)' : 'rgba(10, 60, 110, 0.35)';
    ctx.beginPath();
    ctx.arc(pos.x + b.x * r, pos.y + b.y * r, b.r * r, 0, TAU);
    ctx.fill();
  }
  // Bands (gas giant stripes / ice cracks).
  for (const b of d.bands) {
    if (p.kind === 'gas') {
      const shade = b.shade || 0;
      ctx.fillStyle = shade > 0 ? `rgba(255, 240, 200, ${0.10 + shade * 0.4})` : `rgba(90, 50, 10, ${0.10 - shade * 0.4})`;
      ctx.fillRect(pos.x - r, pos.y + b.y * r - (b.h * r) / 2, r * 2, b.h * r);
    } else if (p.kind === 'ice') {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(b.a);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1, b.w * r);
      ctx.beginPath();
      ctx.moveTo(-b.len * r, 0);
      ctx.lineTo(b.len * r, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Soft cloud wisps.
  for (const w of d.wisps) {
    ctx.fillStyle = `rgba(255,255,255,${w.a})`;
    ctx.beginPath();
    ctx.ellipse(pos.x + w.x * r, pos.y + w.y * r, w.r * r, w.r * r * 0.45, 0.4, 0, TAU);
    ctx.fill();
  }
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawStation(ctx, state, view) {
  const st = state.station;
  const pos = worldToScreen(view, state, st.x, st.y);
  const r = st.radius * view.scale;
  const spin = state.time * st.spin;

  // Docking radius, faint.
  ctx.strokeStyle = 'rgba(126, 226, 160, 0.25)';
  ctx.setLineDash([4, 8]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, C.station.dockRadius * view.scale, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  // Glow.
  const g = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r * 2.2);
  g.addColorStop(0, 'rgba(126, 226, 160, 0.25)');
  g.addColorStop(1, 'rgba(126, 226, 160, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r * 2.2, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(pos.x, pos.y);
  // Rotating ring.
  ctx.rotate(spin);
  ctx.strokeStyle = '#9fb8c8';
  ctx.lineWidth = 4 * view.scale;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.fillStyle = '#cfe3ee';
    ctx.fillRect(Math.cos(a) * r * 0.72 - 3, Math.sin(a) * r * 0.72 - 3, 6, 6);
  }
  ctx.rotate(-spin);
  // Hub.
  ctx.fillStyle = '#dfe9f0';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2b4a5e';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, TAU);
  ctx.fill();
  // Docking arms.
  ctx.strokeStyle = '#7e97a8';
  ctx.lineWidth = 3 * view.scale;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4);
    ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  ctx.restore();

  text(ctx, st.name, pos.x, pos.y - r - 12, '600 12px system-ui, sans-serif', C.ui.green, 'center');
  if (state.docked) {
    text(ctx, 'DOCKED — REFUELLING', pos.x, pos.y + r + 20, '700 11px system-ui, sans-serif', C.ui.green, 'center');
  }
}

function drawAsteroids(ctx, state, view) {
  ctx.fillStyle = '#8a7f74';
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  for (const a of state.asteroids) {
    const p = worldToScreen(view, state, a.x, a.y);
    const r = a.r * view.scale;
    if (p.x < -r - 20 || p.x > view.w + r + 20 || p.y < -r - 20 || p.y > view.h + r + 20) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    const n = a.verts.length;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU;
      const rr2 = a.verts[i] * r;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr2, Math.sin(ang) * rr2);
      else ctx.lineTo(Math.cos(ang) * rr2, Math.sin(ang) * rr2);
    }
    ctx.closePath();
    ctx.fillStyle = '#7d7268';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.25, r * 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawFuelCells(ctx, state, view) {
  for (const cell of state.fuelCells) {
    if (cell.taken) continue;
    const p = worldToScreen(view, state, cell.x, cell.y);
    if (p.x < -30 || p.x > view.w + 30 || p.y < -30 || p.y > view.h + 30) continue;
    const bob = Math.sin(state.time * 2 + cell.phase) * 3;
    const y = p.y + bob;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(p.x, y, 0, p.x, y, 26);
    g.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
    g.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, y, 26, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Amber canister.
    ctx.save();
    ctx.translate(p.x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeStyle = '#8a5f24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.restore();
  }
}

function drawAnomalies(ctx, state, view) {
  for (const a of state.anomalies) {
    const p = worldToScreen(view, state, a.x, a.y);
    const r = a.radius * view.scale;
    if (p.x < -60 || p.x > view.w + 60 || p.y < -60 || p.y > view.h + 60) continue;
    const revealed = state.anomaliesRevealed || a.scanned;
    const blink = 0.5 + 0.5 * Math.sin(state.time * 2.4 + a.phase);
    ctx.save();
    ctx.globalAlpha = revealed ? 1 : 0.55;
    if (a.kind === 'probe') {
      // Derelict probe: small bus with a dish.
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(state.time * 0.3 + a.phase) * 0.4);
      ctx.fillStyle = '#b9c4cc';
      ctx.fillRect(-9, -5, 18, 10);
      ctx.strokeStyle = '#5d6b76';
      ctx.lineWidth = 1;
      ctx.strokeRect(-9, -5, 18, 10);
      ctx.beginPath();
      ctx.arc(11, 0, 6, -1.2, 1.2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 80, 60, ${0.4 + 0.6 * blink})`;
      ctx.beginPath();
      ctx.arc(-4, 0, 2.5, 0, TAU);
      ctx.fill();
    } else if (a.kind === 'ark') {
      // Drifting ark: a long broken hull.
      ctx.translate(p.x, p.y);
      ctx.rotate(0.5 + Math.sin(state.time * 0.15 + a.phase) * 0.1);
      ctx.fillStyle = '#8d99a5';
      rr(ctx, -22, -7, 44, 14, 6);
      ctx.fill();
      ctx.strokeStyle = '#4a545e';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#5d6b76';
      ctx.fillRect(-4, -7, 3, 14);
      ctx.fillStyle = `rgba(255, 200, 90, ${0.4 + 0.6 * blink})`;
      ctx.beginPath();
      ctx.arc(14, 0, 2.5, 0, TAU);
      ctx.fill();
    } else {
      // Ancient beacon: a spire with a pulsing ring.
      ctx.strokeStyle = `rgba(110, 231, 255, ${0.5 + 0.5 * blink})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 8 + blink * 6, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#cfe8ff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 14);
      ctx.lineTo(p.x + 5, p.y + 10);
      ctx.lineTo(p.x - 5, p.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6ee7ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 14, 3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (!revealed) {
      text(ctx, '?', p.x, p.y - r - 12, '700 14px system-ui, sans-serif', C.ui.amber, 'center');
    } else if (!a.scanned) {
      text(ctx, a.name, p.x, p.y - r - 12, '600 11px system-ui, sans-serif', C.ui.amber, 'center');
    } else {
      text(ctx, '✓ ' + a.name, p.x, p.y - r - 12, '600 11px system-ui, sans-serif', C.ui.green, 'center');
    }
  }
}

function drawParticles(ctx, state, view) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const pt of state.particles) {
    const p = worldToScreen(view, state, pt.x, pt.y);
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, pt.size * view.scale * (0.5 + a * 0.5), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawShip(ctx, state, view) {
  const ship = state.ship;
  const p = worldToScreen(view, state, ship.x, ship.y);
  const flick = state.thrusting ? 0.75 + 0.25 * Math.sin(state.time * 42) : 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  // Engine flame.
  if (state.thrusting) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const fl = 26 * flick + 8;
    const fg = ctx.createLinearGradient(-12, 0, -12 - fl, 0);
    fg.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
    fg.addColorStop(0.5, 'rgba(255, 140, 60, 0.7)');
    fg.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-12 - fl, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Hull: a sleek dart silhouette.
  const hull = ctx.createLinearGradient(-14, 0, 20, 0);
  hull.addColorStop(0, '#5d7d94');
  hull.addColorStop(0.6, '#cfe3ee');
  hull.addColorStop(1, '#eef6fb');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-8, -11);
  ctx.lineTo(-14, -6);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-14, 6);
  ctx.lineTo(-8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 30, 50, 0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Canopy.
  ctx.fillStyle = '#6ee7ff';
  ctx.beginPath();
  ctx.arc(7, 0, 3.2, 0, TAU);
  ctx.fill();
  // Wing lights.
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath();
  ctx.arc(-10, -9, 1.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7ee2a0';
  ctx.beginPath();
  ctx.arc(-10, 9, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
  // Brief invulnerability shimmer.
  if (state.invuln > 0 && state.screen === 'playing') {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(state.time * 20);
    ctx.strokeStyle = '#6ee7ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

function drawScan(ctx, state, view) {
  const sc = state.scan;
  if (!sc.target) return;
  const body = sc.target.kind === 'planet'
    ? state.planets.find((p) => p.id === sc.target.id)
    : state.anomalies.find((a) => a.id === sc.target.id);
  if (!body) return;
  const p = worldToScreen(view, state, body.x, body.y);
  const rr2 = (body.radius + (sc.target.kind === 'planet' ? C.scan.planetRange : C.scan.anomalyRange)) * view.scale * 0.55;
  const prog = sc.progress;
  // Expanding pulse ring.
  const pulse = (state.time * 0.9) % 1;
  ctx.strokeStyle = `rgba(110, 231, 255, ${0.5 * (1 - pulse)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, rr2 * (0.6 + 0.4 * pulse), 0, TAU);
  ctx.stroke();
  // Progress arc.
  ctx.strokeStyle = '#6ee7ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, rr2, -Math.PI / 2, -Math.PI / 2 + prog * TAU);
  ctx.stroke();
  // Faint full circle.
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(p.x, p.y, rr2, 0, TAU);
  ctx.stroke();
  text(ctx, `SCANNING ${body.name} — ${Math.floor(prog * 100)}%`, p.x, p.y - rr2 - 10, '700 12px system-ui, sans-serif', C.ui.cyan, 'center');
}

function drawScanHints(ctx, state, view) {
  // Dashed scan-range circle around any unscanned planet in reach.
  const ship = state.ship;
  for (const p of state.planets) {
    if (p.scanned) continue;
    const d = Math.hypot(ship.x - p.x, ship.y - p.y);
    const rr2 = p.radius + C.scan.planetRange;
    if (d < rr2 * 1.6) {
      const pos = worldToScreen(view, state, p.x, p.y);
      ctx.strokeStyle = 'rgba(110, 231, 255, 0.35)';
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rr2 * view.scale, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (d < rr2) {
        text(ctx, 'HOLD E TO SCAN', pos.x, pos.y + rr2 * view.scale + 18, '700 11px system-ui, sans-serif', C.ui.cyan, 'center');
      }
    }
  }
}

function drawNavLine(ctx, state, view) {
  const nav = state.navTarget;
  if (!nav) return;
  const body = nav.kind === 'planet'
    ? state.planets.find((p) => p.id === nav.id)
    : nav.kind === 'anomaly'
      ? state.anomalies.find((a) => a.id === nav.id)
      : state.station;
  if (!body) return;
  const a = worldToScreen(view, state, state.ship.x, state.ship.y);
  const b = worldToScreen(view, state, body.x, body.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.55)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Target diamond.
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#6ee7ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(-8, -8, 16, 16);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// HUD (screen space)
// ---------------------------------------------------------------------------

function drawLeftPanel(ctx, state, view) {
  const x = 16;
  const y = 14;
  const w = 236;
  panel(ctx, x, y, w, 132, 10);
  text(ctx, 'SS WAYFINDER', x + 12, y + 20, '700 13px system-ui, sans-serif', C.ui.cyan);
  const fuelFrac = state.ship.fuel / 100;
  const hullFrac = state.ship.hull / 100;
  const fuelColour = fuelFrac > 0.5 ? '#ffb454' : fuelFrac > 0.25 ? '#ff8a3c' : '#ff6b5e';
  bar(ctx, x + 12, y + 38, w - 24, 11, fuelFrac, fuelColour, 'FUEL', `${Math.ceil(state.ship.fuel)}`);
  const hullColour = hullFrac > 0.5 ? '#7ee2a0' : hullFrac > 0.25 ? '#ffb454' : '#ff6b5e';
  bar(ctx, x + 12, y + 66, w - 24, 11, hullFrac, hullColour, 'HULL', `${Math.ceil(state.ship.hull)}`);
  text(ctx, `SALVAGE  ${state.salvage} cr`, x + 12, y + 100, '600 13px system-ui, sans-serif', C.ui.amber);
  text(ctx, `SURVEY  ${surveyCount(state)}/${surveyTotal(state)}  ·  ${fmtTime(state.elapsed)}`, x + 12, y + 122, '600 13px system-ui, sans-serif', C.ui.text);
  if (state.ship.fuel < 25 && state.screen === 'playing') {
    const blink = 0.5 + 0.5 * Math.sin(state.time * 6);
    text(ctx, '⚠ LOW FUEL — FIND A CELL OR DOCK', x + w / 2, y + 156, `700 12px system-ui, sans-serif`, `rgba(255, 107, 94, ${blink})`, 'center');
  }
  if (state.docked && state.screen === 'playing') {
    text(ctx, 'DOCKED AT KESTREL ANCHORAGE', x + w / 2, y + 156, '700 12px system-ui, sans-serif', C.ui.green, 'center');
  }
}

function drawLogPanel(ctx, state, view) {
  const w = 300;
  const x = view.w - w - 16;
  const y = 14;
  const entries = state.log.slice(-6).reverse();
  const lineH = 15;
  let h = 34;
  ctx.font = '12px system-ui, sans-serif';
  const wrapped = entries.map((e) => {
    const lines = wrapText(ctx, e.text, w - 28);
    return { e, lines };
  });
  for (const { lines } of wrapped) h += 18 + lines.length * lineH + 8;
  if (entries.length === 0) h = 76;
  panel(ctx, x, y, w, h, 10);
  text(ctx, 'DISCOVERY LOG', x + 12, y + 20, '700 12px system-ui, sans-serif', C.ui.cyan);
  if (entries.length === 0) {
    text(ctx, 'No discoveries yet.', x + 12, y + 44, '12px system-ui, sans-serif', C.ui.textDim);
    text(ctx, 'Fly to a planet and hold E to scan.', x + 12, y + 62, '12px system-ui, sans-serif', C.ui.textDim);
    return;
  }
  let cy = y + 40;
  for (const { e, lines } of wrapped) {
    text(ctx, e.name, x + 12, cy, '700 12px system-ui, sans-serif', C.ui.text);
    text(ctx, `+${e.salvage} cr`, x + w - 12, cy, '700 12px system-ui, sans-serif', C.ui.amber, 'right');
    cy += lineH;
    for (const line of lines) {
      text(ctx, line, x + 12, cy, '12px system-ui, sans-serif', C.ui.textDim);
      cy += lineH;
    }
    cy += 8;
  }
}

function drawNavReadout(ctx, state, view) {
  const nav = state.navTarget;
  if (!nav) return;
  const body = nav.kind === 'planet'
    ? state.planets.find((p) => p.id === nav.id)
    : nav.kind === 'anomaly'
      ? state.anomalies.find((a) => a.id === nav.id)
      : state.station;
  if (!body) return;
  const d = Math.hypot(state.ship.x - body.x, state.ship.y - body.y);
  const label = `▸ ${body.name} — ${Math.round(d / 10)} km${nav.kind === 'planet' && body.scanned ? ' · SURVEYED' : ''}`;
  ctx.font = '600 13px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 28;
  panel(ctx, view.w / 2 - w / 2, 14, w, 30, 15);
  text(ctx, label, view.w / 2, 34, '600 13px system-ui, sans-serif', C.ui.cyan, 'center');
}

function drawMinimap(ctx, state, view) {
  const size = 190;
  const x = 16;
  const y = view.h - size - 16;
  const scale = size / C.world.width;
  panel(ctx, x, y, size, size + 22, 10);
  text(ctx, 'KESTREL REACH', x + size / 2, y + size + 14, '700 10px system-ui, sans-serif', C.ui.textDim, 'center');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 4, size - 8, size - 8);
  ctx.clip();
  // Star.
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(x + 4 + (C.world.cx * scale), y + 4 + (C.world.cy * scale), 4, 0, TAU);
  ctx.fill();
  // Belt.
  ctx.strokeStyle = 'rgba(200, 180, 140, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x + 4 + C.world.cx * scale, y + 4 + C.world.cy * scale, ((C.belt.inner + C.belt.outer) / 2) * scale, 0, TAU);
  ctx.stroke();
  // Planets.
  for (const p of state.planets) {
    const px = x + 4 + p.x * scale;
    const py = y + 4 + p.y * scale;
    if (!p.scanned) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 3 + p.orbitRadius);
      ctx.globalAlpha = pulse;
    }
    ctx.fillStyle = p.colours.mid;
    ctx.beginPath();
    ctx.arc(px, py, p.scanned ? 3 : 4.5, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Anomalies (only once revealed or scanned).
  for (const a of state.anomalies) {
    if (!state.anomaliesRevealed && !a.scanned) continue;
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(x + 4 + a.x * scale, y + 4 + a.y * scale, 3, 0, TAU);
    ctx.fill();
  }
  // Station.
  ctx.fillStyle = '#7ee2a0';
  ctx.fillRect(x + 4 + state.station.x * scale - 3, y + 4 + state.station.y * scale - 3, 6, 6);
  // Nav target ring.
  if (state.navTarget) {
    const body = state.navTarget.kind === 'planet'
      ? state.planets.find((p) => p.id === state.navTarget.id)
      : state.navTarget.kind === 'anomaly'
        ? state.anomalies.find((a) => a.id === state.navTarget.id)
        : state.station;
    if (body) {
      ctx.strokeStyle = '#6ee7ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + 4 + body.x * scale, y + 4 + body.y * scale, 7, 0, TAU);
      ctx.stroke();
    }
  }
  // Ship.
  const sx = x + 4 + state.ship.x * scale;
  const sy = y + 4 + state.ship.y * scale;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Viewport box.
  const vw = view.w / view.scale * scale;
  const vh = view.h / view.scale * scale;
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 4 + (state.camera.x - view.w / view.scale / 2) * scale, y + 4 + (state.camera.y - view.h / view.scale / 2) * scale, vw, vh);
  ctx.restore();
}

function drawButtons(ctx, state, view, ui) {
  for (const b of getButtons(view)) {
    const hover = ui.hoverButton === b.id;
    rr(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = hover ? 'rgba(110, 231, 255, 0.25)' : C.ui.panel;
    ctx.fill();
    ctx.strokeStyle = C.ui.panelBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    let label = b.label;
    if (b.id === 'pause') label = state.screen === 'paused' ? '▶ Resume' : '❚❚ Pause';
    if (b.id === 'mute') label = ui.muted ? '♪ Muted' : '♪ Sound';
    text(ctx, label, b.x + b.w / 2, b.y + 20, '600 12px system-ui, sans-serif', hover ? '#ffffff' : C.ui.text, 'center');
  }
  text(ctx, 'WASD thrust · E scan · P pause · M mute · R restart', view.w - 16, view.h - 56, '11px system-ui, sans-serif', C.ui.textDim, 'right');
}

function drawPopup(ctx, state, view) {
  const pop = state.popup;
  if (!pop) return;
  const age = pop.until - state.time;
  const alpha = age < 0.8 ? age / 0.8 : 1;
  const w = 460;
  const h = 96;
  const x = view.w / 2 - w / 2;
  const y = 64;
  ctx.save();
  ctx.globalAlpha = alpha;
  panel(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(110, 231, 255, 0.15)';
  ctx.fillRect(x, y, 4, h);
  text(ctx, '✦ DISCOVERY — ' + pop.title, x + 18, y + 28, '700 15px system-ui, sans-serif', C.ui.cyan);
  text(ctx, pop.lines[0], x + 18, y + 52, '13px system-ui, sans-serif', C.ui.text);
  text(ctx, pop.lines[1], x + 18, y + 76, '700 13px system-ui, sans-serif', C.ui.amber);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function drawTitle(ctx, state, view) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  text(ctx, 'STARFALL SURVEY', cx, 168, '800 58px system-ui, sans-serif', '#eaf7ff', 'center');
  text(ctx, 'STARFALL SURVEY', cx, 168, '800 58px system-ui, sans-serif', 'rgba(110,231,255,0.25)', 'center');
  ctx.save();
  ctx.shadowColor = '#6ee7ff';
  ctx.shadowBlur = 24;
  text(ctx, 'STARFALL SURVEY', cx, 168, '800 58px system-ui, sans-serif', '#eaf7ff', 'center');
  ctx.restore();
  text(ctx, 'Chart the uncharted Kestrel Reach  ·  Survey ship SS Wayfinder', cx, 202, '15px system-ui, sans-serif', C.ui.textDim, 'center');

  // How to play.
  const w = 560;
  const x = cx - w / 2;
  const y = 250;
  panel(ctx, x, y, w, 196, 12);
  text(ctx, 'HOW TO PLAY', cx, y + 28, '700 13px system-ui, sans-serif', C.ui.cyan, 'center');
  const lines = [
    'WASD / Arrow keys — thrust (fuel burns only while you burn)',
    'E or Space — hold to scan a planet when you are close',
    'Click a planet — set it as your nav target',
    'Dock at Kestrel Anchorage to refuel and repair',
    'Survey all 6 planets, then return home to finish',
    'Watch your fuel and hull — asteroids hurt, the star burns',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, cx, y + 56 + i * 22, '13px system-ui, sans-serif', C.ui.text, 'center');
  });

  const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
  text(ctx, 'CLICK OR PRESS ENTER TO LAUNCH', cx, 500, `700 16px system-ui, sans-serif`, `rgba(255, 180, 84, ${pulse})`, 'center');
  if (state.best > 0) {
    text(ctx, `Best score: ${state.best}`, cx, 532, '13px system-ui, sans-serif', C.ui.textDim, 'center');
  }
  // Survey manifest.
  const names = state.planets.map((p) => p.name).join('  ·  ');
  text(ctx, names, cx, view.h - 28, '12px system-ui, sans-serif', C.ui.textDim, 'center');
}

function drawPaused(ctx, state, view) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.6)';
  ctx.fillRect(0, 0, view.w, view.h);
  text(ctx, 'PAUSED', view.w / 2, view.h / 2 - 10, '800 44px system-ui, sans-serif', '#eaf7ff', 'center');
  text(ctx, 'Press P or click Resume to keep flying', view.w / 2, view.h / 2 + 30, '14px system-ui, sans-serif', C.ui.textDim, 'center');
}

function drawEnd(ctx, state, view, won) {
  ctx.fillStyle = won ? 'rgba(4, 18, 12, 0.62)' : 'rgba(20, 6, 8, 0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  const title = won ? 'SURVEY COMPLETE' : 'MISSION LOST';
  const colour = won ? '#7ee2a0' : '#ff6b5e';
  text(ctx, title, cx, 150, '800 46px system-ui, sans-serif', colour, 'center');
  const sub = won
    ? 'All six worlds charted. The Wayfinder comes home.'
    : state.loseReason === 'fuel'
      ? 'Out of fuel — the Wayfinder drifts silent among the stars.'
      : 'Hull breached — the Wayfinder is gone.';
  text(ctx, sub, cx, 186, '15px system-ui, sans-serif', C.ui.text, 'center');

  // Stats.
  const w = 520;
  const x = cx - w / 2;
  const y = 220;
  panel(ctx, x, y, w, 150, 12);
  const rows = won
    ? [
        ['Salvage earned', `${state.salvage} cr`],
        ['Time bonus', `+${state.timeBonus} cr`],
        ['Mission time', fmtTime(state.elapsed)],
        ['TOTAL SCORE', `${state.score}`],
      ]
    : [
        ['Planets surveyed', `${surveyCount(state)} / ${surveyTotal(state)}`],
        ['Salvage earned', `${state.salvage} cr`],
        ['Mission time', fmtTime(state.elapsed)],
        ['Discoveries', `${state.log.length}`],
      ];
  rows.forEach(([label, value], i) => {
    const ry = y + 34 + i * 30;
    const isTotal = label === 'TOTAL SCORE';
    text(ctx, label, x + 22, ry, `${isTotal ? '800' : '600'} 14px system-ui, sans-serif`, isTotal ? C.ui.amber : C.ui.textDim);
    text(ctx, value, x + w - 22, ry, `${isTotal ? '800' : '700'} ${isTotal ? '18' : '14'}px system-ui, sans-serif`, isTotal ? C.ui.amber : C.ui.text, 'right');
  });

  // Full discovery log.
  const logY = y + 176;
  const logH = Math.min(240, 34 + state.log.length * 22);
  panel(ctx, x, logY, w, logH, 12);
  text(ctx, 'DISCOVERY LOG', cx, logY + 24, '700 12px system-ui, sans-serif', C.ui.cyan, 'center');
  if (state.log.length === 0) {
    text(ctx, 'No discoveries were made.', cx, logY + 52, '13px system-ui, sans-serif', C.ui.textDim, 'center');
  } else {
    state.log.forEach((e, i) => {
      text(ctx, `${e.name} — ${e.text}`, cx, logY + 50 + i * 22, '12px system-ui, sans-serif', C.ui.text, 'center');
    });
  }
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
  text(ctx, 'PRESS R OR CLICK TO FLY AGAIN', cx, logY + logH + 40, `700 15px system-ui, sans-serif`, `rgba(255, 180, 84, ${pulse})`, 'center');
  if (state.best > 0) {
    text(ctx, `Best score: ${state.best}`, cx, logY + logH + 66, '13px system-ui, sans-serif', C.ui.textDim, 'center');
  }
}

// ---------------------------------------------------------------------------
// Top-level render
// ---------------------------------------------------------------------------

export function render(ctx, state, view, ui) {
  ctx.save();
  ctx.clearRect(0, 0, view.w, view.h);
  drawBackground(ctx, state, view);
  drawNebulae(ctx, state, view);
  drawStarfield(ctx, state, view);
  drawOrbitRings(ctx, state, view);
  drawStar(ctx, state, view);
  drawAnomalies(ctx, state, view);
  drawFuelCells(ctx, state, view);
  drawAsteroids(ctx, state, view);
  for (const p of state.planets) drawPlanet(ctx, state, view, p);
  drawStation(ctx, state, view);
  drawParticles(ctx, state, view);
  drawShip(ctx, state, view);
  drawScan(ctx, state, view);
  drawScanHints(ctx, state, view);
  drawNavLine(ctx, state, view);

  if (state.screen === 'playing' || state.screen === 'paused') {
    drawLeftPanel(ctx, state, view);
    drawLogPanel(ctx, state, view);
    drawNavReadout(ctx, state, view);
    drawMinimap(ctx, state, view);
    drawButtons(ctx, state, view, ui);
    drawPopup(ctx, state, view);
  }
  if (state.screen === 'title') drawTitle(ctx, state, view);
  if (state.screen === 'paused') drawPaused(ctx, state, view);
  if (state.screen === 'won') drawEnd(ctx, state, view, true);
  if (state.screen === 'lost') drawEnd(ctx, state, view, false);
  ctx.restore();
}
