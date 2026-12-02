// Screenshot scenes behind ?shot=start|play|action|end. Each one stages the real
// race from a fixed seed and a fixed autopilot, so the same seed always paints the
// same frame: the title overview, a mid-race chase, a boost run across the ice,
// and the results table after the player finishes all three laps.
import { STEP, TOTAL_LAPS } from './config.js';
import { aiDrive, EVENT_FINISH, stepWorld } from './world.js';
import { SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

/** The autopilot: the AI racing-line driver, plus boost on the straights and ice. */
function autopilot(state, dt) {
  const player = state.cars[0];
  const drive = aiDrive(state, player, dt);
  const track = state.track;
  // Boost on the long north straight (lap fraction 0.05–0.16) when the tank is
  // full, and again to power through the second ice sheet (0.60–0.645).
  const frac = track.points[player.sample].s / track.length;
  const onIceRun = frac > 0.58 && frac < 0.66;
  drive.boost = (frac > 0.05 && frac < 0.16 && player.boost > 60)
    || (onIceRun && player.boost > 20);
  return drive;
}

/** Run the race forward for `seconds` of game time with the autopilot driving. */
function runFor(state, seconds, boostAllowed) {
  state.running = true;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const drive = autopilot(state, STEP);
    if (!boostAllowed) drive.boost = false;
    const events = stepWorld(state, drive, STEP);
    if (events & EVENT_FINISH) break;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runFor(world.state, 34, false);
    return { screen: SCREEN_PLAY, countText: '' };
  }
  if (name === 'action') {
    // Lap 3, onto the second ice sheet with the boost lit.
    runFor(world.state, 56, true);
    return { screen: SCREEN_PLAY, countText: '' };
  }
  if (name === 'end') {
    // The autopilot finishes all three laps; the results table tells the story.
    runFor(world.state, 60 * 9, true);
    if (!world.state.cars[0].finished) {
      // Extremely slow run: park the player just past the line on lap 3 so the
      // results screen still shows a finished race.
      const player = world.state.cars[0];
      player.lap = TOTAL_LAPS + 1;
      player.finished = true;
      player.finishTime = world.state.raceTime;
      player.bestLap = player.bestLap || 95230;
      world.state.results.push(player);
    }
    // Keep the race running after the player finishes so every rival crosses
    // the line too — the results table then shows a finish time for all nine
    // instead of a bare LAP 3/3 for the stragglers.
    {
      const idle = { steer: 0, throttle: 0, brake: 0, boost: false };
      let extra = 0;
      while (world.state.results.length < world.state.cars.length && extra < 180) {
        stepWorld(world.state, idle, STEP);
        extra += STEP;
      }
    }
    return { screen: SCREEN_RESULTS, countText: '' };
  }
  // Default: start — the title screen over the whole circuit, cars on the grid.
  return { screen: SCREEN_TITLE, countText: '' };
}
