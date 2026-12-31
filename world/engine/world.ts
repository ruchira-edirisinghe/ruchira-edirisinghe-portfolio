import * as T from 'three';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
import { Hard } from './hard';
import { Kit, clamp, signMesh, glow, std, panels, type Line } from './kit';
import { Actor, WOMEN, type ActorSpec } from './actors';
import { own, spawnModel, surface, texture } from './assets';
import { Mirror } from './water';
import { wormhole } from './portal';
import { bakeSky, hdrSky, starField, type Hdr, type SkySpec } from './sky';
import type { Board, Ride } from './ride';
import type { Skin } from './decks';
import type { Ramp, Rail, Ring } from './tricks';
import { Physics, type Shape } from './physics';
import type { Body } from './bodies';
import { rich } from './materials';
import type { Air, Look } from './post';
import type { Mood, Step, Voice } from './audio';
import type { Game } from './game';
import { Lamp, type Lamps } from './lamps';
import { LITE } from './lite';
import type { Sift } from './sift';
import type { Baked } from './bake';
import type { Lean } from './lean';
import { Grove } from './grove';

export interface Item { id: string; name: string; verb: string; at: T.Vector3; r: number; run: () => void; actor?: Actor; portal?: string; stop?: boolean; hidden?: boolean; top?: number; /** What to look at, where that is not the spot itself. */ see?: T.Vector3; /** And where from, wherever the visitor is. */ from?: T.Vector3 }
export type Col = { x: number; z: number; r: number; h?: number } | { x: number; z: number; w: number; d: number; ry?: number; h?: number };
export interface Shot { from: [number, number, number]; to: [number, number, number]; look: [number, number, number]; look2?: [number, number, number] }

/** The next turn of the page, without the wait a timer adds. Pictures and clicks still get in between. */
const line: (() => void)[] = [], post = new MessageChannel(); post.port1.onmessage = () => line.shift()?.(); const soon = () => new Promise<void>((f) => { line.push(f); post.port2.postMessage(0); });
/** How far in front of a gate you land: enough for the camera to stand between you and it. */
export const OUT = 6.8;
/** How much room the suit takes, below and at the helmet. */
export const SUIT = .46;
export const HEAD = .57;
/** How far below the top of a rail the boots may be and still get over it. */
const OVER = .3;
/** How tall somebody in a suit is. */
const TALL = 1.8;
/** The place on a rail nearest to a spot on the ground, how far off that is and how high. */
const along = ({ a, b }: Rail, x: number, z: number) => { const X = b.x - a.x, Z = b.z - a.z, l = Math.hypot(X, Z) || 1, k = clamp(((x - a.x) * X + (z - a.z) * Z) / (l * l)), px = a.x + X * k, pz = a.z + Z * k; return { x: px, z: pz, y: a.y + (b.y - a.y) * k, d: Math.hypot(x - px, z - pz), l }; };
/** Whether a spot is next to a rail, not off one of its ends. */
const beside = ({ a, b }: Rail, p: T.Vector3) => { const X = b.x - a.x, Z = b.z - a.z, t = (p.x - a.x) * X + (p.z - a.z) * Z; return t > 0 && t < X * X + Z * Z; };
/** Everybody's own voice, always the same for the same name. */
const voiceOf = (name: string, model: string, h = 1.7): Voice => { let k = 7; for (const c of name) k = (k * 31 + c.charCodeAt(0)) % 997; const r = k / 997, she = WOMEN.has(model), child = model === 'pupil' || model === 'boy' || h < 1.45; return { f: child ? 270 + r * 50 : she ? 182 + r * 48 : 96 + r * 42, size: child ? .74 : she ? .87 : .98 + r * .1, rate: .92 + ((k * 7) % 100) / 100 * .26 }; };

/** What the map shows: how far from `at` it reaches, how high the cut is made that opens a roof, and how much light the picture gets. */
export interface Plan { r: number; at?: [number, number]; top?: number; light?: number }

