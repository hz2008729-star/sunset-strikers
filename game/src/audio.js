// Synthesised sound effects, all WebAudio, no audio files: a kick thump, a pass blip, the
// referee's whistle, a crowd cheer and a UI click. The context is created on the first user
// gesture (browsers block audio before one); every call is safe before that and in headless
// runs, where the context may stay suspended.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  function resume() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freqStart, freqEnd, duration, type, gainValue, delay) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + (delay ?? 0);
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freqStart, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainValue, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  function noise(duration, filterFreq, gainValue, delay) {
    const ctx = ensure();
    if (!ctx) return;
    const start = ctx.currentTime + (delay ?? 0);
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainValue, start + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  return {
    resume,
    /** A low thump for a kick: a falling sine plus a short noise burst. */
    kick(power) {
      const p = power ?? 0.6;
      tone(150 + p * 60, 55, 0.14, 'sine', 0.5 + p * 0.4);
      noise(0.06, 900, 0.25);
    },
    /** A short blip for a pass. */
    pass() {
      tone(520, 340, 0.08, 'triangle', 0.25);
    },
    /** One peep (kick-off) or three (full time — the last blast held long). */
    whistle(blasts) {
      const count = blasts ?? 1;
      for (let index = 0; index < count; index += 1) {
        const last = count >= 3 && index === count - 1;
        const duration = last ? 0.8 : 0.32;
        tone(2350, 2250, duration, 'square', 0.16, index * 0.42);
        tone(2480, 2380, duration, 'square', 0.1, index * 0.42);
        // A referee's pea rattles inside the whistle: a fast trembling partial.
        tone(2900, 2700, duration, 'triangle', 0.05, index * 0.42);
      }
    },
    /** A crowd swell in layers: the roar, a lower body of noise behind it, and a
     *  three-note rising chant on top, so a goal sounds bigger than a near miss. */
    cheer() {
      noise(1.5, 1100, 0.5);
      noise(1.1, 700, 0.3, 0.15);
      noise(1.9, 480, 0.22, 0.1);
      tone(523, 523, 0.22, 'sine', 0.07, 0.05);
      tone(659, 659, 0.22, 'sine', 0.07, 0.24);
      tone(784, 880, 0.4, 'sine', 0.08, 0.43);
    },
    /** The clang of the woodwork: two bright metallic partials and a tick of noise. */
    post() {
      tone(1750, 1380, 0.2, 'square', 0.11);
      tone(2630, 2100, 0.13, 'sine', 0.07);
      noise(0.05, 3200, 0.1);
    },
    /** A soft click for buttons. */
    click() {
      tone(880, 660, 0.06, 'triangle', 0.2);
    },
  };
}
