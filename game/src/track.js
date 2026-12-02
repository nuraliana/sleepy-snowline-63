// The Snowline circuit: a closed Catmull-Rom loop through mountain control points.
// The lower stretch zig-zags into a tight chicane; two stretches are glare ice.
// The track is sampled into evenly spaced points once, so cars can ask "where am I
// on the lap" by finding the nearest sample to their position.
import { TRACK_HALF_WIDTH, WORLD } from './config.js';
import { range } from './random.js';

// Control points of the loop (world units). The chicane is the S in the south-west.
const CONTROL = [
  [340, 760], [520, 430], [940, 300], [1380, 320], [1760, 470],
  [2060, 700], [2110, 1010], [1920, 1260], [1520, 1370], [1180, 1290],
  [1060, 1080], [900, 1190], [790, 1000], [620, 1240], [420, 1180], [280, 990],
];

const SAMPLES_PER_SEGMENT = 40;

// Ice patches, as fractions of lap distance: a long sheet on the north straight
// and a short sheet right after the chicane exit.
export const ICE_ZONES = [
  { from: 0.16, to: 0.235 },
  { from: 0.60, to: 0.645 },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1)
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function buildTrack(rng) {
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      const t = k / SAMPLES_PER_SEGMENT;
      points.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  // Cumulative distance, tangent and ice flag per sample.
  let length = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    a.s = length;
    a.tx = dx / (d || 1);
    a.ty = dy / (d || 1);
    length += d;
  }
  for (const p of points) {
    const f = p.s / length;
    p.ice = ICE_ZONES.some((z) => f >= z.from && f <= z.to);
  }
  const track = { points, length, halfWidth: TRACK_HALF_WIDTH };

  // Frozen lake inside the loop, and snow pines scattered outside the asphalt.
  track.lake = { x: 1180, y: 830, rx: 330, ry: 210 };
  track.pines = [];
  let guard = 0;
  while (track.pines.length < 150 && guard < 4000) {
    guard += 1;
    const x = range(rng, 40, WORLD.width - 40);
    const y = range(rng, 40, WORLD.height - 40);
    const near = nearestSample(track, x, y, null);
    if (near.dist < TRACK_HALF_WIDTH + 55) continue;
    const ldx = (x - track.lake.x) / track.lake.rx;
    const ldy = (y - track.lake.y) / track.lake.ry;
    if (ldx * ldx + ldy * ldy < 1.15) continue;
    track.pines.push({ x, y, r: range(rng, 13, 24), shade: rng() });
  }
  // A few drifts of deep snow to read as texture on the ground.
  track.drifts = [];
  for (let i = 0; i < 90; i += 1) {
    track.drifts.push({ x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height), r: range(rng, 26, 90) });
  }
  return track;
}

/**
 * Nearest centreline sample to (x, y). `hint` is the caller's last sample index:
 * the search walks a window around it, which is both fast and stable lap to lap.
 * Returns { index, dist, lateral, s } where lateral is signed distance from the line
 * (positive to the left of travel) and s is lap distance.
 */
export function nearestSample(track, x, y, hint) {
  const pts = track.points;
  const count = pts.length;
  // hint === null scans the whole loop (used once, while placing scenery).
  if (hint === null || hint === undefined) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const p = pts[best];
    const lateral = (x - p.x) * -p.ty + (y - p.y) * p.tx;
    return { index: best, dist: Math.sqrt(bestD2), lateral, s: p.s };
  }
  const window = 60;
  let best = -1;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = pts[best];
  // Signed lateral offset: cross product of tangent and (pos - point).
  const lateral = (x - p.x) * -p.ty + (y - p.y) * p.tx;
  return { index: best, dist: Math.sqrt(bestD2), lateral, s: p.s };
}

/** Point on the centreline `ahead` units past sample `index`, plus its tangent. */
export function pointAhead(track, index, ahead) {
  const pts = track.points;
  const stepLen = track.length / pts.length;
  const steps = Math.round(ahead / stepLen);
  const i = (((index + steps) % pts.length) + pts.length) % pts.length;
  return pts[i];
}

/** World position of a grid slot: `back` units behind the start line, `side` across. */
export function gridSpot(track, back, side) {
  const pts = track.points;
  const stepLen = track.length / pts.length;
  const steps = Math.round(back / stepLen);
  const i = (((0 - steps) % pts.length) + pts.length) % pts.length;
  const p = pts[i];
  return {
    x: p.x + -p.ty * side,
    y: p.y + p.tx * side,
    angle: Math.atan2(p.ty, p.tx),
  };
}
