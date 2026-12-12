// Keyboard and mouse plumbing. This module only translates raw events
// into named intents; main.js decides what each intent does to the world.

const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

const KEY_ACTIONS = {
  Space: 'chalk',
  KeyC: 'chalk',
  KeyH: 'hint',
  KeyX: 'shear',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Enter: 'confirm',
  Digit1: 'difficulty0',
  Digit2: 'difficulty1',
  Digit3: 'difficulty2',
};

export function attachKeyboard(handlers) {
  const held = new Set();
  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) handlers.onDirection(dir);
      held.add(dir);
      return;
    }
    const action = KEY_ACTIONS[event.code];
    if (action) {
      if (event.code === 'Space') event.preventDefault();
      handlers.onAction(action);
    }
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) held.delete(dir);
  });
  return {
    heldDirection() {
      // Most recently held wins, so changing direction mid-corridor is snappy.
      let last = null;
      for (const dir of held) last = dir;
      return last;
    },
  };
}

export function attachMouse(canvas, handlers) {
  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height,
    };
  }
  canvas.addEventListener('mousemove', (event) => handlers.onHover(toView(event)));
  canvas.addEventListener('mouseleave', () => handlers.onHover(null));
  canvas.addEventListener('click', (event) => handlers.onClick(toView(event), event.shiftKey));
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    handlers.onRightClick(toView(event));
  });
}
