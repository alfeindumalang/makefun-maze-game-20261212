// The screenshot scenes behind ?shot=start|play|victory|over. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that
// walks the shortest route to the key and then the exit (preferring routes
// without armed traps and steering clear of patrolling guardians), so every
// frame is what a real game really looks like and the same seed always gives
// the same frame.
import { STEP } from './config.js';
import { EVENT_LEVEL, EVENT_OVER, EVENT_WIN } from './world.js';
import { cellKey, findPath } from './maze.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 9;
const MAX_STEPS = 90000;

/** The autopilot's next step: toward the key, then toward the exit. */
function autopilotDirection(state) {
  const layout = state.layout;
  const blocked = new Set();
  if (state.keys === 0 && !layout.door.open) blocked.add(cellKey(layout.door.x, layout.door.y));
  for (const trap of layout.traps) if (trap.armed) blocked.add(cellKey(trap.x, trap.y));
  for (const guardian of state.guardians) {
    for (const cell of guardian.cells) {
      blocked.add(cellKey(cell.x, cell.y));
      blocked.add(cellKey(cell.x + 1, cell.y));
      blocked.add(cellKey(cell.x - 1, cell.y));
      blocked.add(cellKey(cell.x, cell.y + 1));
      blocked.add(cellKey(cell.x, cell.y - 1));
    }
  }
  const target = layout.key.taken ? layout.exit : layout.key;
  let path = findPath(layout.maze, state.cellX, state.cellY, target.x, target.y, blocked);
  if (!path) {
    const loose = new Set();
    if (state.keys === 0 && !layout.door.open) loose.add(cellKey(layout.door.x, layout.door.y));
    path = findPath(layout.maze, state.cellX, state.cellY, target.x, target.y, loose);
  }
  if (!path) path = findPath(layout.maze, state.cellX, state.cellY, target.x, target.y, null);
  if (!path || path.length < 2) return null;
  const next = path[1];
  return { dx: next.x - state.cellX, dy: next.y - state.cellY };
}

/**
 * Set `world` to the named scene (start, play, victory or over; any other
 * name is start) and return the screen to draw over it and the best score.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'victory' && name !== 'over') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'over') {
    // Play well for a while, then stand still: the clock runs out with the
    // map half explored, exactly as a lost run looks.
    const playSteps = Math.floor(20 / STEP);
    for (let index = 0; index < playSteps; index += 1) {
      const events = world.step(STEP, autopilotDirection(state), false);
      if (events & (EVENT_OVER | EVENT_WIN | EVENT_LEVEL)) break;
    }
    for (let index = 0; index < MAX_STEPS; index += 1) {
      if (world.step(STEP, null, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: state.score };
  }
  if (name === 'victory') {
    for (let index = 0; index < MAX_STEPS; index += 1) {
      const events = world.step(STEP, autopilotDirection(state), false);
      if (events & EVENT_WIN) return { screen: SCREEN_WIN, best: state.score };
      if (events & EVENT_OVER) return { screen: SCREEN_OVER, best: state.score };
    }
    return { screen: SCREEN_PLAY, best: state.score };
  }
  for (let index = 0; index < Math.floor(PLAY_SECONDS / STEP); index += 1) {
    const events = world.step(STEP, autopilotDirection(state), false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
    if (events & EVENT_LEVEL) break;
  }
  return { screen: SCREEN_PLAY, best: state.score };
}
