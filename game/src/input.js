// Keyboard input: arrows / WASD to drive, Space to boost, R to restart, M to
// mute, P or Escape to pause, Enter/Space/click to confirm on menus.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const STEER_KEYS = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'];
const GAS_KEYS = ['ArrowUp', 'KeyW'];
const BRAKE_KEYS = ['ArrowDown', 'KeyS'];

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;

  function onDown(event) {
    if (event.repeat) {
      if (STEER_KEYS.includes(event.code) || GAS_KEYS.includes(event.code) || BRAKE_KEYS.includes(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
    if (STEER_KEYS.includes(event.code) || GAS_KEYS.includes(event.code) || BRAKE_KEYS.includes(event.code)) event.preventDefault();
  }

  function onUp(event) {
    held.delete(event.code);
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  return {
    /** Current drive state, read every physics step. */
    drive() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      const gas = held.has('ArrowUp') || held.has('KeyW');
      const brake = held.has('ArrowDown') || held.has('KeyS');
      return {
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        throttle: gas ? 1 : 0,
        brake: brake ? 1 : 0,
        boost: held.has('Space'),
      };
    },
    /** One-shot actions since the last read; reading clears them. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** For autopilot / shot scenes: pretend these keys are held. */
    setVirtual(drive) {
      held.clear();
      if (drive.throttle) held.add('ArrowUp');
      if (drive.brake) held.add('ArrowDown');
      if (drive.steer < 0) held.add('ArrowLeft');
      if (drive.steer > 0) held.add('ArrowRight');
      if (drive.boost) held.add('Space');
    },
  };
}
