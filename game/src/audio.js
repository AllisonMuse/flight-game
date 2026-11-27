// Synthesised sound: no audio files, everything is Web Audio oscillators
// and filtered noise. Engine hum follows the throttle, wind follows speed,
// and events (ring, warning, touchdown, click) are short blips.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windSrc = null;
    this.windGain = null;
    this.windFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine: two detuned saws through a low-pass filter.
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.value = 82.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.4;
    this.engineOsc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    osc2.start();
    this.osc2 = osc2;
    // Wind: looped noise buffer through a band-pass.
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSrc = this.ctx.createBufferSource();
    this.windSrc.buffer = buf;
    this.windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600;
    this.windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    this.windSrc.start();
  }

  setFlight(throttle, speedKt, boost) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 40 + throttle * 70 + (boost ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.1);
    this.osc2.frequency.setTargetAtTime(base * 1.5, t, 0.1);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.12, speedKt / 2400), t, 0.2);
    this.windFilter.frequency.setTargetAtTime(400 + speedKt * 2, t, 0.2);
  }

  blip(freq, dur, type = 'sine', vol = 0.15, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  ring(centre) {
    this.blip(880, 0.12, 'sine', 0.2);
    this.blip(1320, 0.18, 'sine', 0.18, 0.09);
    if (centre) this.blip(1760, 0.22, 'sine', 0.16, 0.18);
  }

  warn() {
    this.blip(440, 0.15, 'square', 0.08);
  }

  thud() {
    this.blip(90, 0.25, 'sine', 0.25);
    this.blip(60, 0.3, 'triangle', 0.2, 0.05);
  }

  click() {
    this.blip(660, 0.06, 'sine', 0.1);
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) {
      this.engineGain.gain.value = m ? 0 : 0.05;
      this.windGain.gain.value = m ? 0 : 0.02;
    }
  }
}
