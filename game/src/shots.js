// Screenshot scenes (?shot=title|play|deep|win). Each scene stages a real
// run by playing the actual rules forward with a pathfinding autopilot —
// collecting keys, opening gates, burning oil and filling the map — so a
// screenshot shows the game itself, never a staged drawing.
import { DIFFICULTIES } from './config.js';
import { findPath } from './maze.js';
import { createWorld, stepTo, tick, useHint, toggleChalk } from './world.js';

function advance(world, seconds) {
  // Small slices so sentry wisps patrol and effects age as in real play.
  let left = seconds;
  while (left > 0 && world.state === 'playing') {
    const dt = Math.min(0.1, left);
    tick(world, dt);
    left -= dt;
  }
  world.events.length = 0;
}

function walkPath(world, path, maxSteps, secondsPerStep) {
  let taken = 0;
  for (let i = 1; i < path.length && taken < maxSteps; i++) {
    if (world.state !== 'playing') break;
    if (!stepTo(world, path[i])) break;
    taken++;
    advance(world, secondsPerStep);
  }
  return taken;
}

// Walk toward a target, detouring to fetch a brass key whenever a locked
// gate blocks the open route — exactly what a player has to do.
export function autopilotToward(world, target, maxSteps, secondsPerStep) {
  let budget = maxSteps;
  for (let round = 0; round < 12 && budget > 0 && world.state === 'playing'; round++) {
    const open = findPath(world.maze, world.player, target, false);
    const through = findPath(world.maze, world.player, target, true);
    // Take the open route unless a locked gate makes it a long bypass —
    // then fetching the brass key is what a player would do.
    if (open && open.length > 1 && (world.keys > 0 || !through || open.length <= through.length * 1.4)) {
      budget -= walkPath(world, open, budget, secondsPerStep);
      if (world.player === target) break;
      continue;
    }
    if (!through) break;
    if (world.keys > 0) {
      budget -= walkPath(world, through, budget, secondsPerStep);
      continue;
    }
    let keyCell = null, keyPath = null;
    for (const [id, item] of world.items) {
      if (item.kind !== 'key') continue;
      const path = findPath(world.maze, world.player, id, false);
      if (path && (!keyPath || path.length < keyPath.length)) { keyCell = id; keyPath = path; }
    }
    if (keyCell === null) break;
    budget -= walkPath(world, keyPath, budget, secondsPerStep);
  }
  return maxSteps - budget;
}

function markExploredDeadEnds(world, count) {
  let marked = 0;
  for (const id of world.explored) {
    if (marked >= count) break;
    let degree = 0;
    for (const bit of [1, 2, 4, 8]) if (!(world.maze.walls[id] & bit)) degree++;
    if (degree === 1 && id !== world.start && id !== world.exit) {
      toggleChalk(world, id);
      marked++;
    }
  }
}

export function stageShot(name, seed) {
  const dusk = DIFFICULTIES[1];
  if (name === 'title') {
    const world = createWorld(seed, 1, dusk);
    autopilotToward(world, world.exit, 9, 0.4);
    world.message = 'Find the glowing gate. Mind the oil.';
    return { world, screen: 'title', difficultyIndex: 1 };
  }
  if (name === 'deep') {
    const world = createWorld(seed, 4, dusk);
    autopilotToward(world, world.exit, 88, 0.5);
    markExploredDeadEnds(world, 4);
    useHint(world);
    advance(world, 0.3);
    return { world, screen: 'playing', difficultyIndex: 1 };
  }
  if (name === 'win') {
    const world = createWorld(seed, 1, dusk);
    autopilotToward(world, world.exit, 400, 0.55);
    advance(world, 0.2);
    return { world, screen: world.state === 'complete' ? 'complete' : 'playing', difficultyIndex: 1 };
  }
  // Default 'play': mid-run on depth 1, key in hand or gate opened,
  // map partly filled, compass line burning toward the exit.
  const world = createWorld(seed, 1, dusk);
  autopilotToward(world, world.exit, 26, 0.95);
  markExploredDeadEnds(world, 2);
  useHint(world);
  advance(world, 0.3);
  return { world, screen: 'playing', difficultyIndex: 1 };
}
