// Procedural sound for 鸿门宴: generative score, ambience bed and combat foley — all synthesized at runtime, no files.
const NOOP = { sfx() {}, setMood() {}, setEnabled() {}, get enabled() { return false; }, resume: async () => {}, setSlowmo() {}, dispose() {}, get mood() { return 'silent'; }, ctx: null };
const SCALES = { yu: [2, 5, 7, 9, 0], gong: [2, 4, 6, 9, 11] }; // D 羽 (dark) and D 宫 (resolved)
const MOODS = {
  cover: { drone: .8, dlp: 420, guqin: [2.4, 5.5], reg: [50, 74], flute: [9, 16], scale: 'yu' },
  explore: { drone: .6, dlp: 360, guqin: [3.5, 8], reg: [50, 72], flute: [14, 26], scale: 'yu' },
  tension: { drone: 1, dlp: 220, guqin: [5, 10], reg: [38, 57], heart: [1.5, 2.3], ponti: [6, 12], scale: 'yu' },
  combat: { drone: .7, dlp: 300, taiko: 112, scale: 'yu' },
  'ending-good': { drone: .7, dlp: 600, guqin: [2.6, 5], reg: [50, 74], flute: [8, 14], scale: 'gong' },
  'ending-bad': { drone: .9, dlp: 160, guqin: [5, 10], reg: [33, 50], gongLow: [14, 24], scale: 'yu' },
  silent: { drone: 0 },
};
const LEVEL = .85, SLOW = 280, CAP = 56;

export function createAudio({ enabled = true, mood: initialMood = 'silent' } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  let ctx; try { ctx = new AC(); } catch { return { ...NOOP }; }
  try { return build(ctx, enabled, initialMood); } catch { try { ctx.close(); } catch {} return { ...NOOP }; }
}

