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
  }

  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);
    // reverb: a generated room-and-valley impulse
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = ir;
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.35;
    this.verbIn.connect(this.verb); this.verb.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master); this.sfx.connect(this.verbIn);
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
    this.indoor += (indoor - this.indoor) * Math.min(1, dt * 2);
    this.rainGain.gain.setTargetAtTime(0.5 * rain * (1 - this.indoor * 0.6), t, 0.3);
    this.rainLP.frequency.setTargetAtTime(9000 - this.indoor * 7600, t, 0.3);
    this.canvasRain.g.gain.setTargetAtTime(0.45 * rain * this.indoor, t, 0.3);
    const gust = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.13 + 1);
    this.wind.g.gain.setTargetAtTime((0.12 + 0.2 * gust) * (1 - this.indoor * 0.7), t, 0.5);
    this.wind.bp.frequency.setTargetAtTime(300 + gust * 400, t, 0.5);
    this.fire.g.gain.setTargetAtTime(fireNear * 0.12, t, 0.2);
    if (fireNear > 0.05 && Math.random() < dt * 14 * fireNear) this.crackle(fireNear);
    // thunder, far off over Lishan
    this.nextThunder -= dt;
    if (this.nextThunder < 0) { this.thunder(); this.nextThunder = 18 + Math.random() * 30; }
    // music follows the danger
    this.tension += (tension - this.tension) * Math.min(1, dt * 0.5);
    this.nextPluck -= dt;
    if (this.nextPluck < 0 && !this.silence) {
      this.qin(this.tension);
      this.nextPluck = (this.tension > 0.6 ? 1.6 : 3.2) + Math.random() * 4;
    }
    this.nextDrum -= dt;
    if (this.tension > 0.55 && this.nextDrum < 0) {
      this.drum(0.25 + (this.tension - 0.55));
      this.nextDrum = 1.6 - this.tension * 0.9 + Math.random() * 0.3;
    }
  }

  env(node, a, d, peak, t = this.ctx.currentTime) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  burst(buf, { f = 1000, q = 1, type = 'bandpass', a = 0.005, d = 0.2, g = 0.5, rate = 1, out = this.sfx, sweep = null } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    if (sweep) { bp.frequency.setValueAtTime(sweep[0], t); bp.frequency.exponentialRampToValueAtTime(sweep[1], t + a + d); }
    const gg = ctx.createGain();
    s.connect(bp); bp.connect(gg); gg.connect(out);
    this.env(gg, a, d, g, t);
    s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.1);
  }
  tone(freq, { type = 'sine', a = 0.005, d = 0.5, g = 0.3, out = this.sfx, glide = null } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + a + d);
    const gg = ctx.createGain(); o.connect(gg); gg.connect(out);
    this.env(gg, a, d, g, t);
    o.start(t); o.stop(t + a + d + 0.05);
  }

  crackle(k) { this.burst(this.white, { f: 2500 + Math.random() * 3000, q: 4, d: 0.02 + Math.random() * 0.03, g: 0.25 * k }); }
  footstep(speed = 1, indoor = false) {
    if (indoor) { this.burst(this.noise, { f: 300, q: 1.2, d: 0.08, g: 0.25 }); this.tone(90 + Math.random() * 20, { d: 0.06, g: 0.08 }); return; }
    // squelch: a short wet burst and a suck
    this.burst(this.noise, { f: 500 + Math.random() * 300, q: 1.5, d: 0.09, g: 0.22 + speed * 0.05 });
    this.burst(this.white, { f: 1800, q: 2, d: 0.05, g: 0.05, a: 0.03, sweep: [2600, 900] });
  }
  thunder() {
    this.burst(this.noise, { type: 'lowpass', f: 160, q: 0.5, a: 0.6, d: 4.5, g: 0.6, rate: 0.5 });
    this.burst(this.noise, { type: 'lowpass', f: 90, q: 0.5, a: 1.5, d: 5, g: 0.5, rate: 0.35 });
    this.onThunder?.();
  }
  whoosh(k = 1) { this.burst(this.white, { f: 900, q: 1.5, a: 0.06, d: 0.2, g: 0.18 * k, sweep: [400, 2400] }); }
  impact(kind) {
    if (kind === 'shield') { this.tone(70, { type: 'triangle', d: 0.35, g: 0.6, glide: 45 }); this.burst(this.noise, { f: 250, q: 0.8, d: 0.2, g: 0.6 }); }
    if (kind === 'blade') { this.tone(1900, { type: 'triangle', d: 0.5, g: 0.08 }); this.tone(2730, { d: 0.35, g: 0.06 }); this.burst(this.white, { f: 4000, q: 2, d: 0.08, g: 0.3 }); }
    if (kind === 'flesh') { this.tone(110, { type: 'sine', d: 0.25, g: 0.5, glide: 60 }); this.burst(this.noise, { f: 400, q: 1, d: 0.15, g: 0.5 }); }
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
