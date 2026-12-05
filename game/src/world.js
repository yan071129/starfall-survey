// world.js — pure game rules and state for STARFALL SURVEY.
// No drawing, no browser APIs, no Math.random: every random choice comes
// from the seeded RNG, so the same seed always builds the same system and
// the autopilot in shots.js can replay it exactly.
// step(state, input, dt) advances the simulation and returns event flags
// that main.js turns into sounds and UI feedback.
import { CONFIG } from './config.js';
import { mulberry32, range, int, angle, clamp, dist } from './random.js';

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

// Build the per-planet surface detail once, from the seed, so a planet
// looks the same in every frame. Coordinates are in the planet's local
// unit circle; render.js scales them by the planet radius.
function makePlanetDetail(rng, kind, radius) {
  const d = { craters: [], blobs: [], bands: [], wisps: [] };
  if (kind === 'ember' || kind === 'ruins') {
    for (let i = 0; i < 9; i++) {
      d.craters.push({ x: range(rng, -0.6, 0.6), y: range(rng, -0.6, 0.6), r: range(rng, 0.06, 0.2) });
    }
    for (let i = 0; i < 5; i++) {
      d.wisps.push({ x: range(rng, -0.7, 0.7), y: range(rng, -0.7, 0.7), r: range(rng, 0.25, 0.5), a: range(rng, 0.05, 0.14) });
    }
  }
  if (kind === 'ice') {
    for (let i = 0; i < 7; i++) {
      d.wisps.push({ x: range(rng, -0.7, 0.7), y: range(rng, -0.7, 0.7), r: range(rng, 0.2, 0.45), a: range(rng, 0.08, 0.2) });
    }
    // Long cracks across the ice.
    for (let i = 0; i < 5; i++) {
      const a0 = angle(rng);
      d.bands.push({ a: a0, len: range(rng, 0.5, 1.1), w: range(rng, 0.015, 0.04) });
    }
  }
  if (kind === 'gas') {
    // Horizontal bands, each a fractional offset down the disc.
    for (let i = 0; i < 8; i++) {
      d.bands.push({ y: range(rng, -0.85, 0.85), h: range(rng, 0.06, 0.16), shade: range(rng, -0.25, 0.3) });
    }
    d.bands.push({ y: range(rng, -0.3, 0.3), h: range(rng, 0.14, 0.2), shade: 0.35 }); // storm spot band
    for (let i = 0; i < 4; i++) {
      d.wisps.push({ x: range(rng, -0.6, 0.6), y: range(rng, -0.6, 0.6), r: range(rng, 0.15, 0.3), a: range(rng, 0.06, 0.12) });
    }
  }
  if (kind === 'jungle') {
    for (let i = 0; i < 10; i++) {
      d.blobs.push({ x: range(rng, -0.65, 0.65), y: range(rng, -0.65, 0.65), r: range(rng, 0.12, 0.34) });
    }
    for (let i = 0; i < 5; i++) {
      d.wisps.push({ x: range(rng, -0.7, 0.7), y: range(rng, -0.7, 0.7), r: range(rng, 0.2, 0.4), a: range(rng, 0.06, 0.12) });
    }
  }
  if (kind === 'ocean') {
    for (let i = 0; i < 8; i++) {
      d.wisps.push({ x: range(rng, -0.7, 0.7), y: range(rng, -0.7, 0.7), r: range(rng, 0.25, 0.55), a: range(rng, 0.05, 0.13) });
    }
    for (let i = 0; i < 4; i++) {
      d.blobs.push({ x: range(rng, -0.6, 0.6), y: range(rng, -0.6, 0.6), r: range(rng, 0.08, 0.2) });
    }
  }
  return d;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const C = CONFIG;
  const cx = C.world.cx;
  const cy = C.world.cy;

  const planets = C.planets.map((p) => {
    const a0 = angle(rng);
    return {
      ...p,
      angle: a0,
      x: cx + Math.cos(a0) * p.orbitRadius,
      y: cy + Math.sin(a0) * p.orbitRadius,
      scanned: false,
      detail: makePlanetDetail(rng, p.kind, p.radius),
      spin: range(rng, -0.05, 0.05),
    };
  });

  const station = {
    ...C.station,
    angle: angle(rng),
    x: 0, y: 0,
    spin: 0.2,
  };
  station.x = cx + Math.cos(station.angle) * station.orbitRadius;
  station.y = cy + Math.sin(station.angle) * station.orbitRadius;

  const anomalies = C.anomalies.map((a) => {
    const a0 = angle(rng);
    return {
      ...a,
      angle: a0,
      x: cx + Math.cos(a0) * a.orbitRadius,
      y: cy + Math.sin(a0) * a.orbitRadius,
      scanned: false,
      phase: range(rng, 0, Math.PI * 2),
    };
  });

  const asteroids = [];
  for (let i = 0; i < C.belt.count; i++) {
    const a0 = angle(rng);
    const orbitRadius = range(rng, C.belt.inner, C.belt.outer);
    const r = range(rng, C.belt.minR, C.belt.maxR);
    const verts = [];
    const n = int(rng, 7, 10);
    for (let v = 0; v < n; v++) verts.push(range(rng, 0.7, 1.15));
    asteroids.push({
      angle: a0,
      orbitRadius,
      orbitSpeed: range(rng, 0.014, 0.03) * (1500 / orbitRadius), // inner rock orbits faster
      r,
      verts,
      rot: angle(rng),
      rotSpeed: range(rng, -0.6, 0.6),
      x: cx + Math.cos(a0) * orbitRadius,
      y: cy + Math.sin(a0) * orbitRadius,
    });
  }

  const fuelCells = [];
  for (let i = 0; i < C.fuelCells.count; i++) {
    const a0 = angle(rng);
    const orbitRadius = range(rng, 420, 2500);
    fuelCells.push({
      x: cx + Math.cos(a0) * orbitRadius,
      y: cy + Math.sin(a0) * orbitRadius,
      vx: 0, vy: 0,
      phase: range(rng, 0, Math.PI * 2),
      taken: false,
    });
  }

  // Parallax starfield: positions live on a tile that wraps around the
  // camera, so the sky never runs out no matter how far you fly.
  const starfield = C.starfield.map((layer) => {
    const stars = [];
    for (let i = 0; i < layer.count; i++) {
      stars.push({
        x: range(rng, 0, 2400), y: range(rng, 0, 1600),
        r: range(rng, 0.6, layer.size),
        tw: range(rng, 0, Math.PI * 2),
        twSpeed: range(rng, 0.4, 1.6),
      });
    }
    return { ...layer, stars };
  });

  // The ship starts docked beside the home station.
  const ship = {
    x: station.x + 90,
    y: station.y + 40,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: C.ship.startFuel,
    hull: C.ship.startHull,
  };

  return {
    seed,
    rng, // runtime randomness (particles); seeded, so replays stay exact
    time: 0,
    elapsed: 0,
    screen: 'title', // title | playing | paused | won | lost
    loseReason: null, // 'fuel' | 'hull'
    loseTimer: 0,
    ship,
    planets,
    station,
    anomalies,
    anomaliesRevealed: false,
    asteroids,
    fuelCells,
    starfield,
    particles: [],
    thrustAcc: 0,
    log: [], // {name, text, salvage, at}
    popup: null, // {title, lines, salvage, until}
    scan: { target: null, progress: 0 }, // target: {kind, id}
    salvage: 0,
    score: 0,
    timeBonus: 0,
    invuln: 0,
    docked: false,
    navTarget: null, // {kind: 'planet'|'station'|'anomaly', id}
    camera: { x: ship.x, y: ship.y },
    thrusting: false,
    lowFuelWarned: false,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function surveyCount(state) {
  return state.planets.filter((p) => p.scanned).length;
}

export function surveyTotal(state) {
  return state.planets.length;
}

export function allScanned(state) {
  return surveyCount(state) === surveyTotal(state);
}

function bodyById(state, kind, id) {
  if (kind === 'planet') return state.planets.find((p) => p.id === id);
  if (kind === 'anomaly') return state.anomalies.find((a) => a.id === id);
  if (kind === 'station') return state.station;
  return null;
}

function scanRangeOf(body, kind) {
  if (kind === 'planet') return body.radius + CONFIG.scan.planetRange;
  return CONFIG.scan.anomalyRange + body.radius;
}

function scanTimeOf(kind) {
  return kind === 'planet' ? CONFIG.scan.planetTime : CONFIG.scan.anomalyTime;
}

// Nearest scannable body inside scan range of the ship (or null).
function nearestScannable(state) {
  const s = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.scanned) continue;
    const d = dist(s.x, s.y, p.x, p.y) - (p.radius + CONFIG.scan.planetRange);
    if (d < 0 && d < bestD) { bestD = d; best = { kind: 'planet', id: p.id, body: p }; }
  }
  for (const a of state.anomalies) {
    if (a.scanned) continue;
    const d = dist(s.x, s.y, a.x, a.y) - (a.radius + CONFIG.scan.anomalyRange);
    if (d < 0 && d < bestD) { bestD = d; best = { kind: 'anomaly', id: a.id, body: a }; }
  }
  return best;
}

