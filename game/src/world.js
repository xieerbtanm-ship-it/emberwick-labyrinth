// World state and rules: what a run is, how a step changes it, and what
// winning or running dry means. Rendering and input only read this state.
import { levelSpec, LORE, SCORE, clamp } from './config.js';
import { makeRng } from './random.js';
import {
  DIRS, generateMaze, cellId, cellXY, edgeKey, findPath,
  distancesFrom, deadEnds, directionBetween, gateBetween,
} from './maze.js';

export function createWorld(seed, depth, difficulty) {
  const spec = levelSpec(depth, difficulty);
  const rng = makeRng('emberwick:' + seed + ':depth:' + depth + ':' + difficulty.id);
  const maze = generateMaze(spec.cols, spec.rows, rng, spec.braid);
  const start = cellId(maze, 0, spec.rows - 1);
  const exit = cellId(maze, spec.cols - 1, 0);
  const world = {
    seed, depth, difficulty, spec, rng, maze, start, exit,
    player: start, px: 0, py: 0, facing: 'east',
    explored: new Set(), chalk: new Set(),
    items: new Map(), sentries: [],
    keys: 0, keysFound: 0, gatesOpened: 0,
    oil: spec.oil, oilMax: spec.oil,
    steps: 0, time: 0, score: 0, treasures: 0, loreFound: 0,
    hints: spec.hintCharges, hintPath: null, hintUntil: 0,
    shears: spec.shearCharges,
    queue: [], stepCooldown: 0, state: 'playing',
    message: 'Find the glowing gate. Mind the oil.',
    floaters: [], particles: [], shake: 0, hurtFlash: 0,
    sentryTimer: 0, exitSeen: false, finished: null, events: [], immuneUntil: 0,
  };
  const startXY = cellXY(maze, start);
  world.px = startXY.x; world.py = startXY.y;
  placeGatesAndKeys(world);
  placePickups(world);
  placeSentries(world);
  revealAround(world);
  return world;
}

// Gates sit on the solution route so they cannot be walked around; each
// key hides in the region reachable before its gate (earlier gates may be
// opened), preferring a dead end off the route — a detour with a reason.
function placeGatesAndKeys(world) {
  const { maze, rng, spec, start, exit } = world;
  const solution = findPath(maze, start, exit, true);
  const gateEdges = [];
  for (let g = 0; g < spec.gates; g++) {
    const at = Math.floor(solution.length * (g + 1) / (spec.gates + 1));
    let fallback = null;
    // Prefer a gate the braid loops cannot cheaply walk around: locking
    // it (with earlier gates) must cut the open route or stretch it far
    // beyond the gated route, or the key detour means nothing.
    for (let offset = 0; offset < solution.length; offset++) {
      const i = clamp(at + (offset % 2 ? -Math.ceil(offset / 2) : offset / 2), 3, solution.length - 3);
      const a = solution[i - 1], b = solution[i];
      const key = edgeKey(a, b);
      if (maze.gates.has(key)) continue;
      if (!fallback) fallback = [a, b];
      maze.gates.set(key, { a, b, locked: true });
      const bypass = findPath(maze, start, exit, false);
      if (!bypass || bypass.length > solution.length * 1.55) {
        gateEdges.push([a, b]);
        fallback = null;
        break;
      }
      maze.gates.delete(key);
    }
    if (fallback) {
      maze.gates.set(edgeKey(fallback[0], fallback[1]), { a: fallback[0], b: fallback[1], locked: true });
      gateEdges.push(fallback);
    }
  }
  const taken = new Set([start, exit]);
  gateEdges.forEach(([a, b], index) => {
    // Region reachable when only gates before this one are open.
    const saved = [];
    let n = 0;
    for (const gate of maze.gates.values()) {
      saved.push(gate.locked);
      gate.locked = n >= index;
      n++;
    }
    const reach = distancesFrom(maze, start, false);
    n = 0;
    for (const gate of maze.gates.values()) { gate.locked = saved[n]; n++; }
    const onRoute = new Set(solution);
    // A fair detour: a dead end a dozen-ish cells away, never the far
    // corner of a winding region (that read as a bug, not a challenge).
    const ends = deadEnds(maze).filter((id) =>
      reach.has(id) && !taken.has(id) && !onRoute.has(id) &&
      reach.get(id) >= 5 && reach.get(id) <= 26);
    const near = [...reach.keys()].filter((id) =>
      !taken.has(id) && reach.get(id) >= 4 && reach.get(id) <= 26);
    const pool = ends.length ? ends : near;
    pool.sort((p, q) => Math.abs(reach.get(p) - 14) - Math.abs(reach.get(q) - 14));
    const spot = pool.length ? pool[rng.int(0, Math.min(4, pool.length - 1))] : start;
    taken.add(spot);
    world.items.set(spot, { kind: 'key', gate: index });
    void a; void b;
  });
}