/** Turns skies and rooms into soft light. One for all worlds, so its costly shaders are only ever built once. */
let soft: T.PMREMGenerator | undefined; const soften = (r: T.WebGLRenderer) => (soft ??= new T.PMREMGenerator(r));
/** Resolves when those shaders are built. */
async function softReady(r: T.WebGLRenderer) { const p = soften(r) as any, ok = (m: any) => { const q = m && (r.properties.get(m) as any).currentProgram; return !q?.program || q.isReady(); }; for (const t0 = performance.now(); !(ok(p._ggxMaterial) && ok(p._blurMaterial) && ok(p._equirectMaterial)) && performance.now() - t0 < 6000;) await new Promise((f) => setTimeout(f, 12)); }
/** Has those shaders built in the background from the first moment. */
export function warmLight(r: T.WebGLRenderer) {
  if (LITE.on) return;
  const p = soften(r) as any, was = r.getRenderTarget(); if (!p._allocateTargets || !p._compileMaterial) return;
  p._setSize(256); const t = p._allocateTargets(); r.setRenderTarget(t); p.compileEquirectangularShader(); for (const m of [p._blurMaterial, p._ggxMaterial]) if (m) r.compile(new T.Mesh(p._lodMeshes[0].geometry, m), new T.OrthographicCamera()); r.setRenderTarget(was); t.dispose();
}
const shrink = (() => { const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D s;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++)c+=min(textureLod(s,v+vec2(float(i%2)-.5,float(i/2)-.5)/vec2(2048.,1024.),0.),vec4(200.));gl_FragColor=c*.25;}' }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m), s = new T.Scene(); q.frustumCulled = false; s.add(q); return { m, s, c: new T.Camera() }; })();
/** Everything one dimension owns: its scenery, people, colliders and things to do. */
export class World {
  root = new T.Group(); kit = new Kit(this.root); actors: Actor[] = []; items: Item[] = []; cols: Col[] = []; /** Solid things that move by themselves and are not people. */ bodies: Body[] = []; tick: ((dt: number, t: number) => void)[] = [];
  /** What there is to ride here. */ ride?: Ride; /** The same, made ahead for the first visit. */ board?: Board; /** Which board it is, where there are wheels or none at all. */ deck?: Skin; ramps: Ramp[] = []; rails: Rail[] = []; rings: Ring[] = []; /** Its picture from above, once taken. */ aerial?: HTMLCanvasElement; mirror?: Mirror; ground: (x: number, z: number) => number = () => 0; bound: (p: T.Vector3) => void = () => {};
  spawn = { x: 0, z: 0, yaw: Math.PI }; cam: { dist: number; h: number; pitch: number; fov: number; /** How far the camera climbs over the visitor's head when it looks up at the sky. */ up?: number } = { dist: 4.8, h: 1.5, pitch: .12, fov: 58 }; shots: Shot[] = []; gate?: { x: number; z: number; yaw: number }; mood: Mood = { music: 'station' }; air?: Air; tone: Look = {}; phys!: Physics; stepOn: (x: number, z: number) => Step | undefined = () => undefined; plan: Plan = { r: 22 }; /** Where the camera starts on arrival: how far behind, above and beside. */ crane: [number, number, number] = [20, 11, 5];
  sun?: T.DirectionalLight; fog?: T.FogExp2; env = 1; exposure = 1; sat = 0; bloom = 1; gravity = 1; bg?: T.Texture; envTex?: T.Texture; envRT?: T.WebGLRenderTarget; /** The first world opens without waiting for the physics engine to arrive. */ late = false; far = 1600; arrivals: Record<string, { x: number; z: number; yaw: number }> = {}; loads: Promise<unknown>[] = []; sky?: T.WebGLRenderTarget;
  /** The true outline of the scenery, on top of `cols`. */ hard?: Hard; lamps?: Lamps; sift?: Sift; baked?: Baked; lean?: Lean; /** Round rooms that can only be seen from some places. What stands in one, or is marked with its name, is left out from everywhere else. */ rooms: Record<string, { x: number; z: number; r: number; sees: (eye: T.Vector3) => boolean }> = {}; /** Trees, which turn into pictures of themselves far away. */ grove = new Grove(this); hurry = true; private since = 0;
  constructor(public g: Game, public id: string) { this.phys = new Physics(this); }