// Click-picking: the nearest named body within a tolerance of a world point.
export function pickTarget(state, wx, wy) {
  let best = null;
  let bestD = Infinity;
  const consider = (kind, id, x, y, r) => {
    const d = dist(wx, wy, x, y) - (r + 30);
    if (d < 0 && d < bestD) { bestD = d; best = { kind, id }; }
  };
  for (const p of state.planets) consider('planet', p.id, p.x, p.y, p.radius);
  for (const a of state.anomalies) consider('anomaly', a.id, a.x, a.y, a.radius + 10);
  consider('station', 'station', state.station.x, state.station.y, state.station.radius + 10);
  return best;
}

function spawnParticles(state, x, y, n, colour, speed, life, size) {
  for (let i = 0; i < n; i++) {
    if (state.particles.length > 420) return;
    const a = angle(state.rng);
    const sp = range(state.rng, speed * 0.3, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: range(state.rng, life * 0.5, life),
      maxLife: life,
      size: range(state.rng, size * 0.6, size * 1.4),
      colour,
    });
  }
}

function logDiscovery(state, name, text, salvage) {
  state.log.push({ name, text, salvage, at: state.elapsed });
  state.salvage += salvage;
  state.popup = {
    title: name,
    lines: [text, `Salvage +${salvage}`],
    salvage,
    until: state.time + 4.2,
  };
}