function placePickups(world) {
  const { maze, rng, spec, start, exit } = world;
  const dist = distancesFrom(maze, start, true);
  const solution = new Set(findPath(maze, start, exit, true));
  const free = [];
  for (let id = 0; id < maze.cols * maze.rows; id++) {
    if (id === start || id === exit || world.items.has(id)) continue;
    if ((dist.get(id) || 0) < 3) continue;
    free.push(id);
  }
  const shuffled = rng.shuffle(free);
  const offRoute = shuffled.filter((id) => !solution.has(id));
  const onRoute = shuffled.filter((id) => solution.has(id));
  let cursor = 0;
  const take = (preferOffRoute) => {
    const pool = preferOffRoute && offRoute.length ? offRoute : shuffled;
    while (pool.length) {
      const id = pool.pop();
      if (!world.items.has(id)) return id;
    }
    return null;
  };
  for (let i = 0; i < spec.oilFlasks; i++) {
    const id = take(i % 2 === 0);
    if (id !== null) world.items.set(id, { kind: 'oil' });
  }
  for (let i = 0; i < spec.treasures; i++) {
    const id = take(true);
    if (id !== null) world.items.set(id, { kind: 'treasure' });
  }
  // Thorn traps wait on tempting shortcuts and a few route cells: the
  // wrong turn should cost oil, not just time.
  for (let i = 0; i < spec.traps; i++) {
    const id = take(i % 3 !== 2);
    if (id !== null) world.items.set(id, { kind: 'trap', sprung: false });
  }
  for (const id of deadEnds(maze)) {
    if (world.items.has(id) || id === start || id === exit) continue;
    if (rng.chance(0.55)) {
      world.items.set(id, { kind: 'lore', text: LORE[cursor++ % LORE.length] });
    }
  }
  void onRoute;
}

function placeSentries(world) {
  const { maze, rng, spec, start } = world;
  const dist = distancesFrom(maze, start, true);
  const far = [...dist.keys()].filter((id) => dist.get(id) > maze.cols * 0.8);
  const spots = rng.shuffle(far);
  for (let i = 0; i < spec.sentries && i < spots.length; i++) {
    const cell = spots[i * 3 % spots.length];
    const { x, y } = cellXY(maze, cell);
    world.sentries.push({ cell, px: x, py: y, path: [], phase: rng.range(0, 6) });
  }
}

export function revealAround(world) {
  const { maze, spec } = world;
  const { x, y } = cellXY(maze, world.player);
  const r = Math.ceil(spec.light);
  for (let cy = y - r; cy <= y + r; cy++) {
    for (let cx = x - r; cx <= x + r; cx++) {
      if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) continue;
      if (Math.hypot(cx - x, cy - y) <= spec.light) world.explored.add(cellId(maze, cx, cy));
    }
  }
  if (world.explored.has(world.exit)) world.exitSeen = true;
}

