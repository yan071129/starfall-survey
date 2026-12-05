[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/yan071129/starfall-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/yan071129/starfall-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARFALL SURVEY

A 2D top-down space exploration game. You are the survey ship **SS Wayfinder**,
charting the uncharted Kestrel Reach. Fly to six worlds, scan them, log what you
find, mind your fuel — and come home.

## How to play

- **WASD / Arrow keys** — thrust. Fuel burns only while you burn, so every
route is a decision. The ship drifts with inertia.
- **E or Space** — hold to scan a planet when you are close. A scan takes
about two seconds and logs a discovery with salvage.
- **Click a planet** — set it as your nav target (guidance line + distance).
- **Dock at Kestrel Anchorage** (the home station) to refuel and repair.
- **Survey all 6 planets, then return home** to finish the mission.
- **P** pause, **M** mute, **R** restart. Watch your fuel and hull — asteroids
hurt, and the star burns.

Six original worlds orbit the star: ember-desert **Pyrrhos**, ice world
**Veyl**, ringed gas giant **Ostrom**, jungle **Sylvara**, ruin-covered
**Tarn**, and ocean **Nereus** — plus three hidden anomalies (a derelict probe,
a drifting ark, an ancient beacon). Discoveries change the next move: Veyl
reveals a fuel cache, Tarn reveals the nearest anomaly. Score is salvage plus
a time bonus.

## Run it

Serve `game/` with any static server and open `game/index.html` in a desktop
browser (keyboard + mouse, no network requests, all art and sound are drawn
and synthesised in code). For example, from this directory:

```sh
node serve.ts
# then open http://localhost:8080
```

Screenshots are staged from the real rules with `?shot=start|play|scan|end`
plus `&seed=N` (same seed, same frame). `window.__shotReady` is set once the
staged frame has painted twice.

## Layout

- `game/index.html` — the page; a full-window canvas.
- `game/src/config.js` — constants (world, ship, planets, scoring, palette).
- `game/src/random.js` — the seeded RNG.
- `game/src/world.js` — the rules and state (physics, fuel/hull, scanning,
collisions, docking, win/lose, discovery log). No drawing, no browser.
- `game/src/render.js` — all canvas drawing (space, planets, ship, HUD, log,
minimap, screens).
- `game/src/input.js` — keyboard + mouse input.
- `game/src/audio.js` — procedural WebAudio sounds.
- `game/src/shots.js` — the autopilot that stages the screenshot scenes.
- `game/src/main.js` — boot, the fixed-timestep loop, screens, `?shot=`.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json`.

Built for make.fun's **“Make the best space exploration game”** bounty
($175 pool). MIT licensed.
