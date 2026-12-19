/* =========================================================
   ZONE ZERO — Procedural Audio
   All sounds are synthesised with the Web Audio API. No assets needed.
   ========================================================= */
(function () {
  'use strict';

  const ZZAudio = {
    ctx: null,
    master: null,
    ambientGain: null,
    noiseBuffer: null,
    muted: false,
    ready: false,
    lastStep: 0,
    _windStarted: false,

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.62;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 22;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        const len = Math.floor(this.ctx.sampleRate * 1.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
        this.ready = true;
        this._startAmbient();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (err) {
        this.ready = false;
      }
      return this.ctx;
    },

    unlock() {
      this.init();
    },

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.04);
      }
      return this.muted;
    },

    toggleMute() { return this.setMuted(!this.muted); },

    _startAmbient() {
      if (this._windStarted || !this.ctx) return;
      this._windStarted = true;
      const ctx = this.ctx;
      const bus = ctx.createGain();
      bus.gain.value = 0.16;
      bus.connect(this.master);
      this.ambientGain = bus;

      // Wind bed
      const wind = ctx.createBufferSource();
      wind.buffer = this.noiseBuffer;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 380;
      windFilter.Q.value = 0.55;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.1;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain); lfoGain.connect(windGain.gain);
      const lfo2 = ctx.createOscillator();
      lfo2.frequency.value = 0.053;
      const lfo2Gain = ctx.createGain();
      lfo2Gain.gain.value = 130;
      lfo2.connect(lfo2Gain); lfo2Gain.connect(windFilter.frequency);
      wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(bus);
      wind.start(); lfo.start(); lfo2.start();

      // Low, barely audible tension pad
      [55, 82.41, 110].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 2 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = i === 2 ? 0.016 : 0.03;
        const padLfo = ctx.createOscillator();
        padLfo.frequency.value = 0.035 + i * 0.017;
        const padLfoG = ctx.createGain();
        padLfoG.gain.value = 0.012;
        padLfo.connect(padLfoG); padLfoG.connect(g.gain);
        osc.connect(g); g.connect(bus);
        osc.start(); padLfo.start();
      });
    },

    _now() { return this.ctx ? this.ctx.currentTime : 0; },

    _tone({ freq = 440, freqEnd = null, duration = 0.15, type = 'sine', gain = 0.2, delay = 0, attack = 0.004, curve = 'exp' }) {
      if (!this.ready) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (freqEnd !== null) {
        if (curve === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
        else osc.frequency.linearRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.max(0.001, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + duration + 0.03);
    },

    _noise({ duration = 0.15, gain = 0.2, filter = 'bandpass', freq = 1200, freqEnd = null, q = 0.8, delay = 0, attack = 0.003, rate = 1 }) {
      if (!this.ready) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = filter;
      f.Q.value = q;
      f.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (freqEnd !== null) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + duration);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.max(0.001, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0, Math.random() * 0.4); src.stop(t0 + duration + 0.03);
    },

    /* ---------------- Weapons ---------------- */
    gunshot(weaponId, distance) {
      if (!this.ready) return;
      const far = typeof distance === 'number' && distance > 0;
      const d = far ? distance : 0;
      const atten = far ? Math.max(0.08, 1 / (1 + d / 16)) : 1;
      const lp = far ? Math.max(420, 3200 - d * 38) : 9000;
      const vol = atten * (far ? 0.55 : 0.62);
      const id = weaponId || 'm416';
      const heavy = id === 'akm' || id === 'kar98';
      const shot = id === 's686';
      const light = id === 'ump' || id === 'p92';
      const duration = id === 'kar98' ? 0.42 : shot ? 0.34 : heavy ? 0.24 : light ? 0.15 : 0.19;
      // crack / muzzle report
      this._noise({ duration, gain: vol * (heavy ? 1.05 : 0.85), filter: 'lowpass', freq: id === 'kar98' ? 5200 : lp, freqEnd: heavy ? 560 : 900, q: 0.6, rate: shot ? 0.72 : heavy ? 0.82 : 1.15 });
      if (!far || d < 45) {
        this._noise({ duration: duration * 0.55, gain: vol * 0.42, filter: 'bandpass', freq: shot ? 750 : 1900, freqEnd: 600, q: 1.1 });
        this._tone({ freq: shot ? 130 : heavy ? 155 : 185, freqEnd: 48, duration: duration * 0.9, type: 'triangle', gain: vol * (heavy ? 0.8 : 0.56) });
      }
      if (id === 'kar98' && !far) {
        this._noise({ duration: 0.6, gain: 0.15, filter: 'bandpass', freq: 860, freqEnd: 260, q: 0.45, delay: 0.03 });
      }
    },

    boltAction() {
      this._tone({ freq: 440, freqEnd: 210, duration: 0.06, type: 'square', gain: 0.04, delay: 0.32 });
      this._noise({ duration: 0.07, gain: 0.07, filter: 'highpass', freq: 2200, delay: 0.44 });
      this._tone({ freq: 290, freqEnd: 190, duration: 0.07, type: 'square', gain: 0.04, delay: 0.52 });
    },

    dryFire() {
      this._noise({ duration: 0.035, gain: 0.14, filter: 'highpass', freq: 2600 });
      this._tone({ freq: 800, freqEnd: 500, duration: 0.035, type: 'square', gain: 0.035 });
    },

    reload(stage) {
      if (!this.ready) return;
      if (stage === 'out') {
        this._noise({ duration: 0.06, gain: 0.12, filter: 'bandpass', freq: 1500, q: 1.4 });
        this._tone({ freq: 320, freqEnd: 170, duration: 0.07, type: 'square', gain: 0.035, delay: 0.02 });
      } else if (stage === 'in') {
        this._noise({ duration: 0.045, gain: 0.14, filter: 'bandpass', freq: 2100, q: 1.6 });
        this._tone({ freq: 180, freqEnd: 130, duration: 0.06, type: 'square', gain: 0.035, delay: 0.955 });
      } else if (stage === 'cock') {
        this._noise({ duration: 0.04, gain: 0.13, filter: 'highpass', freq: 2800 });
        this._noise({ duration: 0.05, gain: 0.16, filter: 'bandpass', freq: 1400, q: 1.2, delay: 0.055 });
      }
    },

    switchWeapon() {
      this._noise({ duration: 0.08, gain: 0.08, filter: 'bandpass', freq: 950, q: 1.2 });
      this._tone({ freq: 220, freqEnd: 140, duration: 0.07, type: 'square', gain: 0.022, delay: 0.05 });
    },

    /* ---------------- Feedback ---------------- */
    hit(headshot, killed) {
      if (!this.ready) return;
      this._tone({ freq: headshot ? 1480 : 980, freqEnd: headshot ? 1280 : 800, duration: 0.045, type: 'triangle', gain: headshot ? 0.17 : 0.12 });
      if (killed) {
        this._tone({ freq: 640, duration: 0.1, type: 'triangle', gain: 0.13, delay: 0.06 });
        this._tone({ freq: 980, duration: 0.15, type: 'triangle', gain: 0.13, delay: 0.13 });
      }
    },

    armorHit() {
      this._noise({ duration: 0.035, gain: 0.11, filter: 'bandpass', freq: 2400, q: 2.5 });
      this._tone({ freq: 650, freqEnd: 380, duration: 0.04, type: 'square', gain: 0.04 });
    },

    hurt(intensity) {
      const v = Math.min(1, Math.max(0.25, intensity || 0.5));
      this._noise({ duration: 0.11, gain: 0.2 * v, filter: 'lowpass', freq: 460, freqEnd: 180, q: 0.7 });
      this._tone({ freq: 92, freqEnd: 48, duration: 0.16, type: 'sine', gain: 0.22 * v });
    },

    pickup() {
      this._tone({ freq: 520, duration: 0.07, type: 'triangle', gain: 0.1 });
      this._tone({ freq: 780, duration: 0.1, type: 'triangle', gain: 0.1, delay: 0.065 });
      this._noise({ duration: 0.05, gain: 0.05, filter: 'bandpass', freq: 1900, delay: 0.01 });
    },

    equip() {
      this._noise({ duration: 0.11, gain: 0.09, filter: 'bandpass', freq: 1200, q: 1 });
      this._tone({ freq: 260, duration: 0.09, type: 'triangle', gain: 0.05, delay: 0.05 });
    },

    heal() {
      this._tone({ freq: 420, freqEnd: 560, duration: 0.22, type: 'sine', gain: 0.1 });
      this._tone({ freq: 620, freqEnd: 820, duration: 0.28, type: 'sine', gain: 0.1, delay: 0.18 });
    },

    healLoop() {
      this._noise({ duration: 0.18, gain: 0.035, filter: 'bandpass', freq: 880, q: 0.8 });
    },

    step(sprint, surface) {
      if (!this.ready) return;
      const now = this.ctx.currentTime;
      if (now - this.lastStep < 0.16) return;
      this.lastStep = now;
      const g = sprint ? 0.075 : 0.048;
      this._noise({ duration: 0.085, gain: g, filter: 'lowpass', freq: 480 + Math.random() * 220, freqEnd: 150, q: 0.8, rate: 0.6 + Math.random() * 0.25 });
      this._tone({ freq: 88 + Math.random() * 20, freqEnd: 42, duration: 0.08, type: 'sine', gain: g * 0.9 });
    },

    land() {
      this._noise({ duration: 0.13, gain: 0.12, filter: 'lowpass', freq: 360, freqEnd: 110 });
      this._tone({ freq: 80, freqEnd: 40, duration: 0.14, type: 'sine', gain: 0.15 });
    },

    warning() {
      for (let i = 0; i < 3; i++) {
        this._tone({ freq: 740, duration: 0.11, type: 'square', gain: 0.055, delay: i * 0.32 });
        this._tone({ freq: 555, duration: 0.14, type: 'square', gain: 0.055, delay: i * 0.32 + 0.12 });
      }
    },

    zoneShrink() {
      this._tone({ freq: 180, freqEnd: 360, duration: 0.7, type: 'sawtooth', gain: 0.035 });
      this._tone({ freq: 740, duration: 0.16, type: 'triangle', gain: 0.07, delay: 0.3 });
      this._tone({ freq: 740, duration: 0.2, type: 'triangle', gain: 0.06, delay: 0.55 });
    },

    victory() {
      if (!this.ready) return;
      const notes = [261.6, 329.6, 392, 523.3, 659.3, 784];
      notes.forEach((f, i) => {
        this._tone({ freq: f, duration: 0.85, type: 'triangle', gain: 0.095, delay: 0.1 + i * 0.13, attack: 0.02 });
        this._tone({ freq: f * 2, duration: 0.5, type: 'sine', gain: 0.04, delay: 0.1 + i * 0.13, attack: 0.02 });
      });
      this._tone({ freq: 130.8, duration: 2.2, type: 'sawtooth', gain: 0.035, delay: 0.1, attack: 0.2 });
    },

    defeat() {
      if (!this.ready) return;
      this._tone({ freq: 196, freqEnd: 146.8, duration: 0.6, type: 'triangle', gain: 0.08 });
      this._tone({ freq: 146.8, freqEnd: 98, duration: 1.0, type: 'triangle', gain: 0.09, delay: 0.45 });
      this._noise({ duration: 0.9, gain: 0.07, filter: 'lowpass', freq: 420, freqEnd: 130, delay: 0.1, attack: 0.1 });
    },

    uiClick() {
      this._tone({ freq: 620, freqEnd: 840, duration: 0.055, type: 'triangle', gain: 0.055 });
    },

    explosion() {
      this._noise({ duration: 0.9, gain: 0.45, filter: 'lowpass', freq: 1200, freqEnd: 100, q: 0.7, rate: 0.6 });
      this._tone({ freq: 80, freqEnd: 28, duration: 0.8, type: 'sine', gain: 0.35 });
    },
  };

  window.ZZAudio = ZZAudio;
})();