export function exploredPercent(world) {
  return Math.round(100 * world.explored.size / (world.maze.cols * world.maze.rows));
}

export function beaconDistance(world) {
  const path = findPath(world.maze, world.player, world.exit, true);
  return path ? path.length - 1 : -1;
}

function addFloater(world, cell, text, colour) {
  const { x, y } = cellXY(world.maze, cell);
  world.floaters.push({ x, y, text, colour, age: 0 });
}

function burst(world, cell, colour, count) {
  const { x, y } = cellXY(world.maze, cell);
  for (let i = 0; i < count; i++) {
    world.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: world.rng.range(-1.6, 1.6), vy: world.rng.range(-2.2, -0.4),
      age: 0, life: world.rng.range(0.4, 0.9), colour,
    });
  }
}

function say(world, text) { world.message = text; }
function emit(world, name) { world.events.push(name); }

// One cell step. Returns true when the player actually moved.
export function stepTo(world, target) {
  if (world.state !== 'playing') return false;
  const dir = directionBetween(world.maze, world.player, target);
  if (!dir) return false;
  if (world.maze.walls[world.player] & dir.bit) {
    say(world, 'Hedge and stone. No way through there.');
    emit(world, 'bump');
    return false;
  }
  const gate = gateBetween(world.maze, world.player, target);
  if (gate && gate.locked) {
    if (world.keys <= 0) {
      say(world, 'A locked iron gate. Somewhere, a brass key waits.');
      emit(world, 'locked');
      return false;
    }
    world.keys--;
    gate.locked = false;
    world.gatesOpened++;
    world.score += SCORE.gate;
    say(world, 'The brass key turns. The gate swings open. +' + SCORE.gate);
    addFloater(world, target, 'GATE OPEN', '#ffd94d');
    burst(world, target, '#ffd94d', 14);
    emit(world, 'gate');
  }
  world.facing = dir.name;
  world.player = target;
  world.steps++;
  world.oil = Math.max(0, world.oil - 0.12);
  revealAround(world);
  collectAt(world, target);
  checkWispTouch(world);
  if (target === world.exit && world.state === 'playing') finishLevel(world);
  if (world.oil <= 0 && world.state === 'playing') runDry(world);
  return true;
}

export function stepDirection(world, dirName) {
  const dir = DIRS.find((d) => d.name === dirName);
  const { x, y } = cellXY(world.maze, world.player);
  const nx = x + dir.dx, ny = y + dir.dy;
  world.facing = dirName;
  if (nx < 0 || ny < 0 || nx >= world.maze.cols || ny >= world.maze.rows) {
    say(world, 'The outer wall of Emberwick. The gate is the only way out.');
    emit(world, 'bump');
    return false;
  }
  return stepTo(world, cellId(world.maze, nx, ny));
}

function collectAt(world, cell) {
  const item = world.items.get(cell);
  if (!item) return;
  if (item.kind === 'key') {
    world.items.delete(cell);
    world.keys++; world.keysFound++;
    world.score += SCORE.key;
    say(world, 'A brass key! It fits one of the iron gates. +' + SCORE.key);
    addFloater(world, cell, 'KEY', '#ffd94d');
    burst(world, cell, '#ffd94d', 12);
    emit(world, 'key');
  } else if (item.kind === 'oil') {
    world.items.delete(cell);
    world.oil = Math.min(world.oilMax, world.oil + 30);
    world.score += SCORE.oilFlask;
    say(world, 'Lamp oil. The flame stands taller. +30 oil');
    addFloater(world, cell, '+30 OIL', '#ffb347');
    burst(world, cell, '#ffb347', 10);
    emit(world, 'oil');
  } else if (item.kind === 'treasure') {
    world.items.delete(cell);
    world.treasures++;
    world.score += SCORE.treasure;
    say(world, 'Ember-glass treasure in a dead end. +' + SCORE.treasure);
    addFloater(world, cell, '+' + SCORE.treasure, '#7dffb0');
    burst(world, cell, '#7dffb0', 16);
    emit(world, 'treasure');
  } else if (item.kind === 'lore') {
    world.items.delete(cell);
    world.loreFound++;
    world.score += SCORE.lore;
    say(world, item.text + ' +' + SCORE.lore);
    addFloater(world, cell, 'LORE +' + SCORE.lore, '#f3e5c3');
    emit(world, 'lore');
  } else if (item.kind === 'trap' && !item.sprung) {
    item.sprung = true;
    world.oil = Math.max(0, world.oil - 12);
    world.score = Math.max(0, world.score - SCORE.trapPenalty);
    world.shake = 0.35; world.hurtFlash = 0.4;
    say(world, 'Thorns! The lantern sputters. -12 oil, -' + SCORE.trapPenalty + ' score');
    addFloater(world, cell, 'THORNS -12 OIL', '#ff5d73');
    burst(world, cell, '#ff5d73', 14);
    emit(world, 'trap');
  }
}

