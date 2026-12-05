// main.js — boot, the fixed-timestep loop, screens and wiring.
// The live game runs here; ?shot=start|play|scan|end&seed=N stages a
// single scene instead (no live loop) so screenshots are reproducible.
import { CONFIG } from './config.js';
import { createWorld, step, pickTarget, surveyCount } from './world.js';
import { render, getButtons, screenToWorld } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { clamp } from './random.js';

const STEP = 1 / 60;
const BEST_KEY = 'starfall-best';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let view = { w: 1280, h: 720, scale: 1 };
let dpr = 1;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  canvas.style.width = view.w + 'px';
  canvas.style.height = view.h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Keep the 1280x720 design readable: never zoom in, only out on small
  // windows so the whole layout still fits.
  view.scale = Math.min(1, Math.min(view.w / CONFIG.view.designW, view.h / CONFIG.view.designH));
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas);
const audio = createAudio();
const ui = { mouseX: 0, mouseY: 0, hoverButton: null, muted: false };

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}
function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage may be unavailable; the game plays on regardless.
  }
}

function newGame(seed) {
  const state = createWorld(seed);
  state.best = loadBest();
  return state;
}

// ---------------------------------------------------------------------------
// Screenshot mode: stage one scene, paint it twice, flag readiness.
// ---------------------------------------------------------------------------
const params = new URLSearchParams(window.location.search);
const shotKind = params.get('shot');
if (shotKind) {
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  const state = stageShot(shotKind, seed);
  state.best = loadBest();
  resize();
  render(ctx, state, view, ui);
  render(ctx, state, view, ui);
  window.__shotReady = true;
} else {
  startLiveGame();
}

// ---------------------------------------------------------------------------
// Live game
// ---------------------------------------------------------------------------
function startLiveGame() {
  let seed = (Math.random() * 0x7fffffff) | 0;
  let state = newGame(seed);
  let mouseScanTarget = null; // {kind, id} held under the mouse
  let lastScanTick = 0;

  function restart() {
    seed = (Math.random() * 0x7fffffff) | 0;
    state = newGame(seed);
    mouseScanTarget = null;
  }

  function togglePause() {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  }

  function toggleMute() {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
  }

  function startGame() {
    audio.unlock();
    if (state.screen === 'title') state.screen = 'playing';
  }

  // First gesture unlocks audio (browsers require it).
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  canvas.addEventListener('mousedown', (e) => {
    audio.unlock();
    if (state.screen !== 'playing') return;
    const wp = screenToWorld(view, state, input.mouse.x, input.mouse.y);
    const hit = pickTarget(state, wp.x, wp.y);
    if (hit && hit.kind !== 'station') {
      const body = hit.kind === 'planet'
        ? state.planets.find((p) => p.id === hit.id)
        : state.anomalies.find((a) => a.id === hit.id);
      if (body && !body.scanned) {
        const rr = hit.kind === 'planet'
          ? body.radius + CONFIG.scan.planetRange
          : body.radius + CONFIG.scan.anomalyRange;
        const d = Math.hypot(state.ship.x - body.x, state.ship.y - body.y);
        if (d < rr) mouseScanTarget = { kind: hit.kind, id: hit.id };
      }
    }
  });
  window.addEventListener('mouseup', () => {
    mouseScanTarget = null;
  });

  function handleClick(click) {
    if (!click) return;
    audio.unlock();
    // HUD buttons first.
    if (state.screen === 'playing' || state.screen === 'paused') {
      for (const b of getButtons(view)) {
        if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          if (b.id === 'pause') togglePause();
          if (b.id === 'mute') toggleMute();
          if (b.id === 'restart') restart();
          return;
        }
      }
    }
    if (state.screen === 'title') {
      startGame();
      return;
    }
    if (state.screen === 'won' || state.screen === 'lost') {
      restart();
      return;
    }
    if (state.screen === 'playing') {
      const wp = screenToWorld(view, state, click.x, click.y);
      state.navTarget = pickTarget(state, wp.x, wp.y);
    }
  }

  function handleKeys() {
    for (const code of input.consumePressed()) {
      if (code === 'Enter') {
        if (state.screen === 'title') startGame();
        else if (state.screen === 'won' || state.screen === 'lost') restart();
      }
      if (code === 'KeyP') togglePause();
      if (code === 'KeyM') toggleMute();
      if (code === 'KeyR') {
        if (state.screen !== 'title') restart();
      }
    }
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'scanComplete') audio.chime();
      else if (ev.type === 'pickup') audio.blip();
      else if (ev.type === 'hit' || ev.type === 'bump') audio.thud();
      else if (ev.type === 'fuelEmpty' || ev.type === 'lowFuel') audio.beep();
      else if (ev.type === 'refuelled') audio.blip();
      else if (ev.type === 'won') audio.chime();
      else if (ev.type === 'lost') audio.thud();
      else if (ev.type === 'fuelCache') audio.blip();
    }
  }

  function clampCamera() {
    // Keep the camera near the system for the real viewport size.
    const vw = view.w / view.scale;
    const vh = view.h / view.scale;
    const m = 400;
    state.camera.x = clamp(state.camera.x, vw / 2 - m, CONFIG.world.width - vw / 2 + m);
    state.camera.y = clamp(state.camera.y, vh / 2 - m, CONFIG.world.height - vh / 2 + m);
  }

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // tab was in the background; don't spiral
    acc += dt;

    // Hover state for buttons.
    ui.mouseX = input.mouse.x;
    ui.mouseY = input.mouse.y;
    ui.hoverButton = null;
    if (state.screen === 'playing' || state.screen === 'paused') {
      for (const b of getButtons(view)) {
        if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) {
          ui.hoverButton = b.id;
        }
      }
    }

    handleKeys();
    handleClick(input.consumeClick());

    let steps = 0;
    while (acc >= STEP && steps < 5) {
      acc -= STEP;
      steps++;
      if (state.screen === 'paused') break; // frozen while paused
      const axis = input.axis();
      const events = step(state, {
        tx: axis.tx,
        ty: axis.ty,
        scan: input.scanHeld() || !!mouseScanTarget,
        scanTarget: mouseScanTarget,
      }, STEP);
      clampCamera();
      handleEvents(events);
      // Soft scan ticks while a scan is running.
      if (state.scan.target && state.time - lastScanTick > 0.28) {
        lastScanTick = state.time;
        audio.scanTick();
      }
      // Thruster hum follows the throttle.
      audio.setThrust(state.thrusting ? Math.min(1, Math.hypot(axis.tx, axis.ty)) : 0);
      if (state.screen === 'won') {
        if (state.score > state.best) {
          state.best = state.score;
          saveBest(state.score);
        }
        audio.setThrust(0);
      }
      if (state.screen === 'lost') audio.setThrust(0);
    }
    if (steps === 5) acc = 0;

    render(ctx, state, view, ui);
  }
  requestAnimationFrame(frame);
}
