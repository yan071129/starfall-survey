// config.js — every constant for STARFALL SURVEY in one place. No logic here.
// All names, places and flavour text are original work for this game.
export const CONFIG = {
  // The star system, in world units. The camera follows the ship inside it.
  world: { width: 6000, height: 6000, cx: 3000, cy: 3000 },

  // The layout the HUD and screens are designed around (CSS pixels).
  view: { designW: 1280, designH: 720 },

  // The survey ship SS Wayfinder.
  ship: {
    radius: 13,
    thrust: 300, // acceleration, px/s^2
    maxSpeed: 430, // soft cap; drag eases the ship under it
    drag: 0.10, // per-second velocity damping (space is never perfectly empty)
    fuelBurn: 3.4, // fuel per second while thrusting at full power
    startFuel: 100,
    startHull: 100,
    invulnAfterHit: 1.0, // seconds of grace after a collision
  },

  // The central star. Flying too close cooks the hull.
  star: { radius: 150, dangerRadius: 215, heatDps: 10 },

  // Home station "Kestrel Anchorage": dock here to refuel, and to finish
  // the survey once all six planets are scanned.
  station: {
    name: 'Kestrel Anchorage',
    orbitRadius: 360,
    orbitSpeed: 0.045, // rad/s
    radius: 34,
    dockRadius: 115,
    refuelRate: 14, // fuel per second while docked
  },

  // Scanning: how close you must be, and how long a scan takes.
  scan: {
    planetRange: 95, // added to the planet radius
    planetTime: 2.0, // seconds of steady scanning
    anomalyRange: 95,
    anomalyTime: 1.5,
  },

  // The six survey targets. Orbit radii are in world units from the star.
  // Each carries its own palette, a discovery line and a salvage value.
  planets: [
    {
      id: 'pyrrhos', name: 'Pyrrhos', kind: 'ember',
      orbitRadius: 520, orbitSpeed: 0.055, radius: 46,
      colours: { base: '#b3541e', dark: '#7a2f10', light: '#ffcf8a', mid: '#e07b2e' },
      discovery: 'Solar-glass dunes — refined thermite ore',
      salvage: 55,
    },
    {
      id: 'veyl', name: 'Veyl', kind: 'ice',
      orbitRadius: 820, orbitSpeed: 0.042, radius: 40,
      colours: { base: '#9fc8e8', dark: '#5d8fb5', light: '#eaf6ff', mid: '#c4e2f5' },
      discovery: 'Subsurface fuel cache — cryo-methane vents',
      salvage: 60,
      effect: 'fuelCache', // scanning Veyl drops fresh fuel cells nearby
    },
    {
      id: 'ostrom', name: 'Ostrom', kind: 'gas',
      orbitRadius: 1180, orbitSpeed: 0.030, radius: 78,
      colours: { base: '#c99a4b', dark: '#8a5f24', light: '#f2dfae', mid: '#ddb26a' },
      ring: true,
      discovery: 'Helium-3 scooped from the upper bands',
      salvage: 85,
    },
    {
      id: 'sylvara', name: 'Sylvara', kind: 'jungle',
      orbitRadius: 1560, orbitSpeed: 0.024, radius: 52,
      colours: { base: '#2e7d46', dark: '#174d27', light: '#8fd6a0', mid: '#4da663' },
      discovery: 'Bioluminescent spores — xenobotany sample',
      salvage: 70,
    },
    {
      id: 'tarn', name: 'Tarn', kind: 'ruins',
      orbitRadius: 1960, orbitSpeed: 0.019, radius: 44,
      colours: { base: '#8d8d94', dark: '#55555e', light: '#d8d8de', mid: '#a9a9b2' },
      discovery: 'Precursor ruins — star-chart fragment',
      salvage: 75,
      effect: 'revealAnomaly', // scanning Tarn marks the nearest anomaly
    },
    {
      id: 'nereus', name: 'Nereus', kind: 'ocean',
      orbitRadius: 2380, orbitSpeed: 0.015, radius: 48,
      colours: { base: '#1f5fa8', dark: '#123a6b', light: '#9fd0f2', mid: '#3f8fd0' },
      discovery: 'Hydrothermal vents — rare-earth nodules',
      salvage: 80,
    },
  ],

  // Hidden anomalies: optional bonus scans, each worth salvage and a log line.
  anomalies: [
    {
      id: 'probe', name: 'Wayfarer Probe', kind: 'probe',
      orbitRadius: 980, radius: 20,
      discovery: 'Derelict survey probe — intact memory core',
      salvage: 60,
    },
    {
      id: 'ark', name: 'Drifting Ark', kind: 'ark',
      orbitRadius: 1700, radius: 26,
      discovery: 'Generation-ship ark — seed vault intact',
      salvage: 110,
    },
    {
      id: 'beacon', name: 'Kestrel Beacon', kind: 'beacon',
      orbitRadius: 2150, radius: 20,
      discovery: 'Ancient beacon — star map to a dead system',
      salvage: 90,
    },
  ],

  // The asteroid belt, a ring of drifting rock between Ostrom and Sylvara.
  belt: { inner: 1280, outer: 1460, count: 64, minR: 10, maxR: 26 },

  // Floating fuel cells scattered through the system.
  fuelCells: { count: 8, fuel: 25, salvage: 5, magnetRadius: 170, collectRadius: 28 },

  // Collisions.
  collision: {
    asteroidDamage: 12,
    planetDamage: 5,
    knockback: 170,
  },

  // Scoring: salvage plus a time bonus for finishing under par.
  scoring: { parSeconds: 480, timeBonusPerSecond: 2 },

  // Look: nebula clouds and starfield layers.
  nebulae: [
    { x: 1500, y: 1700, r: 900, colour: '14, 77, 92' }, // teal
    { x: 4300, y: 2100, r: 1000, colour: '59, 42, 107' }, // violet
    { x: 2600, y: 4600, r: 850, colour: '107, 74, 30' }, // amber
    { x: 4800, y: 4600, r: 700, colour: '20, 90, 70' }, // green-teal
    { x: 900, y: 4200, r: 750, colour: '74, 38, 96' }, // purple
  ],
  starfield: [
    { count: 130, size: 1.1, parallax: 0.18, alpha: 0.55 },
    { count: 90, size: 1.7, parallax: 0.45, alpha: 0.8 },
    { count: 50, size: 2.4, parallax: 0.8, alpha: 1.0 },
  ],

  // HUD / interface colours.
  ui: {
    cyan: '#6ee7ff',
    cyanDim: '#3fa9c4',
    amber: '#ffb454',
    red: '#ff6b5e',
    green: '#7ee2a0',
    panel: 'rgba(6, 16, 32, 0.72)',
    panelBorder: 'rgba(110, 231, 255, 0.35)',
    text: '#dceef5',
    textDim: '#8fb4c4',
  },
};