function checkWispTouch(world) {
  if (world.time < world.immuneUntil) return; // brief grace after a wisp drags you home
  for (const wisp of world.sentries) {
    if (wisp.cell !== world.player || world.state !== 'playing') continue;
    world.immuneUntil = world.time + 4;
    world.oil = Math.max(0, world.oil - 15);
    world.score = Math.max(0, world.score - SCORE.wispPenalty);
    world.shake = 0.45; world.hurtFlash = 0.5;
    world.queue = [];
    // The wisp drinks the flame and flees to a far corridor; the keeper
    // relights where they stand, poorer in oil but not sent home.
    const dist = distancesFrom(world.maze, world.player, true);
    const far = [...dist.keys()].filter((id) => dist.get(id) > world.maze.cols * 0.7);
    if (far.length) {
      wisp.cell = world.rng.pick(far);
      const at = cellXY(world.maze, wisp.cell);
      wisp.px = at.x; wisp.py = at.y; wisp.path = [];
    }
    say(world, 'A sentry wisp snuffs your lantern and flees. -15 oil, relight!');
    addFloater(world, world.player, 'WISP! -15 OIL', '#9be7ff');
    emit(world, 'wisp');
    if (world.oil <= 0) runDry(world);
    return;
  }
}

export function queuePathTo(world, target) {
  const path = findPath(world.maze, world.player, target, false);
  if (!path || path.length < 2) {
    // Maybe a locked gate is in the way and we hold a key for it.
    const through = findPath(world.maze, world.player, target, true);
    if (through && world.keys > 0) { world.queue = through.slice(1); return true; }
    say(world, 'No open route there yet. A gate or hedge blocks the way.');
    emit(world, 'bump');
    return false;
  }
  world.queue = path.slice(1);
  return true;
}

export function previewPathTo(world, target) {
  return findPath(world.maze, world.player, target, world.keys > 0);
}

export function useHint(world) {
  if (world.state !== 'playing') return false;
  if (world.hints <= 0) { say(world, 'The compass is spent for this depth.'); return false; }
  world.hints--;
  world.score = Math.max(0, world.score - SCORE.hintCost);
  world.hintPath = findPath(world.maze, world.player, world.exit, true);
  world.hintUntil = world.time + 5;
  say(world, 'The compass needle burns a dotted line to the gate. -' + SCORE.hintCost);
  emit(world, 'hint');
  return true;
}

export function toggleChalk(world, cell) {
  const at = cell === undefined ? world.player : cell;
  if (world.chalk.has(at)) {
    world.chalk.delete(at);
    say(world, 'Chalk mark rubbed away.');
  } else {
    world.chalk.add(at);
    world.score += SCORE.chalkMark;
    say(world, 'Chalk cross marked. Future-you says thanks.');
    emit(world, 'chalk');
  }
}

