import { marked } from './early';
/**
 * Sound. Recorded footsteps, doors, water, animals and buttons, each played a
 * little differently every time and placed where it happens; a loop or two of
 * the place itself; and a piece of music for every world, mixed under it all.
 */
export type Bed = { n: string; k?: number; at?: [number, number, number]; r?: number };
/** How loud each kind of sound is with its slider at the top. The limiter keeps the sum from clipping. */
const MIX = { music: .5, beds: .95, fx: 1.5, voice: 1.3 };
/** The station plays the same song as the website, kept low under everything that happens there. */
const SONG = '/audio/ambient.mp3';
export interface Mood { music: string; beds?: Bed[]; step?: Step; wet?: number }
export type Step = 'stone' | 'sand' | 'metal' | 'wood' | 'snow' | 'wet';
/** A noise that goes on for as long as something moves: how fast, and how hard it works. */
export interface Drone { set(speed: number, work: number, dt: number): void; stop(): void }
interface Opt { k?: number; at?: { x: number; y: number; z: number }; rate?: number; vary?: number; wait?: number; far?: number; /** Takes the edge off: nothing much above this many hertz is let through. */ soft?: number }
type Loop = { stop: () => void; bed?: Bed; g: GainNode; p?: PannerNode };
/** How somebody sounds when they talk: pitch in hertz, size of the throat, speed, and what they are. */
export interface Voice { f: number; size?: number; rate?: number; kind?: 'person' | 'alien' | 'robot' | 'ghost' }
const BASE = '/world/a/';
/** Vowels as the three resonances of a mouth saying them. */
const VOWEL: Record<string, [number, number, number]> = { a: [760, 1250, 2600], e: [520, 1850, 2550], i: [310, 2250, 3000], o: [470, 860, 2450], u: [340, 760, 2300], y: [330, 1900, 2700] };

export class Sound {
  ctx?: AudioContext; out!: GainNode; fx!: GainNode; music!: GainNode; beds!: GainNode; rev!: ConvolverNode; wet!: GainNode; duck!: BiquadFilterNode; on = false; mood?: Mood; vol = 1;
  private bank: Record<string, AudioBuffer[]> = {}; private last: Record<string, number> = {}; private files = new Map<string, Promise<AudioBuffer | null>>(); private loops: Loop[] = []; private loading?: Promise<void>; private turn = 0;

