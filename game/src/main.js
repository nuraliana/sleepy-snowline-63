// Boot and the one loop for Sleepy Snowline GP. Input is read every frame, the race
// advances in fixed 1/60 s steps, and the renderer paints what is there. Screens:
// title, countdown (3-2-1-GO), race, paused, results.
//
// ?seed=N fixes the race. ?shot=start|play|action|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP, formatLap, resetRace, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const COUNTDOWN_STEP = 0.85;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const rng = createRandom(seed);
const world = {
  state: createWorld(rng),
  reset() {
    resetRace(this.state, rng);
  },
};
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Fixed clock for shots: the same seed paints the same pixels every time.
  const shotTime = 12.5;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      timeSec: shotTime,
      countText: scene.countText,
      bestMs: readBest(),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let countdownLeft = 0;
  let countdownShown = '';
  let messageTimer = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    world.reset();
    accumulator = 0;
    countdownLeft = COUNTDOWN_STEP * 4;
    countdownShown = '3';
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    audio.countTick(false);
    announce('Countdown. Three, two, one, go.');
  }

  function finishRace() {
    screen = SCREEN_RESULTS;
    audio.finish();
    const playerBest = world.state.playerBestLap;
    if (playerBest !== null && (best === 0 || playerBest < best)) {
      best = playerBest;
      saveBest(best);
    }
    const player = world.state.cars[0];
    announce(`Finished in position ${player.position} of 9. Best lap ${formatLap(playerBest)}. Press R to race again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS || screen === SCREEN_COUNTDOWN)) {
      startCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) {
      audio.unlock();
      startCountdown();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_COUNTDOWN) {
      const prev = countdownShown;
      countdownLeft -= STEP;
      const shown = countdownLeft > COUNTDOWN_STEP * 3 ? '3'
        : countdownLeft > COUNTDOWN_STEP * 2 ? '2'
        : countdownLeft > COUNTDOWN_STEP ? '1' : 'GO!';
      if (shown !== prev) {
        countdownShown = shown;
        audio.countTick(shown === 'GO!');
      }
      if (countdownLeft <= 0) {
        screen = SCREEN_PLAY;
        world.state.running = true;
        announce('Go! Lap 1 of 3.');
      }
      return;
    }
    const events = stepWorld(world.state, input.drive(), STEP);
    if (events & EVENT_LAP) {
      audio.lap();
      messageTimer = 2.2;
      announce(world.state.message);
    }
    if (events & EVENT_FINISH) finishRace();
    const player = world.state.cars[0];
    audio.update(player.speed, player.onIce || player.offRoad, player.boosting);
    if (messageTimer > 0) {
      messageTimer -= STEP;
      if (messageTimer <= 0) world.state.message = '';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, {
      timeSec: now / 1000,
      countText: countdownShown,
      bestMs: best,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sleepy Snowline GP. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
