// The run itself: one lantern-bearer, five mazes, a clock and a heart count.
// The world owns the rules — movement, keys and doors, traps, guardians,
// pickups, the timer and the fog of war — and the renderer only paints what
// it holds. Positions are cell coordinates; the bearer walks smoothly
// between neighbouring cells at PLAYER.speed cells a second.
import { BOARD, HEARTS, LIGHT, PLAYER, SCORE, STEP } from './config.js';
import { LEVELS, LEVEL_COUNT } from './levels.js';
import { cellKey, findPath, generateMaze, isOpen, placeContents } from './maze.js';
import { createRandom } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_LEVEL = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;

export function createWorld(random, audio) {
  const baseSeed = Math.floor(random() * 4294967296);
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    layout: null,
    guardians: [],
    // Float position in cell coordinates; the bearer stands on cell centres.
    px: 1.5, py: 1.5,
    cellX: 1, cellY: 1,
    moveX: 0, moveY: 0,
    path: [],
    hearts: HEARTS,
    timeLeft: LEVELS[0].timeLimit,
    score: 0,
    steps: 0,
    keys: 0,
    light: LIGHT.base,
    explored: new Set(),
    invulnerable: 0,
    status: 'playing',
    loseReason: '',
    message: LEVELS[0].hint,
    messageUntil: 0,
    elapsed: 0,
    levelsCleared: 0,
  };

  function buildLevel(index) {
    const spec = LEVELS[index];
    const levelRandom = createRandom((baseSeed + index * 7919) | 0);
    const maze = generateMaze(spec.cols, spec.rows, levelRandom);
    const layout = placeContents(maze, spec, levelRandom);
    state.levelIndex = index;
    state.level = spec;
    state.layout = layout;
    state.px = layout.start.x + 0.5;
    state.py = layout.start.y + 0.5;
    state.cellX = layout.start.x;
    state.cellY = layout.start.y;
    state.moveX = 0;
    state.moveY = 0;
    state.path = [];
    state.timeLeft = spec.timeLimit;
    state.keys = 0;
    state.light = LIGHT.base;
    state.explored = new Set([cellKey(layout.start.x, layout.start.y)]);
    state.invulnerable = 0;
    state.status = 'playing';
    state.message = spec.hint;
    state.messageUntil = state.elapsed + 4;
    state.guardians = [];
    for (let g = 0; g < spec.guardians; g += 1) {
      const guardian = makeGuardian(layout, levelRandom, g);
      if (guardian) state.guardians.push(guardian);
    }
    revealAround();
  }

  /** A guardian patrols one straight corridor run off the main route, back and forth. */
  function makeGuardian(layout, levelRandom, index) {
    const maze = layout.maze;
    const mainRoute = layout.mainRoute ?? new Set();
    const runs = [];
    for (let y = 1; y < maze.rows - 1; y += 1) {
      for (let x = 1; x < maze.cols - 1; x += 1) {
        if (!isOpen(maze, x, y)) continue;
        if (isOpen(maze, x + 1, y) && isOpen(maze, x + 2, y)) {
          const cells = [{ x, y }, { x: x + 1, y }, { x: x + 2, y }];
          if (!cells.some((c) => mainRoute.has(cellKey(c.x, c.y)))) runs.push({ cells, axis: 'x' });
        }
        if (isOpen(maze, x, y + 1) && isOpen(maze, x, y + 2)) {
          const cells = [{ x, y }, { x, y: y + 1 }, { x, y: y + 2 }];
          if (!cells.some((c) => mainRoute.has(cellKey(c.x, c.y)))) runs.push({ cells, axis: 'y' });
        }
      }
    }
    if (runs.length === 0) return null;
    const run = runs[Math.floor(levelRandom() * runs.length)];
    return {
      cells: run.cells,
      at: index % run.cells.length,
      dir: 1,
      progress: 0,
      speed: 1.6 + index * 0.3,
    };
  }

  function revealAround() {
    const r = state.light;
    const cx = Math.floor(state.px);
    const cy = Math.floor(state.py);
    const reach = Math.ceil(r);
    for (let y = cy - reach; y <= cy + reach; y += 1) {
      for (let x = cx - reach; x <= cx + reach; x += 1) {
        if (!isOpen(state.layout.maze, x, y)) continue;
        const dx = x + 0.5 - state.px;
        const dy = y + 0.5 - state.py;
        if (dx * dx + dy * dy <= r * r + 0.5) state.explored.add(cellKey(x, y));
      }
    }
  }

  function say(text, seconds) {
    state.message = text;
    state.messageUntil = state.elapsed + seconds;
  }

  function doorBlocked() {
    return !state.layout.door.open && state.keys === 0;
  }

  function canEnter(x, y) {
    if (!isOpen(state.layout.maze, x, y)) return false;
    if (x === state.layout.door.x && y === state.layout.door.y && doorBlocked()) return false;
    return true;
  }

  /** Queue a click-to-move route to a tile, preferring a route without traps. */
  function walkTo(tx, ty) {
    if (state.status !== 'playing') return;
    if (!isOpen(state.layout.maze, tx, ty)) return;
    const blocked = new Set();
    if (doorBlocked()) blocked.add(cellKey(state.layout.door.x, state.layout.door.y));
    const trapKeys = new Set(state.layout.traps.filter((t) => t.armed).map((t) => cellKey(t.x, t.y)));
    const safe = findPath(state.layout.maze, state.cellX, state.cellY, tx, ty, new Set([...blocked, ...trapKeys]));
    const path = safe ?? findPath(state.layout.maze, state.cellX, state.cellY, tx, ty, blocked);
    if (!path || path.length < 2) return;
    state.path = path.slice(1);
    state.moveX = 0;
    state.moveY = 0;
  }

  function hurt(reason) {
    if (state.invulnerable > 0 || state.status !== 'playing') return EVENT_NONE;
    state.hearts -= 1;
    state.invulnerable = PLAYER.invulnerable;
    state.path = [];
    if (reason === 'trap') {
      state.timeLeft = Math.max(0, state.timeLeft - 4);
      say('Duri! −1 hati, −4 detik.', 2.5);
      audio.trap();
    } else {
      say('Penjaga menangkapmu! Kembali ke awal lorong.', 2.5);
      audio.guardian();
      state.px = state.layout.start.x + 0.5;
      state.py = state.layout.start.y + 0.5;
      state.cellX = state.layout.start.x;
      state.cellY = state.layout.start.y;
      state.moveX = 0;
      state.moveY = 0;
    }
    if (state.hearts <= 0) {
      state.status = 'lost';
      state.loseReason = reason === 'trap' ? 'Duri-duri itu menghabiskan hatimu.' : 'Penjaga menghabiskan hatimu.';
      audio.lose();
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function enterCell(x, y) {
    const layout = state.layout;
    let events = EVENT_NONE;
    state.steps += 1;
    if (x === layout.key.x && y === layout.key.y && !layout.key.taken) {
      layout.key.taken = true;
      state.keys += 1;
      state.score += SCORE.key;
      say('Kunci didapat! Pintu terkunci kini bisa dibuka.', 3);
      audio.key();
      events |= EVENT_PICKUP;
    }
    if (x === layout.door.x && y === layout.door.y && !layout.door.open) {
      layout.door.open = true;
      say('Pintu terbuka. Jalan keluar sudah dekat.', 3);
      audio.door();
      events |= EVENT_PICKUP;
    }
    for (const coin of layout.coins) {
      if (!coin.taken && coin.x === x && coin.y === y) {
        coin.taken = true;
        state.score += SCORE.coin;
        audio.coin();
        events |= EVENT_PICKUP;
      }
    }
    for (const lantern of layout.lanterns) {
      if (!lantern.taken && lantern.x === x && lantern.y === y) {
        lantern.taken = true;
        state.light = Math.min(LIGHT.max, state.light + LIGHT.bonus);
        state.score += SCORE.lantern;
        say('Lentera baru! Cahayamu makin jauh.', 2.5);
        audio.lantern();
        events |= EVENT_PICKUP;
      }
    }
    for (const trap of layout.traps) {
      if (trap.armed && trap.x === x && trap.y === y) {
        trap.armed = false;
        events |= hurt('trap');
        if (state.status !== 'playing') return events;
      }
    }
    if (x === layout.exit.x && y === layout.exit.y) {
      const bonus = SCORE.level + Math.ceil(state.timeLeft) * SCORE.secondLeft;
      state.score += bonus;
      state.levelsCleared += 1;
      state.clearedName = state.level.name;
      if (state.levelIndex + 1 >= LEVEL_COUNT) {
        state.status = 'won';
        audio.win();
        return events | EVENT_WIN;
      }
      audio.level();
      buildLevel(state.levelIndex + 1);
      return events | EVENT_LEVEL;
    }
    return events;
  }

  function stepGuardians(dt) {
    for (const guardian of state.guardians) {
      guardian.progress += guardian.speed * dt;
      while (guardian.progress >= 1) {
        guardian.progress -= 1;
        guardian.at += guardian.dir;
        if (guardian.at >= guardian.cells.length - 1) { guardian.at = guardian.cells.length - 1; guardian.dir = -1; }
        if (guardian.at <= 0) { guardian.at = 0; guardian.dir = 1; }
      }
    }
    for (const guardian of state.guardians) {
      const cell = guardian.cells[guardian.at];
      const gx = cell.x + 0.5;
      const gy = cell.y + 0.5;
      const dx = gx - state.px;
      const dy = gy - state.py;
      if (dx * dx + dy * dy < 0.36) {
        const events = hurt('guardian');
        if (events) return events;
      }
    }
    return EVENT_NONE;
  }

  /**
   * Advance the world one fixed step. `dir` is the keyboard direction for
   * this step (or null). Returns an event bitmask for sounds and screens.
   */
  function step(dt, dir, attract) {
    state.elapsed += dt;
    if (attract) return EVENT_NONE;
    if (state.status !== 'playing') return EVENT_NONE;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = 'lost';
      state.loseReason = 'Waktu habis sebelum kau menemukan jalan keluar.';
      audio.lose();
      return EVENT_OVER;
    }
    if (state.invulnerable > 0) state.invulnerable -= dt;

    // Keyboard input overrides a click route; a fresh press starts a step.
    if (dir) {
      state.path = [];
      if (state.moveX === 0 && state.moveY === 0) {
        const nx = state.cellX + dir.dx;
        const ny = state.cellY + dir.dy;
        if (canEnter(nx, ny)) {
          state.moveX = dir.dx;
          state.moveY = dir.dy;
        } else if (nx === state.layout.door.x && ny === state.layout.door.y && doorBlocked()) {
          say('Terkunci. Cari kuncinya dulu.', 1.6);
          audio.locked();
        }
      }
    } else if (state.path.length > 0 && state.moveX === 0 && state.moveY === 0) {
      const next = state.path[0];
      const dx = next.x - state.cellX;
      const dy = next.y - state.cellY;
      if (canEnter(next.x, next.y)) {
        state.moveX = dx;
        state.moveY = dy;
      } else {
        state.path = [];
      }
    }

    if (state.moveX !== 0 || state.moveY !== 0) {
      const speed = PLAYER.speed * dt;
      state.px += state.moveX * speed;
      state.py += state.moveY * speed;
      const targetX = state.cellX + state.moveX + 0.5;
      const targetY = state.cellY + state.moveY + 0.5;
      const arrived =
        (state.moveX > 0 && state.px >= targetX) || (state.moveX < 0 && state.px <= targetX) ||
        (state.moveY > 0 && state.py >= targetY) || (state.moveY < 0 && state.py <= targetY);
      if (arrived) {
        state.px = targetX;
        state.py = targetY;
        state.cellX += state.moveX;
        state.cellY += state.moveY;
        if (state.path.length > 0) state.path.shift();
        state.moveX = 0;
        state.moveY = 0;
        revealAround();
        const events = enterCell(state.cellX, state.cellY);
        if (events & (EVENT_LEVEL | EVENT_WIN)) return events;
        if (events & EVENT_OVER) return events;
      }
    }

    const guardianEvents = stepGuardians(dt);
    if (guardianEvents) return guardianEvents;
    return EVENT_NONE;
  }

  function reset() {
    state.score = 0;
    state.steps = 0;
    state.hearts = HEARTS;
    state.levelsCleared = 0;
    state.elapsed = 0;
    buildLevel(0);
  }

  buildLevel(0);

  return {
    state,
    step,
    reset,
    walkTo,
    boardCellAt(clientX, clientY) {
      const cellW = BOARD.width / state.layout.maze.cols;
      const cellH = BOARD.height / state.layout.maze.rows;
      const x = Math.floor((clientX - BOARD.x) / cellW);
      const y = Math.floor((clientY - BOARD.y) / cellH);
      if (x < 0 || y < 0 || x >= state.layout.maze.cols || y >= state.layout.maze.rows) return null;
      return { x, y };
    },
  };
}
