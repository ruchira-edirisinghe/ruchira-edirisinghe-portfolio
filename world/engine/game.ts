import * as T from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, SMAAEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Volume, MotionBlur, Grade, Rush } from './post';
import { FINE, lighten } from './materials';
import { foggy, haze } from './haze';
import { LITE, simplify, tint } from './lite';
import { FAST, power, STRONG } from '../../lib/lite';
import { liteMotion, warp } from '../../lib/cosmic/lite-sky';
import { grouped, nearFirst, note } from './thrift';
import { early } from './early';
import { Scope, type Night } from './scope';
import { RUN, type Touch } from '../touch';
import { HEAD, OUT, SUIT, World, warmLight, type Item } from './world';
import { Actor } from './actors';
import { Glass } from './glass';
import { Occlude } from './occlude';
import { Sound, type Step } from './audio';
import { dispose, model, own, setAniso, setProgress, settled } from './assets';
import { Puffs, ticks } from './fx';
import type { Lamp } from './lamps';
import { MIRROR } from './sift';
import { Meal } from './meal';
import { Idles } from './idles';
import type { Dish } from './food';
import { Board } from './ride';
import { Boost } from './boost';
import { Face } from './face';
import { Tricks } from './tricks';
import { Bodies } from './bodies';
import { prime } from './ready';
import { can } from './press';
import { Route, Trail, length } from './route';
import type { Toy } from './physics';
import { clamp, smooth, lerp, paintNoise } from './kit';
import { WORLDS, type WorldDef } from '../worlds';
import type { UI } from '../ui';

const TIERS = {
  lite: { most: 4e6, shadow: 512, shadowAll: 1024, baked: 2048, ao: '', mirror: 0, smaa: false, air: 0, blur: 0, fine: 0 },
  low: { most: 4e6, shadow: 512, shadowAll: 1024, baked: 2048, ao: '', mirror: 0, smaa: false, air: 0, blur: 0, fine: 0 },
  medium: { most: 6e6, shadow: 1024, shadowAll: 1536, baked: 3072, ao: 'Performance', mirror: .3, smaa: true, air: 10, blur: 7, fine: 1 },
  high: { most: 9e6, shadow: 1536, shadowAll: 2048, baked: 4096, ao: 'Low', mirror: .4, smaa: true, air: 20, blur: 11, fine: 1 },
};
export type Tier = keyof typeof TIERS;
/** A first guess from the graphics card's name; the frame rate has the last word. */
function guess(r: T.WebGLRenderer): Tier { const g = r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); if (/swiftshader|llvmpipe|basic render|software/i.test(n)) return 'low'; return /RTX|GTX 1[06]|Radeon (RX|Pro)|Apple M\d+ (Pro|Max|Ultra)|Arc/i.test(n) || power().ms < STRONG ? 'high' : 'medium'; }
/** A card with its own memory and cooling. Everything else shares both with the rest of the computer, so it is left room to breathe. Some browsers hide its name; then it shows in how fast it draws. */
function roomy(r: T.WebGLRenderer) { const g = r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /RTX|GTX 1[06]|Radeon (RX|Pro)|Arc.*[AB]\d{3}\b/i.test(String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))) || power().ms < STRONG; }
/** Chips made for small screens and thin laptops: they get the same picture with fewer looks at each shadow. */
function modest(r: T.WebGLRenderer) { const g = r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return /Mali-(T|4|G31|G5[127]|G7[126])|Adreno[^\d]*([2-5]\d\d|6[01]\d)\b|PowerVR|Intel.*\bU?HD\b|swiftshader|llvmpipe|basic render/i.test(String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))); }
/** How far to go in one frame to arrive the same way at any frame rate. */
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);
const C0 = new T.Vector3(), C1 = new T.Vector3(), C2 = new T.Vector3(), C3 = new T.Vector3();
const turn = (a: number, b: number, k: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private window */ } return null; };
export type Hover = { kind: 'item'; i: Item } | { kind: 'toy'; t: Toy } | { kind: 'me' } | { kind: 'ground'; p: T.Vector3 } | null;
/** The dust each kind of ground gives off. */
const DUST: Record<string, string> = { sand: '#c9a578', snow: '#eef4ff', wet: '#a8c4d0', stone: '#8d8578', wood: '#8a7763', metal: '#7d8694' };

/** Runs the world: rendering, the visitor, the camera, things to do and travel. */
export class Game {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(58, 1, .08, 1600); comp!: EffectComposer; bloom!: BloomEffect; vig!: VignetteEffect; air?: Volume; blur?: MotionBlur; grade!: Grade;  boost = new Boost(this); tricks = new Tricks(this); face = new Face(this); bodies = new Bodies(this); glass!: Glass; private pane?: EffectPass; private haste = new Rush(); private hasty?: EffectPass; behind!: Occlude; sound = new Sound(); puffs = new Puffs(); ring: T.Mesh; lamps: Lamp[] = [];
  tier: Tier; q; mode: 'gate' | 'play' | 'talk' | 'dive' | 'travel' | 'arrive' | 'shot' | 'drink' | 'scope' = 'gate'; w!: World; ui!: UI; focus: Item | null = null; keys = new Set<string>(); stick = { x: 0, y: 0 }; reduce = keep('re-calm') ? keep('re-calm') === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches; opt = { bake: keep('re-bake') !== '0', cull: keep('re-cull') !== '0', detail: keep('re-detail') !== '0', cards: keep('re-cards') !== '0', shadow: keep('re-shadow') !== '0', mirror: keep('re-mirror') !== '0', look: +(keep('re-look') ?? 1), flip: keep('re-flip') === '1' }; motion = keep('re-blur') === '1' && !this.reduce;
  player = { pos: new T.Vector3(), vel: new T.Vector3(), air: false, coyote: 0, wish: 0, held: false, yaw: 0, actor: null as Actor | null, step: 0, speed: 0, pace: 0, top: 5.8, sq: 0, sv: 0, lean: 0, tilt: 0, spin: 0, still: 0, hx: 0, hy: 0 }; view = { yaw: 0, pitch: .14, dist: 4.8, len: 4.8, pos: new T.Vector3(), look: new T.Vector3(), snap: true, kick: 0, settle: 0 }; found = new Set<string>(); auto = true; /** How much has been left out to keep up: see `adapt`. */ spare = 0; ft: number[] = []; last = 0; clock = 0; shotT = 0; shotI = 0; shotDur = 9; onShotEnd?: () => void; goal: { i?: Item; p?: T.Vector3; path?: T.Vector3[] } | null = null; route!: Route; trail = new Trail(); guide: Item | null = null; frames = 0; mouse = { x: 0, y: 0, on: false, down: false }; hover: Hover = null;

