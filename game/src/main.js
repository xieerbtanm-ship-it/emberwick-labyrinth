// Emberwick Labyrinth entry point: wires world, rendering, input and
// sound together and runs the frame loop. Game rules live in world.js.
import { VIEW, DIFFICULTIES } from './config.js';
import { createWorld, stepDirection, queuePathTo, previewPathTo, useHint, toggleChalk, useShear, tick } from './world.js';
import { draw, cellAtPoint, panelButtons, titleButtons, overlayButton } from './render.js';
import { attachKeyboard, attachMouse } from './input.js';
import { LanternAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam === null ? String(Math.floor(Math.random() * 900000) + 100000) : seedParam;
const shot = params.get('shot');

const audio = new LanternAudio();
const ui = {
  screen: 'title',
  difficultyIndex: 1,
  seed,
  hoverCell: null,
  hoverButton: null,
  previewPath: null,
  muted: false,
  frozen: false,
};

let world;
if (shot) {
  const staged = stageShot(shot, seed);
  world = staged.world;
  ui.screen = staged.screen;
  ui.difficultyIndex = staged.difficultyIndex;
  ui.frozen = true; // hold the staged frame still until the player acts
} else {
  world = createWorld(seed, 1, DIFFICULTIES[ui.difficultyIndex]);
}

function newRun(depth) {
  world = createWorld(seed, depth, DIFFICULTIES[ui.difficultyIndex]);
  ui.screen = 'playing';
  ui.previewPath = null;
  ui.frozen = false;
}

function drainEvents() {
  for (const name of world.events) audio.play(name);
  world.events.length = 0;
}

function confirm() {
  audio.ensureStarted();
  ui.frozen = false;
  if (ui.screen === 'title') newRun(1);
  else if (ui.screen === 'paused') ui.screen = 'playing';
  else if (ui.screen === 'complete') newRun(world.depth + 1);
  else if (ui.screen === 'gameover') newRun(world.depth);
}

function doAction(action) {
  audio.ensureStarted();
  ui.frozen = false;
  if (action === 'mute') {
    ui.muted = audio.toggleMute();
    return;
  }
  if (action.startsWith('difficulty')) {
    if (ui.screen === 'title') {
      ui.difficultyIndex = Number(action.slice(-1));
      world = createWorld(seed, 1, DIFFICULTIES[ui.difficultyIndex]);
    }
    return;
  }
  if (action === 'confirm') { confirm(); return; }
  if (action === 'pause') {
    if (ui.screen === 'playing') ui.screen = 'paused';
    else if (ui.screen === 'paused') ui.screen = 'playing';
    return;
  }
  if (action === 'restart') {
    if (ui.screen !== 'title') newRun(world.depth);
    return;
  }
  if (ui.screen !== 'playing') return;
  if (action === 'hint') useHint(world);
  else if (action === 'chalk') toggleChalk(world);
  else if (action === 'shear') useShear(world);
  drainEvents();
}

const keyboard = attachKeyboard({
  onDirection(dir) {
    audio.ensureStarted();
    ui.frozen = false;
    if (ui.screen !== 'playing') return;
    world.queue = [];
    if (stepDirection(world, dir)) audio.play('step');
    drainEvents();
  },
  onAction: doAction,
});

function buttonAt(point) {
  const lists = [];
  if (ui.screen === 'title') lists.push(titleButtons(ui));
  else if (ui.screen === 'playing' || ui.screen === 'paused') lists.push(panelButtons(world, ui));
  if (ui.screen === 'paused' || ui.screen === 'complete' || ui.screen === 'gameover') lists.push([overlayButton()]);
  for (const list of lists) {
    for (const button of list) {
      if (point.x >= button.x && point.x <= button.x + button.w &&
          point.y >= button.y && point.y <= button.y + button.h) return button;
    }
  }
  return null;
}

attachMouse(canvas, {
  onHover(point) {
    if (!point) { ui.hoverCell = null; ui.previewPath = null; ui.hoverButton = null; return; }
    const button = buttonAt(point);
    ui.hoverButton = button ? button.id : null;
    canvas.style.cursor = button ? 'pointer' : 'crosshair';
    if (ui.screen === 'playing') {
      ui.hoverCell = cellAtPoint(world, point);
      ui.previewPath = ui.hoverCell !== null && ui.hoverCell !== world.player
        ? previewPathTo(world, ui.hoverCell)
        : null;
    } else {
      ui.hoverCell = null;
      ui.previewPath = null;
    }
  },
  onClick(point, shiftKey) {
    audio.ensureStarted();
    ui.frozen = false;
    const button = buttonAt(point);
    if (button) {
      if (button.id === 'start' || button.id === 'confirm') confirm();
      else doAction(button.id);
      return;
    }
    if (ui.screen !== 'playing') return;
    const cell = cellAtPoint(world, point);
    if (cell === null) return;
    if (shiftKey) { toggleChalk(world, cell); drainEvents(); return; }
    if (cell === world.player) { toggleChalk(world); drainEvents(); return; }
    // Click a reachable corridor and the keeper auto-walks the dotted
    // route; clicking an adjacent cell simply steps there.
    queuePathTo(world, cell);
    drainEvents();
  },
  onRightClick(point) {
    audio.ensureStarted();
    ui.frozen = false;
    if (ui.screen !== 'playing') return;
    const cell = cellAtPoint(world, point);
    if (cell !== null) { toggleChalk(world, cell); drainEvents(); }
  },
});

let lastTime = performance.now();
let heldCooldown = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  if (!ui.frozen && ui.screen === 'playing') {
    heldCooldown -= dt;
    const held = keyboard.heldDirection();
    if (held && !world.queue.length && heldCooldown <= 0) {
      if (stepDirection(world, held)) audio.play('step');
      heldCooldown = 0.16;
    }
    tick(world, dt);
    drainEvents();
    if (world.state === 'complete') ui.screen = 'complete';
    else if (world.state === 'gameover') ui.screen = 'gameover';
  }
  draw(ctx, world, ui, ui.frozen ? 2.5 : nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
