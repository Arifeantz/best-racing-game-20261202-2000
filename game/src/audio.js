// Sound, synthesised live with WebAudio — no audio files, no network.
// One job: engine hum, skid, countdown beeps, nitro whoosh and the
// finish fanfare. Everything is guarded: if audio is unavailable the
// game plays on silently.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.enabled = true;
  }

  // Call from a user gesture (a key or a click); browsers block audio
  // before one. Safe to call repeatedly.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      // The engine: a low sawtooth whose pitch follows the speed.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      // Skid: looped filtered noise, faded in while the tyres slide.
      const noise = this.makeNoiseBuffer();
      const skid = this.ctx.createBufferSource();
      skid.buffer = noise;
      skid.loop = true;
      const skidFilter = this.ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      skid.start();
    } catch {
      this.ctx = null;
    }
  }

  makeNoiseBuffer() {
    const length = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Called every frame while racing: speed 0..1, throttle 0..1.
  setEngine(speed01, throttle, drifting) {
    if (!this.ctx || !this.engineOsc) return;
    const now = this.ctx.currentTime;
    const target = 52 + speed01 * 165 + (throttle > 0.5 ? 12 : 0);
    this.engineOsc.frequency.setTargetAtTime(target, now, 0.08);
    this.engineGain.gain.setTargetAtTime(throttle > 0 ? 0.045 + speed01 * 0.035 : 0.02, now, 0.1);
    if (this.skidGain) {
      this.skidGain.gain.setTargetAtTime(drifting ? 0.06 : 0, now, 0.06);
    }
  }

  // A short tone: countdown beeps, the go horn and the pickup blip.
  tone(frequency, seconds, type = 'sine', volume = 0.12) {
    if (!this.ctx || !this.enabled) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + seconds);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + seconds);
    } catch {
      // Sound never blocks the race.
    }
  }

  countdownBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.1);
  }

  pickup() {
    this.tone(660, 0.12, 'sine', 0.12);
    setTimeout(() => this.tone(990, 0.16, 'sine', 0.12), 70);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.35, 'triangle', 0.14), i * 130);
    });
  }
}
