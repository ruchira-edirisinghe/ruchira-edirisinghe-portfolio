import * as T from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, SMAAEffect, HueSaturationEffect, BrightnessContrastEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { World, type Item } from './world';
import { Actor } from './actors';
import { Tunnel } from './portal';
import { Sound } from './audio';
import { dispose, model, setAniso, setProgress, settled } from './assets';
import { ticks } from './fx';
import { clamp, lerp } from './kit';
import { WORLDS, type WorldDef } from '../worlds';
import type { UI } from '../ui';

const TIERS = { low: { dpr: .8, shadow: 1024, ao: false, mirror: 0, smaa: false }, medium: { dpr: 1, shadow: 1024, ao: false, mirror: .35, smaa: true }, high: { dpr: 1.35, shadow: 2048, ao: true, mirror: .5, smaa: true } };
export type Tier = keyof typeof TIERS;
const turn = (a: number, b: number, k: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

/** Runs the world: rendering, the visitor, the camera, things to do and travel. */
export class Game {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(58, 1, .08, 1600); comp!: EffectComposer; ao?: any; bloom!: BloomEffect; hue!: HueSaturationEffect; vig!: VignetteEffect; tunnel = new Tunnel(); sound = new Sound();
  tier: Tier; q; mode: 'gate' | 'play' | 'talk' | 'travel' | 'shot' = 'gate'; w!: World; ui!: UI; focus: Item | null = null; keys = new Set<string>(); stick = { x: 0, y: 0 }; reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  player = { pos: new T.Vector3(), vy: 0, air: false, yaw: 0, actor: null as Actor | null, step: 0, speed: 0 }; view = { yaw: 0, pitch: .14, dist: 4.8, pos: new T.Vector3(), look: new T.Vector3(), snap: true }; found = new Set<string>(); auto = true; scale = 1; ft: number[] = []; last = 0; clock = 0; shotT = 0; shotI = 0; shotDur = 9; onShotEnd?: () => void; goal: { i: Item } | null = null; frames = 0;

  constructor(public canvas: HTMLCanvasElement, tier?: Tier) {
    const r = (this.r = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false, depth: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping; r.info.autoReset = false; setAniso(Math.min(8, r.capabilities.getMaxAnisotropy()));
    const phone = matchMedia('(pointer: coarse)').matches; this.tier = tier ?? (phone ? 'low' : 'high'); this.auto = !tier; this.q = TIERS[this.tier];
    try { for (const k of JSON.parse(localStorage.getItem('re-found') ?? '[]')) this.found.add(k); } catch { /* private window */ }
    this.post(); this.input(); addEventListener('resize', () => this.size());
  }
  def(id: string): WorldDef { return WORLDS.find((w) => w.id === id)!; }
  post() {
    this.comp?.dispose(); const c = (this.comp = new EffectComposer(this.r, { frameBufferType: T.HalfFloatType, multisampling: 0 }));
    c.addPass(new RenderPass(this.scene, this.cam));
    if (this.q.ao) { const a = (this.ao = new N8AOPostPass(this.scene, this.cam, 100, 100) as any); Object.assign(a.configuration, { aoRadius: 1.6, distanceFalloff: .7, intensity: 2.6, halfRes: true, gammaCorrection: false, depthAwareUpsampling: true }); a.setQualityMode('Medium'); c.addPass(a); }
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: .92, luminanceSmoothing: .25, intensity: .85, radius: .72, levels: 7 } as any); this.hue = new HueSaturationEffect({ saturation: .08 }); this.vig = new VignetteEffect({ darkness: .5, offset: .28 });
    const e = [this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), this.hue, new BrightnessContrastEffect({ contrast: .06 }), this.vig] as any[]; c.addPass(new EffectPass(this.cam, ...e)); if (this.q.smaa) c.addPass(new EffectPass(this.cam, new SMAAEffect())); this.size();
  }
  setTier(t: Tier | 'auto') { this.auto = t === 'auto'; const n = t === 'auto' ? this.tier : t; this.scale = 1; if (n !== this.tier) { this.tier = n; this.q = TIERS[n]; this.post(); if (this.w) this.look(); } this.size(); }
  size() { const w = innerWidth, h = innerHeight; this.cam.aspect = w / h; this.cam.fov = (this.w?.cam.fov ?? 58) * (w < h ? 1.18 : 1); this.cam.updateProjectionMatrix(); this.r.setPixelRatio(Math.min(devicePixelRatio, this.q.dpr) * this.scale); this.r.setSize(w, h, false); this.comp.setSize(w, h, false); }
  look() { const w = this.w; this.bloom.intensity = .85 * w.bloom; this.hue.saturation = .08 + w.sat; this.scene.background = w.bg ?? null; this.scene.backgroundIntensity = 1; this.scene.environment = w.envTex ?? null; this.scene.environmentIntensity = w.env; this.scene.fog = w.fog ?? null; this.r.toneMappingExposure = w.exposure; if (w.mirror) w.mirror.on.value = this.q.mirror ? 1 : 0; this.cam.far = w.far; this.size(); }

  /** Builds a world and swaps it in. Everything is compiled before it is shown. */
  async open(id: string, from?: string, at?: string) {
    const mod = await this.def(id).load(), w = new World(this, id); setProgress((f) => this.ui?.progress(f * .8));
    if (!this.player.actor) { const a = (this.player.actor = new Actor({ model: 'suit', at: [0, 0], h: 1.8, look: false, still: true })); await a.load(); }
    await mod.default(w, this); await settled(); await w.done(); this.ui?.progress(.86);
    const old = this.w; if (old) { this.scene.remove(old.root); old.mirror?.dispose(); dispose(old.root); old.sky?.dispose(); old.envTex?.dispose(); ticks.clear(); }
    this.w = w; this.scene.add(w.root, this.player.actor.root); this.look(); this.sound.play(w.mood);
    const s = (at && w.arrivals[at]) || (from && w.arrivals[from]) || w.spawn; this.stand(s.x, s.z, s.yaw); this.focus = null; this.goal = null;
    // Compile for the buffer the scene is really drawn into: shaders differ from
    // the ones that would draw straight to the screen.
    this.r.setRenderTarget(this.comp.inputBuffer); try { const wait = this.r.compileAsync(this.scene, this.cam); this.r.setRenderTarget(null); await wait; } catch { this.r.setRenderTarget(null); }
    this.ui?.progress(.95); this.warm(); this.ui?.enter(w); this.frames = 0;
  }
  /** Draws once in every direction so nothing is uploaded mid-walk. */
  warm() { const o: T.Object3D[] = []; this.scene.traverse((x) => { if (x.frustumCulled) { x.frustumCulled = false; o.push(x); } }); this.camera(1); this.draw(0); o.forEach((x) => (x.frustumCulled = true)); }
  stand(x: number, z: number, yaw: number) { const p = this.player; p.pos.set(x, this.w.ground(x, z), z); p.yaw = yaw; p.vy = 0; this.view.yaw = yaw; this.view.pitch = this.w.cam.pitch; this.view.dist = this.w.cam.dist; this.view.snap = true; }

  async travel(id: string, at?: string) {
    if (this.mode === 'travel') return; const from = this.w.id; if (id === from) { if (at) this.goto(at); return; }
    this.mode = 'travel'; this.ui.closeAll(); this.ui.travelling(this.def(id)); this.sound.whoosh(); this.tunnel.u.c.value.set(this.def(id).tint); this.tunnel.u.d.value.set(this.def(from).tint).multiplyScalar(.35); this.tunnel.u.w.value = 0;
    if (this.reduce) this.tunnel.k = 1; else await this.tween(.7, (k) => { this.tunnel.k = k * k; }); this.tunnel.k = 1; const t0 = performance.now();
    await this.open(id, from, at); const rest = 1500 - (performance.now() - t0); if (rest > 0 && !this.reduce) await new Promise((f) => setTimeout(f, rest));
    if (!this.reduce) await this.tween(.45, (k) => { this.tunnel.u.w.value = k; }); this.mode = 'play'; this.ui.arrived(this.def(id)); await this.tween(this.reduce ? .01 : .7, (k) => { this.tunnel.k = 1 - k; }); this.tunnel.k = 0; this.found.add('world-' + id); this.save();
  }
  tween(s: number, fn: (k: number) => void) { return new Promise<void>((f) => { const t0 = performance.now(), go = () => { const k = clamp((performance.now() - t0) / 1000 / s); fn(k); k < 1 ? requestAnimationFrame(go) : f(); }; go(); }); }
  goto(id: string) { const i = this.w.items.find((x) => x.id === id), a = this.w.arrivals[id]; if (a) return this.stand(a.x, a.z, a.yaw); if (!i) return; let best = 0, bd = 1e9; for (let k = 0; k < 16; k++) { const y = k / 16 * Math.PI * 2, p = new T.Vector3(i.at.x + Math.sin(y) * 2.2, 0, i.at.z + Math.cos(y) * 2.2), q = p.clone(); q.y = this.w.ground(p.x, p.z); this.w.collide(q); const d = Math.hypot(q.x - p.x, q.z - p.z) + Math.hypot(p.x - this.w.spawn.x, p.z - this.w.spawn.z) * .002; if (d < bd) { bd = d; best = y; } } this.stand(i.at.x + Math.sin(best) * 2.2, i.at.z + Math.cos(best) * 2.2, best + Math.PI); }
  save() { try { localStorage.setItem('re-found', JSON.stringify([...this.found])); } catch { /* private window */ } this.ui.count(); }

  input() {
    const k = this.keys, c = this.canvas;
    addEventListener('keydown', (e) => { if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return; if (this.mode === 'talk' || this.mode === 'shot') { if (this.ui.key(e)) e.preventDefault(); return; } if (this.mode !== 'play') return; if (this.ui.blocking()) { this.ui.key(e); return; } if ((e.target as HTMLElement)?.closest?.('button,a') && ['Enter', 'Space'].includes(e.code)) return; k.add(e.code); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) this.use(); if (e.code === 'KeyM' && !e.repeat) this.ui.map(); });
    addEventListener('keyup', (e) => k.delete(e.code)); addEventListener('blur', () => k.clear());
    let id = -1, x = 0, y = 0, mv = 0;
    c.addEventListener('pointerdown', (e) => { if (id >= 0) return; id = e.pointerId; x = e.clientX; y = e.clientY; mv = 0; c.setPointerCapture(id); });
    c.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const dx = e.clientX - x, dy = e.clientY - y; x = e.clientX; y = e.clientY; mv += Math.abs(dx) + Math.abs(dy); if (this.mode !== 'play') return; const s = e.pointerType === 'touch' ? .0062 : .0042; this.view.yaw -= dx * s; this.view.pitch = clamp(this.view.pitch + dy * s, -.55, 1.1); });
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; if (mv < 8 && this.mode === 'play' && !this.ui.blocking()) this.tap(e.clientX, e.clientY); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => { id = -1; });
    c.addEventListener('wheel', (e) => { if (this.mode !== 'play') return; e.preventDefault(); this.view.dist = clamp(this.view.dist * (1 + Math.sign(e.deltaY) * .09), 1.8, 9); }, { passive: false });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { k.clear(); this.sound.ctx?.suspend(); } else { this.last = 0; if (this.sound.on) this.sound.ctx?.resume(); } });
  }
  /** Tapping something in view walks over and uses it. */
  tap(x: number, y: number) { let b: Item | null = null, bd = 70; const v = new T.Vector3(); for (const i of this.w.items) { if (i.hidden) continue; v.copy(i.at); v.y += (i.top ?? 1.6) * .6; if (v.distanceTo(this.player.pos) > 26) continue; v.project(this.cam); if (v.z > 1) continue; const d = Math.hypot((v.x * .5 + .5) * innerWidth - x, (.5 - v.y * .5) * innerHeight - y); if (d < bd) { bd = d; b = i; } } if (b) { if (b === this.focus) this.use(); else this.goal = { i: b }; } }
  use() { const f = this.focus; if (!f || this.mode !== 'play') return; if (!this.found.has(this.w.id + '/' + f.id)) { this.found.add(this.w.id + '/' + f.id); this.save(); } this.sound.open(); this.keys.clear(); this.goal = null; f.run(); }

  /** One step of the visitor. */
  move(dt: number) {
    const p = this.player, k = this.keys, w = this.w, a = p.actor!; let ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x, iy = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
    let l = Math.hypot(ix, iy), run = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > .85; if (this.mode !== 'play') l = 0; let dir = this.view.yaw + Math.atan2(-ix, iy);
    if (l > .1) this.goal = null; else if (this.goal && this.mode === 'play') { const g = this.goal.i, dx = g.at.x - p.pos.x, dz = g.at.z - p.pos.z, d = Math.hypot(dx, dz); if (d < g.r * .8) { this.goal = null; this.focus = g; this.use(); } else { dir = Math.atan2(dx, dz); l = 1; run = d > 7; } }
    const v = l > .1 ? Math.min(l, 1) * (run ? 7.2 : 3.6) : 0; p.speed = lerp(p.speed, v, clamp(dt * 10));
    if (l > .1) p.yaw = turn(p.yaw, dir, clamp(dt * 11)); if (p.speed > .05) { const n = Math.max(1, Math.ceil(p.speed * dt / .2)); for (let i = 0; i < n; i++) { p.pos.x += Math.sin(p.yaw) * p.speed * dt / n; p.pos.z += Math.cos(p.yaw) * p.speed * dt / n; w.collide(p.pos); } }
    const gy = w.ground(p.pos.x, p.pos.z); if (k.has('Space') && !p.air && this.mode === 'play') { p.vy = 5 * (w.gravity < .5 ? 1.15 : 1); p.air = true; } if (p.air) { p.vy -= 14 * w.gravity * dt; p.pos.y += p.vy * dt; if (p.pos.y <= gy) { p.pos.y = gy; p.air = false; p.vy = 0; this.sound.step(w.hard); } } else if (p.pos.y > gy + .6) { p.air = true; p.vy = 0; } else p.pos.y = lerp(p.pos.y, gy, clamp(dt * 14));
    a.play(p.speed > 4.6 ? 'Run' : p.speed > .3 ? 'Walk' : 'Idle', .18); const act = a.acts[a.cur]; if (act) act.timeScale = a.cur === 'Walk' ? clamp(p.speed / 2.6, .6, 1.6) : a.cur === 'Run' ? p.speed / 6.4 : 1; a.mixer!.update(dt * (p.air ? .35 : 1)); a.root.position.copy(p.pos); a.root.rotation.y = p.yaw;
    p.step += p.speed * dt; if (p.step > (p.speed > 4.6 ? 1.7 : .95) && !p.air) { p.step = 0; this.sound.step(w.hard); }
  }
  camera(dt: number) {
    const w = this.w, v = this.view;
    if (this.mode === 'shot' || this.mode === 'gate') { const s = w.shots[this.shotI % w.shots.length]; if (s) { this.shotT += dt; const u = this.mode === 'gate' ? .5 - .5 * Math.cos(this.shotT * .12) : clamp(this.shotT / this.shotDur), e = u * u * (3 - 2 * u); v.pos.set(lerp(s.from[0], s.to[0], e), lerp(s.from[1], s.to[1], e), lerp(s.from[2], s.to[2], e)); const L = s.look2 ?? s.look; v.look.set(lerp(s.look[0], L[0], e), lerp(s.look[1], L[1], e), lerp(s.look[2], L[2], e)); this.cam.position.copy(v.pos); this.cam.lookAt(v.look); if (this.mode === 'shot' && u >= 1) { const f = this.onShotEnd; this.onShotEnd = undefined; f?.(); } return; } }
    const p = this.player.pos, h = w.cam.h, cp = Math.cos(v.pitch), t = new T.Vector3(p.x, p.y + h, p.z), d = new T.Vector3(-Math.sin(v.yaw) * cp, Math.sin(v.pitch), -Math.cos(v.yaw) * cp), q = new T.Vector3(); let L = v.dist;
    if (this.mode === 'talk' && this.talkTo) { const a = this.talkTo, mid = a.clone().lerp(p, .5); t.set(mid.x, mid.y + 1.35, mid.z); L = 3.1; const side = Math.atan2(a.x - p.x, a.z - p.z) + .95; v.yaw = turn(v.yaw, side, clamp(dt * 3)); v.pitch = lerp(v.pitch, .1, clamp(dt * 3)); d.set(-Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)); }
    for (let s = .5; s <= L; s += .22) { q.copy(t).addScaledVector(d, s); if (w.blocked(q) || q.y < w.ground(q.x, q.z) + .12) { L = Math.max(.7, s - .3); break; } } const b = q.copy(t).addScaledVector(d, L), k2 = b.clone(); w.bound(k2); if (Math.hypot(k2.x - b.x, k2.z - b.z) > 1.6) b.set(lerp(b.x, k2.x, .8), b.y, lerp(b.z, k2.z, .8));
    const f = v.snap ? 1 : 1 - Math.exp(-dt * 11); v.pos.lerp(b, f); v.look.lerp(t, v.snap ? 1 : 1 - Math.exp(-dt * 16)); v.snap = false; this.cam.position.copy(v.pos); this.cam.lookAt(v.look);
  }
  talkTo: T.Vector3 | null = null;
  nearest() { let b: Item | null = null, bs = 1e9; const p = this.player; for (const i of this.w.items) { if (i.hidden) continue; const dx = i.at.x - p.pos.x, dz = i.at.z - p.pos.z, d = Math.hypot(dx, dz); if (d > i.r || Math.abs(i.at.y - p.pos.y) > 3.5) continue; let a = Math.abs(((Math.atan2(dx, dz) - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d < .8) a = 0; if (a > 1.9) continue; const s = d + a * .8; if (s < bs) { bs = s; b = i; } } this.focus = b; }

  draw(dt: number) { const r = this.r; r.info.reset(); const sm = r.shadowMap; sm.autoUpdate = true; if (this.q.mirror && this.w.mirror && this.w.mirror.render(r, this.scene, this.cam, this.q.mirror)) sm.autoUpdate = false; this.comp.render(dt); this.tunnel.render(r, dt); }
  loop = (now: number) => {
    requestAnimationFrame(this.loop); if (document.hidden || this.paused) return; const raw = this.last ? (now - this.last) / 1000 : .016; this.last = now; const dt = Math.min(raw, .05); this.clock += dt; ticks.forEach((t) => (t.value = this.clock));
    if (!this.w) return; if (this.mode !== 'travel') { if (this.mode === 'play' || this.mode === 'talk') this.move(dt); else if (this.player.actor) { this.player.actor.mixer?.update(dt); this.player.actor.root.position.copy(this.player.pos); this.player.actor.root.rotation.y = this.player.yaw; }
      for (const a of this.w.actors) a.update(dt, this.clock, this.mode === 'gate' ? FAR : this.player.pos); for (const f of this.w.tick) f(dt, this.clock); if (this.mode === 'play') this.nearest(); this.camera(dt); const s = this.w.sun; if (s) { const c = this.mode === 'play' || this.mode === 'talk' ? this.player.pos : this.view.look; s.target.position.set(Math.round(c.x), Math.round(c.y), Math.round(c.z)); s.position.copy(s.target.position).addScaledVector(s.userData.dir, 70); } this.ui.frame(); this.draw(dt); this.adapt(raw); } else this.tunnel.render(this.r, dt);
  };
  paused = false;
  /** Keeps the frame rate up by lowering resolution first, then the tier. */
  adapt(dt: number) { if (!this.auto || ++this.frames < 50) return; this.ft.push(dt); if (this.ft.length < 45) return; const m = this.ft.sort((a, b) => a - b)[22]; this.ft = []; if (m > 1 / 42) { if (this.scale > .72) { this.scale -= .12; this.size(); } else if (this.tier !== 'low') { this.tier = this.tier === 'high' ? 'medium' : 'low'; this.q = TIERS[this.tier]; this.scale = 1; this.post(); this.look(); } } else if (m < 1 / 57 && this.scale < 1) { this.scale = Math.min(1, this.scale + .06); this.size(); } }
}
const FAR = new T.Vector3(1e4, 0, 1e4);
export { model };