function completeScan(state, events) {
  const t = state.scan.target;
  if (!t) return;
  const body = bodyById(state, t.kind, t.id);
  if (!body || body.scanned) { state.scan.target = null; state.scan.progress = 0; return; }
  body.scanned = true;
  logDiscovery(state, body.name, body.discovery, body.salvage);
  events.push({ type: 'scanComplete', kind: t.kind, id: t.id, name: body.name, salvage: body.salvage });
  spawnParticles(state, body.x, body.y, 26, '#6ee7ff', 120, 0.9, 2.4);
  // Special discovery effects: the find changes the next move.
  if (t.kind === 'planet' && body.effect === 'fuelCache') {
    for (let i = 0; i < 3; i++) {
      const a = angle(state.rng);
      const d = 130 + i * 55;
      state.fuelCells.push({
        x: body.x + Math.cos(a) * d,
        y: body.y + Math.sin(a) * d,
        vx: 0, vy: 0,
        phase: range(state.rng, 0, Math.PI * 2),
        taken: false,
      });
    }
    events.push({ type: 'fuelCache', id: t.id });
  }
  if (t.kind === 'planet' && body.effect === 'revealAnomaly') {
    state.anomaliesRevealed = true;
    events.push({ type: 'anomalyRevealed' });
  }
  state.scan.target = null;
  state.scan.progress = 0;
}

// ---------------------------------------------------------------------------
// The step
// ---------------------------------------------------------------------------

