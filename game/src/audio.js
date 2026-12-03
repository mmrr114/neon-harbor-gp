// All sound is synthesised with WebAudio: an engine hum that follows speed, skid noise
// while drifting, countdown beeps and a finish fanfare. The context is created lazily on
// the first gesture; every call is guarded, so a browser without audio just stays silent.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  // The noise buffer, kept so one-shot bursts (thuds, scrapes, whooshes) can
  // reuse it instead of allocating a fresh buffer per impact.
  let noiseBuffer = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Looped noise for skids, made once from a random buffer.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      noiseBuffer = buffer;
      skidSource = ctx.createBufferSource();
      skidSource.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, dur, type, gainValue, when = 0) {
    if (!ensure()) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gainValue, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {
      // A beep that cannot play is not worth crashing the game over.
    }
  }

  return {
    /** Call from any user gesture; also called by beep/setEngine so sound just works. */
    ensure,
    /** Engine hum follows speed (0..1); skid noise follows drifting; boost lifts the filter. */
    setEngine(speedNorm, drifting, boosting) {
      if (!ctx || !engineOsc) return;
      try {
        const t = ctx.currentTime;
        engineOsc.frequency.setTargetAtTime(55 + speedNorm * 190 + (boosting ? 40 : 0), t, 0.05);
        engineFilter.frequency.setTargetAtTime(boosting ? 1600 : 500 + speedNorm * 900, t, 0.08);
        engineGain.gain.setTargetAtTime(0.028 + speedNorm * 0.05, t, 0.08);
        skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
      } catch {
        // Audio is decoration; never let it break the frame.
      }
    },
    /** Mute the engine (title screen, pause, results). */
    idle() {
      if (!ctx || !engineGain) return;
      try {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.12);
    },
    /** A filtered noise burst: the one-shot raw material for impacts. */
    noiseBurst(dur, filterType, freq, gainValue, sweepTo) {
      if (!ensure() || !noiseBuffer) return;
      try {
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = filterType;
        f.frequency.setValueAtTime(freq, t);
        if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gainValue, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(f).connect(g).connect(ctx.destination);
        src.start(t);
        src.stop(t + dur + 0.05);
      } catch {
        // Audio is decoration; never let it break the frame.
      }
    },
    /** A car-to-car hit: a low thump plus a crunch, scaled by `force` 0..1. */
    thud(force = 0.5) {
      beep(72, 0.16, 'sine', 0.20 + 0.18 * force);
      this.noiseBurst(0.16, 'lowpass', 320, 0.10 + 0.16 * force);
    },
    /** Side rubbing: a short bandpass hiss. */
    scrape() {
      this.noiseBurst(0.28, 'bandpass', 1400, 0.07);
    },
    /** A near miss at speed: a soft rising whoosh. */
    whoosh() {
      this.noiseBurst(0.3, 'bandpass', 500, 0.09, 2400);
    },
    fanfare() {
      beep(523, 0.18, 'triangle', 0.14, 0);
      beep(659, 0.18, 'triangle', 0.14, 0.16);
      beep(784, 0.18, 'triangle', 0.14, 0.32);
      beep(1047, 0.5, 'triangle', 0.16, 0.48);
    },
  };
}
