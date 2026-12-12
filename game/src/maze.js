// Maze growing and solving: a recursive-backtracker maze on an odd grid, the
// shortest route through it, and where the run's key, locked door, traps,
// lanterns and coins go. Everything here is pure data — no drawing, no input.
import { shuffle } from './random.js';

export const CELL = { WALL: 1, FLOOR: 0 };

/** Four neighbour steps, as {dx, dy} pairs. */
export const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

/** Key of a cell in the "x,y" form the maps below use. */
export function cellKey(x, y) {
  return `${x},${y}`;
}

/**
 * Grow a maze `cols` by `rows` (both odd) with the seeded generator.
 * Returns { cols, rows, grid } where grid[y][x] is CELL.WALL or CELL.FLOOR.
 * The start cell is (1, 1); the exit cell is (cols - 2, rows - 2).
 */
export function generateMaze(cols, rows, random) {
  const grid = [];
  for (let y = 0; y < rows; y += 1) {
    grid.push(new Array(cols).fill(CELL.WALL));
  }
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = CELL.FLOOR;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of shuffle(random, DIRS)) {
      const nx = current.x + dir.dx * 2;
      const ny = current.y + dir.dy * 2;
      if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && grid[ny][nx] === CELL.WALL) {
        options.push({ x: nx, y: ny, between: { x: current.x + dir.dx, y: current.y + dir.dy } });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[0];
    grid[next.between.y][next.between.x] = CELL.FLOOR;
    grid[next.y][next.x] = CELL.FLOOR;
    stack.push({ x: next.x, y: next.y });
  }
  return { cols, rows, grid };
}

/** Is the cell at (x, y) open floor inside the maze? */
export function isOpen(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows && maze.grid[y][x] === CELL.FLOOR;
}

/**
 * Breadth-first distances from (sx, sy) over open cells. `blocked` is a Set
 * of cell keys the search must not step on (a locked door, say).
 * Returns a Map keyed by cellKey with the step count, or -1 where unreachable.
 */
