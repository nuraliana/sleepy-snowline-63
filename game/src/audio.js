// All sound is synthesized with WebAudio — no audio files, no network.
// Engine hum follows speed, wind follows speed, skids rasp on ice, and the
// countdown / finish get short beeps. Nothing starts until a user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windSrc = null;
  let windGain = null;
  let muted = false;
  let skidTimer = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      // Wind: looped noise through a bandpass.
      const len = ctx.sampleRate * 1.2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 480;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      windSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when = 0, type = 'sine', volume = 0.16) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = muted ? 0 : engineGain.gain.value;
      if (windGain) windGain.gain.value = muted ? 0 : windGain.gain.value;
    },
    isMuted() {
      return muted;
    },
    /** Call every frame while racing: speed in u/s, sliding on ice or snow. */
    update(speed, sliding, boosting) {
      if (!ctx || muted) return;
      const norm = Math.max(0, Math.min(1, speed / 430));
      const now = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + norm * 165 + (boosting ? 28 : 0), now, 0.08);
      engineGain.gain.setTargetAtTime(0.028 + norm * 0.05, now, 0.1);
      windGain.gain.setTargetAtTime(norm * norm * 0.05, now, 0.15);
      if (sliding && now - skidTimer > 0.4) {
        skidTimer = now;
        beep(190 + Math.random() * 60, 0.28, 0, 'sawtooth', 0.02);
      }
    },
    countTick(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 0, 'sine', 0.2);
    },
    lap() {
      beep(660, 0.12, 0, 'triangle', 0.18);
      beep(990, 0.18, 0.12, 'triangle', 0.18);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.14, 'triangle', 0.2));
    },
    bump() {
      beep(90, 0.12, 0, 'square', 0.1);
    },
  };
}
