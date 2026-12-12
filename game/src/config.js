// Labirin Lentera — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The maze board's area on the canvas (the minimap lives to its right). */
export const BOARD = { x: 24, y: 84, width: 880, height: 612 };
/** The minimap panel's area on the canvas. */
export const MAP = { x: 928, y: 84, width: 328, height: 300 };

export const PLAYER = {
  /** Cells per second the lantern-bearer walks. */
  speed: 7.5,
  /** Seconds of protection after a trap bites. */
  invulnerable: 1.2,
};

export const HEARTS = 3;

/** How far the lantern light reaches, in cells, before a lantern pickup widens it. */
export const LIGHT = { base: 3.2, bonus: 1.1, max: 5.5 };

export const TRAP = {
  /** Seconds a spike trap adds back to the clock is a penalty, not a heal. */
  timePenalty: 4,
};

/** Points for each thing a run can collect or finish. */
export const SCORE = { coin: 25, lantern: 40, key: 50, level: 200, secondLeft: 10 };

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#171b26',
  panelEdge: '#2c3448',
  floor: '#232838',
  floorSeen: '#1a1e2c',
  wall: '#4a5878',
  wallTop: '#6b7ba3',
  text: '#f2ead8',
  muted: '#9aa3b8',
  gold: '#f2c94c',
  lantern: '#ffb347',
  exit: '#58e6a0',
  exitGlow: '#2ee6a8',
  door: '#c98a4b',
  key: '#ffd94d',
  trap: '#e5534b',
  heart: '#ff6b81',
  player: '#ffe9a8',
  path: '#3d4a6b',
  fog: 'rgba(8, 10, 16, 0.92)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'labirin-lentera.best';
