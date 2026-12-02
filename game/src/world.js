// The race itself: nine cars, three laps, ice, snow banks and a boost tank.
// Physics are arcade on purpose: each car keeps a velocity vector that chases its
// heading, and the chase rate is the grip — low on ice, so the car slides wide.
import { BOOST, CAR, PLAYER_INDEX, RACER_COUNT, TOTAL_LAPS } from './config.js';
import { buildTrack, gridSpot, nearestSample, pointAhead } from './track.js';
import { range } from './random.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;

function makeCar(i, spot, color, name, skill, lineOffset) {
  return {
    index: i,
    name,
    color,
    x: spot.x,
    y: spot.y,
    angle: spot.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    sample: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalS: 0,
    finished: false,
    finishTime: null,
    position: i + 1,
    boost: BOOST.max,
    boosting: false,
    onIce: false,
    offRoad: false,
    passedHalf: false,
    skill,
    lineOffset,
    steerSmooth: 0,
    isPlayer: i === PLAYER_INDEX,
  };
}

/** Fresh race state from a seeded generator. Grid: two columns, player last row. */
export function createWorld(rng) {
  const track = buildTrack(rng);
  const names = ['YOU', 'Yuki', 'Boreal', 'Frost', 'Comet', 'Pine', 'Glacier', 'Aurora', 'Blizzard'];
  const colors = ['#ff5340', '#ffd23e', '#3ec6ff', '#7dff6a', '#ff8ad8', '#b78cff', '#ff9a3e', '#5cffd1', '#e8e8e8'];
  const state = {
    track,
    cars: [],
    time: 0,
    raceTime: 0,
    running: false,
    countdown: 0,
    finished: false,
    results: [],
    playerBestLap: null,
    message: '',
  };
  for (let i = 0; i < RACER_COUNT; i += 1) {
    // The player starts at the back of the grid (slot 8) and has to fight past
    // all eight rivals; the AI fill the slots ahead in order.
    const slot = i === PLAYER_INDEX ? RACER_COUNT - 1 : i - 1;
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const spot = gridSpot(track, 26 + row * 50, col === 0 ? -30 : 30);
    const car = makeCar(
      i,
      spot,
      colors[i],
      names[i],
      i === PLAYER_INDEX ? 1 : range(rng, 0.82, 0.97),
      i === PLAYER_INDEX ? 0 : range(rng, -26, 26),
    );
    car.position = slot + 1;
    state.cars.push(car);
  }
  return state;
}

/** Put every car back on the grid and clear the clocks. */
export function resetRace(state, rng) {
  const fresh = createWorld(rng);
  state.track = fresh.track;
  state.cars = fresh.cars;
  state.time = 0;
  state.raceTime = 0;
  state.running = false;
  state.countdown = 0;
  state.finished = false;
  state.results = [];
  state.playerBestLap = null;
  state.message = '';
}

/** Steering + throttle for an AI car chasing its racing line. Also used by the
 * screenshot autopilot, so the player car drives the same way in shots. */
export function aiDrive(state, car, dt) {
  const track = state.track;
  const look = 100 + car.speed * 0.3;
  const target = pointAhead(track, car.sample, look);
  // Aim at the racing line: centreline shifted by this car's own offset.
  const tx = target.x + -target.ty * car.lineOffset;
  const ty = target.y + target.tx * car.lineOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  // Slow for sharp corners: the tighter the turn ahead, the lower the target speed.
  const near = pointAhead(track, car.sample, 60);
  const far = pointAhead(track, car.sample, 200);
  const turn = Math.abs(Math.atan2(far.ty, far.tx) - Math.atan2(near.ty, near.tx));
  const cornerSpeed = CAR.maxSpeed * (turn > 0.55 ? 0.52 : turn > 0.3 ? 0.72 : 0.94);
  const targetSpeed = Math.min(CAR.maxSpeed, cornerSpeed) * car.skill;
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 40 ? 1 : 0;
  return { steer, throttle, brake, boost: false };
}

