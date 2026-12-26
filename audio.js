// Synthesised sound: electric motor whine, wind, and one-shot effects. start() must run inside a user gesture.
export function createAudio() {
  let ctx = null, master, motorA, motorB, motorGain, windFilter, windGain, noise, muted = false;
  const LEVEL = 0.5;
  // phones stop the sound for a call, a lock or another app, and only a touch may bring it back
  function wake() { if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); }
  for (const type of ["pointerup", "touchend", "keydown"]) addEventListener(type, wake, { capture: true, passive: true });
  function start() {
    if (ctx) { wake(); return; }
    if (navigator.audioSession) navigator.audioSession.type = "playback";   // iPhone: play like a video does, or the silent switch mutes the game
    ctx = new (window.AudioContext || window.webkitAudioContext)(); wake(); master = ctx.createGain(); master.gain.value = muted ? 0 : LEVEL; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    motorGain = ctx.createGain(); motorGain.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; motorGain.connect(lp).connect(master);
    [motorA, motorB] = ["sawtooth", "triangle"].map((type) => { const o = ctx.createOscillator(); o.type = type; o.connect(motorGain); o.start(); return o; });
    const w = ctx.createBufferSource(); w.buffer = noise; w.loop = true; windFilter = ctx.createBiquadFilter(); windFilter.type = "bandpass"; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0; w.connect(windFilter).connect(windGain).connect(master); w.start();
  }
  function update(v, gas, boost, quiet) {
    if (!ctx) return; const t = ctx.currentTime, f = 70 + Math.min(v, 184) * 6.5 + (boost ? 60 : 0);
    motorA.frequency.setTargetAtTime(f, t, 0.05); motorB.frequency.setTargetAtTime(f * 2.01, t, 0.05);
    motorGain.gain.setTargetAtTime(quiet ? 0 : 0.035 + (gas ? 0.05 : 0) + (boost ? 0.04 : 0), t, 0.08);
    windFilter.frequency.setTargetAtTime(300 + v * 14, t, 0.1); windGain.gain.setTargetAtTime(quiet ? 0 : 0.3 * Math.min(1.3, v / 72) ** 2, t, 0.1);
  }
  function tone(type, from, to, dur, gain, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur);
  }
  function hiss(from, to, dur, gain, side = 0) {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = noise; f.type = "bandpass"; f.Q.value = 1;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); p.pan.value = side * 0.7;
    s.connect(f).connect(g).connect(p).connect(master); s.start(t, Math.random()); s.stop(t + dur);
  }
  const FX = {
    squeeze: () => { hiss(2600, 180, 1, 1, -1); hiss(2600, 180, 1, 1, 1); }, gap: () => [587, 880, 1175].forEach((f, i) => tone("triangle", f, f * 1.01, 0.35, 0.22, i * 0.06)),
    near: (e) => hiss(1800, 300, 0.4, 0.9, e.side), cell: () => { tone("sine", 660, 670, 0.12, 0.25); tone("sine", 990, 1000, 0.22, 0.25, 0.08); },
    crash: () => { hiss(900, 80, 1.1, 1.6); tone("square", 130, 35, 0.6, 0.35); }, scrape: (e) => hiss(3200, 2200, 0.35, 0.6, e.side),
    launch: (e) => { hiss(300, 2200, e.ramp ? 0.7 : 0.35, 0.7); tone("triangle", 160, e.ramp ? 620 : 380, 0.4, 0.2); }, touch: () => hiss(500, 120, 0.2, 0.7), wobble: () => { hiss(500, 90, 0.3, 0.9); tone("triangle", 330, 311, 0.25, 0.2); },
    land: (e) => { hiss(500, 90, 0.3, 1); (e.sketchy ? [330, 311] : [523, 784, 1175]).forEach((f, i) => tone("triangle", f, f * 1.01, 0.3, 0.24, i * 0.07)); }, bounce: () => tone("sine", 150, 520, 0.3, 0.4),
    grind: (e) => { hiss(4200, 2600, 0.6, 0.8, e.side); tone("square", 900, 420, 0.25, 0.06); },
    bank: (e) => { const n = Math.min(6, 2 + e.mult); for (let i = 0; i < n; i++) tone("triangle", 440 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12), 440 * 2 ** ([0, 4, 7, 12, 16, 19][i] / 12) * 1.005, 0.35, 0.2, i * 0.06); },
    stored: (e) => [659, 988].forEach((f, i) => tone("triangle", f * 2 ** ((e.level - 1) / 6), f * 2 ** ((e.level - 1) / 6) * 1.01, 0.3, 0.24, i * 0.08)), empty: () => tone("square", 150, 110, 0.12, 0.08),
    invincible: (e) => [392, 523, 659, 784, 1047, 1319].map((f) => f * 2 ** ((e.level - 1) / 4)).forEach((f, i) => tone("sawtooth", f, f * 1.01, 0.4, 0.12, i * 0.05)), fade: () => tone("triangle", 520, 130, 0.5, 0.25),
    smash: (e) => { hiss(1400, 120, 0.5, 1.3, e.side); tone("square", 190, 50, 0.25, 0.25); },
    boost: () => { tone("sawtooth", 180, 900, 0.5, 0.14); hiss(400, 3000, 0.6, 0.4); }, sector: () => [523, 659, 784, 1047].forEach((f, i) => tone("triangle", f, f * 1.005, 0.35, 0.22, i * 0.09)),
  };
  return { start, update, play: (e) => { if (ctx) FX[e.type]?.(e); }, toggle() { muted = !muted; if (ctx) master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.03); return muted; } };
}
