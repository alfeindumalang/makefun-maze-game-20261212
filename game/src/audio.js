// All sound is synthesised with WebAudio — no audio files, no network.
// Each effect is a short oscillator phrase; the win fanfare strings a few
// together. Sound starts only after the player's first gesture, as browsers
// require, and a mute toggle (M) silences it.
export function createAudio() {
  let context = null;
  let muted = false;

  // The context is created only by unlock(), which the game calls from the
  // player's first gesture: creating it earlier would trip the browser's
  // autoplay warning, and shot mode (no gesture at all) stays silent.
  function ensure() {
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(freq, startAt, length, type, volume) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startAt);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startAt);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startAt + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + startAt);
    osc.stop(ctx.currentTime + startAt + length + 0.05);
  }

  return {
    unlock() {
      if (!context) {
        try {
          const AudioContext = window.AudioContext ?? window.webkitAudioContext;
          context = new AudioContext();
        } catch {
          context = null;
        }
      }
      ensure();
    },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    step() { tone(220, 0, 0.05, 'triangle', 0.05); },
    coin() { tone(880, 0, 0.09, 'sine', 0.12); tone(1318, 0.07, 0.12, 'sine', 0.1); },
    lantern() { tone(523, 0, 0.12, 'sine', 0.12); tone(784, 0.08, 0.16, 'sine', 0.1); },
    key() { tone(659, 0, 0.1, 'square', 0.07); tone(988, 0.09, 0.16, 'square', 0.06); },
    door() { tone(196, 0, 0.25, 'sawtooth', 0.08); tone(294, 0.12, 0.3, 'sawtooth', 0.07); },
    locked() { tone(140, 0, 0.12, 'square', 0.09); tone(110, 0.12, 0.16, 'square', 0.09); },
    trap() { tone(320, 0, 0.18, 'sawtooth', 0.14); tone(160, 0.1, 0.28, 'sawtooth', 0.12); },
    guardian() { tone(98, 0, 0.2, 'sawtooth', 0.12); tone(82, 0.12, 0.3, 'sawtooth', 0.1); },
    level() {
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, i * 0.09, 0.18, 'triangle', 0.12));
    },
    win() {
      [523, 659, 784, 1046, 1318, 1568].forEach((freq, i) => tone(freq, i * 0.11, 0.3, 'triangle', 0.12));
    },
    lose() {
      [392, 330, 262, 196].forEach((freq, i) => tone(freq, i * 0.16, 0.3, 'triangle', 0.11));
    },
  };
}
