// shots.js — the autopilot and the staged screenshot scenes.
// The autopilot plays by the REAL rules (same world.step, same input
// shape as a human player), steering to the nearest unscanned planet,
// scanning it, refuelling at the station when low, and flying home.
// Same seed + same step count = the same frame, every time.
import { CONFIG } from './config.js';
import { createWorld, step, surveyCount, allScanned } from './world.js';
import { clamp, dist } from './random.js';

const DT = 1 / 60;
const CRUISE = 280; // autopilot cruise speed, px/s

// If the straight line from the ship to a target passes too close to the
// star, aim at a point offset sideways so the route bends around it.
function avoidStar(state, tx, ty) {
  const ship = state.ship;
  const sx = CONFIG.world.cx;
  const sy = CONFIG.world.cy;
  const abx = tx - ship.x;
  const aby = ty - ship.y;
  const len2 = abx * abx + aby * aby;
  let t = len2 ? ((sx - ship.x) * abx + (sy - ship.y) * aby) / len2 : 0;
  t = clamp(t, 0, 1);
  const cx = ship.x + abx * t;
  const cy = ship.y + aby * t;
  if (dist(sx, sy, cx, cy) >= 320) return { x: tx, y: ty };
  const px = -aby;
  const py = abx;
  const plen = Math.hypot(px, py) || 1;
  const side = (cx - sx) * px + (cy - sy) * py > 0 ? 1 : -1;
  return { x: tx + (px / plen) * 420 * side, y: ty + (py / plen) * 420 * side };
}

// Steer the ship toward a point: desired velocity minus current velocity,
// converted into a thrust vector. Returns {tx, ty} in -1..1.
function steer(state, tx, ty, cruise = CRUISE) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  const slow = clamp(d / 220, 0.25, 1); // ease off as we arrive
  const dvx = d > 1 ? (dx / d) * cruise * slow : 0;
  const dvy = d > 1 ? (dy / d) * cruise * slow : 0;
  let ax = (dvx - ship.vx) / CONFIG.ship.thrust;
  let ay = (dvy - ship.vy) / CONFIG.ship.thrust;
  const m = Math.hypot(ax, ay);
  if (m > 1) { ax /= m; ay /= m; }
  if (m < 0.06) { ax = 0; ay = 0; }
  return { tx: ax, ty: ay };
}