export function useShear(world) {
  if (world.state !== 'playing') return false;
  if (world.shears <= 0) { say(world, 'The hedge-shears are blunt for this depth.'); return false; }
  const dir = DIRS.find((d) => d.name === world.facing);
  const { x, y } = cellXY(world.maze, world.player);
  const nx = x + dir.dx, ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= world.maze.cols || ny >= world.maze.rows) {
    say(world, 'Shears cannot cut the outer wall.');
    return false;
  }
  const target = cellId(world.maze, nx, ny);
  if (!(world.maze.walls[world.player] & dir.bit)) {
    say(world, 'No hedge that way. Face a wall, then shear (X).');
    return false;
  }
  world.shears--;
  world.maze.walls[world.player] &= ~dir.bit;
  world.maze.walls[target] &= ~dir.opposite;
  say(world, 'Snip. A brand-new shortcut through the hedge.');
  burst(world, target, '#4c8a5f', 18);
  emit(world, 'shear');
  return true;
}

function finishLevel(world) {
  world.state = 'complete';
  const oilBonus = Math.round(world.oil) * SCORE.oilBonusPerPoint;
  const timeBonus = Math.max(0, SCORE.timeBonusCap - Math.floor(world.time) * 2);
  const exploreBonus = exploredPercent(world) * 3;
  world.score += SCORE.exitBase + oilBonus + timeBonus + exploreBonus;
  world.finished = { oilBonus, timeBonus, exploreBonus, exitBase: SCORE.exitBase };
  say(world, 'Through the glowing gate, lantern still lit.');
  burst(world, world.exit, '#7dffb0', 42);
  emit(world, 'win');
}

function runDry(world) {
  world.state = 'gameover';
  world.queue = [];
  say(world, 'The oil is gone. The hedge closes over the dark.');
  emit(world, 'lose');
}

// Advance timers, queued auto-walk steps, wisps and effects by dt seconds.
export function tick(world, dt) {
  for (const f of world.floaters) f.age += dt;
  world.floaters = world.floaters.filter((f) => f.age < 1.6);
  for (const p of world.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
  world.shake = Math.max(0, world.shake - dt);
  world.hurtFlash = Math.max(0, world.hurtFlash - dt);
  const target = cellXY(world.maze, world.player);
  const ease = Math.min(1, dt * 11);
  world.px += (target.x - world.px) * ease;
  world.py += (target.y - world.py) * ease;
  for (const wisp of world.sentries) {
    const at = cellXY(world.maze, wisp.cell);
    wisp.px += (at.x - wisp.px) * Math.min(1, dt * 6);
    wisp.py += (at.y - wisp.py) * Math.min(1, dt * 6);
  }
  if (world.state !== 'playing') return;
  world.time += dt;
  world.oil = Math.max(0, world.oil - world.spec.drain * dt);
  if (world.hintPath && world.time > world.hintUntil) world.hintPath = null;
  world.stepCooldown -= dt;
  if (world.queue.length && world.stepCooldown <= 0) {
    const next = world.queue.shift();
    if (!stepTo(world, next)) world.queue = [];
    world.stepCooldown = 0.135;
  }
  world.sentryTimer -= dt;
  if (world.sentryTimer <= 0) {
    world.sentryTimer = 0.92;
    moveSentries(world);
  }
  if (world.oil <= 0 && world.state === 'playing') runDry(world);
}

function moveSentries(world) {
  for (const wisp of world.sentries) {
    if (!wisp.path.length) {
      const dist = distancesFrom(world.maze, wisp.cell, true);
      const near = [...dist.keys()].filter((id) => dist.get(id) >= 4 && dist.get(id) <= 9);
      if (!near.length) continue;
      const goal = world.rng.pick(near);
      const path = findPath(world.maze, wisp.cell, goal, true);
      if (path) wisp.path = path.slice(1);
    }
    if (wisp.path.length) wisp.cell = wisp.path.shift();
  }
  checkWispTouch(world);
}
