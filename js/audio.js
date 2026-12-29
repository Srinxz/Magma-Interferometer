(function (root) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.unlocked = false;
      this.droneGain = null;
      this.droneOsc = null;
    }

    unlock() {
      if (this.unlocked) return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this.unlocked = true;
        this._initAmbientDrone();
      } catch (e) {
        // Silently ignore audio errors
      }
    }

    _initAmbientDrone() {
      if (!this.ctx || this.droneOsc) return;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 46;
      osc2.type = 'triangle';
      osc2.frequency.value = 69.2;

      filter.type = 'lowpass';
      filter.frequency.value = 120;
      filter.Q.value = 2;

      gain.gain.value = this.muted ? 0 : 0.022;

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc2.start();
      this.droneOsc = osc;
      this.droneGain = gain;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.droneGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.setTargetAtTime(this.muted ? 0 : 0.022, now, 0.12);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _ready() {
      return !this.muted && this.ctx && this.ctx.state === 'running';
    }

    playRotate() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      // Stone grind transient
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.085);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);

      // Subtle brass click
      const click = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      click.type = 'sine';
      click.frequency.setValueAtTime(780, now);
      click.frequency.exponentialRampToValueAtTime(520, now + 0.04);
      cGain.gain.setValueAtTime(0.04, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      click.connect(cGain);
      cGain.connect(this.ctx.destination);
      click.start(now);
      click.stop(now + 0.05);
    }

    playPhaseShift(steps) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [330, 392, 440, 523.25];
      const freq = notes[((steps % 4) + 4) % 4];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    playVentLock(type) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const freqs = type === 'cancel' ? [293.66, 440] : [329.63, 493.88, 659.25];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type === 'cancel' ? 'sine' : 'triangle';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.065, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    }

    playLevelComplete() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const chord = [261.63, 329.63, 392.0, 523.25, 659.25];
      chord.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = i < 2 ? 'triangle' : 'sine';
        const t = now + i * 0.07;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.08, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 1.1);
      });
    }

    playHint() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    playError() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.linearRampToValueAtTime(98, now + 0.09);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  root.MI = root.MI || {};
  root.MI.Audio = new SoundEngine();
})(typeof window !== 'undefined' ? window : globalThis);
