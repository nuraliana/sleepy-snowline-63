// Sleepy Snowline GP — shared constants. All speeds are in world units per second;
// one world unit is roughly a metre, and the speed readout converts to km/h.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 9;
export const BEST_KEY = 'sleepy-snowline-gp-best-lap-ms';
export const TRACK_HALF_WIDTH = 46;
export const BANK_WIDTH = 70;
export const PLAYER_INDEX = 0;

// Car handling. Top speed ~ 470 u/s reads as ~ 235 km/h on the HUD.
export const CAR = {
  length: 34,
  width: 18,
  accel: 240,
  boostAccel: 200,
  brake: 520,
  reverseAccel: 170,
  maxSpeed: 330,
  boostMaxSpeed: 430,
  maxReverse: 120,
  turnRate: 2.7,
  gripRoad: 0.16,
  gripIce: 0.045,
  gripSnow: 0.10,
  dragRoad: 0.12,
  dragSnow: 0.55,
  dragIce: 0.02,
};

export const BOOST = { max: 100, drain: 42, regen: 7, minToUse: 12 };

// World bounds for the mountain valley the circuit sits in.
export const WORLD = { width: 2400, height: 1600 };

// Player car colour and the AI palette (bright, distinct at night).
export const PLAYER_COLOR = '#ff5340';
export const AI_COLORS = ['#ffd23e', '#3ec6ff', '#7dff6a', '#ff8ad8', '#b78cff', '#ff9a3e', '#5cffd1', '#e8e8e8'];
export const AI_NAMES = ['Yuki', 'Boreal', 'Frost', 'Comet', 'Pine', 'Glacier', 'Aurora', 'Blizzard'];