  /** Called between the parts of a build: lets frames through, so a world can be made while another is played in. */
  async rest() {
    const g = this.g; if (performance.now() - this.since < (this.hurry && (!g.w || LITE.on) ? 40 : this.hurry ? 24 : g.veiled ? 18 : 4)) return;
    while (!this.hurry && !this.g.free) await new Promise((f) => setTimeout(f, 200));
    do { if (this.hurry) await soon(); else await new Promise<void>((f) => { const x = setTimeout(f, 400); requestAnimationFrame(() => { clearTimeout(x); setTimeout(f, 0); }); }); } while (this.g.urgent && this.g.urgent !== this.id);
    // on show, the next piece waits until the card has caught up with the last one, or the picture would wait with it
    if (!this.hurry && !this.g.veiled) { const gl = this.g.r.getContext() as WebGL2RenderingContext, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (s) { for (let i = 0; i < 60; i++) { await new Promise<void>((f) => requestAnimationFrame(() => setTimeout(f, 0))); if (i > 0 && gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; } gl.deleteSync(s); } }
    own(this.id); this.since = performance.now();
  }
  /** The same for work on the world that is being walked in: a few milliseconds of it in a frame. */
  async breathe() { if (performance.now() - this.since < 2) return; await new Promise((f) => requestAnimationFrame(() => setTimeout(f, 0))); this.since = performance.now(); }
  /** A photographed sky that also lights the world. */
  async hdr(name: string, o: Hdr & { light?: boolean } = {}) { await this.rest(); this.sky = await hdrSky(this.g.r, name, o); await this.rest(); this.bg = this.sky.texture; if (o.light !== false) this.lightFrom(this.sky.texture); }
  /** The light of a sky, at the one size every world uses. */
  private lightFrom(t: T.Texture) { this.glow = () => this.shine(t); }
  private shine(t: T.Texture) { if (LITE.on) { const s = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(5, 32, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { s: { value: t } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform sampler2D s;void main(){vec3 n=normalize(d);vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5);vec4 c=vec4(0.);for(int i=0;i<9;i++)c+=min(textureLod(s,u+(vec2(float(i%3),float(i/3))-1.)*vec2(.004,.008),0.),vec4(24.));gl_FragColor=c/9.;}' })); s.add(m); return this.around(s); } const r = this.g.r, rt = new T.WebGLRenderTarget(1024, 512, { type: T.HalfFloatType, depthBuffer: false }), was = r.getRenderTarget(); r.setRenderTarget(rt); shrink.m.uniforms.s.value = t; r.render(shrink.s, shrink.c); r.setRenderTarget(was); rt.texture.mapping = T.EquirectangularReflectionMapping; this.envTex = (this.envRT = soften(r).fromEquirectangular(rt.texture)).texture; rt.dispose(); }
  setSky(s: SkySpec, stars = 0, w = 2048) {
    this.sky = bakeSky(this.g.r, s, w); this.bg = this.sky.texture; this.lightFrom(this.sky.texture);
    if (stars) this.root.add(starField(stars));
  }
  /** Lights the scene from a small stand-in room instead of the sky, for interiors. */
  /** The light from all round boiled down to nine numbers, which cost a surface next to nothing. */
  private async around(s: T.Scene) { const rt = new T.WebGLCubeRenderTarget(16, { type: T.HalfFloatType }), c = new T.CubeCamera(.1, 60, rt), r = this.g.r, clear = r.autoClear; r.autoClear = true; c.update(r, s); r.autoClear = clear; const p = await LightProbeGenerator.fromCubeRenderTarget(r, rt); this.probe.sh.copy(p.sh); this.probe.intensity = this.env; rt.dispose(); s.traverse((o: any) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
  private probe = new T.LightProbe();
  setEnv(fill: (s: T.Scene) => void, blur = .03) { const s = new T.Scene(); fill(s); this.glow = () => { if (LITE.on) return this.around(s); this.envTex = (this.envRT = soften(this.g.r).fromScene(s, Math.min(blur, .038))).texture; }; }
  /** Works out the light of the sky or the room. Left until the world is built, when the shaders for it are ready. */
  private glow: () => void | Promise<void> = () => {};
  setSun(color: string, k: number, dir: [number, number, number], amb = 0, ambC = '#ffffff') {
    const l = (this.sun = new T.DirectionalLight(color, k)); l.userData.dir = new T.Vector3(...dir).normalize(); l.castShadow = true; const S = this.g.q.shadow; l.shadow.mapSize.set(S, S);  const c = l.shadow.camera, e = 34; c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 160; l.shadow.bias = -.0004; l.shadow.normalBias = .05; l.shadow.radius = 3;
    this.root.add(l, l.target); if (amb) this.root.add(new T.AmbientLight(ambC, amb));
  }
  hemi(top: string, low: string, k: number) { this.root.add(new T.HemisphereLight(top, low, k)); }
  point(c: string, k: number, x: number, y: number, z: number, dist = 14) { const l = new Lamp(c, k, dist); l.position.set(x, y, z); this.root.add(l); return l; }
  spot(c: string, k: number, p: [number, number, number], to: [number, number, number], a = .5, dist = 40) { const l = new T.SpotLight(c, k, dist, a, .7, 2); l.position.set(...p); l.target.position.set(...to); this.root.add(l, l.target); return l; }
  mirrorAt(y = 0) { return (this.mirror = new Mirror(y)); }

  box(x: number, z: number, w: number, d: number, ry = 0, h = 99) { this.cols.push({ x, z, w, d, ry, h }); }
  circle(x: number, z: number, r: number, h = 99) { this.cols.push({ x, z, r, h }); }

  /** Places a model; returns its group at once and fills it when loaded. */
  put(name: string, x: number, y: number, z: number, h?: number, ry = 0, o: { by?: 'y' | 'max'; col?: number; each?: (m: any) => void; cast?: boolean; sss?: string } = {}) {
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; this.root.add(g); const c = o.col ? { x, z, r: o.col, h: y + (h ?? 2) } : null; if (c) this.cols.push(c);
    this.loads.push(spawnModel(name, h, o.by).then(async (v) => { await this.rest(); return v; }).then(({ root, clips, size }) => { /* as tall as it turns out to be, so that nobody stands on air over it */ if (c) c.h = y + size.y; root.traverse((m: any) => { if (m.isMesh) { for (const x of [m.material].flat()) if (x.isMeshStandardMaterial) rich(x, { own: true, scale: .5, bump: .12, stain: .18, rough: .2, ...(o.sss ? { sss: o.sss, glow: .5 } : {}) }); if (o.cast === false) m.castShadow = false; o.each?.(m); } }); g.add(root); if (clips.length) { const mx = new T.AnimationMixer(root); mx.clipAction(clips.find((c) => /idle|swim|flying/i.test(c.name)) ?? clips[0]).play(); this.tick.push((dt) => mx.update(dt)); } g.userData.ready = true; }));
    return g;
  }
  actor(s: ActorSpec) { const a = new Actor(s); this.actors.push(a); this.root.add(a.root); a.onGround = s.bob ? undefined : (x, z) => this.ground(x, z); a.solid = (p) => this.collide(p, .3); this.loads.push(a.load()); return a; }
  /** Someone to talk to. `say` may be lines, or a function for something special. */
  person(id: string, name: string, role: string, s: ActorSpec, say: string[] | (() => void), more?: { label: string; run: () => void }[], verb = 'Talk to', voice?: Voice) {
    const a = this.actor(s); a.voice = voice ?? voiceOf(name, s.model, s.h);
    this.items.push({ id, name, verb, at: a.root.position, r: 2.6, actor: a, top: (s.h ?? 1.75) + .35, run: () => { if (typeof say === 'function') return say(); this.g.ui.talk(name, role, say, more, a, a.voice); } });
    return a;
  }
  item(id: string, name: string, verb: string, x: number, z: number, run: () => void, o: { y?: number; r?: number; stop?: boolean; top?: number; see?: T.Vector3; from?: T.Vector3 } = {}) { const i: Item = { see: o.see, from: o.from, id, name, verb, at: new T.Vector3(x, o.y ?? this.ground(x, z), z), r: o.r ?? 2.6, run, stop: o.stop, top: o.top ?? 1.9 }; this.items.push(i); return i; }

  /** An image as a lit screen. */
  screen(url: string, w: number, h: number, k = 1.25, fit: 'cover' | 'contain' = 'cover') {
    const m = new T.MeshBasicMaterial({ color: new T.Color(k, k, k), toneMapped: false }), t = texture(url, true, (q) => {
      const im = q.image as HTMLImageElement, a = im.width / im.height, b = w / h, c = q.clone(); c.needsUpdate = true;
      if (fit === 'cover') { if (a > b) { c.repeat.x = b / a; c.offset.x = (1 - c.repeat.x) / 2; } else { c.repeat.y = a / b; c.offset.y = 1 - c.repeat.y; } } else mesh.scale.set(a > b ? 1 : a / b, a > b ? b / a : 1, 1);
      m.map = c; m.needsUpdate = true; }); void t;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m); return mesh;
  }
  sign(lines: (string | Line)[], w: number, h: number, x: number, y: number, z: number, ry = 0, o: Parameters<typeof signMesh>[3] = {}) { const m = signMesh(lines, w, h, o); m.position.set(x, y, z); m.rotation.y = ry; this.root.add(m); return m; }

  /** A gate to another dimension: frame, wormhole, name and the crossing itself. */
  portal(to: string, x: number, z: number, ry = 0, o: { r?: number; frame?: 'steel' | 'stone' | 'none'; y?: number; label?: boolean } = {}) {
    const d = this.g.def(to), r = o.r ?? 1.65, y = o.y ?? this.ground(x, z), g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; this.root.add(g);
    const hole = wormhole(`/world/still/${to}.webp`, d.tint, r * .94); hole.position.y = r + .5; g.add(hole); const k = new Kit(g), cy = r + .5;
    if (o.frame !== 'none') {
      const steel = o.frame === 'stone' ? std({ ...surface('medieval_blocks_02', 2.4), color: '#b9b2a6' }) : std({ ...panels({ base: '#4a5058', tile: 3, seed: 9, metal: .85, rough: .38 }) }), lit = glow(d.tint, 2.6), N = 14;
      for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, R = r * 1.22; k.box(steel, r * .47, r * .3, .62, Math.sin(a) * R, cy + Math.cos(a) * R - r * .15, 0, 0, 0, -a); if (i % 2) k.box(lit, r * .2, .05, .66, Math.sin(a) * (R + .02), cy + Math.cos(a) * (R + .02) - .025, 0, 0, 0, -a); }
      k.geo(lit, new T.TorusGeometry(r * 1.05, .022, 8, 64), 0, cy, .28); k.geo(lit, new T.TorusGeometry(r * 1.05, .022, 8, 64), 0, cy, -.28);
      k.box(steel, r * 2, .34, 1.5, 0, 0, 0); k.box(steel, r * 2.6, .16, 2.2, 0, 0, 0);
    }
    k.flush(); const l = new Lamp(d.tint, 16, 9); l.position.set(0, cy, 1.2); g.add(l);
    if (o.label !== false) { const s = signMesh([{ t: d.name, s: 112, f: 'Epic Pro', w: 400 }, { t: d.page, s: 64, c: d.tint, w: 700 }], 3.4, .86, { k: 1.5 }); s.position.set(0, cy + r * 1.5 + .45, 0); g.add(s); }
    this.items.push({ id: 'gate-' + to, name: d.name, verb: 'Enter', at: g.position, r: 3, portal: to, top: cy + .2, run: () => this.g.travel(to) });
    const gate = { x, z, ry }; this.arrivals[to] = { x: x + Math.sin(ry) * OUT, z: z + Math.cos(ry) * OUT, yaw: ry };
    this.tick.push((dt) => { const p = this.g.player.pos, q = Math.hypot(p.x - gate.x, p.z - gate.z); const u = (hole.material as T.ShaderMaterial).uniforms.near; u.value += ((q < 4 ? 1 : 0) - u.value) * clamp(dt * 4); if (q < 1.05 && Math.abs(p.y - y) < 2 && this.g.mode === 'play') this.g.travel(to); });
    return g;
  }
  /** Something loose that can be pushed, kicked and thrown. */
  toy(o: T.Object3D, shape: Shape, opt: { mass?: number; bounce?: number; sound?: string; float?: number } = {}) { this.phys.add(o, shape, opt); return o; }
  async done() { const hard = Hard.of(this.id); await Promise.all(this.loads); this.hard = await hard; await this.rest(); await this.kit.settle(() => this.rest()); if (!this.late) await this.phys.start(); await this.rest(); if (LITE.on) this.root.add(this.probe); else await softReady(this.g.r); await this.glow(); await this.rest(); }
  /** The ramp underfoot, how high it is there and how steep. */
  rampAt(x: number, z: number, y: number) {
    let best: { r: Ramp; h: number; s: number } | null = null; for (const r of this.ramps) { const s = Math.sin(r.ry), c = Math.cos(r.ry), dx = x - r.x, dz = z - r.z, d = dx * s + dz * c; if (d < 0 || d > r.L || Math.abs(dx * c - dz * s) > r.w / 2) continue; const h = r.y + r.h(d); if (h > y + .62 || (best && best.h >= h)) continue; const a = Math.max(0, d - .08), b = Math.min(r.L, d + .08); best = { r, h, s: (r.h(b) - r.h(a)) / (b - a) }; } return best;
  }
  /** The height underfoot: the ground, or the top of anything low enough to step or jump onto. */
  floor(x: number, z: number, y: number) {
    let h = this.ground(x, z); for (const c of this.cols) { if (c.h === undefined || c.h > y + .42 || c.h <= h || c.h > 90) continue; if ('r' in c) { if (Math.hypot(x - c.x, z - c.z) < c.r + .12) h = c.h; } else { const a = c.ry ?? 0, s = Math.sin(a), q = Math.cos(a), dx = x - c.x, dz = z - c.z; if (Math.abs(dx * q - dz * s) < c.w / 2 + .12 && Math.abs(dx * s + dz * q) < c.d / 2 + .12) h = c.h; } } if (this.ramps.length) { const q = this.rampAt(x, z, y); if (q && q.h > h) h = q.h; } return h;
  }
  /** The top of a rail under the boots of somebody who has come down on it, or nothing. */
  perch(x: number, z: number, y: number) { let h = -Infinity; for (const r of this.rails) { const q = along(r, x, z); if (q.d < r.r + .14 && y > q.y - OVER && q.y > h) h = q.y; } return h; }
  /** `head` is for somebody in a helmet, which is wider than the shoulders under it: anything that reaches up to it is kept that much further off. `whole` is the middle of something long that `p` is only one end of, so that no rail comes to lie across it. */
  collide(p: T.Vector3, feet = .34, head = feet, whole?: T.Vector3) {
    for (const c of this.cols) {
      if (c.h !== undefined && p.y > c.h - .43) continue; const rad = c.h === undefined || c.h > p.y + .86 ? head : feet;
      if ('r' in c) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + rad; if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } }
      else { const a = c.ry ?? 0, s = Math.sin(a), q = Math.cos(a), dx = p.x - c.x, dz = p.z - c.z, lx = dx * q - dz * s, lz = dx * s + dz * q, hx = c.w / 2 + rad, hz = c.d / 2 + rad; if (Math.abs(lx) < hx && Math.abs(lz) < hz) { const ox = hx - Math.abs(lx), oz = hz - Math.abs(lz); let nx = lx, nz = lz; if (ox < oz) nx = Math.sign(lx || 1) * hx; else nz = Math.sign(lz || 1) * hz; p.x = c.x + nx * q + nz * s; p.z = c.z - nx * s + nz * q; } }
    }
    // rails: solid from the side, and out of the way of whoever jumps onto them or over them. Coming down beside one eases the visitor off it
    for (const r of this.rails) {
      const q = along(r, p.x, p.z), m = r.r + feet; if (q.d >= m || p.y > q.y - OVER || p.y < q.y - r.r * 2 - TALL) continue; const nx = (r.b.z - r.a.z) / q.l, nz = (r.a.x - r.b.x) / q.l, side = (at: T.Vector3) => (at.x - r.a.x) * nx + (at.z - r.a.z) * nz, s = side(p), w = whole && beside(r, whole) ? side(whole) : s;
      if (s * w < 0 || q.d < 1e-4) { const by = Math.sign(w || 1) * Math.min(m + q.d, .16); p.x += nx * by; p.z += nz * by; } else { const by = Math.min(m - q.d, .16) / q.d; p.x += (p.x - q.x) * by; p.z += (p.z - q.z) * by; }
    }
    for (const r of this.ramps) { const s = Math.sin(r.ry), c = Math.cos(r.ry), dx = p.x - r.x, dz = p.z - r.z, d = dx * s + dz * c, l = dx * c - dz * s, rad = r.y + r.h(clamp(d, 0, r.L)) > p.y + .86 ? head : feet, W = r.w / 2 + rad * .6; if (d < 0 || d > r.L + rad * .6 || Math.abs(l) > W || r.y + r.h(Math.min(d, r.L)) < p.y + .6) continue; const back = r.L + rad * .6 - d, side = W - Math.abs(l); if (back < side) { p.x += s * back; p.z += c * back; } else { const k = Math.sign(l || 1) * side; p.x += c * k; p.z -= s * k; } }
    if (head > feet) this.hard?.push(p, head - .04); this.bound(p);
  }
  blocked(p: T.Vector3) {
    for (const c of this.cols) { if (c.h !== undefined && p.y > c.h) continue; if ('r' in c) { if (c.r > .6 && Math.hypot(p.x - c.x, p.z - c.z) < c.r) return true; } else { const a = c.ry ?? 0, s = Math.sin(a), q = Math.cos(a), dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx * q - dz * s) < c.w / 2 && Math.abs(dx * s + dz * q) < c.d / 2) return true; } }
    return false;
  }
}