/** One fixed step for one car. `drive` is { steer, throttle, brake, boost }. */
function stepCar(state, car, drive, dt) {
  const track = state.track;
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const ice = track.points[near.index].ice;
  const offRoad = Math.abs(near.lateral) > track.halfWidth;
  car.onIce = ice && !offRoad;
  car.offRoad = offRoad;

  const grip = car.onIce ? CAR.gripIce : offRoad ? CAR.gripSnow : CAR.gripRoad;
  const drag = car.onIce ? CAR.dragIce : offRoad ? CAR.dragSnow : CAR.dragRoad;

  // Boost: a limited tank, only while moving and only on throttle.
  car.boosting = false;
  if (drive.boost && car.boost > 0 && drive.throttle > 0 && car.speed > 60) {
    car.boosting = true;
    car.boost = Math.max(0, car.boost - BOOST.drain * dt);
  } else {
    car.boost = Math.min(BOOST.max, car.boost + BOOST.regen * dt);
  }

  const top = car.boosting ? CAR.boostMaxSpeed : CAR.maxSpeed;
  // Deep snow caps speed hard: cutting a corner through the runoff costs time.
  const cappedTop = offRoad ? Math.min(top, 170) : top;
  if (drive.throttle > 0) {
    car.speed += (CAR.accel + (car.boosting ? CAR.boostAccel : 0)) * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    car.speed -= CAR.brake * dt;
    if (car.speed < 0) car.speed = Math.max(car.speed, -CAR.maxReverse * 0.4);
  }
  if (drive.throttle <= 0 && drive.brake <= 0) car.speed -= car.speed * drag * 0.6 * dt;
  if (car.speed > cappedTop) car.speed = Math.max(cappedTop, car.speed - 320 * dt);
  if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
  // Snow drag bites hard at speed; ice barely slows the car at all.
  car.speed -= car.speed * drag * dt;

  // Steering needs speed, and bites less on ice.
  const steerAuthority = Math.min(1, Math.abs(car.speed) / 90) * (car.onIce ? 0.55 : 1);
  const targetSteer = drive.steer * steerAuthority;
  car.steerSmooth += (targetSteer - car.steerSmooth) * Math.min(1, 10 * dt);
  car.angle += car.steerSmooth * CAR.turnRate * dt * (car.speed >= 0 ? 1 : -1) * Math.min(1, Math.abs(car.speed) / 120 + 0.25);

  // Velocity chases heading * speed at the grip rate: the slide.
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  car.vx += (hx * car.speed - car.vx) * grip;
  car.vy += (hy * car.speed - car.vy) * grip;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Snow bank: past the runoff the car is bounced back, gently, and scrubbed.
  const after = nearestSample(track, car.x, car.y, car.sample);
  car.sample = after.index;
  const bank = track.halfWidth + 70;
  if (Math.abs(after.lateral) > bank) {
    const p = track.points[after.index];
    const over = Math.abs(after.lateral) - bank;
    const sign = after.lateral > 0 ? 1 : -1;
    const nx = -p.ty * sign;
    const ny = p.tx * sign;
    car.x -= nx * over;
    car.y -= ny * over;
    const vn = car.vx * nx + car.vy * ny;
    if (vn * sign > 0) {
      car.vx -= nx * vn * 1.3;
      car.vy -= ny * vn * 1.3;
    }
    car.speed *= 0.82;
  }
}

/** Gentle car-to-car shove so the pack cannot overlap. */
function separateCars(state) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.85 + swap * 0.15;
        b.speed = b.speed * 0.85 + swap * 0.15;
      }
    }
  }
}

/**
 * Advance the race one fixed step. `playerDrive` steers the player car; when the
 * race has not started yet (countdown), every car stays parked. Returns event flags.
 */
export function stepWorld(state, playerDrive, dt) {
  state.time += dt;
  if (!state.running || state.finished) return 0;
  state.raceTime += dt;
  let events = 0;
  for (const car of state.cars) {
    if (car.finished) continue;
    const drive = car.isPlayer ? playerDrive : aiDrive(state, car, dt);
    stepCar(state, car, drive, dt);
    // Lap counting: crossing the start line only counts after the far half.
    // The arming window is (0.5, 0.9) of the lap: the grid sits just behind the
    // line (s near the full length), which must NOT arm the first lap.
    const s = state.track.points[car.sample].s;
    if (s > state.track.length * 0.5 && s < state.track.length * 0.9) car.passedHalf = true;
    if (car.passedHalf && car.totalS > state.track.length * 0.9 && s < state.track.length * 0.1) {
      car.lap += 1;
      car.passedHalf = false;
      const lapMs = Math.round((state.raceTime - car.lapStart) * 1000);
      car.lapTimes.push(lapMs);
      if (car.bestLap === null || lapMs < car.bestLap) car.bestLap = lapMs;
      car.lapStart = state.raceTime;
      if (car.isPlayer) {
        events |= EVENT_LAP;
        state.message = car.lap > TOTAL_LAPS ? 'FINISH!' : `LAP ${car.lap}/${TOTAL_LAPS}`;
      }
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        state.results.push(car);
        if (car.isPlayer) events |= EVENT_FINISH;
      }
    }
    car.totalS = (car.lap - 1) * state.track.length + s;
  }
  separateCars(state);
  // Positions by total lap distance, finished cars first in finish order.
  const ranked = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalS - a.totalS;
  });
  ranked.forEach((car, i) => { car.position = i + 1; });
  const player = state.cars[PLAYER_INDEX];
  if (player.finished && state.results.length === RACER_COUNT) state.finished = true;
  if (player.bestLap !== null) state.playerBestLap = player.bestLap;
  return events;
}

/** Format milliseconds as M:SS.mmm for lap times. */
export function formatLap(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

/** Format race seconds as M:SS.t. */
export function formatRace(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