  start() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), G = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 9; lim.attack.value = .004; lim.release.value = .2; this.out = G(0, lim);
      // what still slips past the limiter is rounded off just under full scale instead of crackling
      const cap = c.createWaveShaper(); cap.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); }); cap.connect(c.destination); lim.connect(G(.5, cap));
      this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000; this.duck.connect(this.out);
      this.music = G(MIX.music * this.lv.music, this.duck); this.beds = G(MIX.beds * this.lv.fx, this.duck); this.fx = G(MIX.fx * this.lv.fx, this.out); this.rev = c.createConvolver(); this.rev.buffer = this.room(2.6); this.wet = G(.22, this.out); this.rev.connect(this.wet); this.loading = this.load();
    }
    this.ctx.resume(); this.on = true; this.out.gain.setTargetAtTime(.9 * this.vol, this.ctx.currentTime, .5); if (this.mood && !this.loops.length) this.play(this.mood);
  }
  /** How loud music, sounds and voices are, 0 to 1. */
  lv = { music: 1, fx: 1, voice: 1 };
  level(k: 'music' | 'fx' | 'voice', v: number) { this.lv[k] = v; if (!this.ctx) return; const t = this.ctx.currentTime; if (k === 'music') this.music.gain.setTargetAtTime(MIX.music * v, t, .05); if (k === 'fx') { this.beds.gain.setTargetAtTime(MIX.beds * v, t, .05); this.fx.gain.setTargetAtTime(MIX.fx * v, t, .05); } }
  stop() { this.on = false; if (this.ctx) { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, .12); setTimeout(() => { if (!this.on) this.ctx?.suspend(); }, 700); } }
  private room(s: number) { const c = this.ctx!, n = c.sampleRate * s, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const a = 1 - i / n, w = .25 + .6 * a; l += ((Math.random() * 2 - 1) - l) * w; q[i] = l * a * a * a * Math.min(1, i / 300); } } return ir; }
  private async load() {
    try {
      const [ix, bin] = await Promise.all([fetch(marked(BASE + 'sfx.json')).then((r) => r.json() as Promise<Record<string, [number, number][]>>), fetch(marked(BASE + 'sfx.bin')).then((r) => r.arrayBuffer())]);
      await Promise.all(Object.entries(ix).map(async ([n, l]) => { this.bank[n] = await Promise.all(l.map(([o, s]) => this.ctx!.decodeAudioData(bin.slice(o, o + s)))); }));
    } catch (e) { console.warn('sounds missing', e); }
  }
  private file(n: string) { let p = this.files.get(n); if (!p) { p = fetch(n === 'm-station' ? SONG : BASE + n + '.mp3').then((r) => r.arrayBuffer()).then((b) => this.ctx!.decodeAudioData(b)).catch(() => null); this.files.set(n, p); } return p; }

  /** One sound. A place makes it come from there; `vary` keeps repeats from sounding copied. */
  hit(n: string, o: Opt = {}) {
    const c = this.ctx, b = this.bank[n]; if (!c || !this.on || !b?.length) return; const now = c.currentTime; if (o.wait && now - (this.last['t' + n] ?? -9) < o.wait) return; this.last['t' + n] = now;
    let i = Math.floor(Math.random() * b.length); if (b.length > 1 && i === this.last[n]) i = (i + 1) % b.length; this.last[n] = i;
    const s = c.createBufferSource(), g = c.createGain(), v = o.vary ?? .06; s.buffer = b[i]; s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * v); g.gain.value = (o.k ?? 1) * (1 - Math.random() * v * 2); if (o.soft) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .4; f.frequency.value = o.soft; s.connect(f).connect(g); } else s.connect(g);
    if (o.at) { const p = this.pan(o.at, o.far ?? 5); g.connect(p); p.connect(this.fx); p.connect(this.rev); } else { g.connect(this.fx); if (n.startsWith('step') || n === 'spell' || n === 'magic' || n === 'bell') g.connect(this.rev); } s.start();
  }
  private pan(at: { x: number; y: number; z: number }, ref: number) { const p = this.ctx!.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3; p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; return p; }
  /** A loop without a seam: two copies take turns, each fading into the other. */
  private async loop(n: string, k: number, to: AudioNode, bed?: Bed): Promise<Loop | null> {
    const c = this.ctx!, t0 = this.turn, b = await this.file(n); if (!b || t0 !== this.turn) return null; const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(k, c.currentTime, 1.2); let p: PannerNode | undefined; if (bed?.at) { p = this.pan({ x: bed.at[0], y: bed.at[1], z: bed.at[2] }, bed.r ?? 6); g.connect(p).connect(to); } else g.connect(to);
    const x = Math.min(2.2, b.duration * .25), live = new Set<AudioBufferSourceNode>(); let id = 0, at = c.currentTime + .05;
    const next = (first = false) => { const s = c.createBufferSource(), f = c.createGain(); s.buffer = b; const u = n.startsWith('m-') ? .02 : x; f.gain.setValueAtTime(first ? 1 : 0, at); if (!first) f.gain.linearRampToValueAtTime(1, at + u); f.gain.setValueAtTime(1, at + b.duration - u); f.gain.linearRampToValueAtTime(0, at + b.duration); s.connect(f).connect(g); s.start(at); live.add(s); s.onended = () => { live.delete(s); f.disconnect(); }; at += b.duration - u; };
    next(true); next(); id = window.setInterval(() => { if (c.state !== 'running') return; if (at < c.currentTime) at = c.currentTime + .02; while (at < c.currentTime + 1.6) next(); }, 400);
    return { bed, g, p, stop: () => { clearInterval(id); g.gain.setTargetAtTime(0, c.currentTime, .7); setTimeout(() => { live.forEach((s) => s.stop()); g.disconnect(); }, 3600); } };
  }
  play(m: Mood) {
    this.mood = m; if (!this.ctx || !this.on) return; this.turn++; this.loops.forEach((l) => l.stop()); this.loops = []; const keep = (l: Loop | null) => { if (l) this.loops.push(l); }; this.wet.gain.setTargetAtTime(m.wet ?? .22, this.ctx.currentTime, .6);
    this.loop('m-' + m.music, m.music === 'station' ? .43 : 1, this.music).then(keep); for (const b of m.beds ?? []) this.loop('l-' + b.n, b.k ?? .5, this.beds, b).then(keep);
  }
  /** Follows something that keeps making a noise, such as an engine. */
  async follow(n: string, k: number, r = 5) { if (!this.ctx || !this.on) return null; const l = await this.loop('l-' + n, k, this.beds, { n, at: [0, -999, 0], r }); if (l) this.loops.push(l); return l && ((at: { x: number; y: number; z: number }, rate = 1) => { if (!l.p) return; const t = this.ctx!.currentTime; l.p.positionX.setTargetAtTime(at.x, t, .05); l.p.positionY.setTargetAtTime(at.y, t, .05); l.p.positionZ.setTargetAtTime(at.z, t, .05); void rate; }); }
  /** The ears travel with the camera. */
  ears(p: { x: number; y: number; z: number }, f: { x: number; y: number; z: number }) { const c = this.ctx; if (!c || !this.on) return; const l = c.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { (l as any).setPosition(p.x, p.y, p.z); (l as any).setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  /** Music and place sink back while something is being read. */
  hush(on: boolean) { if (this.ctx) this.duck.frequency.setTargetAtTime(on ? 620 : 20000, this.ctx.currentTime, on ? .12 : .35); }

  note(f: number, len = .4, k = .12, type: OscillatorType = 'sine', at = 0) { if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), h = c.createOscillator(), g = c.createGain(), hg = c.createGain(); o.type = type; o.frequency.value = f; h.frequency.value = f * 2.005; hg.gain.value = .25; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); h.connect(hg).connect(g); g.connect(this.fx); g.connect(this.rev); for (const x of [o, h]) { x.start(t); x.stop(t + len + .05); } }
  /** A few notes together: how the stone engineer speaks. */
  chord(ns: number[], len = .8) { ns.forEach((n, i) => { this.note(220 * Math.pow(2, n / 12), len, .1, 'triangle', i * .05); this.note(110 * Math.pow(2, n / 12), len * 1.3, .07, 'sine', i * .05); }); }
  tick() { this.hit('hover', { k: .9 }); } open() { this.hit('open'); }
  /** A footstep: low and muffled, so a long walk never gets tiring. */
  step(s: Step, run = false) { this.hit('step-' + s, { k: run ? .24 : .16, vary: .1, soft: 1500 }); if (s === 'metal') this.hit('step-stone', { k: run ? .16 : .11, vary: .1, soft: 1100 }); }
  /** A board under way: the hiss of a ski on snow, or a small motor and the water it throws. */
  drone(kind: 'snow' | 'water' | 'roll' | 'jet'): Drone {
    let live: { g: GainNode; b: BiquadFilterNode; m?: GainNode; lp?: BiquadFilterNode; os: OscillatorNode[]; s: AudioBufferSourceNode } | null = null, rev = 0;
    const make = () => { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss(); s.loop = true; b.type = 'bandpass'; b.Q.value = .7; g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(); live = { g, b, s, os: [] }; if (kind === 'water') { const lp = c.createBiquadFilter(), m = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 2; m.gain.value = 0; lp.connect(m).connect(this.fx); for (const [t, k] of [['sawtooth', .5], ['square', .22]] as [OscillatorType, number][]) { const o = c.createOscillator(), q = c.createGain(); o.type = t; q.gain.value = k; o.connect(q).connect(lp); o.start(); live.os.push(o); } live.m = m; live.lp = lp; } else if (kind === 'jet') { const lp = c.createBiquadFilter(), m = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 160; m.gain.value = 0; s.connect(lp).connect(m).connect(this.fx); live.m = m; live.lp = lp; } return live; };
    return {
      set: (v, k) => { const c = this.ctx; if (!c || !this.on) return; const L = live ?? make(), t = c.currentTime; if (kind === 'jet') { L.g.gain.setTargetAtTime(v * .1 * (.5 + k * .5), t, .06); L.b.frequency.setTargetAtTime(500 + v * 1300, t, .1); L.m!.gain.setTargetAtTime(v * .5, t, .07); L.lp!.frequency.setTargetAtTime(110 + v * 130, t, .1); return; } if (kind === 'roll') { L.g.gain.setTargetAtTime(v * .16 + k * .06 * v, t, .06); L.b.frequency.setTargetAtTime(190 + v * 420, t, .08); return; } if (kind === 'snow') { L.g.gain.setTargetAtTime(v * .1 + k * .2 * Math.min(1, v * 3), t, .06); L.b.frequency.setTargetAtTime(700 + v * 1500 + k * 900, t, .08); return; } rev += (Math.max(k * .55, 0) + v * .6 - rev) * .08; const f = 46 + rev * 88; L.os[0].frequency.setTargetAtTime(f, t, .05); L.os[1].frequency.setTargetAtTime(f * 1.503, t, .05); L.lp!.frequency.setTargetAtTime(240 + rev * 900, t, .06); L.m!.gain.setTargetAtTime(.035 + rev * .07, t, .08); L.g.gain.setTargetAtTime(v * .13, t, .1); L.b.frequency.setTargetAtTime(500 + v * 900, t, .1); },
      stop: () => { const L = live, c = this.ctx; if (!L || !c) return; live = null; for (const g of [L.g, L.m]) g?.gain.setTargetAtTime(0, c.currentTime, .12); for (const s of [L.s, ...L.os]) s.stop(c.currentTime + .8); },
    };
  }
  /** A short sip: air and tea drawn in together. */
  sip() { const c = this.ctx; if (!c || !this.on) return; const t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), wg = c.createGain(); s.buffer = this.hiss(); s.loop = true; b.type = 'bandpass'; b.Q.value = 5; b.frequency.setValueAtTime(900, t); b.frequency.exponentialRampToValueAtTime(2600, t + .34); w.frequency.value = 34; wg.gain.value = .1; w.connect(wg).connect(g.gain); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .06); g.gain.setValueAtTime(.2, t + .26); g.gain.linearRampToValueAtTime(0, t + .37); s.connect(b).connect(g).connect(this.fx); s.start(t); w.start(t); s.stop(t + .4); w.stop(t + .38); }
  /** A bite: a few quick crackles, or the soft sound of chewing. */
  bite(crisp: boolean, k = 1) { const c = this.ctx; if (!c || !this.on) return; for (let i = 0; i < (crisp ? 6 : 2); i++) { const t = c.currentTime + i * (crisp ? .026 : .06) + Math.random() * .012, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss(); b.type = 'bandpass'; b.Q.value = crisp ? 1.6 : 1.1; b.frequency.value = crisp ? 1500 + Math.random() * 2600 : 420 + Math.random() * 380; g.gain.setValueAtTime((crisp ? .34 : .2) * k * (1 - i * .1), t); g.gain.exponentialRampToValueAtTime(.001, t + (crisp ? .035 : .07)); s.connect(b).connect(g).connect(this.fx); s.start(t, Math.random() * .5); s.stop(t + .09); } }
  whoosh() { this.hit('portal', { k: .9, vary: 0 }); this.hit('air', { k: .7, rate: .6 }); }

  private talking: (() => void) | null = null;
  /**
   * Speech without words. The letters choose the mouth shapes and the punctuation
   * the melody, so every line sounds like somebody saying something, in no
   * language at all. Returns how long it takes, in seconds.
   */
  say(text: string, v: Voice) {
    this.quiet(); const c = this.ctx; if (!c || !this.on || v.rate === 0) return 0; const t0 = c.currentTime + .03, size = v.size ?? 1, rate = v.rate ?? 1, kind = v.kind ?? 'person', out = c.createGain(), amp = c.createGain(), src: AudioScheduledSourceNode[] = [];
    out.gain.value = (kind === 'ghost' ? .5 : .85) * MIX.voice * this.lv.voice; out.connect(this.out); const send = c.createGain(); send.gain.value = kind === 'ghost' ? 1.6 : kind === 'alien' ? .7 : .25; out.connect(send).connect(this.rev); amp.gain.value = 0;
    const osc = (type: OscillatorType, mul: number, k: number) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = k; o.connect(g).connect(amp); o.start(t0); src.push(o); return { o, mul }; };
    const os = kind === 'robot' ? [osc('square', 1, .3), osc('square', 1.5, .12)] : kind === 'alien' ? [osc('sawtooth', 1, .34), osc('triangle', 1.498, .3), osc('sawtooth', .502, .16)] : [osc('sawtooth', 1, .42), osc('sawtooth', 1.006, .16)];
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = kind === 'alien' ? 11 : kind === 'ghost' ? 4 : 5.2; vg.gain.value = v.f * (kind === 'alien' ? .07 : kind === 'robot' ? 0 : .012); vib.connect(vg); os.forEach((x) => vg.connect(x.o.frequency)); vib.start(t0); src.push(vib);
    const F = [0, 1, 2].map((i) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = [7, 10, 11][i]; g.gain.value = [1.5, 1, .45][i]; amp.connect(b).connect(g).connect(out); return b; }); const low = c.createBiquadFilter(), lg = c.createGain(); low.type = 'lowpass'; low.frequency.value = 260; lg.gain.value = .3; amp.connect(low).connect(lg).connect(out);
    const nz = c.createBufferSource(), nb = c.createBiquadFilter(), ng = c.createGain(); nz.buffer = this.hiss(); nz.loop = true; nb.type = 'bandpass'; nb.Q.value = 1.6; ng.gain.value = 0; nz.connect(nb).connect(ng).connect(out); nz.start(t0); src.push(nz);
    let t = t0, n = 0; const parts = text.toLowerCase().match(/[^aeiouy.,!?;:]*[aeiouy]+|[.,!?;:]+/g) ?? [], lines = text.split(/(?<=[.!?])\s/), ends = lines.map((l) => l.trim().endsWith('?')); let li = 0;
    for (const w of parts) {
      if (/[.,!?;:]/.test(w)) { t += (/[.!?]/.test(w) ? .22 : .1) / rate; if (/[.!?]/.test(w)) { li++; n = 0; } continue; } if (n++ % 2 && w.length < 3) continue;
      const vow = VOWEL[w.match(/[aeiouy]/)![0]], con = w[0], d = (.105 + Math.random() * .055 + (w.length > 4 ? .03 : 0)) / rate, hissy = 'sztcfhkpx'.includes(con), up = ends[li] ? 1 + Math.min(n, 9) * .035 : 1.12 - Math.min(n, 12) * .02;
      let f = v.f * up * (1 + (Math.random() - .5) * (kind === 'robot' ? .5 : .16)); if (kind === 'robot') f = v.f * Math.pow(2, Math.round(12 * Math.log2(f / v.f) / 2) * 2 / 12); if (kind === 'alien' && Math.random() < .25) f *= 1.6;
      os.forEach((x) => x.o.frequency.setTargetAtTime(f * x.mul, t, kind === 'robot' ? .002 : .03)); F.forEach((b, i) => b.frequency.setTargetAtTime(Math.min(vow[i] / size * (kind === 'alien' ? 1.25 + Math.sin(n * 2.1) * .4 : 1), 9000), t, .022));
      if (hissy) { nb.frequency.setValueAtTime(con === 's' || con === 'z' ? 6200 : con === 'k' || con === 'c' ? 2400 : 3600, t); ng.gain.setValueAtTime(.0001, t); ng.gain.linearRampToValueAtTime(.16, t + .008); ng.gain.exponentialRampToValueAtTime(.0008, t + .05); }
      const on = t + (hissy ? .03 : .004), k = .5 + Math.random() * .2; amp.gain.setTargetAtTime(k, on, .012); amp.gain.setTargetAtTime(k * .62, on + d * .4, .03); amp.gain.setTargetAtTime('mnlrwbdg'.includes(con) ? .1 : .012, t + d * .86, .016); t += d;
    }
    amp.gain.setTargetAtTime(0, t, .03); src.forEach((s) => s.stop(t + .3)); const done = () => { out.gain.setTargetAtTime(0, c.currentTime, .025); src.forEach((s) => { try { s.stop(c.currentTime + .15); } catch { /* already over */ } }); }; this.talking = done; return t - t0;
  }
  quiet() { this.talking?.(); this.talking = null; }
  private hs?: AudioBuffer; private hiss() { if (!this.hs) { const c = this.ctx!, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.hs = b; } return this.hs; }
}
