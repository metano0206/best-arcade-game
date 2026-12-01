// Synthesised sound only: every effect is built from oscillators and filtered noise in
// WebAudio, so the game needs no audio files and makes no network request. The context is
// created lazily on the first user gesture, and M toggles the mute.

export function createAudio() {
  let context = null;
  let noiseBuffer = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    const length = Math.floor(context.sampleRate * 0.5);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return context;
  }

  function tone({ type = 'sine', from = 440, to = null, duration = 0.1, gain = 0.12, when = 0 }) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    if (to !== null) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function noise({ duration = 0.2, gain = 0.2, frequency = 1200, type = 'lowpass', when = 0 }) {
    const ctx = ensure();
    if (ctx === null || muted || noiseBuffer === null) return;
    const start = ctx.currentTime + when;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(envelope).connect(ctx.destination);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  return {
    /** Call from a user gesture so the browser lets audio start. */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone({ type: 'square', from: 920, to: 420, duration: 0.07, gain: 0.05 });
    },
    explosion(big = false) {
      noise({ duration: big ? 0.45 : 0.22, gain: big ? 0.3 : 0.18, frequency: big ? 700 : 1400 });
      tone({ type: 'sine', from: big ? 160 : 220, to: 40, duration: big ? 0.4 : 0.22, gain: 0.16 });
    },
    /** The pickup chime climbs in pitch with the combo multiplier. */
    pickup(mult = 1) {
      const base = 660 * (1 + (mult - 1) * 0.09);
      tone({ type: 'sine', from: base, duration: 0.12, gain: 0.1 });
      tone({ type: 'sine', from: base * 1.5, duration: 0.16, gain: 0.08, when: 0.05 });
    },
    dash() {
      noise({ duration: 0.18, gain: 0.14, frequency: 2600, type: 'bandpass' });
    },
    waveClear() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, index) => tone({ type: 'triangle', from: note, duration: 0.16, gain: 0.11, when: index * 0.09 }));
    },
    gameOver() {
      const notes = [392, 311, 233, 155];
      notes.forEach((note, index) => tone({ type: 'sawtooth', from: note, duration: 0.3, gain: 0.08, when: index * 0.16 }));
    },
    nova() {
      tone({ type: 'sine', from: 220, to: 1760, duration: 0.5, gain: 0.14 });
      noise({ duration: 0.5, gain: 0.2, frequency: 3200, type: 'highpass' });
    },
    heart() {
      tone({ type: 'sine', from: 784, duration: 0.14, gain: 0.1 });
      tone({ type: 'sine', from: 1047, duration: 0.2, gain: 0.1, when: 0.1 });
    },
    click() {
      tone({ type: 'square', from: 660, to: 520, duration: 0.05, gain: 0.06 });
    },
    /** A quiet low pulse that keeps the beat while playing; call about twice a second. */
    pulse() {
      tone({ type: 'sine', from: 58, to: 42, duration: 0.16, gain: 0.045 });
    },
  };
}
