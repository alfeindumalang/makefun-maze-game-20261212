// Keyboard and mouse input: WASD or arrow keys step through the maze, a
// click (or tap) on a tile walks there along the shortest route, Space or
// Enter confirms, P pauses, M mutes, R restarts a finished run.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

export function createInput(canvas, onTileClick) {
  const held = new Set();
  const pressed = [];
  let actions = 0;

  function keyDown(event) {
    if (event.repeat) return;
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      pressed.push(KEY_DIRS[event.code]);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    }
  }

  function keyUp(event) {
    held.delete(event.code);
  }

  function click(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    onTileClick(x, y);
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointerdown', click);

  return {
    /** The direction most recently pressed, or a held key's direction. */
    direction() {
      while (pressed.length > 0) {
        const dir = pressed.shift();
        if (dir) return dir;
      }
      for (const code of held) {
        if (KEY_DIRS[code]) return KEY_DIRS[code];
      }
      return null;
    },
    /** One-shot actions since the last call (confirm, pause, mute, restart). */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
  };
}
