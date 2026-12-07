// Keyboard and pointer input. Held keys give a steering vector; one-shot presses (shoot release,
// pass, start, pause) are queued and taken once by the loop, so a press between two frames is
// never lost and never counted twice. Space charges a shot while held: the release carries the
// power built up. Clicks are reported in client pixels; the caller converts them to logical
// pitch coordinates with the renderer's view.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SHOOT = new Set(['Space']);
const PASS = new Set(['KeyX', 'KeyJ']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let shootStart = -1;
  let shootRelease = null;
  let passQueued = false;
  let clicks = [];
  let pointerX = -1;
  let pointerY = -1;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (SHOOT.has(event.code) || UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) event.preventDefault();
      return;
    }
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)
      || SPRINT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (SHOOT.has(event.code)) {
      held.add(event.code);
      shootStart = performance.now();
      event.preventDefault();
    } else if (PASS.has(event.code)) {
      passQueued = true;
      event.preventDefault();
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code) && shootStart >= 0) {
      const heldSeconds = (performance.now() - shootStart) / 1000;
      shootRelease = { power: Math.min(1, heldSeconds / 0.9) };
      shootStart = -1;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    shootStart = -1;
    shootRelease = null;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    clicks.push({ x: event.clientX, y: event.clientY });
  });
  target.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });

  function axis(negative, positive) {
    let value = 0;
    for (const code of negative) if (held.has(code)) value -= 1;
    for (const code of positive) if (held.has(code)) value += 1;
    return value;
  }

  return {
    /** Normalised steering vector from WASD / arrow keys. */
    moveVector() {
      const x = axis(LEFT, RIGHT);
      const y = axis(UP, DOWN);
      const length = Math.hypot(x, y);
      if (length === 0) return { x: 0, y: 0 };
      return { x: x / length, y: y / length };
    },
    sprintHeld() {
      for (const code of SPRINT) if (held.has(code)) return true;
      return false;
    },
    shootHeld() {
      return shootStart >= 0;
    },
    /** The shot released since the last call, with its charged power, or null. */
    takeShootRelease() {
      const release = shootRelease;
      shootRelease = null;
      return release;
    },
    /** True once if a pass key was pressed since the last call. */
    takePass() {
      const queued = passQueued;
      passQueued = false;
      return queued;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Clicks since the last call, in client pixels. */
    takeClicks() {
      const taken = clicks;
      clicks = [];
      return taken;
    },
    /** Latest pointer position in client pixels, or -1 when the pointer never moved here. */
    pointer() {
      return { x: pointerX, y: pointerY };
    },
  };
}
