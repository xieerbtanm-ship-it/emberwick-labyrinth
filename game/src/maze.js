// Maze generation and pathfinding. Pure logic, no drawing, no DOM:
// the same module is imported by the browser game and by headless tests.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'east', dx: 1, dy: 0, bit: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1, bit: 4, opposite: 1 },
  { name: 'west', dx: -1, dy: 0, bit: 8, opposite: 2 },
];

export function cellId(maze, x, y) { return y * maze.cols + x; }
export function cellXY(maze, id) { return { x: id % maze.cols, y: Math.floor(id / maze.cols) }; }
export function edgeKey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }

// Recursive-backtracker carve (iterative, so deep mazes cannot overflow),
// then a light "braid" pass knocks through a few dead-end walls so the
// labyrinth has loops to escape a wisp through instead of only corridors.
export function generateMaze(cols, rows, rng, braidChance) {
  const maze = { cols, rows, walls: new Array(cols * rows).fill(15), gates: new Map() };
  const visited = new Array(cols * rows).fill(false);
  const stack = [0];
  visited[0] = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const { x, y } = cellXY(maze, current);
    const options = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx, ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const nid = cellId(maze, nx, ny);
      if (!visited[nid]) options.push({ dir, nid });
    }
    if (!options.length) { stack.pop(); continue; }
    const { dir, nid } = rng.pick(options);
    maze.walls[current] &= ~dir.bit;
    maze.walls[nid] &= ~dir.opposite;
    visited[nid] = true;
    stack.push(nid);
  }
  if (braidChance > 0) {
    for (let id = 0; id < cols * rows; id++) {
      if (openDegree(maze, id) !== 1 || !rng.chance(braidChance)) continue;
      const { x, y } = cellXY(maze, id);
      const walled = DIRS.filter((dir) => {
        const nx = x + dir.dx, ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (maze.walls[id] & dir.bit);
      });
      if (!walled.length) continue;
      const dir = rng.pick(walled);
      const nid = cellId(maze, x + dir.dx, y + dir.dy);
      maze.walls[id] &= ~dir.bit;
      maze.walls[nid] &= ~dir.opposite;
    }
  }
  return maze;
}

export function openDegree(maze, id) {
  let degree = 0;
  for (const dir of DIRS) if (!(maze.walls[id] & dir.bit)) degree++;
  return degree;
}

export function gateBetween(maze, a, b) {
  return maze.gates.get(edgeKey(a, b)) || null;
}

// Neighbours the player may step to. A locked gate blocks unless the
// caller says to treat gates as passable (beacon distance, wisps, hints).
export function neighbours(maze, id, passLockedGates) {
  const { x, y } = cellXY(maze, id);
  const result = [];
  for (const dir of DIRS) {
    if (maze.walls[id] & dir.bit) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    const nid = cellId(maze, nx, ny);
    const gate = gateBetween(maze, id, nid);
    if (gate && gate.locked && !passLockedGates) continue;
    result.push(nid);
  }
  return result;
}

export function directionBetween(maze, a, b) {
  const pa = cellXY(maze, a), pb = cellXY(maze, b);
  return DIRS.find((d) => pa.x + d.dx === pb.x && pa.y + d.dy === pb.y) || null;
}

// Breadth-first shortest path; returns an array of cell ids including both
// ends, or null when the target cannot be reached under the gate rule.
export function findPath(maze, from, to, passLockedGates) {
  if (from === to) return [from];
  const prev = new Map([[from, -1]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const nid of neighbours(maze, current, passLockedGates)) {
      if (prev.has(nid)) continue;
      prev.set(nid, current);
      if (nid === to) {
        const path = [to];
        let cursor = to;
        while (prev.get(cursor) !== -1) { cursor = prev.get(cursor); path.unshift(cursor); }
        return path;
      }
      queue.push(nid);
    }
  }
  return null;
}

export function distancesFrom(maze, from, passLockedGates) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const nid of neighbours(maze, current, passLockedGates)) {
      if (dist.has(nid)) continue;
      dist.set(nid, dist.get(current) + 1);
      queue.push(nid);
    }
  }
  return dist;
}

export function deadEnds(maze) {
  const ends = [];
  for (let id = 0; id < maze.cols * maze.rows; id++) {
    if (openDegree(maze, id) === 1) ends.push(id);
  }
  return ends;
}

export function manhattan(maze, a, b) {
  const pa = cellXY(maze, a), pb = cellXY(maze, b);
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y);
}