function build(ctx, enabled, initialMood) {
  const sr = ctx.sampleRate, R = Math.random, rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
  const mtof = m => 440 * 2 ** ((m - 69) / 12), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const makeBuf = (ch, len, fill) => { const b = ctx.createBuffer(ch, len, sr); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), c); return b; };

  // Shared buffers, made once: white noise, seamless-looping stereo brown noise, a dark hall IR and its reverse (for swells).
  const white = makeBuf(1, sr * 2 | 0, d => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
  const brown = makeBuf(2, sr * 6 | 0, d => {
    const L = d.length, M = sr * .25 | 0, g = new Float32Array(L + M); let x = 0;
    for (let i = 0; i < L + M; i++) { x = (x + (R() * 2 - 1) * .02) * .998; g[i] = x * 2; }
    for (let i = 0; i < L; i++) d[i] = i < M ? g[i] * (i / M) + g[L + i] * (1 - i / M) : g[i]; // crossfade tail into head so the loop is clickless
  });
  const irLen = sr * 2.6 | 0, pre = sr * .012 | 0;
  const ir = makeBuf(2, irLen, d => {
    let lp = 0;
    for (let i = pre; i < irLen; i++) { const t = (i - pre) / sr, k = Math.min(.9, .2 + t * .35); lp = lp * k + (R() * 2 - 1) * (1 - k); d[i] = lp * Math.exp(-t * 2.6) * (1 + 1.5 * k); }
    for (let e = 0; e < 9; e++) d[pre + (sr * rr(.003, .075) | 0)] += (R() < .5 ? -1 : 1) * rr(.2, .5) * (1 - e / 12); // early reflections off tent walls
  });
  const rev = makeBuf(1, irLen, d => { const s = ir.getChannelData(0); for (let i = 0; i < irLen; i++) d[i] = s[irLen - 1 - i]; });

  // Graph: buses → master → compressor/limiter → out; one convolver shared via sends.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = .003; comp.release.value = .25;
  const master = gain(0); master.connect(comp).connect(ctx.destination);
  const revIn = gain(1), conv = ctx.createConvolver(); conv.buffer = ir; const revOut = gain(.55, master); revIn.connect(conv).connect(revOut);
  const sfxBus = gain(1, master);
  const musicBus = gain(.36), musicLP = filt('lowpass', 16000, .9); musicBus.connect(musicLP); musicLP.connect(master); musicLP.connect(gain(.55, revIn));
  const ambBus = gain(.34), ambLP = filt('lowpass', 12000); ambBus.connect(ambLP); ambLP.connect(master); ambLP.connect(gain(.15, revIn));
  const layer = {}; for (const k of ['drone', 'guqin', 'flute', 'drum', 'tens']) layer[k] = gain(0, musicBus);

  // Voices: every one-shot collects its nodes and disconnects them when its longest source ends.
  let live = 0, slow = false, on = false, mood = 'silent', timer = null;
  const bend = new Set(), persistent = [];
  function voice(dest, { pan = 0, wet = 0, vol = 1, bend: b = false } = {}) {
    const out = gain(vol), v = { out, nodes: [out], last: null, end: 0, bend: b, params: [] }; let o = out;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); out.connect(p); v.nodes.push(p); o = p; }
    o.connect(dest); if (wet > 0) { const s = gain(wet, revIn); o.connect(s); v.nodes.push(s); }
    return v;
  }
  function run(v, s, t0, t1, off = 0) {
    s.start(t0, off); s.stop(t1); v.nodes.push(s); if (t1 >= v.end) { v.end = t1; v.last = s; }
    if (v.bend && s.detune) { s.detune.value = slow ? -SLOW : 0; bend.add(s.detune); v.params.push(s.detune); }
  }
  function done(v) {
    if (!v.last) return; live++;
    v.last.onended = () => { live--; for (const p of v.params) bend.delete(p); for (const n of v.nodes) try { n.disconnect(); } catch {} };
  }
  const env = (g, t, a, peak, dur) => { const p = g.gain, e = t + Math.max(dur, a + .01); p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(1e-4, e); p.setValueAtTime(0, e + .005); };
  function tone(v, t, { f, to, glide, type = 'sine', a = .004, peak = .3, dur = .3, lp }) {
    const o = ctx.createOscillator(), g = gain(0); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + (glide || dur));
    env(g, t, a, peak, dur); let n = o; if (lp) { n = filt('lowpass', lp); o.connect(n); v.nodes.push(n); }
    n.connect(g).connect(v.out); v.nodes.push(g); run(v, o, t, t + dur + .03); return o;
  }
  function noise(v, t, { buf = white, type = 'bandpass', f = 1000, to, glide, q = 1, a = .003, peak = .3, dur = .2, rate = 1 }) {
    const s = ctx.createBufferSource(), b = filt(type, f, q), g = gain(0); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + (glide || dur));
    env(g, t, a, peak, dur); s.connect(b).connect(g).connect(v.out); v.nodes.push(b, g); run(v, s, t, t + dur + .03, rr(0, buf.duration - .5));
  }
  const partials = (v, t, f, ratios, amps, decays, { peak = .2, a = .002, bloom = 0, rise = 0 } = {}) => ratios.forEach((r, i) =>
    tone(v, t, { f: f * r, to: rise ? f * r * (1 + rise) : 0, glide: .9, peak: peak * amps[i], dur: decays[i], a: bloom && i > 2 ? a + bloom * i / ratios.length : a }));
  const shing = (v, t, f, peak, len = 1) => partials(v, t, f, [1, 2.76, 5.4, 8.93], [1, .6, .35, .15], [.7 * len, .45 * len, .28 * len, .16 * len], { peak, a: .001 });
  const bell = (v, t, f, peak, dur) => partials(v, t, f, [.5, 1, 1.19, 1.5, 2, 2.52, 3.01, 4.1], [.5, 1, .55, .35, .45, .25, .16, .08], [1, .8, .6, .5, .45, .3, .22, .15].map(x => x * dur), { peak });
  const gong = (v, t, f, peak, dur) => partials(v, t, f, [1, 1.47, 1.98, 2.41, 2.83, 3.43, 4.1, 5.2], [1, .7, .55, .45, .35, .28, .2, .12], [1, .85, .7, .6, .5, .4, .35, .25].map(x => x * dur), { peak, bloom: .35, rise: .015 });
  function swell(v, t, len, { f = 500, to = 3000, peak = .2 }) { // reversed reverb tail: a breath drawn backwards
    const s = ctx.createBufferSource(), b = filt('bandpass', f, .8), g = gain(0); s.buffer = rev;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + len * .93); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(b).connect(g).connect(v.out); v.nodes.push(b, g); run(v, s, t, t + len, Math.max(0, rev.duration - len - .02));
  }

  // Karplus-Strong guqin: string tables computed once per minor third, transposed with playbackRate.
  const ks = new Map();
  function ksBuf(m) {
    const key = Math.round(m / 3) * 3; if (ks.has(key)) return ks.get(key);
    const f = mtof(key), N = Math.max(2, Math.round(sr / f - .5)), T60 = clamp(5.5 - (key - 38) * .08, 1.8, 5), len = sr * Math.min(T60, 3.6) | 0;
    const damp = 10 ** (-3 / (T60 * f)), tab = new Float32Array(N), ex = new Float32Array(N), pp = Math.max(1, N * .14 | 0); let lp = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += (R() * 2 - 1 - lp) * .55; ex[i] = lp; }
    for (let i = 0; i < N; i++) { tab[i] = ex[i] - .8 * ex[(i + pp) % N]; mean += tab[i] / N; } // pluck-position comb gives the nasal silk-string tone
    const b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0); let p = 0, peak = 1e-6;
    for (let i = 0; i < N; i++) tab[i] -= mean;
    for (let i = 0; i < len; i++) { const n = (p + 1) % N, y = tab[p]; d[i] = y; tab[p] = damp * .5 * (y + tab[n]); p = n; peak = Math.max(peak, Math.abs(y)); }
    const fade = sr * .05 | 0; for (let i = 0; i < len; i++) d[i] *= .6 / peak * (i > len - fade ? (len - i) / fade : 1);
    const out = [b, sr / (N + .5)]; ks.set(key, out); return out;
  }
  function pluck(v, t, m, { peak = .4, dur = 9, bright = 2600, slide = 0, slideAt = .4, vib = 0, nail = .04 } = {}) {
    const [buf, bf] = ksBuf(m), s = ctx.createBufferSource(), r = mtof(m) / bf, pr = s.playbackRate; s.buffer = buf; pr.setValueAtTime(r, t);
    if (slide) { pr.setValueAtTime(r, t + slideAt); pr.exponentialRampToValueAtTime(r * 2 ** (slide / 12), t + slideAt + .22); }
    else if (vib) { let tt = t + .3; for (let i = 0; i < 7; i++) pr.linearRampToValueAtTime(r * (1 + vib * (i % 2 ? -1 : 1) * (1 - i / 8)), tt += .12); pr.linearRampToValueAtTime(r, tt + .12); }
    const len = Math.min(dur, buf.duration / (r * Math.max(1, 2 ** (slide / 12))) * .98), b = filt('lowpass', bright, .5), g = gain(peak);
    g.gain.setValueAtTime(peak, t); g.gain.setTargetAtTime(0, t + len - .12, .03);
    s.connect(b).connect(g).connect(v.out); v.nodes.push(b, g); run(v, s, t, t + len);
    if (nail) noise(v, t, { type: 'highpass', f: 2500, peak: nail, dur: .02, a: .001 });
  }
  function flute(dest, t, notes, { peak = .14, breath = .3 } = {}) { // xiao/xun: sine+octave, pitch-tracking breath, delayed vibrato, scooped onsets
    const v = voice(dest, { bend: true, pan: rr(-.2, .2) }), o = ctx.createOscillator(), o2 = ctx.createOscillator(), s = ctx.createBufferSource(), lfo = ctx.createOscillator();
    o2.type = 'triangle'; s.buffer = white; s.loop = true; lfo.frequency.value = rr(4.6, 5.6);
    const bp = filt('bandpass', mtof(notes[0][0]), 8), g = gain(0), g2 = gain(.12), gb = gain(0), vd = gain(0), vd2 = gain(2);
    o.connect(g); o2.connect(g2).connect(g); s.connect(bp).connect(gb); g.connect(v.out); gb.connect(v.out);
    lfo.connect(vd); vd.connect(o.frequency); vd.connect(vd2).connect(o2.frequency); v.nodes.push(bp, g, g2, gb, vd, vd2);
    const amp = (fn) => { fn(g.gain, peak); fn(gb.gain, peak * breath); };
    amp((p, k) => { p.setValueAtTime(0, t); p.linearRampToValueAtTime(k, t + .2); });
    let tn = t;
    notes.forEach(([m, d, sl], i) => {
      const f = mtof(m), tc = i && sl ? .09 : .015;
      if (!i) { for (const [p, k] of [[o.frequency, 1], [o2.frequency, 2], [bp.frequency, 1]]) { p.setValueAtTime(f * .97 * k, t); p.setTargetAtTime(f * k, t, .04); } }
      else { for (const [p, k] of [[o.frequency, 1], [o2.frequency, 2], [bp.frequency, 1]]) p.setTargetAtTime(f * k, tn, tc); if (!sl) amp((p, k) => { p.setTargetAtTime(k * .5, tn - .04, .015); p.setTargetAtTime(k * rr(.85, 1), tn + .01, .06); }); }
      vd.gain.setTargetAtTime(0, tn, .03); if (d > .5) vd.gain.setTargetAtTime(f * .007, tn + Math.min(.45, d * .5), .2);
      tn += d;
    });
    amp((p) => p.setTargetAtTime(0, tn - .25, .12));
    for (const x of [o, o2, s, lfo]) run(v, x, t, tn + .6, x === s ? rr(0, 1.4) : 0);
    done(v); return tn - t;
  }
  function taiko(v, t, { peak = .8, f = 1 } = {}) {
    tone(v, t, { f: 120 * f, to: 48 * f, glide: .12, peak, dur: .8, a: .002 });
    tone(v, t, { f: 210 * f, to: 110 * f, glide: .06, peak: peak * .25, dur: .16, a: .001 });
    noise(v, t, { type: 'lowpass', f: 1300, peak: peak * .4, dur: .06, a: .001 });
    noise(v, t, { buf: brown, type: 'bandpass', f: 95 * f, q: 1.2, peak: peak * 1.2, dur: .5, a: .004 });
  }
  const ka = (v, t, peak) => { noise(v, t, { f: 2800, q: 3, peak, dur: .035, a: .001 }); tone(v, t, { f: 1250, type: 'triangle', peak: peak * .25, dur: .04, a: .001 }); };

  // One-shots. Each gets its own panned voice; unknown types are ignored.
  const SFX = {
    swing(t, v) { const p = rr(.85, 1.2); noise(v, t, { f: 700 * p, to: 3400 * p, glide: .12, q: 1.6, a: .07, peak: .42, dur: .24 }); noise(v, t + .04, { type: 'highpass', f: 5500, a: .04, peak: .06, dur: .14 }); },
    dodge(t, v) {
      noise(v, t, { f: 380, to: 1500, glide: .14, q: .6, a: .08, peak: .32, dur: .32 }); noise(v, t, { buf: brown, type: 'lowpass', f: 600, a: .06, peak: .2, dur: .3 });
      noise(v, t + .02, { f: 2300, q: 2, a: .05, peak: .04, dur: .2 }); SFX.step(t + .24, v, { soft: true });
    },
    hit(t, v) {
      noise(v, t, { type: 'highpass', f: 3000, peak: .45, dur: .03, a: .001 }); shing(v, t, rr(1000, 1400), .16);
      tone(v, t, { f: 150, to: 48, glide: .1, peak: .7, dur: .22, a: .002 }); noise(v, t, { buf: brown, type: 'lowpass', f: 500, peak: .6, dur: .12, a: .002 });
      noise(v, t, { f: 1400, q: 2, peak: .16, dur: .07, a: .001 });
    },
    hurt(t, v) {
      noise(v, t, { type: 'highpass', f: 2200, peak: .3, dur: .04, a: .001 }); shing(v, t, rr(620, 800), .1, .7);
      tone(v, t, { f: 110, to: 36, glide: .16, peak: .9, dur: .34, a: .002 }); tone(v, t, { f: 55, peak: .35, dur: .45, a: .01 });
      noise(v, t, { buf: brown, type: 'lowpass', f: 380, peak: .8, dur: .25, a: .002 }); noise(v, t, { f: 900, q: 1.5, peak: .2, dur: .1, a: .001 });
    },
    break(t, v) {
      taiko(v, t, { peak: .7, f: .85 }); noise(v, t, { f: 1800, q: .8, peak: .45, dur: .09, a: .001 }); shing(v, t, 1580, .1, 1.6);
      gong(v, t, rr(78, 90), .3, 3.2); swell(v, t + .05, .5, { f: 600, to: 2600, peak: .18 }); bell(v, t + .55, 880, .05, 1.4);
    },
    perfect(t, v) {
      shing(v, t, 2200, .1, 1.6); bell(v, t, 587.33, .2, 2.8); tone(v, t, { f: 90, to: 32, glide: .6, peak: .45, dur: .8, a: .005 });
      noise(v, t, { f: 4000, to: 300, glide: .6, q: .7, a: .01, peak: .16, dur: .6 }); swell(v, t + .1, .8, { f: 400, to: 3000, peak: .22 });
      tone(v, t + .9, { f: 880, peak: .05, dur: 1.4, a: .003 }); tone(v, t + .9, { f: 1760, peak: .015, dur: .7, a: .003 });
    },
    tell(t, v) { tone(v, t, { f: 2637, peak: .045, dur: .35, a: .002 }); tone(v, t, { f: 2637 * 2.76, peak: .015, dur: .18, a: .002 }); noise(v, t, { f: 600, to: 1500, q: 1.2, a: .18, peak: .05, dur: .25 }); },
    tellBig(t, v) {
      tone(v, t, { f: 2349, peak: .07, dur: .5, a: .002 }); tone(v, t, { f: 2349 * 2.76, peak: .02, dur: .25, a: .002 });
      noise(v, t, { f: 2500, to: 7000, q: 6, a: .25, peak: .1, dur: .38 }); tone(v, t, { f: 55, a: .3, peak: .3, dur: .6 }); taiko(v, t, { peak: .3, f: .8 });
    },
    down(t, v) {
      tone(v, t, { f: 70, to: 28, glide: .9, peak: .85, dur: 1.4, a: .004 }); noise(v, t, { buf: brown, type: 'lowpass', f: 200, peak: .6, dur: .9, a: .004 });
      for (const [dt, k] of [[.08, .5], [.27, .32]]) { tone(v, t + dt, { f: 120, to: 50, glide: .08, peak: k, dur: .15, a: .002 }); noise(v, t + dt, { f: 800, q: .8, a: .03, peak: k * .2, dur: .2 }); }
      gong(v, t, 55, .12, 3);
    },
    drum(t, v) { taiko(v, t, { peak: 1 }); tone(v, t, { f: 50, peak: .35, dur: 1.2, a: .01 }); },
    focus(t, v) {
      swell(v, t, .5, { f: 300, to: 4000, peak: .28 }); noise(v, t, { f: 300, to: 5000, q: 1.2, a: .45, peak: .14, dur: .55 });
      tone(v, t, { f: 73.4, to: 146.8, glide: .5, type: 'sawtooth', lp: 900, a: .4, peak: .1, dur: .7 });
      shing(v, t + .5, 1760, .08, 1.4); taiko(v, t + .5, { peak: .7 }); for (const m of [50, 57, 62]) pluck(v, t + .5, m, { peak: .25, dur: 2.5 });
    },
    tired(t, v) { noise(v, t, { f: 1100, to: 500, q: 1, a: .12, peak: .08, dur: .6 }); noise(v, t, { buf: brown, type: 'lowpass', f: 400, peak: .06, a: .1, dur: .5 }); },
    win(t, v) { taiko(v, t, { peak: .9 }); taiko(v, t + .3, { peak: 1 }); gong(v, t + .3, 98, .2, 3.5); [50, 57, 62, 69].forEach((m, i) => pluck(v, t + .6 + i * .16, m, { peak: .3 })); },
    lose(t, v) { gong(v, t, 49, .25, 4); pluck(v, t + .2, 38, { peak: .45, slide: -2, slideAt: .8, bright: 1200 }); tone(v, t, { f: 73.4, to: 55, glide: 2, type: 'sawtooth', lp: 300, a: .5, peak: .08, dur: 2.5 }); },
    step(t, v, o = {}) {
      const p = rr(.85, 1.15), k = o.soft ? .6 : 1;
      tone(v, t, { f: 130 * p, to: 70 * p, glide: .05, peak: .18 * k, dur: .09, a: .002 }); noise(v, t, { f: rr(1400, 2400), q: 2.5, peak: .05 * k, dur: .025, a: .001 });
      noise(v, t, { buf: brown, type: 'lowpass', f: 350, peak: .14 * k, dur: .07, a: .003 });
      if (!o.soft && R() < .15) tone(v, t + .03, { f: rr(260, 420), to: rr(240, 450), type: 'sawtooth', lp: 900, a: .03, peak: .012, dur: .2 }); // plank creak
    },
    ui(t, v) { const f = rr(1050, 1150); tone(v, t, { f, peak: .07, dur: .06, a: .001 }); tone(v, t, { f: f * 2.4, peak: .02, dur: .03, a: .001 }); noise(v, t, { f: 3000, q: 3, peak: .03, dur: .012, a: .001 }); },
    clue(t, v) {
      for (const [dt, f, k] of [[0, 1174.66, 1], [.16, 880, .75]]) { tone(v, t + dt, { f, peak: .08 * k, dur: 2.2, a: .004 }); tone(v, t + dt, { f: f * 2, peak: .022 * k, dur: 1.2, a: .004 }); tone(v, t + dt, { f: f * 3, peak: .008 * k, dur: .6, a: .004 }); }
      pluck(v, t, 62, { peak: .12, bright: 3000 });
    },
    choice(t, v) { pluck(v, t, pick([38, 45, 50]), { peak: .5, bright: 1400, dur: 2.6, slide: R() < .3 ? -2 : 0, slideAt: .5 }); tone(v, t, { f: 73.4, peak: .08, dur: .3, a: .004 }); },
  };
  const WET = { swing: .08, dodge: .06, hit: .14, hurt: .12, break: .4, perfect: .45, tell: .25, tellBig: .3, down: .35, drum: .3, focus: .35, tired: .1, win: .4, lose: .45, step: .05, ui: .04, clue: .55, choice: .25 };
  const LOW = new Set(['step', 'ui', 'tell', 'tired']);
  function sfx(type, opts) {
    const fn = SFX[type]; if (!on || !fn || ctx.state !== 'running' || live > (LOW.has(type) ? CAP - 10 : CAP + 16)) return;
    const o = opts && typeof opts === 'object' ? opts : { team: opts };
    const pan = o.pan ?? ({ swing: rr(-.2, .2), hit: rr(-.25, .25), tell: rr(-.3, .3), tellBig: rr(-.2, .2), step: rr(-.1, .1), dodge: rr(-.3, .3) }[type] || 0);
    try { const v = voice(sfxBus, { pan, wet: WET[type] || .1, vol: o.vol ?? 1 }); fn(ctx.currentTime + .005, v, o); done(v); } catch {}
  }

  // Persistent beds: drones (music layer) and wind + fire (ambience).
  const loop = (buf, rate, off) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, off); persistent.push(s); return s; };
  const lfo = (hz, depth, param) => { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = hz; o.connect(g).connect(param); o.start(); persistent.push(o); };
  const droneLP = filt('lowpass', 360, .6), breath = gain(.75, layer.drone); droneLP.connect(breath); lfo(.07, .25, breath.gain);
  [[36.71, 'sawtooth', .05], [73.42, 'sine', .16], [110.1, 'sine', .08], [146.9, 'triangle', .03]].forEach(([f, type, g], i) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * (1 + (i - 1.5) * .0015); o.connect(gain(g, droneLP)); o.start(); persistent.push(o); bend.add(o.detune);
  });
  { const wf = filt('lowpass', 420, .4), wg = gain(.32); loop(brown, 1, 0).connect(wf).connect(wg).connect(ambBus); lfo(.043, .14, wg.gain); lfo(.031, 160, wf.frequency); }
  { const wb = filt('bandpass', 700, 4), wg = gain(.05); let o = wg; if (ctx.createStereoPanner) { o = ctx.createStereoPanner(); wg.connect(o); lfo(.02, .6, o.pan); }
    loop(brown, 1.7, 2.3).connect(wb).connect(wg); o.connect(ambBus); lfo(.06, 350, wb.frequency); lfo(.027, .045, wg.gain); }
  { const ff = filt('lowpass', 140, .7); loop(brown, .6, 4).connect(ff).connect(gain(.22, ambBus)); }
  function crackle(t) {
    if (live > CAP - 6) return; const v = voice(ambBus, { pan: rr(-.6, .6) }), big = R() < .08;
    noise(v, t, big ? { f: rr(600, 1200), q: 1, a: .0005, peak: rr(.2, .38), dur: rr(.02, .05) } : { type: 'highpass', f: rr(1500, 4500), a: .0005, peak: rr(.04, .16), dur: rr(.003, .012) }); done(v);
  }

  // Generative score, driven by a lookahead scheduler.
  const nx = { guqin: 0, flute: 0, heart: 0, ponti: 0, gongLow: 0, step: 0, si: 0, crackle: 0 }; let gi = 0;
  const notesIn = (scale, lo, hi) => { const a = []; for (let m = lo; m <= hi; m++) if (SCALES[scale].includes(m % 12)) a.push(m); return a; };
  function guqin(t, M) {
    if (live > CAP - 16) return; const ns = notesIn(M.scale, ...M.reg); gi = clamp(gi + pick([-2, -1, -1, 0, 1, 1, 2]), 0, ns.length - 1);
    const m = ns[gi], v = voice(layer.guqin, { bend: true, pan: rr(-.35, .35) }), x = R(), nb = ns[clamp(gi + (R() < .5 ? -1 : 1), 0, ns.length - 1)];
    pluck(v, t, m, { peak: rr(.28, .42), bright: rr(1800, 3200), slide: x < .22 ? nb - m : 0, slideAt: rr(.35, .7), vib: x > .22 && x < .5 ? .004 : 0 });
    if (R() < .18 && m - 12 >= 33) pluck(v, t, m - 12, { peak: .18, bright: 1400, nail: 0 });
    else if (R() < .14) pluck(v, t + rr(.16, .24), ns[clamp(gi + 1, 0, ns.length - 1)], { peak: .2 });
    done(v);
  }
  function phrase(t, M) {
    const xun = R() < .4, ns = notesIn(M.scale, xun ? 50 : 62, xun ? 69 : 79), n = 3 + (R() * 4 | 0), out = []; let i = ns.length >> 1;
    for (let k = 0; k < n; k++) { i = clamp(i + pick([-2, -1, -1, 1, 1, 2]), 0, ns.length - 1); out.push([ns[i], pick([.45, .6, .9, 1.2]), k && R() < .25]); }
    const home = ns.filter(m => m % 12 === 2 || m % 12 === 9); out.push([home.reduce((b, m) => Math.abs(m - ns[i]) < Math.abs(b - ns[i]) ? m : b), rr(1.8, 2.6), R() < .3]);
    return flute(layer.flute, t, out, { peak: xun ? .17 : .13, breath: xun ? .5 : .3 });
  }
  function heart(t) { const v = voice(layer.drum, {}); tone(v, t, { f: 62, to: 40, glide: .12, peak: .55, dur: .28, a: .006 }); tone(v, t + .27, { f: 55, to: 36, glide: .12, peak: .38, dur: .3, a: .006 }); noise(v, t, { buf: brown, type: 'lowpass', f: 120, peak: .25, dur: .2 }); done(v); }
  function ponti(t) { // glassy sul-ponticello string: detuned saws, only the upper partials, trembling
    const f = mtof(pick([81, 86, 87, 88])), d = rr(4, 7), v = voice(layer.tens, { bend: true, pan: rr(-.5, .5) }), hp = filt('highpass', f * 2.2, .7), g = gain(0), tr = gain(.5);
    hp.connect(tr).connect(g).connect(v.out); v.nodes.push(hp, g, tr);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + 1.8); g.gain.setValueAtTime(.05, t + d - 1.8); g.gain.linearRampToValueAtTime(0, t + d);
    for (const k of [1, 1.004]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(hp); run(v, o, t, t + d); }
    const l = ctx.createOscillator(), lg = gain(.45); l.frequency.value = rr(5.5, 7.5); l.connect(lg).connect(tr.gain); v.nodes.push(lg); run(v, l, t, t + d);
    done(v); return d;
  }
  const OST = [[0, 0, 4, 0, 3, 0, 4, 2], [0, 0, 4, 0, 5, 4, 3, 1]], OSTN = notesIn('yu', 50, 62);
  function step(t, i) {
    const s = i % 16, bar = (i >> 4) % 4, v = voice(layer.drum, { pan: rr(-.1, .1) }); let any = false;
    const don = (peak, f = 1) => { taiko(v, t, { peak, f }); any = true; };
    if (s === 0 || s === 8) don(s ? .7 : .9); else if (bar === 3 && s >= 12) don(.4 + .12 * (s - 12), 1.1); else if ([6, 11, 14].includes(s) && R() < .45) don(.45, 1.15);
    if (((s === 4 || s === 12) && R() < .85) || (s % 2 && R() < .12)) { ka(v, t, s % 2 ? .12 : .25); any = true; }
    if (i % 128 === 0) { gong(v, t, 73.4, .12, 3); any = true; }
    if (any) done(v); else for (const n of v.nodes) n.disconnect();
    if (s % 2 === 0 && R() > .08 && live < CAP) { const pv = voice(layer.guqin, { bend: true, pan: -.15 }); pluck(pv, t, OSTN[OST[(i >> 4) % 2][s >> 1]] + (bar === 3 && s >= 8 ? 12 : 0), { peak: s === 0 ? .34 : .24, dur: .38, bright: 1900, nail: .02 }); done(pv); }
  }
  function tick() {
    if (!on || ctx.state !== 'running') return;
    const now = ctx.currentTime, h = now + .3, M = MOODS[mood];
    const due = k => { if (nx[k] < now - .2) nx[k] = now + .05; return nx[k] < h; }; // late (throttled tab): skip rather than burst
    if (M.guqin && due('guqin')) { guqin(nx.guqin, M); nx.guqin += rr(...M.guqin); }
    if (M.flute && due('flute')) nx.flute += phrase(nx.flute, M) + rr(...M.flute);
    if (M.heart && due('heart')) { if (R() < .8) heart(nx.heart); nx.heart += rr(...M.heart); }
    if (M.ponti && due('ponti')) nx.ponti += ponti(nx.ponti) + rr(...M.ponti);
    if (M.gongLow && due('gongLow')) { const v = voice(layer.tens, { bend: true }); gong(v, nx.gongLow, rr(45, 55), .22, 5); done(v); nx.gongLow += rr(...M.gongLow); }
    if (M.taiko && due('step')) while (nx.step < h) { step(nx.step, nx.si++); nx.step += 15 / M.taiko; }
    if (due('crackle')) while (nx.crackle < h) { crackle(nx.crackle); nx.crackle += R() < .35 ? rr(.01, .05) : -Math.log(1 - R()) * .25; }
  }

  function setMood(m) {
    if (!MOODS[m]) m = 'silent'; if (m === mood) return; mood = m;
    const M = MOODS[m], now = ctx.currentTime, tau = m === 'combat' ? .35 : 1.1;
    const want = { drone: M.drone || 0, guqin: M.guqin || M.taiko ? 1 : 0, flute: M.flute ? 1 : 0, drum: M.taiko || M.heart ? 1 : 0, tens: M.ponti || M.gongLow ? 1 : 0 };
    for (const k in layer) layer[k].gain.setTargetAtTime(want[k], now, tau);
    if (M.dlp) droneLP.frequency.setTargetAtTime(M.dlp, now, 1.5);
    Object.assign(nx, { guqin: now + rr(.3, 1.5), flute: now + rr(2, 5), heart: now + .4, ponti: now + rr(1, 3), gongLow: now + rr(4, 8), step: now + .15, si: 0 });
    if (!on || ctx.state !== 'running') return;
    const t = now + .3;
    if (m === 'ending-good') {
      const v = voice(layer.guqin, { bend: true }); [50, 57, 62, 64, 66, 69].forEach((n, i) => pluck(v, t + i * .38, n, { peak: .34 - i * .02 })); done(v);
      flute(layer.flute, t + 2.4, [[69, 1], [71, .6], [69, .6], [66, .8], [64, .6], [62, 2.8, true]], { peak: .14 });
      nx.guqin = t + 9; nx.flute = t + 18;
    } else if (m === 'ending-bad') {
      const v = voice(layer.guqin, { bend: true }); pluck(v, t, 38, { peak: .5, bright: 1100 }); pluck(v, t + 2.8, 33, { peak: .42, bright: 900, slide: -2, slideAt: 1 }); done(v);
      const g = voice(layer.tens, { bend: true }); gong(g, t, 49, .2, 5); done(g); nx.guqin = t + 8; nx.gongLow = t + 16;
    }
  }
  function setSlowmo(v) {
    if (slow === !!v) return; slow = !!v; const now = ctx.currentTime, tau = slow ? .08 : .4;
    musicLP.frequency.setTargetAtTime(slow ? 520 : 16000, now, tau); ambLP.frequency.setTargetAtTime(slow ? 900 : 12000, now, tau);
    revOut.gain.setTargetAtTime(slow ? .85 : .55, now, tau); for (const p of bend) p.setTargetAtTime(slow ? -SLOW : 0, now, slow ? .12 : .4);
  }
  function setEnabled(v) {
    on = !!v; const now = ctx.currentTime; if (master.gain.cancelAndHoldAtTime) master.gain.cancelAndHoldAtTime(now); else master.gain.cancelScheduledValues(now); master.gain.setTargetAtTime(on ? LEVEL : 0, now, .15);
    if (on) { ctx.resume?.().catch(() => {}); if (!timer) timer = setInterval(tick, 100); }
    else { clearInterval(timer); timer = null; setTimeout(() => { if (!on && ctx.state === 'running') ctx.suspend?.().catch(() => {}); }, 700); }
  }

  setMood(initialMood); setEnabled(enabled);
  return {
    sfx, setMood, setEnabled, setSlowmo,
    get enabled() { return on; }, get mood() { return mood; }, ctx,
    resume() { return (ctx.resume?.() || Promise.resolve()).catch(() => {}); },
    dispose() { on = false; clearInterval(timer); timer = null; for (const s of persistent) try { s.stop(); } catch {} ctx.close?.().catch(() => {}); },
  };
}
