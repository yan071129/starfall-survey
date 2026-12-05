// audio.js — procedural WebAudio sounds only. No audio files, no network.
// Everything is a small oscillator/noise patch. Audio starts only after
// the first user gesture (the browser requires it) and M toggles mute.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let thruster = null; // {osc, noise, gain, filter}

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  // Call from any user gesture (click / keydown) so the context may start.
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function noiseBuffer(seconds = 1) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function thud() {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    // Low sine drop + a short noise burst.
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t0);
    osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.22);
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.3);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.2);
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.35, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    src.connect(filt);
    filt.connect(ng);
    ng.connect(master);
    src.start(t0);
  }

  // The thruster hum: a low sawtooth plus filtered noise, gain follows
  // how hard the ship is burning. Call every frame with 0..1.
  function setThrust(level) {
    if (!ensure()) return;
    if (!thruster) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 320;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer(1);
      noise.loop = true;
      const ng = ctx.createGain();
      ng.gain.value = 0.25;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filt);
      filt.connect(gain);
      noise.connect(ng);
      ng.connect(gain);
      gain.connect(master);
      osc.start();
      noise.start();
      thruster = { osc, gain };
    }
    const target = muted ? 0 : level * 0.12;
    thruster.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    thruster.osc.frequency.setTargetAtTime(48 + level * 26, ctx.currentTime, 0.1);
  }

  return {
    unlock,
    setThrust,
    beep() { tone(880, 0.09, 'sine', 0.12); },
    // Two-note discovery chime.
    chime() {
      tone(659, 0.16, 'sine', 0.18);
      tone(988, 0.3, 'sine', 0.18, null, 0.1);
    },
    blip() { tone(1240, 0.07, 'triangle', 0.14, 1560); },
    thud,
    scanTick() { tone(1320, 0.04, 'sine', 0.05); },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
      if (thruster && m) thruster.gain.gain.value = 0;
    },
    get muted() {
      return muted;
    },
  };
}