  constructor(public canvas: HTMLCanvasElement, tier?: Tier) {
    const r = (this.r = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', antialias: false, stencil: false, depth: LITE.on }));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = LITE.on ? T.ACESFilmicToneMapping : T.NoToneMapping; if (LITE.on) simplify(); r.info.autoReset = false; setAniso(Math.min(8, r.capabilities.getMaxAnisotropy()));
    const phone = matchMedia('(pointer: coarse)').matches; const kept = keep('re-tier') as Tier | null; tier ??= kept && kept in TIERS ? kept : undefined; this.tier = LITE.on ? 'lite' : tier === 'lite' ? 'low' : tier ?? (phone ? 'low' : guess(r)); this.lampN = phone || LITE.on ? 4 : 8; this.strong = !phone && roomy(r); this.room = this.strong ? 4 : phone || !can(r) ? LITE.on ? 1 : 2 : LITE.on ? 2 : 3; this.cap = this.strong ? 0 : 60; r.debug.checkShaderErrors = import.meta.env.DEV; this.auto = !tier; this.q = TIERS[this.tier];
    for (const k of JSON.parse(keep('re-found') ?? '[]')) this.found.add(k);
    this.ring = new T.Mesh(new T.RingGeometry(.82, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false, toneMapped: false })); this.ring.visible = false; this.ring.renderOrder = 4; this.scene.add(this.puffs.o, this.ring, this.trail.o);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.paused = true; this.onLost?.(); });
    this.weak = LITE.on || (phone && keep('re-weak') === '1') || modest(r); if (this.weak && !LITE.on) lighten(); if (LITE.on) nearFirst(r); else grouped(r); warmLight(r); paintNoise(r); this.post(); this.input(); addEventListener('resize', () => (this.resized = true));
  }
  /** The graphics card has given up on the page. */ onLost?: () => void;
  def(id: string): WorldDef { return WORLDS.find((w) => w.id === id)!; }
  /** The picture's finishing steps: contact shade, light in the air, motion blur, bloom, film response and colour. */
  post() {
    if (LITE.on) { const none = { dispose() {}, setSize() {}, render() {}, passes: [] as never[] }; this.comp = none as unknown as EffectComposer; this.behind ??= new Occlude(this.r, this.cam); this.glass ??= new Glass(); this.bloom = {} as BloomEffect; this.grade ??= new Grade(); this.resized = true; FINE.value = 0; return; }
    this.comp?.dispose(); const c = (this.comp = new EffectComposer(this.r, { frameBufferType: T.HalfFloatType, multisampling: 0 })), q = this.q; FINE.value = q.fine;
    c.addPass(new RenderPass(this.scene, this.cam));
    this.behind = new Occlude(this.r, this.cam); c.addPass(this.behind);
    if (q.ao) { const a = new N8AOPostPass(this.scene, this.cam, 100, 100) as any; Object.assign(a.configuration, { transparencyAware: false, aoRadius: 1.4, distanceFalloff: .8, intensity: 3.1, halfRes: true, gammaCorrection: false, depthAwareUpsampling: true }); a.setQualityMode(q.ao); c.addPass(a); this.shade = a; a.enabled = this.spare < 2; } else this.shade = undefined;
    this.air = undefined; if (q.air) { this.air = new Volume(this.cam, q.air); c.addPass(new EffectPass(this.cam, this.air)); }
    this.blur = undefined; if (q.blur && this.motion) { this.blur = new MotionBlur(this.cam, q.blur); c.addPass(new EffectPass(this.cam, this.blur)); }
    this.haste = new Rush(); this.hasty = new EffectPass(this.cam, this.haste); this.hasty.enabled = false; c.addPass(this.hasty); const was = this.glass?.at; this.glass = new Glass(); if (was) Object.assign(this.glass.at, was, { mix: 1 }); this.pane = new EffectPass(this.cam, this.glass); this.pane.enabled = false; c.addPass(this.pane);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: .95, luminanceSmoothing: .3, intensity: .8, radius: .74, levels: 7 } as any); this.grade = new Grade(); this.vig = new VignetteEffect({ darkness: .46, offset: .3 });
    c.addPass(new EffectPass(this.cam, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), this.grade, this.vig)); if (q.smaa) c.addPass(new EffectPass(this.cam, new SMAAEffect())); this.resized = true;
  }
  /** Has the shaders of the finishing steps built in the background, so the first picture does not wait for them. */
  warm() {
    if (LITE.on) return;
    const r = this.r, was = r.getRenderTarget(), half = this.comp.inputBuffer, one = (s?: T.Object3D, c?: T.Camera, to: T.WebGLRenderTarget | null = half) => { if (s) { r.setRenderTarget(to); r.compile(s, c ?? this.cam); } };
    const on = (screen: T.Mesh | undefined, ...all: (T.Material | undefined)[]) => { if (screen) for (const m of all) if (m) one(new T.Mesh(screen.geometry, m)); };
    for (const p of this.comp.passes as any[]) { if (p.screen) one(new T.Mesh(p.screen.geometry, p.screen.material), p.camera, p.renderToScreen ? null : half); for (const e of p.effects ?? []) { const l = e.luminancePass, m = e.mipmapBlurPass; if (m?.screen) on(m.screen, m.downsamplingMaterial, m.upsamplingMaterial, l?.fullscreenMaterial); for (const q of [e.edgeDetectionPass, e.weightsPass]) on(q?.screen, q?.fullscreenMaterial); } }
    const a = this.shade as any; if (a) { for (const k of ['depthDownsampleQuad', 'effectShaderQuad', 'copyQuad']) on(a[k]?._mesh, a[k]?._mesh.material); on(a.copyQuad?._mesh, a.standardDenoiseMaterial, a.standardCompositerMaterial); on(a.depthMipAtlas?.quad?._mesh, a.depthMipAtlas?.quad?._mesh.material); }
    if (this.air) one(this.air.scene, this.air.c, this.air.rt); this.glass.warm(r); r.setRenderTarget(was);
  }
  setTier(t: Tier | 'auto') { /* the simple picture and the full one share nothing, so going from one to the other starts afresh, in the same place */ if (LITE.on ? t !== 'lite' && t !== 'auto' : t === 'lite') { keep('re-tier', t); if (LITE.on) keep('re-lite', '0'); location.assign(`${location.pathname}?go=1&at=${this.w.id}`); return; } this.auto = t === 'auto'; keep('re-tier', t); const n = t === 'auto' ? this.tier : t; this.relax(0); if (n !== this.tier || this.q !== TIERS[n]) { this.tier = n; this.dropTier = false; this.q = TIERS[n]; this.post(); if (this.w) this.look(); } this.resized = true; }
  setOpt(k: 'bake' | 'cull' | 'detail' | 'cards' | 'shadow' | 'mirror' | 'flip' | 'look', v: number | boolean) { (this.opt as any)[k] = v; keep('re-' + k, String(+v)); if (this.w && (k === 'shadow' || k === 'mirror' || k === 'bake' || k === 'cull')) this.look(); }
  /** Whether what is made should be made smaller. */ get small() { return this.tier === 'low' || this.tier === 'lite'; }
  /** How many points on the screen a metre takes up a metre away. */
  get px() { return this.r.domElement.height / 2 / Math.tan(this.cam.fov * Math.PI / 360); }
  /** Points per pixel of the page: as many as the screen has, in every quality. Only a very large screen gets fewer, and never less than one. */
  private dots(area: number) { return Math.max(1, Math.min(devicePixelRatio, 2, Math.sqrt(this.q.most / area))); }
  setCalm(on: boolean) { this.reduce = on; keep('re-calm', on ? '1' : '0'); }
  setMotion(on: boolean) { this.motion = on; keep('re-blur', on ? '1' : '0'); this.post(); if (this.w) this.look(); }
  size() { const w = innerWidth, h = innerHeight; this.cam.aspect = w / h; this.cam.fov = (this.w?.cam.fov ?? 58) * (w < h ? 1.18 : 1); this.wd = 0; this.cam.updateProjectionMatrix(); this.r.setPixelRatio(this.dots(w * h)); this.r.setSize(w, h, false); if (LITE.on) tint(this.w?.tone, this.r.domElement.width, this.r.domElement.height); this.comp.setSize(w, h, false); }
  look() {
    const w = this.w; this.bloom.intensity = .8 * w.bloom; this.grade.set(w.tone); this.scene.background = w.bg ?? null; this.scene.backgroundIntensity = 1; this.scene.environment = w.envTex ?? null; this.scene.environmentIntensity = w.env; this.scene.fog = this.air && w.air ? null : foggy(w); haze(w); this.r.toneMappingExposure = w.exposure; if (w.mirror) w.mirror.on.value = this.q.mirror && this.opt.mirror && this.spare < 3 ? 1 : 0; if (w.sun) w.sun.castShadow = this.opt.shadow; if (w.baked) { w.baked.light.castShadow = this.opt.shadow; if (this.opt.shadow) w.baked.bake(this); } this.behind.on = this.opt.cull && (this.opt.bake || !this.opt.shadow); this.behind.set(w.sift?.all ?? []); this.cam.far = w.far;
    this.lamps = w.lamps?.all ?? []; this.air?.set(w.air, w.sun, this.lamps as any, this.opt.bake && this.opt.shadow ? w.baked?.light : undefined); this.resized = true;
  }

  /** Worlds that exist: the one being walked in, and others made ready behind the scenes. */
  private made = new Map<string, { w: World; p: Promise<World>; done: boolean; used: number }>(); urgent = ''; /** Nobody sees the picture yet: the intro is still over it. */ veiled = false; lampN = 8; /** How many worlds are kept at once. Each holds several hundred megabytes of pictures. */ private room = 2; private strong = false; private quiet = 0; resized = false;
  private make(id: string, hurry: boolean) {
    const have = this.made.get(id); if (have) { have.w.hurry ||= hurry; return have; }
    const w = new World(this, id); w.hurry = hurry; w.late = !this.w; const e = { w, done: false, used: performance.now(), p: null as unknown as Promise<World> };
    e.p = (async () => {
      const mod = await this.def(id).load(); own(id); if (!this.player.actor) await this.dress();
      await mod.default(w, this); own(id); await settled(); await w.done(); w.root.traverse((o: any) => { for (const m of [o.material].flat()) if (m) m.name = ''; }); // a name would give each its own copy of the same shader
      await prime(w, this); e.done = true; return w;
    })(); this.made.set(id, e); e.p.catch(() => this.made.delete(id)); return e;
  }
  private async dress() { const a = (this.player.actor = new Actor({ model: 'spaceman', at: [0, 0], h: 1.82, look: false, still: true })); await a.load(); a.root.traverse((o) => o.layers.enable(MIRROR)); this.scene.add(a.root); }
  /** The worlds are made ready one at a time, those behind the nearest gates first, whenever nobody is walking. */
  private ahead(dt: number) {
    if ((this.quiet += dt) < (this.mode === 'gate' || this.focus?.portal ? .1 : 1.2) || this.urgent) return; this.quiet = 0; const to = this.w.items.filter((i) => i.portal && !this.made.has(i.portal)).map((i) => ({ id: i.portal!, d: i.at.distanceTo(this.player.pos) })).sort((a, b) => a.d - b.d)[0]; if (to && to.d < 15 && !(navigator as any).connection?.saveData) { early(to.id); void this.def(to.id).load(); }
    if (!this.free || [...this.made.values()].some((e) => !e.done)) return; const P = this.player.pos, near = this.w.items.filter((i) => i.portal).sort((a, b) => a.at.distanceToSquared(P) - b.at.distanceToSquared(P)).map((i) => i.portal!), next = [...near, ...WORLDS.map((d) => d.id).filter((id) => !near.includes(id) && id !== this.w.id)].slice(0, this.room - 1).find((id) => !this.made.has(id)); if (!next) return;
    if (this.made.size >= this.room) { const out = [...this.made].filter(([id]) => id !== this.w.id && !near.slice(0, this.room - 1).includes(id)).sort((a, b) => a[1].used - b[1].used)[0]; if (!out) return; this.drop(out[0]); } this.make(next, false);
  }
  /** Lets go of the worlds left longest ago until `n` are kept. */
  private trim(n: number, ...stay: string[]) { while (this.made.size > n) { const out = [...this.made].filter(([id, e]) => e.done && id !== this.w?.id && !stay.includes(id)).sort((a, b) => a[1].used - b[1].used)[0]; if (!out) return; this.drop(out[0]); } }
  private drop(id: string) { const e = this.made.get(id); if (!e?.done) return; const w = e.w; this.made.delete(id); if (w.sift) w.sift.over = true; w.mirror?.dispose(); w.grove.dispose(); w.phys.dispose(); dispose(w.root, id, [this.scene, ...[...this.made.values()].map((o) => o.w.root)]); w.sky?.dispose(); w.envRT?.dispose(); }

  /** Puts the visitor in a world, making it first if it is not ready yet. */
  async open(id: string, from?: string, at?: string) {
    setProgress((f) => { this.ui?.progress(f * .8); }); this.urgent = id; this.trim(this.made.has(id) ? this.room : this.room - 1, id); const e = this.make(id, true); let w: World; try { w = await e.p; } finally { this.urgent = ''; setProgress(() => {}); } this.ui?.progress(.95); e.used = performance.now();
    if (this.glass.on) this.glass.keep(); const old = this.w; if (old && old !== w) { this.scene.remove(old.root); old.baked?.leave(); this.made.get(old.id)!.used = performance.now(); }
    if (this.dropTier) this.lower(); else this.relax(Math.max(0, this.spare - 1));
    if (w.late) { w.late = false; void w.phys.start(); }
    this.w = w; this.scene.add(w.root); this.look(); this.sound.play(w.mood);
    const s = (at && w.arrivals[at]) || (from && w.arrivals[from]) || w.spawn; this.stand(s.x, s.z, s.yaw); this.focus = null; this.goal = null; this.route ??= new Route(w); if (this.route.w !== w) this.route = new Route(w); this.up = .55; this.route.shut = (x, z) => !!this.board?.keep(SPOT.set(x, w.ground(x, z), z), SUIT); this.lead(null); if (this.mode !== 'gate') this.equip(); w.lamps?.update(this.player.pos, 0, true);
    this.camera(1); this.draw(0); this.ui?.enter(w); this.frames = 0; this.ft = []; this.rest = 0; this.quiet = -1.5;
  }
  /** One step down in quality. The caller sees to `look()`. */
  private lower() { this.dropTier = false; if (LITE.on) return; const t = this.q === TIERS.high ? 'medium' : 'low'; if (this.auto) this.tier = t; this.q = TIERS[t]; this.post(); this.relax(0); }
  /**
   * Finds out what this computer can do while the intro still covers the picture: a few
   * frames are drawn and waited for. A name says little (a thin laptop and a workstation
   * share theirs), so quality goes down until a frame leaves the machine time for
   * everything else it is doing.
   */
  async gauge() {
    if (LITE.on || !this.auto || this.strong || matchMedia('(pointer: coarse)').matches) return; const g = this.r.getContext(), px = new Uint8Array(4), one = () => { const t = performance.now(); this.draw(.016); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t; }, rest = () => new Promise((f) => setTimeout(f, 30));
    for (;;) { one(); let best = 1e9; for (let i = 0; i < 4 && best > 11; i++) { await rest(); best = Math.min(best, one()); } if (best <= 11) return; if (this.q === TIERS.low) { this.weak = true; if (best > 30 && keep('re-lite') === null && power().ms >= FAST) { try { sessionStorage.setItem('re-lite', '1'); } catch { return; } location.reload(); await new Promise(() => {}); } return; } this.lower(); this.look(); this.warm(); await rest(); }
  }
  /** Puts the visitor somewhere, standing still. */
  stand(x: number, z: number, yaw: number) { const p = this.player; p.pos.set(x, this.w.ground(x, z), z); if (this.board?.on) p.pos.y = this.board.base(x, z, p.pos.y); p.yaw = yaw; this.halt(); p.air = false; this.view.yaw = yaw; this.view.pitch = this.w.cam.pitch; this.view.dist = this.w.cam.dist; this.view.snap = true; if (this.blur) this.blur.first = true; }

  /** How hard the picture is being pulled into a gate, from 0 to 1. */
  private rush(k: number) { this.haste.k = k; if (this.hasty) this.hasty.enabled = k > .01; }
  /** Forgets every movement, so nobody arrives still running. */
  halt() { const p = this.player, a = p.actor; p.vel.set(0, 0, 0); p.speed = p.pace = p.step = p.sq = p.sv = p.lean = p.tilt = p.spin = p.wish = 0; this.boost.off(); this.tricks.reset(); this.keys.clear(); this.stick.x = this.stick.y = 0; if (a?.mixer) { a.busy = 0; a.mixer.stopAllAction(); a.cur = ''; a.play(this.board?.on ? this.board.stance : 'Idle', 0); a.animate(0); } }
  /** Through a gate: a rush into it while the picture sinks behind liquid glass, the name of the next world on the dark of it, and down from above as it clears on the other side. */
  async travel(id: string, at?: string) {
    if (['dive', 'travel', 'arrive'].includes(this.mode)) return; const from = this.w.id; if (id === from) { if (at) this.goto(at); return; }
    const gate = this.w.items.find((i) => i.portal === id), P = this.glass; early(id, true); void this.def(id).load(); this.ui.closeAll(); this.keys.clear(); this.goal = null; this.ui.travelling();
    const to = this.def(id), soft = (x: number) => 1 - (1 - x) ** 3, name = () => { this.ui.named(to); return new Promise((f) => setTimeout(f, 750)); }; P.tint(to.tint); let read: Promise<unknown>;
    if (!this.reduce && gate) { const far = this.cam.position.distanceTo(gate.at) > 11; this.dv = { t: 0, p: this.cam.position.clone(), l: this.view.look.clone(), c: this.mouth(id), s: this.player.pos.clone(), fov: this.cam.fov, far }; this.mode = 'dive'; this.sound.hit('warp', { k: .6 }); const wait = far ? .45 : .12; setTimeout(() => void this.glass.to({ k: 1, dark: 1 }, (far ? 1.05 : .62) - wait + .12), wait * 1000); setTimeout(() => (read = name()), (far ? .8 : .4) * 1000); await new Promise<void>((f) => (this.dove = f)); this.sound.whoosh(); } else { this.sound.whoosh(); read = name(); await P.to({ k: 1, dark: 1 }, .5); }
    this.mode = 'travel'; this.urgent = id; try { await this.make(id, true).p; await read!; await this.open(id, from, at); } catch (e) { console.warn(e); return this.back(gate); }
    this.rush(0); this.land(); await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))); this.sound.hit('portal', { k: .5, rate: 1.5 }); void this.glass.to({ mix: 1, dark: .72 }, .6).then(() => this.glass.to({ k: 0, dark: 0 }, this.reduce ? .6 : 1.5, soft));
    this.ui.arrived(to, true); this.found.add('world-' + id); this.save();
  }
  /** A world that could not be fetched: the glass clears again, in front of the gate. */
  private back(gate?: Item) { this.urgent = ''; this.rush(0); const a = gate?.portal ? this.w.arrivals[gate.portal] : undefined; if (a) this.stand(a.x, a.z, a.yaw); this.view.snap = this.cut = true; this.mode = 'play'; void this.glass.to({ k: 0, dark: 0 }, .6); this.ui.stayed(); }
  /** The middle of a gate's opening. */
  private mouth(id: string) { const a = this.w.arrivals[id], x = a.x - Math.sin(a.yaw) * OUT, z = a.z - Math.cos(a.yaw) * OUT; this.into.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)); return new T.Vector3(x, this.w.ground(x, z) + 2.15, z).addScaledVector(this.into, -1.95); }
  private tmp = new T.Vector3(); private into = new T.Vector3();
  private dv: { t: number; p: T.Vector3; l: T.Vector3; c: T.Vector3; s: T.Vector3; fov: number; far: boolean } | null = null; private dove?: () => void; private cr = 0; private craneK = 1;
  /** Lets the camera down from high up to its place behind the visitor. */
  land() { this.view.snap = this.cut = true; if (this.reduce) { this.mode = 'play'; return; } this.cr = 0; this.craneK = 1; this.mode = 'arrive'; if (this.blur) this.blur.first = true; }
  /** The camera falls into the gate and the visitor is dragged along, turning over. */
  private dive(dt: number) {
    const d = this.dv!, T0 = d.far ? 1.05 : .62; d.t += dt; const u = clamp(d.t / T0), e = u * u * (d.far ? 3 - 2 * u : 1.6 - .6 * u), q = u * u * u, C = this.cam, v = this.view; v.pos.lerpVectors(d.p, d.c, e); v.pos.y += Math.sin(e * Math.PI) * Math.min(5, d.p.distanceTo(d.c) * .13) * (d.far ? 1 : .2); v.look.lerpVectors(d.l, this.tmp.copy(d.c).addScaledVector(this.into, 4), clamp(u * 2.2) ** 2 * (3 - 2 * clamp(u * 2.2))); this.rush(clamp((u - .3) / .7) ** 1.6); C.position.copy(v.pos); C.lookAt(v.look); C.fov = d.fov + q * 16; C.updateProjectionMatrix();
    if (!d.far) { const k = clamp(u * 1.5), h = k * k, a = this.player.actor!.root, e2 = h; a.position.set(lerp(d.s.x, d.c.x, e2), lerp(d.s.y, d.c.y - .9, e2), lerp(d.s.z, d.c.z, e2)); a.rotation.set(h * .5, this.player.yaw - (this.board?.on && this.board.kind !== 'snow' ? Math.PI / 2 : 0), 0); a.scale.setScalar(1 - h * .6); }
    if (u >= 1) { const f = this.dove; this.dove = undefined; f?.(); }
  }
  tween(s: number, fn: (k: number) => void) { return new Promise<void>((f) => { const t0 = performance.now(), go = () => { const k = clamp((performance.now() - t0) / 1000 / s); fn(k); k < 1 ? requestAnimationFrame(go) : f(); }; go(); }); }
  goto(id: string) { const i = this.w.items.find((x) => x.id === id), a = this.w.arrivals[id]; if (a) return this.stand(a.x, a.z, a.yaw); if (!i) return; let best = 0, bd = 1e9; const R = Math.min(2.2, i.r * .82); for (let k = 0; k < 16; k++) { const y = k / 16 * Math.PI * 2, p = new T.Vector3(i.at.x + Math.sin(y) * R, 0, i.at.z + Math.cos(y) * R), q = p.clone(); q.y = this.w.ground(p.x, p.z); this.w.collide(q, SUIT, HEAD); const d = Math.hypot(q.x - p.x, q.z - p.z) + Math.hypot(p.x - this.w.spawn.x, p.z - this.w.spawn.z) * .002; if (d < bd) { bd = d; best = y; } } this.stand(i.at.x + Math.sin(best) * R, i.at.z + Math.cos(best) * R, best + Math.PI); }
  save() { keep('re-found', JSON.stringify([...this.found])); this.ui.count(); }

  input() {
    const k = this.keys, c = this.canvas, M = this.mouse;
    addEventListener('keydown', (e) => { if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return; if (this.mode === 'talk' || this.mode === 'shot') { if (this.ui.key(e)) e.preventDefault(); return; } if (this.mode === 'arrive') { k.add(e.code); return; } if (this.mode === 'scope') { if (['Escape', 'KeyE', 'Backspace'].includes(e.code)) { e.preventDefault(); if (!e.repeat) this.scope?.leave(); } else if (/^(Key[WASD]|Arrow)/.test(e.code)) { e.preventDefault(); k.add(e.code); } else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.scope?.zoom(.8); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.scope?.zoom(1.25); return; } if (this.mode === 'drink') { if (!e.repeat && /^(Key[WASDE]|Arrow|Space|Enter|Escape)/.test(e.code)) { e.preventDefault(); this.meal?.hurry(); } return; } if (this.mode !== 'play') return; if (this.ui.blocking()) { this.ui.key(e); return; } if ((e.target as HTMLElement)?.closest?.('button,a') && ['Enter', 'Space'].includes(e.code)) return; k.add(e.code); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (this.tricks.press(e.code)) return; if (e.code === 'Space') this.player.wish = .14; if (e.code === 'KeyE' || e.code === 'Enter') this.use(); if (e.code === 'KeyM') this.ui.map(); if (e.code === 'KeyF') this.ride(!this.board?.on); if (e.code === 'KeyG') this.emote('Wave'); if (e.code === 'KeyC') this.emote('Cheer'); });
    addEventListener('keyup', (e) => k.delete(e.code)); addEventListener('blur', () => k.clear());
    let id = -1, x = 0, y = 0, mv = 0, id2 = -1, x2 = 0, y2 = 0;
    addEventListener('pointermove', (e) => { M.x = e.clientX; M.y = e.clientY; M.on = e.pointerType !== 'touch'; });
    c.addEventListener('pointerdown', (e) => { if (this.pad?.down(e)) return; if (id >= 0) { if (id2 < 0 && e.pointerType === 'touch' && !this.arm) { id2 = e.pointerId; x2 = e.clientX; y2 = e.clientY; mv = 99; c.setPointerCapture(id2); } return; } id = e.pointerId; x = e.clientX; y = e.clientY; mv = 0; M.x = x; M.y = y; M.down = true; c.setPointerCapture(id); if (this.mode === 'play') { const h = this.pick(x, y); if (h?.kind === 'toy') this.take(h.t); } });
    c.addEventListener('pointermove', (e) => { if (this.pad?.move(e)) return; if (id2 >= 0 && (e.pointerId === id || e.pointerId === id2)) { const was = Math.hypot(x - x2, y - y2); if (e.pointerId === id) { x = e.clientX; y = e.clientY; } else { x2 = e.clientX; y2 = e.clientY; } this.zoom(was / Math.max(20, Math.hypot(x - x2, y - y2))); return; } if (e.pointerId !== id) return; const dx = e.clientX - x, dy = e.clientY - y; x = e.clientX; y = e.clientY; mv += Math.abs(dx) + Math.abs(dy); if (this.mode === 'scope') { this.scope?.drag(dx, dy); return; } if (this.mode !== 'play' || this.arm) return; const touch = e.pointerType === 'touch', s = (touch ? 2.7 / Math.min(innerWidth, 520) : .0042) * this.opt.look; if (touch && this.pad && mv > 8) this.pad.free = 0; this.view.yaw -= dx * s; this.view.pitch = clamp(this.view.pitch + dy * s * (this.opt.flip ? -1 : 1), -this.up, 1.1); });
    const up = (e: PointerEvent) => { if (this.pad?.up(e)) return; if (id2 >= 0 && (e.pointerId === id || e.pointerId === id2)) { if (e.pointerId === id) { id = id2; x = x2; y = y2; } id2 = -1; mv = 99; return; } if (e.pointerId !== id) return; id = -1; M.down = false; const threw = this.let(mv >= 8); if (!threw && mv < 8 && !this.ui.blocking() && (this.mode === 'play' || this.mode === 'gate' || this.mode === 'drink')) this.tap(e.clientX, e.clientY); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', (e) => { if (this.pad?.up(e)) return; id = id2 = -1; M.down = false; this.let(false); });
    c.addEventListener('wheel', (e) => { if (this.mode !== 'play' && this.mode !== 'scope') return; e.preventDefault(); this.zoom(1 + Math.sign(e.deltaY) * .09); }, { passive: false });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { k.clear(); this.sound.ctx?.suspend(); } else { this.last = 0; if (this.sound.on) this.sound.ctx?.resume(); } });
  }
  /** The phone's controls. */
  pad?: Touch;
  private zoom(k: number) { if (this.mode === 'scope') return this.scope?.zoom(k); this.view.dist = clamp(this.view.dist * k, 1.8, 9); }
  /** How far off the thing in hand is held, and how high over its own middle the ground may come. */
  private arm = 0;
  /** Takes hold of something loose; it hangs from the pointer until it is let go or thrown. */
  private take(t: Toy) { const d = t.o.position.distanceTo(this.cam.position); if (this.player.pos.distanceTo(t.o.position) > 14 || !this.w.phys.grab(t)) return; this.arm = d; }
  private haul(dt: number) {
    if (!this.arm) return; const t = this.w.phys.holding; if (!t || this.mode !== 'play') { this.let(false); return; } this.v2.set(this.mouse.x / innerWidth * 2 - 1, 1 - this.mouse.y / innerHeight * 2); this.ray.setFromCamera(this.v2, this.cam); const o = this.ray.ray, want = this.player.pos.distanceTo(this.cam.position) + 2.4; this.arm = lerp(this.arm, clamp(this.arm, 2.2, want + 3), ease(dt, 3)); const q = C0.copy(o.origin).addScaledVector(o.direction, this.arm), low = this.w.ground(q.x, q.z) + t.low + .02; if (q.y < low) q.y = low; this.w.phys.drag(q);
  }
  /** Lets go of it. True if it left with some speed. */
  private let(moved: boolean) { if (!this.arm) return false; this.arm = 0; const v = this.w.phys.release(); if (moved && v > 5) { this.sound.hit('jump', { k: .5, rate: 1.3 }); this.player.actor?.gesture('Cheer', .5); } return moved; }
  private ray = new T.Raycaster(); private v2 = new T.Vector2();
  /** What is under the pointer: something to do, something loose, the astronaut, or the ground. */
  pick(x: number, y: number): Hover {
    const v = new T.Vector3(), P = this.player.pos, R = this.ray; let b: Item | null = null, bd = 64;
    if (this.mode === 'play') for (const i of this.w.items) { if (i.hidden) continue; v.copy(i.at); v.y += (i.top ?? 1.6) * .6; if (v.distanceTo(P) > 26) continue; v.project(this.cam); if (v.z > 1) continue; const d = Math.hypot((v.x * .5 + .5) * innerWidth - x, (.5 - v.y * .5) * innerHeight - y); if (d < bd) { bd = d; b = i; } }
    this.v2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); R.setFromCamera(this.v2, this.cam); const o = R.ray, near = (p: T.Vector3, r: number) => o.distanceSqToPoint(p) < r * r;
    let t: Toy | null = null, td = 24; for (const q of this.w.phys.toys) { const d = q.o.position.distanceTo(o.origin); if (d < td && near(q.o.position, q.r * 1.1 + .06)) { td = d; t = q; } } if (t && (!b || td < b.at.distanceTo(o.origin))) return { kind: 'toy', t }; if (b) return { kind: 'item', i: b };
    for (const h of [.5, 1, 1.5]) if (near(v.set(P.x, P.y + h, P.z), .42)) return { kind: 'me' }; if (this.mode !== 'play') return null;
    const p = o.origin.clone(); for (let i = 0; i < 90; i++) { p.addScaledVector(o.direction, .2 + i * .012); if (p.y <= this.w.ground(p.x, p.z)) { p.y = this.w.ground(p.x, p.z); return p.distanceTo(P) < 40 ? { kind: 'ground', p } : null; } } return null;
  }
  /** Clicking: use it, throw it, wave back, or walk there. */
  tap(x: number, y: number) {
    if (this.mode === 'drink') { this.meal?.hurry(); return; }
    const h = this.pick(x, y); this.ui.burst?.(x, y, !!h && h.kind !== 'ground'); if (!h) return;
    if (h.kind === 'me') return this.emote(this.mode === 'gate' ? (Math.random() < .5 ? 'Wave' : 'Cheer') : 'Wave');
    if (h.kind === 'toy') { const d = this.ray.ray.direction.clone().setY(0).normalize().setY(.75); this.w.phys.push(h.t.o.position, d, 6.5, .6); this.puffs.burst(h.t.o.position, { n: 14, glow: true, color: this.def(this.w.id).tint, size: .07, spread: 2.2, up: 1.6, life: .7 }); this.sound.hit('sparkle', { at: h.t.o.position }); return; }
    if (h.kind === 'item') { this.sound.hit('click', { k: .7 }); if (h.i === this.focus) this.use(); else this.goal = { i: h.i }; return; }
    this.goal = { p: h.p }; this.ring.position.copy(h.p).y += .04; this.ring.visible = true; this.ringT = 0; (this.ring.material as T.MeshBasicMaterial).color.set(this.def(this.w.id).tint).multiplyScalar(2); this.sound.hit('blip', { k: .8 }); this.puffs.burst(h.p, { n: 7, glow: true, color: this.def(this.w.id).tint, size: .05, spread: 1, up: 1.1, life: .6 });
  }
  ringT = 1;
  emote(n: string) { const a = this.player.actor; if (this.board?.on) { this.player.wish = .14; return; } if (!a || this.player.speed > .4) return; a.gesture(n, n === 'Wave' ? 2.6 : 3.2); }
  board?: Board;
  /** Gets on the board this world has, or off it. */
  ride(on: boolean, quiet = false) { const b = this.board; if (!b || b.on === on) return; b.mount(on, quiet); if (!on) b.wide = 0; this.ui.riding(this.w.ride, on); }
  /** Brings out the board, if this world is one to ride in. */
  equip() { this.board?.dispose(); this.board = undefined; if (this.w.ride) { const w = this.w, b = (this.board = (w.board ?? new Board(this, w.ride!, w.deck)).settle()); w.board = undefined; if (w.ride === 'wheels') { const s = w.spawn; b.park(s.x + Math.cos(s.yaw) * 1.7 + Math.sin(s.yaw) * 1.2, s.z - Math.sin(s.yaw) * 1.7 + Math.cos(s.yaw) * 1.2, s.yaw); this.ui?.riding(w.ride, false); } else this.ride(true, true); } else this.ui?.riding(undefined, false); }
  private scope?: Scope;
  /** Somebody is walking up to a telescope at `p`: its sky is made ready. */
  nearScope(p: { x: number; z: number }, night: Night) { let seen = false; return () => { if (!seen && this.mode === 'play' && Math.hypot(this.player.pos.x - p.x, this.player.pos.z - p.z) < 7) { seen = true; (this.scope ??= new Scope(this)).ready(night); } }; }
  /** Looks up through a telescope until the visitor has seen enough. The world waits meanwhile. */
  async gaze(night: Night, first = 0) {
    if (this.mode !== 'play') return; this.halt(); this.goal = null; this.focus = null; this.mode = 'scope'; const c = document.body.classList, s = (this.scope ??= new Scope(this)); c.add('busy', 'gazing'); this.sound.hit('lever'); await new Promise((f) => setTimeout(f, this.reduce ? 0 : 380));
    s.onName = (n, t) => this.ui.sight(n, t); const seen = s.enter(night, first); this.ui.gaze(() => s.leave()); c.add('seeing'); await seen; this.ui.gaze(null); this.keys.clear(); if (this.mode === 'scope') this.mode = 'play'; this.view.snap = this.cut = true; this.last = 0; c.remove('seeing'); setTimeout(() => c.remove('busy', 'gazing'), this.reduce ? 0 : 120); this.canvas.focus();
  }
  idles = new Idles(this); meal?: Meal;
  /** Helmet off, something to eat or drink, helmet back on. `from` is where it came from; the visitor turns away from it. */
  async have(what: Dish, from?: { x: number; z: number }) { if (this.mode !== 'play' || !this.player.actor) return; const rode = !!this.board?.on; this.ride(false); this.halt(); this.goal = null; this.focus = null; this.mode = 'drink'; const c = document.body.classList; c.add('busy'); const d = (this.meal = new Meal(this, what, from)); await d.over; c.remove('busy'); if (rode) this.ride(true); }
  use() { const f = this.focus; if (!f || this.mode !== 'play') return; if (!this.found.has(this.w.id + '/' + f.id)) { this.found.add(this.w.id + '/' + f.id); this.save(); this.sound.hit('found', { k: .7 }); } this.sound.open(); this.keys.clear(); this.goal = null; this.focus = null; this.asked = f; f.run(); }
  /** What the visitor last asked about. */ asked: Item | null = null;
  /** A picture of it from where the visitor stands, or of the view as it is, for the front of a popup. */
  portrait(c: HTMLCanvasElement, i: Item | null) {
    const cam = this.cam, P = cam.position.clone(), Q = cam.quaternion.clone(), p = this.player, me = p.actor?.root, there = !!i && (!!i.from || i.at.distanceTo(p.pos) < 7), on = me?.visible ?? true, y = p.pos.y + 1.6;
    if (there) { const t = i!.see, o = t ?? i!.at, dx = o.x - p.pos.x, dz = o.z - p.pos.z, d = Math.hypot(dx, dz), a = d > .9 ? Math.atan2(dx, dz) : this.view.yaw, far = Math.max(d, 2) + 1, who = i!.actor, b = t ? Math.max(0, 4.4 - d) : who ? Math.max(0, 3.8 - d) : 0; cam.position.set(p.pos.x - Math.sin(a) * b, y, p.pos.z - Math.cos(a) * b); cam.lookAt(p.pos.x + Math.sin(a) * far, t ? t.y : who ? o.y + .8 : lerp(y, o.y + Math.min(i!.top ?? 1.9, 3.6) * .62, .8), p.pos.z + Math.cos(a) * far); if (me) me.visible = false; if (i!.from) { const low = c.clientWidth > c.clientHeight * 1.2; cam.position.copy(i!.from); if (low) { cam.position.lerp(t!, .4); cam.position.y += .5; } cam.lookAt(t!.x, t!.y + (low ? .5 : 0), t!.z); } }
    cam.updateMatrixWorld(); this.cut = true; this.draw(0); const W = this.canvas.width, H = this.canvas.height, k = Math.min(1, 1100 / Math.min(W, H)), box = c.parentElement!, r = (box.clientWidth || 4) / (box.clientHeight || 5), w = Math.min(W, H * r), h = w / r; c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d')!.drawImage(this.canvas, (W - w) / 2, (H - h) * .46, w, h, 0, 0, c.width, c.height);
    if (me) me.visible = on; cam.position.copy(P); cam.quaternion.copy(Q); cam.updateMatrixWorld(); this.cut = true;
  }

  /** Where the keys, the pad or a chosen place say to go. */
  private steer(dt: number) {
    const p = this.player, k = this.keys, V = p.vel; let ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x, iy = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.y;
    let l = Math.hypot(ix, iy), run = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > RUN; if (this.mode !== 'play' || this.tricks.down > 0) l = 0; let dir = this.view.yaw + Math.atan2(-ix, iy), left: number | undefined;
    if (l > .1) this.goal = null; else if (this.goal && this.mode === 'play') { const g = this.goal, end = g.i?.at ?? g.p!, W = (g.path ??= this.route.find(p.pos, end).slice(1)); while (W.length > 1 && Math.hypot(W[0].x - p.pos.x, W[0].z - p.pos.z) < .5) W.shift(); const at = W.length > 1 ? W[0] : end, dx = at.x - p.pos.x, dz = at.z - p.pos.z, d = Math.hypot(end.x - p.pos.x, end.z - p.pos.z); if (g.i ? d < g.i.r * .8 + (this.board?.reach ?? 0) : d < .35) { this.goal = null; if (g.i) { this.focus = g.i; this.use(); } } else { dir = Math.atan2(dx, dz); l = 1; left = W.length > 1 ? Math.max(d, 3) : d; run = d > 6; this.stuck = Math.hypot(V.x, V.z) < .5 ? this.stuck + dt : 0; if (this.stuck > 1.1) { this.goal = null; this.stuck = 0; } } }
    this.boost.update(dt, k.has('ShiftLeft') && l > .1 || k.has('ShiftRight') && l > .1); return { l, dir, run, left };
  }
  /** Held up by something slim, the visitor is eased past it on whichever side is free. False if there is no way past. */
  slip(fx: number, fz: number, by: number, reach: number) {
    const p = this.player, w = this.w, free = (x: number, z: number, off: number) => { SPOT.set(x, p.pos.y, z); w.collide(SPOT, SUIT, HEAD); this.board?.keep(SPOT, SUIT); return Math.hypot(SPOT.x - x, SPOT.z - z) < off && w.floor(x, z, p.pos.y) < p.pos.y + .62; };
    for (const side of [this.slid, -this.slid]) { const sx = fz * side, sz = -fx * side; if (![.45, .7, .95].some((o) => free(p.pos.x + sx * o + fx * reach, p.pos.z + sz * o + fz * reach, .04)) || !free(p.pos.x + sx * by, p.pos.z + sz * by, by * .6)) continue; p.pos.copy(SPOT); this.slid = side; return true; }
    return false;
  }
  private slid = 1;
  /** How far the view tips back: further where there is something overhead to see. */ up = .55;
  /** Moves the visitor by their velocity, round whatever is in the way. */
  slide(dt: number) {
    const p = this.player, V = p.vel, w = this.w;
    if (p.speed > .02 || p.air) { const n = Math.max(1, Math.ceil(p.speed * dt / .15)); for (let i = 0; i < n; i++) { const x = p.pos.x, z = p.pos.z; p.pos.x += V.x * dt / n; p.pos.z += V.z * dt / n; this.board?.keep(p.pos, SUIT, p.speed * dt / n + .03); w.collide(p.pos, SUIT, HEAD); if (w.floor(p.pos.x, p.pos.z, p.pos.y) > p.pos.y + .62) { p.pos.x = x; p.pos.z = z; V.x *= .2; V.z *= .2; break; } const mx = p.pos.x - x, mz = p.pos.z - z, m = Math.hypot(mx, mz), e = p.speed * dt / n; if (e > 1e-4 && m < e * .97) { if (m < e * .85 && this.slip(V.x / p.speed, V.z / p.speed, Math.max(e * .8, 2.4 * dt / n), .6)) { V.x *= .97; V.z *= .97; } else { V.x = mx * n / dt; V.z = mz * n / dt; } } } }
  }
  /**
   * One step of the visitor. Speed is a real velocity that builds and fades, more
   * slowly in the air and in light gravity; a jump lasts as long as it is held,
   * and is forgiven a moment before landing or after an edge.
   */
  move(dt: number) {
    const p = this.player, a = p.actor!, V = p.vel, w = this.w, G = w.gravity, k = this.keys, ask = this.steer(dt); if (this.board?.on) return this.board.move(dt, ask); const { l, dir, run } = ask, tr = this.tricks; if (tr.sliding && tr.slide(dt, p.wish > 0)) { a.play('Air', .15); a.animate(dt); this.pose(); return; }
    const nx = Math.sin(dir), nz = Math.cos(dir), rise = l > .1 && !p.air ? clamp((w.ground(p.pos.x + nx * .5, p.pos.z + nz * .5) - w.ground(p.pos.x - nx * .5, p.pos.z - nz * .5)), -.7, .9) : 0; this.climb = lerp(this.climb, rise, ease(dt, 8)); const held0 = p.air ? 0 : w.phys.kick(p.pos, V, .36), want = l > .1 ? Math.min(l, 1) * (run ? p.top + (BOOST - p.top) * this.boost.k : 2.8) * (1 - Math.max(0, this.climb) * .42 - Math.min(0, this.climb) * .12) * (1 - held0) : 0, tx = Math.sin(dir) * want, tz = Math.cos(dir) * want, grip = (p.air ? 5 * (.4 + .6 * G) : want ? (run ? 15 + 5 * this.boost.k : 19) : 21) * (p.air ? 1 : GRIP[this.under()] ?? 1), ax = tx - V.x, az = tz - V.z, al = Math.hypot(ax, az), st = Math.min(al, grip * dt); if (al > 1e-4) { V.x += ax / al * st; V.z += az / al * st; }
    p.speed = Math.hypot(V.x, V.z); const y0 = p.yaw; if (this.turnRound > 0) { this.turnRound = p.speed > .25 ? 0 : this.turnRound - dt; if (this.turnRound < .9) p.yaw = turn(p.yaw, this.view.yaw, ease(dt, 5)); } { let q = p.speed > .25 ? (Math.atan2(V.x, V.z) - p.yaw) % (Math.PI * 2) : 0; if (q > Math.PI) q -= Math.PI * 2; if (q < -Math.PI) q += Math.PI * 2; p.spin = lerp(p.spin, clamp(q * (p.air ? 5 : 13), -13, 13), ease(dt, 24)); p.yaw += p.spin * dt; }
    this.slide(dt);
    const gy = Math.max(w.floor(p.pos.x, p.pos.z, p.pos.y), V.y > 0 ? -Infinity : w.perch(p.pos.x, p.pos.z, p.pos.y), w.phys.top(p.pos.x, p.pos.z, p.pos.y), this.board?.deck(p.pos.x, p.pos.z, p.pos.y) ?? -Infinity); p.wish -= dt; p.coyote = p.air ? p.coyote - dt : .12; const held = k.has('Space'), up = p.air ? 0 : tr.launch(gy), ramp = p.air ? null : w.rampAt(p.pos.x, p.pos.z, p.pos.y);
    if (p.wish > 0 && p.coyote > 0 && this.mode === 'play') { V.y = 5.4 + up * .6; this.flung = up > 0; p.air = true; p.coyote = p.wish = 0; p.sv = 2.6; this.sound.hit('jump', { k: .8 }); this.dust(5); }
    else if (up) { V.y = up; this.flung = true; p.air = true; p.sv = 1.6; this.dust(6); }
    if (p.air) { V.y -= (V.y > 0 && held ? 12.5 : V.y > 0 ? 21 : 18) * G * dt; if (V.y > 0 && !held && G > .5 && !this.flung) V.y = Math.min(V.y, 3.4); p.pos.y += V.y * dt; if (p.pos.y <= gy) { const hit = -V.y; p.pos.y = gy; p.air = false; V.y = 0; p.sv = -Math.min(4.5, hit * .55); this.view.kick = Math.min(.16, hit * .016); this.sound.hit('land', { k: clamp(hit / 9, .2, 1) }); this.sound.step(this.under(), true); this.dust(Math.min(16, 4 + hit * 1.4)); } }
    else if (p.pos.y > gy + .45) { p.air = true; V.y = 0; } else p.pos.y = lerp(p.pos.y, gy, clamp(dt * (ramp ? 60 : 16)));
    // weight: a spring for landings, a lean into turns and starts
    p.sv += (-p.sq * 190 - p.sv * 17) * dt; p.sq = clamp(p.sq + p.sv * dt, -.2, .12); let sp = (p.yaw - y0) / Math.max(dt, .001); if (Math.abs(sp) > 20) sp = 0; p.lean = lerp(p.lean, clamp(-sp * p.speed * .011, -.2, .2), clamp(dt * 7)); p.tilt = lerp(p.tilt, clamp((want - p.speed) * .03, -.12, .16) + (p.air ? .06 : 0) + this.boost.k * .17, clamp(dt * 6)); if (this.boost.k > .3 && !this.mouse.down) this.view.yaw = turn(this.view.yaw, p.yaw, clamp(dt * .9 * this.boost.k));
    // the legs go by an evened-out speed, so brushing along a wall does not make them stutter
    p.pace = lerp(p.pace, p.speed, ease(dt, 13));
    if (a.busy > 0 && (p.pace > .5 || p.air)) a.busy = 0; if (a.busy > 0) a.busy -= dt; else { const own = this.idles.step(dt, !p.air && p.pace <= .2 && l <= .1); a.play(own || (p.air ? (tr.tucked ? 'SkiTuck' : tr.starred ? 'Cheer' : 'Air') : p.pace > 2.9 ? 'Run' : p.pace > .25 ? 'Walk' : 'Idle'), own ? .35 : .2, !!own); } if (this.mode === 'talk' && a.busy <= 0) a.play(Math.sin(this.clock * .5) > .1 && a.acts.Talk ? 'Talk' : 'Idle', .35);
    const act = a.acts[a.cur]; if (act) act.timeScale = a.cur === 'Walk' ? clamp(p.pace / 1.35, .6, 2.1) : a.cur === 'Run' ? clamp(p.pace / 3.3, .8, 1.8) : a.cur === 'SkiTuck' ? 0 : 1; if (act && a.cur === 'SkiTuck') act.time = act.getClip().duration * .5; a.animate(dt); this.pose();
    p.step += p.speed * dt; if (p.step > (p.pace > 2.9 ? 1.05 : .62) && !p.air) { p.step = 0; const s = this.under(); this.sound.step(s, p.pace > 2.9); if (p.pace > 2.9 || s === 'wet' || s === 'snow' || s === 'sand') this.dust(p.pace > 2.9 ? 3 : 2); }
  }
  private flung = false; private stuck = 0; turnRound = 0; private climb = 0;
  /** Shows the way to something with arrows on the ground, until it is reached. */
  lead(i: Item | null) { this.guide = i; this.trail.path = []; this.trailT = 0; }
  private trailT = 0; left = 0;
  private showWay(dt: number) {
    const i = this.guide, P = this.player.pos; if (i) { if (Math.hypot(i.at.x - P.x, i.at.z - P.z) < i.r) { this.sound.hit('confirm'); this.lead(null); } else if ((this.trailT -= dt) < 0) { this.trailT = .35; this.trail.path = this.route.find(P, i.at); this.left = length(this.trail.path); } }
    if (this.guide || this.trail.o.count) this.trail.update(this.clock, this.w);
  }
  under() { return this.w.stepOn(this.player.pos.x, this.player.pos.z) ?? this.w.mood.step ?? 'stone'; }
  dust(n: number) { const s = this.under(); this.puffs.burst(this.player.pos, { n: Math.round(n), color: DUST[s], k: s === 'metal' || s === 'wood' ? .1 : s === 'stone' ? .18 : .42, up: s === 'wet' ? 1.6 : .45, size: s === 'wet' ? .12 : .3, life: s === 'wet' ? .45 : .9 }); }
  /** Puts the figure where the visitor is, squashed, leaning and looking about. */
  pose() {
    const p = this.player, a = p.actor!; if (this.board?.on) return this.board.pose(); a.root.position.copy(p.pos); a.root.rotation.set(p.tilt, p.yaw, p.lean, 'YXZ'); a.root.scale.set(1 - p.sq * .45, 1 + p.sq, 1 - p.sq * .45); this.tricks.apply(a.root); const h = a.bones.Head; let x = 0, y = 0;
    if (this.mode === 'gate' && this.mouse.on) { x = clamp((this.mouse.x / innerWidth - (this.manX ?? .5)) * 1.5, -.7, .7); y = clamp((this.mouse.y / innerHeight - .4) * .8, -.3, .35); } else if (this.focus && this.mode === 'play') { const f = this.focus.at; let q = (Math.atan2(f.x - p.pos.x, f.z - p.pos.z) - p.yaw) % (Math.PI * 2); if (q > Math.PI) q -= Math.PI * 2; if (q < -Math.PI) q += Math.PI * 2; x = Math.abs(q) < 1.6 ? clamp(q, -.7, .7) : 0; }
    p.hx = lerp(p.hx, x, ease(this.even, 6)); p.hy = lerp(p.hy, y, ease(this.even, 6)); if (h && (Math.abs(p.hx) > .005 || Math.abs(p.hy) > .005)) { a.root.updateMatrixWorld(); a.bend(h, SIDE.set(0, 1, 0), p.hx); a.bend(h, SIDE.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), p.hy); } a.clearHead();
  }
  manX?: number;
  /** The first screen: the astronaut stands in front of the camera, which later simply follows. */
  meet() {
    const w = this.w, s = w.gate ?? w.spawn, f = new T.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), r = new T.Vector3(-f.z, 0, f.x), wide = innerWidth / innerHeight > 1.05, d = wide ? 3.1 : 4.4, p = this.player; p.pos.set(s.x + f.x * d, 0, s.z + f.z * d); p.pos.y = w.ground(p.pos.x, p.pos.z); p.yaw = s.yaw + Math.PI - (wide ? .16 : 0); p.vel.set(0, 0, 0); this.view.yaw = s.yaw;
    const t = this.shotT, side = wide ? 1.02 : 0, up = wide ? 1.12 : .62; this.manX = wide ? .72 : .5; this.view.pos.set(s.x + r.x * Math.sin(t * .22) * .12, p.pos.y + 1.5 + Math.sin(t * .31) * .04, s.z + r.z * Math.sin(t * .22) * .12); this.view.look.copy(p.pos).addScaledVector(r, -side); this.view.look.y += up; this.cam.position.copy(this.view.pos); this.cam.lookAt(this.view.look);
  }
  camera(dt: number) {
    const w = this.w, v = this.view; if (this.mode === 'dive') return this.dive(dt);
    if (this.mode === 'gate') { this.shotT += dt; return this.meet(); }
    if (this.mode === 'shot') { const s = w.shots[this.shotI % w.shots.length]; if (s) { this.shotT += dt; const u = clamp(this.shotT / this.shotDur), e = u * u * (3 - 2 * u); v.pos.set(lerp(s.from[0], s.to[0], e), lerp(s.from[1], s.to[1], e), lerp(s.from[2], s.to[2], e)); const L = s.look2 ?? s.look; v.look.set(lerp(s.look[0], L[0], e), lerp(s.look[1], L[1], e), lerp(s.look[2], L[2], e)); this.cam.position.copy(v.pos); this.cam.lookAt(v.look); if (u >= 1) { const f = this.onShotEnd; this.onShotEnd = undefined; f?.(); } return; } }
    const p = this.player.pos, cp = Math.cos(v.pitch), t = C0.set(p.x, p.y + w.cam.h - v.kick + (w.cam.up ?? 0) * smooth(.12, .42, -v.pitch), p.z), d = C1.set(-Math.sin(v.yaw) * cp, Math.sin(v.pitch), -Math.cos(v.yaw) * cp), q = C2, away = () => d.set(-Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)); let L = v.dist;
    if (this.mode === 'talk' && this.talkTo) { const a = this.talkTo; t.set((a.x + p.x) / 2, (a.y + p.y) / 2 + 1.35, (a.z + p.z) / 2); L = 3.1; v.yaw = turn(v.yaw, Math.atan2(a.x - p.x, a.z - p.z) + .95, ease(dt, 3)); v.pitch = lerp(v.pitch, .1, ease(dt, 3)); away(); }
    if (this.mode === 'drink') { t.set(p.x, p.y + 1, p.z); L = innerWidth < innerHeight ? 3.4 : 2.55; v.yaw = turn(v.yaw, this.player.yaw + Math.PI - (this.meal?.side === -1 ? -.5 : .5), ease(dt, 3.2)); v.pitch = lerp(v.pitch, .05, ease(dt, 3)); away(); }
    const far = L; for (let s = .5; s <= L; s += .22) { q.copy(t).addScaledVector(d, s); if (w.blocked(q) || q.y < w.ground(q.x, q.z) + .12) { L = Math.max(.7, s - .3); break; } }
    // in at once when something is in the way, and gently out again once it has passed
    v.len = v.snap ? L : L < v.len ? lerp(v.len, L, ease(dt, L < far ? 22 : 8)) : lerp(v.len, L, ease(dt, 3.4)); const b = q.copy(t).addScaledVector(d, v.len), k2 = C3.copy(b); w.bound(k2); if (Math.hypot(k2.x - b.x, k2.z - b.z) > 1.6) b.set(lerp(b.x, k2.x, .8), b.y, lerp(b.z, k2.z, .8));
    v.kick *= Math.exp(-dt * 9); v.settle -= dt; v.pos.lerp(b, v.snap ? 1 : ease(dt, v.settle > 0 ? 3.2 : 11)); v.look.lerp(t, v.snap ? 1 : ease(dt, v.settle > 0 ? 4 : 16)); v.snap = false; this.cam.position.copy(v.pos); this.cam.lookAt(v.look);
    this.wide = lerp(this.wide, Math.max(this.board?.wide ?? 0, this.reduce ? 0 : this.boost.k * 9), clamp(dt * 5)); const wd = this.wide; if (Math.abs(wd - this.wd) > .04) { this.cam.fov += wd - this.wd; this.wd = wd; this.cam.updateProjectionMatrix(); }
    if (this.mode === 'arrive') { if (this.keys.size || this.stick.x || this.stick.y || this.mouse.down) this.craneK = 3.5; this.cr += dt * this.craneK; const u = clamp(this.cr / 2.4), e = 1 - Math.pow(1 - u, 3) * (1 + 2 * u) * 1, k = 1 - clamp(e), [bk, up, sd] = w.crane; q.set(p.x - Math.sin(v.yaw) * bk + Math.cos(v.yaw) * sd, p.y + up, p.z - Math.cos(v.yaw) * bk - Math.sin(v.yaw) * sd); this.cam.position.set(lerp(this.cam.position.x, q.x, k * k * k), lerp(this.cam.position.y, q.y, k), lerp(this.cam.position.z, q.z, k * k * k)); q.copy(v.look); q.x += Math.sin(v.yaw) * bk * .5 * k; q.z += Math.cos(v.yaw) * bk * .5 * k; this.cam.lookAt(q); if (u >= 1) { this.mode = 'play'; v.snap = true; } }
  }
  private wd = 0; private wide = 0; talkTo: T.Vector3 | null = null;
  nearest() { let b: Item | null = null, bs = 1e9; const p = this.player, reach = this.board?.reach ?? 0; for (const i of this.w.items) { if (i.hidden) continue; const dx = i.at.x - p.pos.x, dz = i.at.z - p.pos.z, d = Math.hypot(dx, dz); if (d > i.r + reach || Math.abs(i.at.y - p.pos.y) > 3.5) continue; let a = Math.abs(((Math.atan2(dx, dz) - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d < .8) a = 0; if (a > (this.board?.on ? 2.6 : 1.9)) continue; const s = d + a * .8; if (s < bs) { bs = s; b = i; } } this.focus = b; }

  draw(dt: number) { if (LITE.on && this.mode === 'travel' && this.veilK >= 1 && this.glass.at.dark >= .96) return this.sheet(); if (this.frames % 400 === 60) note(this.r, this.scene); if (this.resized) { this.resized = false; this.size(); } const r = this.r; r.info.reset(); const sm = r.shadowMap; sm.autoUpdate = true; this.scene.matrixWorldAutoUpdate = false; this.scene.updateMatrixWorld(); this.w.baked?.tick(dt, this); this.w.grove.tick(this); this.w.sift?.update(this.cam, this.q.fine ? 1 : LITE.on ? .38 : .6, this.opt.detail ? this.px : 0, this.cut); const jump = this.cut; if (jump) this.behind.clear(); this.cut = false; if (this.q.mirror && this.opt.mirror && this.spare < 3 && this.w.mirror && (jump || ++this.turnM % (this.spare ? 3 : 2) === 0) && this.w.mirror.render(r, this.scene, this.cam, this.q.mirror)) sm.autoUpdate = false; if (sm.autoUpdate && !jump && (this.weak || this.spare > 1) && ++this.turnS % 2) sm.autoUpdate = false; if (LITE.on) this.plainly(); else this.comp.render(dt); }
  /** Straight to the screen. Between two worlds a dark sheet over it does what the glass does elsewhere. */
  private plainly() { const r = this.r; r.setRenderTarget(null); r.autoClear = false; r.clear(); r.render(this.scene, this.cam); this.behind.render(r, null as unknown as T.WebGLRenderTarget); this.sheet(); }
  private veil?: HTMLElement; private veilK = 0;
  private sheet() { const { k, dark } = this.glass.at, v = Math.min(1, Math.max(k * .9, dark * 1.05)); if (v === this.veilK) return; this.veilK = v; if (!this.veil) { this.veil = document.createElement('div'); this.veil.className = 'lite-veil'; if (liteMotion()) this.veil.append(warp(16)); this.canvas.after(this.veil); } this.veil.style.opacity = String(v); this.veil.style.display = v > .002 ? 'block' : 'none'; }
  /** Between two worlds only the glass moves. The picture behind it stands still, which leaves everything else to the world being made. */
  private drift(dt: number) {
    if (LITE.on) return this.sheet();
    if (this.glass.at.k < 1 || this.resized) return this.draw(dt); const P = this.comp.passes, n = P.indexOf(this.pane!), was = P.map((p) => p.enabled); for (let i = 0; i < n; i++) P[i].enabled = false; this.glass.still = true; this.comp.render(dt); this.glass.still = false; P.forEach((p, i) => (p.enabled = was[i]));
  }
  private turnM = 0; private shade?: { enabled: boolean };
  /** Building a world costs frames, so while one is on show another is only built behind an open page, the intro, (on a strong computer) the start screen, or while the visitor stands in front of a gate, never in the middle of a walk. */
  private read = 0; private calm = 0; get free() { return this.read > .8 || (this.calm > .3 && !!this.focus?.portal) || this.veiled || (this.mode === 'gate' && !this.weak && !this.small); }
  /** Leaves effects out, the least noticed first, and never touches how sharp the picture is. */
  private relax(n: number) { this.spare = n; if (this.shade) this.shade.enabled = n < 2; if (this.w?.mirror) this.w.mirror.on.value = this.q.mirror && this.opt.mirror && n < 3 ? 1 : 0; }
  loop = (now: number) => {
    requestAnimationFrame(this.loop); if (document.hidden || this.paused) return; const gap = now - this.seen; this.seen = now; if (gap > 3) this.beat = Math.min(this.beat * 1.01, gap, 34); const slow = this.read > .8 || !document.hasFocus(), cap = slow ? 30 : this.cap; if (cap && now - this.last < (Math.max(1, Math.floor(1000 / cap / this.beat + .15)) - .5) * this.beat) return;
    if (this.dropTier && this.read > .8) { this.lower(); this.look(); } const raw = this.last ? (now - this.last) / 1000 : .016; this.last = now;
    // the clock of the screen is steadier than the one the browser reports, so small wobbles are evened out and what is left over is paid back later
    const want = Math.min(raw, .05); this.even = Math.abs(want - this.even) > this.even * .6 ? want : lerp(this.even, want, .12); this.owed += want - this.even; const back = clamp(this.owed * .1, -.001, .001); this.owed = Math.abs(this.owed) > .05 ? 0 : this.owed - back; const dt = Math.min(.05, this.even + back); this.clock += dt; this.read = this.ui?.blocking() ? this.read + dt : 0; this.calm = this.mode === 'play' && this.player.speed < .05 && !this.player.air && !this.keys.size && !this.stick.x && !this.stick.y && !this.mouse.down && !this.goal ? this.calm + dt : 0; ticks.forEach((t) => (t.value = this.clock));
    if (!this.w) return; if (this.mode !== 'play') this.idles.stop(); if (this.hasty && LITE.on) this.hasty.enabled = false; if (this.pane) this.pane.enabled = this.glass.on; if (this.mode === 'travel') { this.drift(dt); return; } if (this.mode === 'scope') { if (this.resized) { this.resized = false; this.size(); } if (this.scope?.on) this.scope.frame(dt); return; } { if (this.mode === 'play' || this.mode === 'talk') { this.pad?.tick(dt); this.move(dt); this.tricks.update(dt); } else if (this.meal) this.meal.update(dt); else if (this.player.actor) { const a = this.player.actor; if (a.busy > 0) { a.busy -= dt; if (a.busy <= 0) a.play('Idle', .4); } a.animate(dt); this.pose(); }
      this.haul(dt); this.w.phys.step(dt, this.player.pos); this.puffs.update(dt); this.board?.idle(this.clock); if (this.ring.visible) { this.ringT += dt * 1.8; const k = this.ringT; this.ring.scale.setScalar(.15 + .45 * (1 - Math.pow(1 - clamp(k), 3))); (this.ring.material as T.MeshBasicMaterial).opacity = clamp(1.2 - k); if (k > 1.2) this.ring.visible = false; }
      for (const a of this.w.actors) a.update(dt, this.clock, this.mode === 'gate' ? FAR : this.player.pos, this.cam.position); for (const f of this.w.tick) f(dt, this.clock); this.face.update(dt, this.clock); this.bodies.update(dt); this.w.lamps?.update(this.mode === 'gate' || this.mode === 'shot' ? this.view.look : this.player.pos, dt); this.ahead(dt); if (this.mode === 'play') this.nearest(); this.showWay(dt); this.camera(dt); const s = this.w.sun; if (s) { const c = this.mode === 'play' || this.mode === 'talk' || this.mode === 'arrive' || this.mode === 'drink' ? this.player.pos : this.view.look; s.target.position.set(Math.round(c.x), Math.round(c.y), Math.round(c.z)); s.position.copy(s.target.position).addScaledVector(s.userData.dir, 70); } if (this.mouse.on && this.frames % 3 === 0 && (this.mode === 'play' || this.mode === 'gate') && !this.mouse.down) this.hover = this.pick(this.mouse.x, this.mouse.y); this.frames++; if (this.blur) this.blur.who.copy(this.player.pos); this.sound.ears(this.cam.position, this.cam.getWorldDirection(DIR)); this.ui.frame(); this.draw(dt); if (slow) this.ft = []; else this.adapt(raw); }
  };
  /** The most frames a second (0: as many as the screen shows). Half of that while a page is being read or another window is in use. */ cap = 60; /** Milliseconds between two pictures of the screen. */ private beat = 16.7; private seen = 0;
  private even = .016; private owed = 0; paused = false; /** The camera has jumped, so everything must be looked at again. */ cut = true;
  /** A chip that needs sparing from the start. */ weak = false; private dropTier = false; private turnS = 0; /** Seconds since it was last known what this device can do. */ private rest = 0;
  /** Keeps the frame rate up without ever softening the picture: first reflections are drawn less often, then the shade in corners goes, then the reflections. Anything heavier waits for the next gate. */
  adapt(dt: number) { if (LITE.on || document.hidden || dt > 2 || (this.rest += dt) < 2) return; this.ft.push(dt); if (this.ft.length < 60 && !(this.ft.length > 5 && this.rest > 3.4)) return; this.rest = 2; const m = this.ft.sort((a, b) => a - b)[Math.floor(this.ft.length * .6)]; this.ft = []; if (m < 1 / 50) return; if (this.spare < 3) { this.relax(m > 1 / 26 ? 3 : this.spare + 1); this.rest = 1; } else { if (this.q !== TIERS.low) this.dropTier = true; if (m > 1 / 34 && matchMedia('(pointer: coarse)').matches) keep('re-weak', '1'); } }
}
/** Metres per second on foot with the jets on. */
const BOOST = 8.8, GRIP: Partial<Record<Step, number>> = { snow: .72, wet: .8, sand: .78 }, FAR = new T.Vector3(1e4, 0, 1e4), DIR = new T.Vector3(), SIDE = new T.Vector3(), SPOT = new T.Vector3();
export { model };
