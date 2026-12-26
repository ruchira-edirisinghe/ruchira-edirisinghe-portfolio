/** All sound is made in the browser: a soft drone, air or water, and small cues. */
export interface Mood { root: number; chord: number[]; bright?: number; noise?: { k: number; f: number; lfo?: number }; bells?: number }
export class Sound {
  ctx?: AudioContext; out!: GainNode; bed?: GainNode; on = false; timer = 0; mood?: Mood; private nb?: AudioBuffer; private src: AudioScheduledSourceNode[] = []; rev!: ConvolverNode;
  start() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = 0; const cp = c.createDynamicsCompressor(); this.out.connect(cp).connect(c.destination);
      this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3); }
      this.rev = c.createConvolver(); this.rev.buffer = ir; const w = c.createGain(); w.gain.value = .5; this.rev.connect(w).connect(this.out);
    }
    this.ctx.resume(); this.on = true; this.out.gain.setTargetAtTime(.5, this.ctx.currentTime, .6); if (this.mood) this.play(this.mood);
  }
  stop() { this.on = false; if (this.ctx) { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, .15); } }
  play(m: Mood) {
    this.mood = m; if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime;
    if (this.bed) { const o = this.bed, src = this.src; o.gain.setTargetAtTime(0, t, .8); setTimeout(() => { src.forEach((x) => x.stop()); o.disconnect(); }, 5000); } this.src = [];
    const g = (this.bed = c.createGain()); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 1.6); g.connect(this.out); g.connect(this.rev);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420 * (m.bright ?? 1); f.connect(g); const lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = .06; lg.gain.value = 180; lf.connect(lg).connect(f.frequency); lf.start(); this.src.push(lf);
    for (const s of m.chord) for (const dt of [-4, 4]) { const o = c.createOscillator(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.value = m.root * Math.pow(2, s / 12); o.detune.value = dt; a.gain.value = .035; o.connect(a).connect(f); o.start(); this.src.push(o); }
    if (m.noise) { const n = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(); n.buffer = this.nb!; n.loop = true; b.type = 'lowpass'; b.frequency.value = m.noise.f; a.gain.value = m.noise.k; n.connect(b).connect(a).connect(g); n.start(); this.src.push(n); if (m.noise.lfo) { const l = c.createOscillator(), h = c.createGain(); l.frequency.value = m.noise.lfo; h.gain.value = m.noise.k * .7; l.connect(h).connect(a.gain); l.start(); this.src.push(l); } }
    clearInterval(this.timer); if (m.bells) this.timer = window.setInterval(() => { if (this.on && !document.hidden && Math.random() < m.bells!) this.note(m.root * 4 * Math.pow(2, m.chord[Math.floor(Math.random() * m.chord.length)] / 12), 2.6, .05); }, 2200);
  }
  note(f: number, len = .4, k = .12, type: OscillatorType = 'sine', at = 0) { if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g); g.connect(this.out); g.connect(this.rev); o.start(t); o.stop(t + len + .05); }
  /** A few notes together: how the stone engineer speaks. */
  chord(ns: number[], len = .7) { ns.forEach((n, i) => { this.note(220 * Math.pow(2, n / 12), len, .09, 'triangle', i * .05); this.note(110 * Math.pow(2, n / 12), len, .05, 'sine', i * .05); }); }
  tick() { this.note(740, .09, .05, 'triangle'); }
  open() { this.note(392, .3, .07); this.note(587, .45, .07, 'sine', .07); }
  step(hard = 1) { if (!this.ctx || !this.on) return; const c = this.ctx, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; n.buffer = this.nb!; b.type = 'bandpass'; b.frequency.value = 170 + hard * 260 + Math.random() * 90; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09); n.connect(b).connect(g).connect(this.out); n.start(t, Math.random() * 2, .1); }
  whoosh() { if (!this.ctx || !this.on) return; const c = this.ctx, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; n.buffer = this.nb!; n.loop = true; b.type = 'bandpass'; b.Q.value = 1.4; b.frequency.setValueAtTime(120, t); b.frequency.exponentialRampToValueAtTime(2400, t + 1.5); b.frequency.exponentialRampToValueAtTime(160, t + 3.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.4, t + 1.2); g.gain.linearRampToValueAtTime(0, t + 3.3); n.connect(b).connect(g).connect(this.out); n.start(); n.stop(t + 3.4); }
}