export function bfsDistances(maze, sx, sy, blocked) {
  const dist = new Map();
  const queue = [{ x: sx, y: sy }];
  dist.set(cellKey(sx, sy), 0);
  while (queue.length > 0) {
    const cell = queue.shift();
    const d = dist.get(cellKey(cell.x, cell.y));
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      const key = cellKey(nx, ny);
      if (!isOpen(maze, nx, ny) || dist.has(key) || (blocked && blocked.has(key))) continue;
      dist.set(key, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/**
 * The shortest route from (sx, sy) to (tx, ty) as a list of cells, start
 * included, or null when no route exists. `blocked` is a Set of cell keys the
 * route must not step on (a locked door before its key, say).
 */
export function findPath(maze, sx, sy, tx, ty, blocked) {
  const cameFrom = new Map();
  const queue = [{ x: sx, y: sy }];
  cameFrom.set(cellKey(sx, sy), null);
  while (queue.length > 0) {
    const cell = queue.shift();
    if (cell.x === tx && cell.y === ty) {
      const path = [];
      let at = cell;
      while (at) {
        path.unshift(at);
        at = cameFrom.get(cellKey(at.x, at.y));
      }
      return path;
    }
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      const key = cellKey(nx, ny);
      if (!isOpen(maze, nx, ny) || cameFrom.has(key) || (blocked && blocked.has(key))) continue;
      cameFrom.set(key, cell);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** Cells with exactly one open neighbour: the maze's dead ends. */
export function deadEnds(maze) {
  const ends = [];
  for (let y = 1; y < maze.rows - 1; y += 1) {
    for (let x = 1; x < maze.cols - 1; x += 1) {
      if (!isOpen(maze, x, y)) continue;
      let open = 0;
      for (const dir of DIRS) if (isOpen(maze, x + dir.dx, y + dir.dy)) open += 1;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

/**
 * Place a level's contents on a fresh maze: the exit, a key far from the
 * start, a locked door guarding the exit approach, spike traps on the route's
 * side branches, lanterns that widen the light, and coins along the way.
 * Returns the full level layout.
 */
export function placeContents(maze, spec, random) {
  const start = { x: 1, y: 1 };
  const exit = { x: maze.cols - 2, y: maze.rows - 2 };
  const dist = bfsDistances(maze, start.x, start.y);
  const route = findPath(maze, start.x, start.y, exit.x, exit.y, null) ?? [];
  const routeKeys = new Set(route.map((c) => cellKey(c.x, c.y)));
  // The locked door sits on the route a few steps before the exit.
  const doorIndex = Math.max(2, route.length - 3);
  const doorCell = route[doorIndex] ?? exit;
  // The key must be reachable WITHOUT passing the locked door, or the level
  // could never be won: measure distances with the door treated as a wall
  // and hide the key far away inside that reachable region.
  const distNoDoor = bfsDistances(maze, start.x, start.y, new Set([cellKey(doorCell.x, doorCell.y)]));
  const far = [...distNoDoor.entries()]
    .filter(([key, d]) => d >= Math.floor(route.length * 0.55) && key !== cellKey(exit.x, exit.y) && key !== cellKey(doorCell.x, doorCell.y))
    .map(([key]) => key);
  const farCells = shuffle(random, far).map((key) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  });

  // The key hides far from the start, never on the exit cell itself.
  const keyCell = farCells[0] ?? { x: 1, y: maze.rows - 2 };

  // The main route — start to key, then key to the exit — is the run's
  // spine. Traps and guardians live OFF it, on the side branches: a careful
  // player who follows the spine stays safe, while a wrong turn (or a greedy
  // detour for a lantern) is what costs a heart. A trap on the only route
  // would punish every player alike, which is not a choice at all.
  const toKey = findPath(maze, start.x, start.y, keyCell.x, keyCell.y, new Set([cellKey(doorCell.x, doorCell.y)])) ?? [];
  const keyToExit = findPath(maze, keyCell.x, keyCell.y, exit.x, exit.y, null) ?? [];
  const mainRoute = new Set([...toKey, ...keyToExit].map((c) => cellKey(c.x, c.y)));

  // Spike traps: on the route's side branches only, never on the start, key,
  // door or exit.
  const forbidden = new Set([
    cellKey(start.x, start.y), cellKey(exit.x, exit.y),
    cellKey(keyCell.x, keyCell.y), cellKey(doorCell.x, doorCell.y),
  ]);
  const branchCells = shuffle(random, [...dist.keys()]
    .filter((key) => !routeKeys.has(key) && !mainRoute.has(key) && !forbidden.has(key))
    .map((key) => {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    }));
  const traps = [];
  for (const cell of branchCells) {
    if (traps.length >= spec.traps) break;
    traps.push({ ...cell, armed: true });
    forbidden.add(cellKey(cell.x, cell.y));
  }

  // Lanterns widen the light; coins pay for the detour. Both favour dead ends
  // so a wrong turn can still be worth something — sometimes.
  const ends = shuffle(random, deadEnds(maze).filter((c) => !forbidden.has(cellKey(c.x, c.y))));
  const lanterns = [];
  for (const cell of ends) {
    if (lanterns.length >= spec.lanterns) break;
    lanterns.push({ ...cell, taken: false });
    forbidden.add(cellKey(cell.x, cell.y));
  }
  const coins = [];
  const coinPool = shuffle(random, [...dist.keys()]
    .filter((key) => !forbidden.has(key) && !routeKeys.has(key))
    .concat(route.filter((c) => !forbidden.has(cellKey(c.x, c.y))).map((c) => cellKey(c.x, c.y)))
    .map((key) => {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    }));
  for (const cell of coinPool) {
    if (coins.length >= spec.coins) break;
    coins.push({ ...cell, taken: false });
    forbidden.add(cellKey(cell.x, cell.y));
  }

  return { maze, start, exit, key: { ...keyCell, taken: false }, door: { ...doorCell, open: false }, traps, lanterns, coins, mainRoute };
}