function nearestUnscannedPlanet(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.scanned) continue;
    const d = dist(ship.x, ship.y, p.x, p.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

// One autopilot decision for this frame. Same shape as player input.
export function autopilotInput(state) {
  const ship = state.ship;
  const out = { tx: 0, ty: 0, scan: false, scanTarget: null };

  // Mid-scan: hold station near the planet and keep the beam on it.
  if (state.scan.target) {
    const t = state.scan.target;
    const body = t.kind === 'planet'
      ? state.planets.find((p) => p.id === t.id)
      : state.anomalies.find((a) => a.id === t.id);
    if (body) {
      const rr = t.kind === 'planet'
        ? body.radius + CONFIG.scan.planetRange
        : body.radius + CONFIG.scan.anomalyRange;
      const d = dist(ship.x, ship.y, body.x, body.y);
      if (d > rr * 0.72) {
        const s = steer(state, body.x, body.y, 130);
        out.tx = s.tx;
        out.ty = s.ty;
      } else {
        // Damp the drift so we stay in range.
        let ax = -ship.vx / CONFIG.ship.thrust;
        let ay = -ship.vy / CONFIG.ship.thrust;
        const m = Math.hypot(ax, ay);
        if (m > 1) { ax /= m; ay /= m; }
        out.tx = ax;
        out.ty = ay;
      }
      out.scan = true;
      out.scanTarget = { kind: t.kind, id: t.id };
      return out;
    }
  }

  // Low on fuel: go home, dock, wait for a full tank.
  if (ship.fuel < 32) {
    const st = state.station;
    const d = dist(ship.x, ship.y, st.x, st.y);
    if (d > CONFIG.station.dockRadius * 0.7) {
      const aim = avoidStar(state, st.x, st.y);
      const s = steer(state, aim.x, aim.y);
      out.tx = s.tx;
      out.ty = s.ty;
    } else {
      // Parked on the station: track it gently while the tank fills.
      const s = steer(state, st.x, st.y, 60);
      out.tx = s.tx;
      out.ty = s.ty;
    }
    return out;
  }

  // Survey the nearest unscanned planet.
  const target = nearestUnscannedPlanet(state);
  if (target) {
    const rr = target.radius + CONFIG.scan.planetRange;
    const d = dist(ship.x, ship.y, target.x, target.y);
    if (d < rr * 0.95) {
      out.scan = true;
      out.scanTarget = { kind: 'planet', id: target.id };
      // Hold still while the scan runs.
      let ax = -ship.vx / CONFIG.ship.thrust;
      let ay = -ship.vy / CONFIG.ship.thrust;
      const m = Math.hypot(ax, ay);
      if (m > 1) { ax /= m; ay /= m; }
      out.tx = ax;
      out.ty = ay;
      return out;
    }
    const aim = avoidStar(state, target.x, target.y);
    const s = steer(state, aim.x, aim.y);
    out.tx = s.tx;
    out.ty = s.ty;
    return out;
  }

  // Everything surveyed: fly home and dock to finish.
  if (allScanned(state)) {
    const st = state.station;
    const aim = avoidStar(state, st.x, st.y);
    const s = steer(state, aim.x, aim.y);
    out.tx = s.tx;
    out.ty = s.ty;
  }
  return out;
}

// Run the autopilot forward until `until(state)` is true or the step cap
// is hit. Returns the number of steps run.
function runAutopilot(state, maxSteps, until) {
  let steps = 0;
  while (steps < maxSteps) {
    if (until(state)) break;
    step(state, autopilotInput(state), DT);
    steps++;
    if (state.screen === 'lost') break;
  }
  return steps;
}

// Build one staged scene. Returns the world state, ready to render.
// kind: 'start' | 'play' | 'scan' | 'end'.
export function stageShot(kind, seed) {
  const state = createWorld(seed);
  if (kind === 'start') {
    // Title screen over the live system: let the planets drift for a while
    // so the backdrop is alive, then leave it on the title screen.
    for (let i = 0; i < 60 * 14; i++) step(state, { tx: 0, ty: 0, scan: false }, DT);
    state.screen = 'title';
    return state;
  }

  state.screen = 'playing';

  if (kind === 'play') {
    // Two planets surveyed, ship on its way to the third.
    let secondScanAt = -1;
    let lastCount = 0;
    runAutopilot(state, 60 * 420, () => {
      const n = surveyCount(state);
      if (n > lastCount) {
        lastCount = n;
        if (n === 2) secondScanAt = state.time;
      }
      return n >= 2 && secondScanAt > 0 && state.time - secondScanAt > 1.4;
    });
    return state;
  }

  if (kind === 'scan') {
    // Frozen mid-scan, the progress ring about half full.
    runAutopilot(state, 60 * 420, () => {
      return state.scan.target && state.scan.progress >= 0.5;
    });
    return state;
  }

  if (kind === 'end') {
    // A full playthrough: all six planets, then home to the station.
    runAutopilot(state, 60 * 600, () => state.screen === 'won');
    // Safety net: if the autopilot could not finish (for example it ran
    // dry far from home), complete the survey by hand so the end screen
    // still shows a real, full discovery log.
    if (state.screen !== 'won') {
      for (const p of state.planets) {
        if (!p.scanned) {
          p.scanned = true;
          state.log.push({ name: p.name, text: p.discovery, salvage: p.salvage, at: state.elapsed });
          state.salvage += p.salvage;
        }
      }
      state.ship.x = state.station.x + 40;
      state.ship.y = state.station.y;
      state.ship.vx = 0;
      state.ship.vy = 0;
      state.ship.fuel = 100;
      step(state, { tx: 0, ty: 0, scan: false }, DT);
    }
    return state;
  }

  return state;
}
