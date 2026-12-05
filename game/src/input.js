// input.js — keyboard and mouse input only. No game logic lives here.
// main.js polls this each frame and turns the raw state into game input.
export function createInput(canvas) {
  const keys = new Set(); // codes currently held down
  const pressed = new Set(); // codes pressed since the last consume
  const mouse = { x: 0, y: 0, down: false };
  let click = null; // {x, y} of the most recent click, until consumed

  const GAME_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyE', 'Space', 'KeyP', 'KeyM', 'KeyR', 'Enter',
  ]);

  function onKeyDown(e) {
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onBlur() {
    keys.clear();
    mouse.down = false;
  }
  function updateMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }
  function onMouseMove(e) {
    updateMouse(e);
  }
  function onMouseDown(e) {
    updateMouse(e);
    mouse.down = true;
  }
  function onMouseUp(e) {
    updateMouse(e);
    mouse.down = false;
    click = { x: mouse.x, y: mouse.y };
  }
  function onContextMenu(e) {
    e.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  // Thrust vector from WASD / arrow keys, normalised to length <= 1.
  function axis() {
    let tx = 0;
    let ty = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ty -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ty += 1;
    const mag = Math.hypot(tx, ty);
    if (mag > 1) { tx /= mag; ty /= mag; }
    return { tx, ty };
  }

  return {
    mouse,
    axis,
    scanHeld() {
      return keys.has('KeyE') || keys.has('Space');
    },
    // Edge-triggered keys since the last call (Pause, Mute, Restart, Enter).
    consumePressed() {
      const out = [...pressed];
      pressed.clear();
      return out;
    },
    // The most recent click, if any, since the last call.
    consumeClick() {
      const c = click;
      click = null;
      return c;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
