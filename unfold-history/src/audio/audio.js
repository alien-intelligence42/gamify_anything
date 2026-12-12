// All sound is synthesised: rain, wind, thunder, fire, footsteps in mud, combat, a sparse
// pentatonic guqin and the war drum that follows the danger. Starts on the first user gesture.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.8;
    this.indoor = 0;
    this.tension = 0;
    this.nextPluck = 0;
    this.nextThunder = 6;
    this.nextDrum = 0;
    this.fireNear = 0;
    this.suspendUntil = 0;
    this.revealUntil = 0;
    this.effort = 0;
    this.nextBreath = 0;
    this.stepSide = 1;
  }

  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    // Keep layered contacts from clipping without flattening their first transient.
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 5;
    this.limiter.attack.value = 0.006;
    this.limiter.release.value = 0.16;
    this.master.connect(this.limiter); this.limiter.connect(ctx.destination);
    // reverb: a generated room-and-valley impulse
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = ir;
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.35;
    this.verbIn.connect(this.verb); this.verb.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master); this.sfx.connect(this.verbIn);
    // Close sounds stay dry: breath and cloth belong to the body, not the valley.
    this.close = ctx.createGain(); this.close.gain.value = 0.9; this.close.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0.5; this.music.connect(this.master); this.music.connect(this.verbIn);

    // noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; nd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    this.noise = nb;
    const white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const wd = white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    this.white = white;

    // rain bed: two bands, filtered harder indoors (rain drumming on canvas)
    this.rainLP = ctx.createBiquadFilter(); this.rainLP.type = 'lowpass'; this.rainLP.frequency.value = 9000;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0.0;
    this.rainLP.connect(this.rainGain); this.rainGain.connect(this.master);
    const loop = (buf, f, q, g, type = 'bandpass') => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
      const gg = ctx.createGain(); gg.gain.value = g;
      s.connect(bp); bp.connect(gg); s.start(0, Math.random() * 2);
      return { s, bp, g: gg };
    };
    const r1 = loop(this.white, 5200, 0.4, 0.22); r1.g.connect(this.rainLP);
    const r2 = loop(this.noise, 1100, 0.6, 0.55); r2.g.connect(this.rainLP);
    this.canvasRain = loop(this.noise, 380, 0.9, 0.0); this.canvasRain.g.connect(this.master);
    // wind
    this.wind = loop(this.noise, 420, 1.4, 0.0); this.wind.g.connect(this.master);
    // fire bed
    this.fire = loop(this.noise, 900, 0.5, 0.0); this.fire.g.connect(this.master);
    this.t0 = ctx.currentTime;
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.1); }

  update(dt, { rain = 1, indoor = 0, fireNear = 0, tension = 0 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const suspended = t < this.suspendUntil;
    const reveal = Math.max(0, Math.min(1, (this.revealUntil - t) / 1.4));
    this.music.gain.setTargetAtTime(suspended || this.silence ? 0.0001 : 0.5, t, suspended ? 0.018 : 0.65);
    this.indoor += (indoor - this.indoor) * Math.min(1, dt * 2);
    const enclosure = Math.max(this.indoor, reveal * 0.95);
    this.rainGain.gain.setTargetAtTime(0.5 * rain * (1 - enclosure * 0.6), t, reveal ? 0.045 : 0.3);
    this.rainLP.frequency.setTargetAtTime(9000 - enclosure * 7600, t, reveal ? 0.045 : 0.3);
    this.canvasRain.g.gain.setTargetAtTime(0.45 * rain * this.indoor, t, 0.3);
    const gust = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.13 + 1);
    this.wind.g.gain.setTargetAtTime((0.12 + 0.2 * gust) * (1 - this.indoor * 0.7), t, 0.5);
    this.wind.bp.frequency.setTargetAtTime(300 + gust * 400, t, 0.5);
    this.fire.g.gain.setTargetAtTime(fireNear * 0.12, t, 0.2);
    if (fireNear > 0.05 && Math.random() < dt * 14 * fireNear) this.crackle(fireNear);
    // thunder, far off over Lishan
    this.nextThunder -= dt;
    if (this.nextThunder < 0 && !suspended) { this.thunder(); this.nextThunder = 18 + Math.random() * 30; }
    this.nextBreath -= dt;
    if (this.effort > 0 && this.nextBreath <= 0) {
      this.breath(this.effort);
      this.nextBreath = 3.8 - this.effort * 1.6 + Math.random() * 0.35;
    }
    // music follows the danger
    this.tension += (tension - this.tension) * Math.min(1, dt * 0.5);
    this.nextPluck -= dt;
    if (this.nextPluck < 0 && !this.silence && !suspended) {
      this.qin(this.tension);
      this.nextPluck = (this.tension > 0.6 ? 1.6 : 3.2) + Math.random() * 4;
    }
    this.nextDrum -= dt;
    if (this.tension > 0.55 && this.nextDrum < 0 && !this.silence && !suspended) {
      this.drum(0.25 + (this.tension - 0.55));
      this.nextDrum = 1.6 - this.tension * 0.9 + Math.random() * 0.3;
    }
  }

  env(node, a, d, peak, t = this.ctx.currentTime) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  burst(buf, { f = 1000, q = 1, type = 'bandpass', a = 0.005, d = 0.2, g = 0.5, rate = 1, out = this.sfx, sweep = null, delay = 0, pan = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + Math.max(0, delay);
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    if (sweep) { bp.frequency.setValueAtTime(sweep[0], t); bp.frequency.exponentialRampToValueAtTime(sweep[1], t + a + d); }
    const gg = ctx.createGain();
    const stereo = ctx.createStereoPanner(); stereo.pan.value = pan;
    s.connect(bp); bp.connect(gg); gg.connect(stereo); stereo.connect(out);
    this.env(gg, a, d, g, t);
    s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.1);
    s.onended = () => { s.disconnect(); bp.disconnect(); gg.disconnect(); stereo.disconnect(); };
  }
  tone(freq, { type = 'sine', a = 0.005, d = 0.5, g = 0.3, out = this.sfx, glide = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + Math.max(0, delay);
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + a + d);
    const gg = ctx.createGain(); o.connect(gg); gg.connect(out);
    this.env(gg, a, d, g, t);
    o.start(t); o.stop(t + a + d + 0.05);
    o.onended = () => { o.disconnect(); gg.disconnect(); };
  }

  crackle(k) { this.burst(this.white, { f: 2500 + Math.random() * 3000, q: 4, d: 0.02 + Math.random() * 0.03, g: 0.25 * k }); }
  footstep(speed = 1, indoor = false) {
    const k = Math.min(1.6, Math.max(0.2, speed)), pan = (this.stepSide *= -1) * 0.09;
    this.tone(82 + Math.random() * 18, { d: 0.075, g: 0.075 * k, glide: 48, out: this.close });
    if (indoor) {
      this.burst(this.noise, { f: 280, q: 1.4, d: 0.09, g: 0.2 * k, out: this.close, pan });
      this.burst(this.white, { f: 1400, q: 0.5, a: 0.018, d: 0.1, g: 0.025 * k, delay: 0.04, out: this.close, pan });
    } else {
      this.burst(this.noise, { f: 420 + Math.random() * 100, q: 1, d: 0.12, g: 0.25 * k, out: this.close, pan });
      // Water spreads on impact, then mud releases from the sole.
      this.burst(this.white, { f: 2100, q: 0.7, a: 0.01, d: 0.11, g: 0.065 * k, sweep: [3100, 700], out: this.close, pan });
      this.burst(this.noise, { f: 620, q: 2.8, a: 0.025, d: 0.09, g: 0.07 * k, sweep: [380, 950], delay: 0.12, out: this.close, pan });
    }
    this.armor(k * 0.2);
  }
  thunder() {
    this.burst(this.noise, { type: 'lowpass', f: 160, q: 0.5, a: 0.6, d: 4.5, g: 0.6, rate: 0.5 });
    this.burst(this.noise, { type: 'lowpass', f: 90, q: 0.5, a: 1.5, d: 5, g: 0.5, rate: 0.35 });
    this.onThunder?.();
  }
  whoosh(k = 1) { this.burst(this.white, { f: 900, q: 1.5, a: 0.06, d: 0.2, g: 0.18 * k, sweep: [400, 2400] }); }
  impact(kind, strength = 1) {
    const k = Math.max(0, Math.min(1.5, strength));
    if (kind === 'shield') {
      this.tone(76, { d: 0.22, g: 0.36 * k, glide: 43, out: this.close });
      this.burst(this.noise, { f: 240, q: 0.7, d: 0.16, g: 0.4 * k, out: this.close });
      // The hard wooden face hits before the rim and lamellae chatter.
      this.burst(this.white, { f: 1350, q: 0.6, d: 0.027, g: 0.22 * k, out: this.close });
      [184, 317, 529].forEach((f, i) => this.tone(f, { d: 0.11 - i * 0.02, g: 0.1 * k / (i + 1), out: this.close }));
      this.armor(k * 0.8, 0.045);
    }
    if (kind === 'blade') { this.tone(1900, { type: 'triangle', d: 0.5, g: 0.08 }); this.tone(2730, { d: 0.35, g: 0.06 }); this.burst(this.white, { f: 4000, q: 2, d: 0.08, g: 0.3 }); }
    if (kind === 'flesh') { this.tone(110, { type: 'sine', d: 0.25, g: 0.5, glide: 60 }); this.burst(this.noise, { f: 400, q: 1, d: 0.15, g: 0.5 }); }
  }
  armor(k = 0.5, delay = 0) {
    this.burst(this.white, { f: 2100, q: 3, d: 0.04, g: 0.045 * k, delay, out: this.close });
    [1183, 1739, 2471].forEach((f, i) => this.tone(f * (0.98 + Math.random() * 0.04), { d: 0.1 + i * 0.035, g: 0.025 * k / (i + 1), delay: delay + i * 0.013, out: this.close }));
  }
  setEffort(effort = 0) { this.effort = Math.max(0, Math.min(1, effort)); }
  breath(effort = 0.5) {
    const k = Math.max(0, Math.min(1, effort));
    // Unvoiced inhalation/exhalation: no artificial vowel or synthetic dialogue.
    this.burst(this.noise, { f: 780, q: 0.8, a: 0.18, d: 0.3, g: 0.055 + k * 0.055, sweep: [550, 1050], out: this.close });
    this.burst(this.noise, { f: 430, q: 0.65, a: 0.09, d: 0.45, g: 0.06 + k * 0.09, delay: 0.65 - k * 0.12, sweep: [720, 300], out: this.close });
    this.burst(this.white, { f: 1700, q: 0.5, a: 0.12, d: 0.24, g: 0.012 + k * 0.012, delay: 0.56, out: this.close });
  }
  canvas(open = true) {
    this.burst(this.noise, { f: 420, q: 0.6, a: 0.035, d: open ? 0.6 : 0.35, g: 0.3, sweep: open ? [350, 1050] : [800, 230], out: this.close });
    this.burst(this.white, { f: 1900, q: 0.55, a: 0.08, d: 0.3, g: 0.07, delay: 0.04, out: this.close });
    this.burst(this.noise, { type: 'lowpass', f: 150, a: 0.025, d: 0.18, g: 0.23, delay: open ? 0.34 : 0.08, out: this.close });
  }
  suspend(seconds = 2.4) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.suspendUntil = Math.max(this.suspendUntil, t + Math.max(0, seconds));
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(0.0001, t, 0.018);
    this.nextPluck = Math.max(this.nextPluck, seconds + 0.7);
    this.nextDrum = Math.max(this.nextDrum, seconds + 0.4);
  }
  breachReveal() {
    this.canvas(true);
    this.suspend(4.5);
    if (this.ctx) this.revealUntil = this.ctx.currentTime + 1.4;
  }
  thud() { this.tone(55, { type: 'sine', d: 0.5, g: 0.6, glide: 35 }); this.burst(this.noise, { f: 300, q: 0.7, d: 0.35, g: 0.5 }); }
  tell() { this.tone(2600, { d: 0.25, g: 0.05 }); this.tone(3900, { d: 0.18, g: 0.03 }); }
  slowmo() { this.burst(this.white, { f: 600, q: 2, a: 0.25, d: 0.5, g: 0.12, sweep: [2400, 300] }); this.tone(220, { d: 1.2, g: 0.12, glide: 110 }); }
  roar() {
    this.tone(95, { type: 'sawtooth', a: 0.05, d: 0.9, g: 0.22, glide: 70 });
    this.tone(142, { type: 'sawtooth', a: 0.05, d: 0.8, g: 0.12, glide: 100 });
    this.burst(this.noise, { f: 700, q: 2, a: 0.05, d: 0.8, g: 0.35 });
  }
  gong() { [1, 1.48, 2.03, 2.76, 3.4].forEach((r, i) => this.tone(110 * r, { d: 3 - i * 0.4, g: 0.12 / (i + 1), out: this.music })); }
  alarm() { this.gong(); this.drum(0.9); setTimeout(() => this.drum(0.9), 220); }
  drum(k = 0.6) {
    this.tone(62, { type: 'sine', d: 0.6, g: 0.7 * k, glide: 42, out: this.music });
    this.burst(this.noise, { type: 'lowpass', f: 220, q: 0.7, d: 0.2, g: 0.5 * k, out: this.music });
  }
  // Karplus–Strong guqin pluck on the pentatonic (宫商角徵羽 on D)
  qin(tension = 0) {
    if (!this.ctx) return;
    const scale = [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 370.0, 440.0];
    const idx = Math.floor(Math.random() * (tension > 0.6 ? 5 : scale.length));
    this.pluck(scale[idx] * (tension > 0.6 ? 0.5 : 1), 0.18);
    if (Math.random() < 0.35) setTimeout(() => this.pluck(scale[Math.max(0, idx - 2)] * (tension > 0.6 ? 0.5 : 1), 0.12), 380);
  }
  pluck(freq, g = 0.2) {
    if (!this.ctx) return;
    const ctx = this.ctx, sr = ctx.sampleRate, dur = 3.2;
    const buf = ctx.createBuffer(1, sr * dur, sr), d = buf.getChannelData(0);
    const N = Math.round(sr / freq);
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let p = 0;
    for (let i = 0; i < d.length; i++) {
      const nx = (p + 1) % N;
      const v = (ring[p] + ring[nx]) * 0.4985;
      d[i] = ring[p]; ring[p] = v; p = nx;
    }
    const s = ctx.createBufferSource(); s.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const gg = ctx.createGain(); gg.gain.value = g;
    s.connect(lp); lp.connect(gg); gg.connect(this.music);
    s.start();
  }
  sting(kind) {
    if (kind === 'clue') { this.pluck(440, 0.16); setTimeout(() => this.pluck(587.3, 0.12), 160); }
    if (kind === 'danger') { this.drum(0.7); }
    if (kind === 'act') { this.gong(); }
  }
}
