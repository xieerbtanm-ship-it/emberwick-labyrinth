// Emberwick Labyrinth — shared tuning, palette and layout constants.
// One job: every number the other modules agree on lives here.

export const VIEW = { width: 1280, height: 800 };
export const MAZE_RECT = { x: 28, y: 108, width: 872, height: 656 };
export const PANEL_RECT = { x: 920, y: 108, width: 332, height: 656 };
export const HUD_RECT = { x: 28, y: 22, width: 1224, height: 70 };

export const PALETTE = {
  night: '#171126',
  nightDeep: '#0d0a1c',
  panel: '#241a3d',
  panelEdge: '#4a3670',
  parchment: '#f3e5c3',
  parchmentDim: '#c9b48a',
  ember: '#ffb347',
  emberHot: '#ff7a2f',
  exitGlow: '#7dffb0',
  exitCore: '#eaffef',
  hedge: '#2e5d43',
  hedgeLight: '#4c8a5f',
  hedgeDark: '#1d3d2c',
  stone: '#5b5470',
  floor: '#3a2c52',
  floorSeen: '#57406e',
  floorNear: '#7a5a72',
  danger: '#ff5d73',
  wisp: '#9be7ff',
  gold: '#ffd94d',
  chalk: '#ffffff',
};

export const DIFFICULTIES = [
  { id: 'ember', name: 'Ember', blurb: 'Gentle dusk, generous oil', oil: 130, drain: 0.42, light: 3.1, sentryBonus: 0 },
  { id: 'dusk', name: 'Dusk', blurb: 'The intended lantern run', oil: 105, drain: 0.58, light: 2.7, sentryBonus: 0 },
  { id: 'midnight', name: 'Midnight', blurb: 'Thin light, hungry dark', oil: 88, drain: 0.78, light: 2.3, sentryBonus: 1 },
];

// Depth is the reason the maze hardens: it grows, gains locked gates that
// force detours for keys, more thorn traps, more patrolling wisps, and the
// lantern radius shrinks a little each descent.
export function levelSpec(depth, difficulty) {
  const d = Math.max(1, depth);
  return {
    depth: d,
    cols: Math.min(13 + (d - 1) * 2, 25),
    rows: Math.min(9 + Math.floor((d - 1) * 1.2), 15),
    gates: Math.min(1 + Math.floor((d - 1) / 2), 3),
    traps: 2 + d,
    sentries: Math.min(1 + Math.floor(d / 2), 4) + difficulty.sentryBonus,
    oilFlasks: 2 + Math.floor(d / 2),
    treasures: 2 + Math.floor(d / 2),
    braid: Math.min(0.1 + d * 0.02, 0.22),
    light: Math.max(difficulty.light - (d - 1) * 0.16, 2.1),
    oil: difficulty.oil + (d - 1) * 14,
    drain: difficulty.drain + (d - 1) * 0.045,
    hintCharges: 3,
    shearCharges: 1,
  };
}

export const LORE = [
  'A chalk arrow, long faded: "the hedge remembers kindness."',
  'Someone carved a tiny sun into the stone. It still feels warm.',
  'A ribbon tied to a thorn. Whoever left it was in a hurry.',
  'Scratches count the nights. The last mark is unfinished.',
  'A moth the size of a coin watches you, unbothered.',
  'Old footprints circle here twice, then stop being footprints.',
  'A bell with no clapper. It rings anyway, very softly.',
  'The stones here spell nothing. They are proud of it.',
];

export const SCORE = {
  step: 0,
  treasure: 150,
  lore: 40,
  key: 60,
  gate: 100,
  oilFlask: 25,
  chalkMark: 5,
  hintCost: 40,
  trapPenalty: 60,
  wispPenalty: 120,
  exitBase: 1000,
  oilBonusPerPoint: 4,
  timeBonusCap: 600,
};

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}