// input: { tx, ty, scan, scanTarget } — thrust vector (-1..1), scan held,
// and an optional {kind, id} the player is holding the mouse on.
// Returns an array of event flags for sounds and UI.
export function step(state, input, dt) {
  const events = [];
  const C = CONFIG;
  state.time += dt;
  if (state.screen === 'playing') state.elapsed += dt;
  if (state.invuln > 0) state.invuln -= dt;
  if (state.popup && state.time > state.popup.until) state.popup = null;

  // --- Orbits ---------------------------------------------------------------
  for (const p of state.planets) {
    p.angle += p.orbitSpeed * dt;
    p.x = C.world.cx + Math.cos(p.angle) * p.orbitRadius;
    p.y = C.world.cy + Math.sin(p.angle) * p.orbitRadius;
  }
  const st = state.station;
  st.angle += st.orbitSpeed * dt;
  st.x = C.world.cx + Math.cos(st.angle) * st.orbitRadius;
  st.y = C.world.cy + Math.sin(st.angle) * st.orbitRadius;
  for (const a of state.anomalies) {
    a.angle += 0.004 * dt;
    a.x = C.world.cx + Math.cos(a.angle) * a.orbitRadius;
    a.y = C.world.cy + Math.sin(a.angle) * a.orbitRadius;
  }
  for (const ast of state.asteroids) {
    ast.angle += ast.orbitSpeed * dt;
    ast.rot += ast.rotSpeed * dt;
    ast.x = C.world.cx + Math.cos(ast.angle) * ast.orbitRadius;
    ast.y = C.world.cy + Math.sin(ast.angle) * ast.orbitRadius;
  }

  // --- Particles ------------------------------------------------------------
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-1.2 * dt);
    pt.vy *= Math.exp(-1.2 * dt);
  }

  // Title screen: the camera drifts slowly around the star; nothing else runs.
  if (state.screen === 'title') {
    const a = state.time * 0.05;
    state.camera.x = C.world.cx + Math.cos(a) * 700;
    state.camera.y = C.world.cy + Math.sin(a) * 500;
    return events;
  }
  if (state.screen !== 'playing') return events;

  const ship = state.ship;

  // --- Thrust ----------------------------------------------------------------
  let tx = input.tx || 0;
  let ty = input.ty || 0;
  const mag = Math.hypot(tx, ty);
  if (mag > 1) { tx /= mag; ty /= mag; }
  const wantThrust = mag > 0.05 && ship.fuel > 0;
  state.thrusting = wantThrust;
  if (wantThrust) {
    const m = Math.min(1, mag);
    ship.vx += tx * C.ship.thrust * m * dt;
    ship.vy += ty * C.ship.thrust * m * dt;
    ship.fuel = Math.max(0, ship.fuel - C.ship.fuelBurn * m * dt);
    if (ship.fuel <= 0) {
      ship.fuel = 0;
      events.push({ type: 'fuelEmpty' });
    }
    // Engine trail.
    state.thrustAcc += dt;
    const rate = 1 / 70; // a particle every ~14 ms
    while (state.thrustAcc >= rate) {
      state.thrustAcc -= rate;
      const back = ship.angle + Math.PI;
      const px = ship.x + Math.cos(back) * 16 + range(state.rng, -3, 3);
      const py = ship.y + Math.sin(back) * 16 + range(state.rng, -3, 3);
      state.particles.push({
        x: px, y: py,
        vx: Math.cos(back) * 90 + range(state.rng, -25, 25),
        vy: Math.sin(back) * 90 + range(state.rng, -25, 25),
        life: range(state.rng, 0.25, 0.5), maxLife: 0.5,
        size: range(state.rng, 1.5, 3), colour: '#ffb454',
      });
    }
  } else {
    state.thrustAcc = 0;
  }

  // Drag + soft speed cap.
  const dragF = Math.exp(-C.ship.drag * dt);
  ship.vx *= dragF;
  ship.vy *= dragF;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > C.ship.maxSpeed) {
    ship.vx *= C.ship.maxSpeed / speed;
    ship.vy *= C.ship.maxSpeed / speed;
  }

  // Face the velocity when moving; face the thrust while burning.
  if (wantThrust) {
    ship.angle = Math.atan2(ty, tx);
  } else if (speed > 30) {
    const target = Math.atan2(ship.vy, ship.vx);
    let d = target - ship.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    ship.angle += clamp(d, -6 * dt, 6 * dt);
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Keep the ship inside the system.
  ship.x = clamp(ship.x, 60, C.world.width - 60);
  ship.y = clamp(ship.y, 60, C.world.height - 60);

  // --- Star heat --------------------------------------------------------------
  const dStar = dist(ship.x, ship.y, C.world.cx, C.world.cy);
  if (dStar < C.star.dangerRadius) {
    ship.hull -= C.star.heatDps * dt;
    if (state.rng() < dt * 20) {
      spawnParticles(state, ship.x, ship.y, 1, '#ff8a3c', 60, 0.5, 2);
    }
    events.push({ type: 'heat' });
    if (ship.hull <= 0) {
      ship.hull = 0;
      return lose(state, events, 'hull');
    }
  }

  // --- Planet collisions (solid bodies) ---------------------------------------
  for (const p of state.planets) {
    const d = dist(ship.x, ship.y, p.x, p.y);
    const minD = p.radius + C.ship.radius;
    if (d < minD) {
      const nx = (ship.x - p.x) / (d || 1);
      const ny = (ship.y - p.y) / (d || 1);
      ship.x = p.x + nx * minD;
      ship.y = p.y + ny * minD;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.5 * vn * nx;
        ship.vy -= 1.5 * vn * ny;
        if (state.invuln <= 0) {
          ship.hull -= C.collision.planetDamage;
          state.invuln = C.ship.invulnAfterHit;
          spawnParticles(state, ship.x, ship.y, 14, '#ff6b5e', 130, 0.6, 2.4);
          events.push({ type: 'bump', damage: C.collision.planetDamage });
          if (ship.hull <= 0) {
            ship.hull = 0;
            return lose(state, events, 'hull');
          }
        }
      }
    }
  }

  // --- Asteroid collisions ------------------------------------------------------
  for (const ast of state.asteroids) {
    const d = dist(ship.x, ship.y, ast.x, ast.y);
    const minD = ast.r + C.ship.radius;
    if (d < minD) {
      const nx = (ship.x - ast.x) / (d || 1);
      const ny = (ship.y - ast.y) / (d || 1);
      ship.x = ast.x + nx * minD;
      ship.y = ast.y + ny * minD;
      ship.vx += nx * C.collision.knockback;
      ship.vy += ny * C.collision.knockback;
      if (state.invuln <= 0) {
        ship.hull -= C.collision.asteroidDamage;
        state.invuln = C.ship.invulnAfterHit;
        spawnParticles(state, ship.x, ship.y, 22, '#ffb454', 170, 0.7, 2.6);
        events.push({ type: 'hit', damage: C.collision.asteroidDamage });
        if (ship.hull <= 0) {
          ship.hull = 0;
          return lose(state, events, 'hull');
        }
      }
    }
  }

  // --- Fuel cells (magnet + collect) -------------------------------------------
  for (const cell of state.fuelCells) {
    if (cell.taken) continue;
    const d = dist(ship.x, ship.y, cell.x, cell.y);
    if (d < C.fuelCells.magnetRadius) {
      const pull = 260 * (1 - d / C.fuelCells.magnetRadius) + 60;
      cell.vx += ((ship.x - cell.x) / (d || 1)) * pull * dt;
      cell.vy += ((ship.y - cell.y) / (d || 1)) * pull * dt;
    }
    cell.vx *= Math.exp(-2 * dt);
    cell.vy *= Math.exp(-2 * dt);
    cell.x += cell.vx * dt;
    cell.y += cell.vy * dt;
    if (d < C.fuelCells.collectRadius) {
      cell.taken = true;
      ship.fuel = Math.min(100, ship.fuel + C.fuelCells.fuel);
      state.salvage += C.fuelCells.salvage;
      state.loseTimer = 0; // a cell can save an adrift ship
      spawnParticles(state, cell.x, cell.y, 16, '#ffd76a', 120, 0.7, 2.2);
      events.push({ type: 'pickup', fuel: C.fuelCells.fuel });
    }
  }

  // --- Docking: refuel, repair, and the win condition ---------------------------
  const dStation = dist(ship.x, ship.y, st.x, st.y);
  state.docked = dStation < C.station.dockRadius;
  if (state.docked) {
    const before = ship.fuel;
    ship.fuel = Math.min(100, ship.fuel + C.station.refuelRate * dt);
    ship.hull = Math.min(100, ship.hull + 2 * dt);
    if (before < 100 && ship.fuel >= 100) events.push({ type: 'refuelled' });
    if (allScanned(state)) {
      state.score = state.salvage + Math.max(0, Math.round((C.scoring.parSeconds - state.elapsed) * C.scoring.timeBonusPerSecond));
      state.timeBonus = state.score - state.salvage;
      state.screen = 'won';
      events.push({ type: 'won', score: state.score });
      return events;
    }
  }

  // --- Out of fuel: drift, then adrift -------------------------------------------
  if (ship.fuel <= 0) {
    state.loseTimer += dt;
    if (state.loseTimer > 2.5) {
      return lose(state, events, 'fuel');
    }
  } else {
    state.loseTimer = 0;
  }
  if (ship.fuel < 25 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    events.push({ type: 'lowFuel' });
  }
  if (ship.fuel >= 30) state.lowFuelWarned = false;

  // --- Scanning ------------------------------------------------------------------
  let target = null;
  if (input.scanTarget) {
    const b = bodyById(state, input.scanTarget.kind, input.scanTarget.id);
    if (b && !b.scanned) {
      const rr = scanRangeOf(b, input.scanTarget.kind);
      if (dist(ship.x, ship.y, b.x, b.y) < rr) {
        target = { kind: input.scanTarget.kind, id: input.scanTarget.id, body: b };
      }
    }
  }
  if (!target && input.scan) target = nearestScannable(state);

  if (target) {
    if (!state.scan.target || state.scan.target.id !== target.id || state.scan.target.kind !== target.kind) {
      state.scan.target = { kind: target.kind, id: target.id };
      state.scan.progress = 0;
    }
    state.scan.progress += dt / scanTimeOf(target.kind);
    if (state.rng() < dt * 14) {
      spawnParticles(state, target.body.x, target.body.y, 1, '#6ee7ff', 40, 0.6, 1.8);
    }
    if (state.scan.progress >= 1) {
      completeScan(state, events);
    }
  } else if (state.scan.target) {
    // Broke off the scan: progress fades instead of snapping to zero.
    state.scan.progress -= dt * 0.5;
    if (state.scan.progress <= 0) {
      state.scan.progress = 0;
      state.scan.target = null;
    }
  }

  // --- Camera follows the ship -----------------------------------------------------
  const cam = state.camera;
  cam.x += (ship.x - cam.x) * Math.min(1, 5 * dt);
  cam.y += (ship.y - cam.y) * Math.min(1, 5 * dt);
  const vw = 1280; // camera framing uses the design size; render scales it
  const vh = 720;
  cam.x = clamp(cam.x, vw / 2 - 400, C.world.width - vw / 2 + 400);
  cam.y = clamp(cam.y, vh / 2 - 400, C.world.height - vh / 2 + 400);

  return events;
}

function lose(state, events, reason) {
  state.screen = 'lost';
  state.loseReason = reason;
  state.score = state.salvage;
  spawnParticles(state, state.ship.x, state.ship.y, 60, '#ff6b5e', 260, 1.2, 3);
  spawnParticles(state, state.ship.x, state.ship.y, 30, '#ffb454', 180, 1.0, 2.4);
  events.push({ type: 'lost', reason });
  return events;
}
