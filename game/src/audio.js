// Synthesised sound: no audio assets, everything from WebAudio oscillators.
// Audio starts only after a user gesture (browser policy); all calls are safe before that.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass'; low.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(low); low.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start();
  } catch (e) { ctx = null; }
}

export function setEngine(throttle, speed) {
  if (!ctx || !engineOsc || muted) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(48 + throttle * 70 + speed * 0.12, t, 0.1);
  engineGain.gain.setTargetAtTime(muted ? 0 : 0.015 + throttle * 0.05, t, 0.1);
}

export function toggleMute() {
  muted = !muted;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  return muted;
}

function blip(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

export function ringChime() { blip(880, 0.18); blip(1318, 0.28, 'sine', 0.1, 0.07); }
export function clickSound() { blip(660, 0.06, 'square', 0.05); }
export function successSound() { blip(523, 0.16); blip(659, 0.16, 'sine', 0.12, 0.1); blip(784, 0.3, 'sine', 0.12, 0.2); }
export function crashSound() {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(160, t0);
  o.frequency.exponentialRampToValueAtTime(28, t0 + 0.5);
  g.gain.setValueAtTime(0.2, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
  o.connect(g); g.connect(ctx.destination);
  o.start(t0); o.stop(t0 + 0.65);
}
export function warnSound() { blip(220, 0.22, 'square', 0.07); blip(220, 0.22, 'square', 0.07, 0.25); }
