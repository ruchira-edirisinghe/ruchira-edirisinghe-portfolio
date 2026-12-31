import * as T from 'three';
import { clear as clearAir } from './haze';
import { LITE } from './lite';
import type { Game } from './game';
import type { World } from './world';

/**
 * Trees far away are pictures of themselves. Each one is photographed where it
 * stands, in its own light, from every side it can be seen from; from then on a
 * single card turned towards the camera stands in for it whenever it is so far
 * off that nobody could tell. All cards of a world are one draw.
 */
export interface Tree { parts: T.Mesh[]; box: T.Box3; c: T.Vector3; r: number; first: number; n: number; a0: number; da: number; far: number; away: boolean }
const LAY = 9, COLS = 16, V = new T.Vector3(), HALF = new T.OrthographicCamera(-1, 1, 1, -1, .1, 200); HALF.layers.set(LAY);
const copy = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D s;void main(){vec4 c=texture2D(s,v);gl_FragColor=vec4(sqrt(clamp(c.rgb/max(c.a,.02)/4.,0.,1.)),c.a);}' });
const flat = new T.Scene(); { const q = new T.Mesh(new T.PlaneGeometry(2, 2), copy); q.frustumCulled = false; flat.add(q); }

export class Grove {
  trees: Tree[] = []; private atlas?: T.WebGLRenderTarget; private shot?: T.WebGLRenderTarget; private cards?: T.Mesh; private at = 0; private view = 0; private i = 0; private rows = 1; private tile = 0; done = false; private D!: T.InstancedBufferAttribute;
  constructor(private w: World) {}
  add(parts: T.Mesh[]) { const g = new T.Group(); g.add(...parts); for (const p of parts) p.userData.size ??= 3; this.w.root.add(g); this.trees.push({ parts, box: new T.Box3(), c: new T.Vector3(), r: 0, first: 0, n: 0, a0: 0, da: 0, far: 0, away: false }); }
  /** Works out from which sides each tree can be seen and how far off it may become a card. */
  private plan(g: Game) {
    const { w } = this, [x, z] = w.plan.at ?? [0, 0], R = w.plan.r + 6; this.tile = g.small ? 96 : 160; const px = g.px; let n = 0;
    for (const t of this.trees) { t.box.makeEmpty(); for (const p of t.parts) { p.updateWorldMatrix(true, false); const b = (p as any).isInstancedMesh ? ((p as any).boundingBox ?? ((p as any).computeBoundingBox(), (p as any).boundingBox)) : (p.geometry.boundingBox ?? (p.geometry.computeBoundingBox(), p.geometry.boundingBox)); t.box.union(b.clone().applyMatrix4(p.matrixWorld)); } t.box.getCenter(t.c); const s = t.box.getSize(V); t.r = Math.max(Math.hypot(s.x, s.z), s.y) / 2; t.far = Math.max(46, px * t.r * 2 / (this.tile * .9)) * (LITE.on ? .62 : 1); const d = Math.hypot(t.c.x - x, t.c.z - z); if (d + R < t.far + 4) { t.n = 0; continue; }
      if (d < R * 1.08) { t.n = 12; t.a0 = 0; t.da = Math.PI / 6; } else { const h = Math.asin(R / d); t.n = Math.max(3, Math.ceil(h * 2 / .45) + 1); t.a0 = Math.atan2(x - t.c.x, z - t.c.z) - h; t.da = h * 2 / (t.n - 1); } t.first = n; n += t.n; }
    if (!n) { this.done = true; return; } this.rows = Math.ceil(n / COLS); this.atlas = new T.WebGLRenderTarget(COLS * this.tile, this.rows * this.tile, { depthBuffer: false, generateMipmaps: false }); this.shot = new T.WebGLRenderTarget(this.tile * 2, this.tile * 2, { type: T.HalfFloatType }); w.root.traverse((o: any) => { if (o.isLight) o.layers.enable(LAY); });
  }
  /** Takes a picture each frame until there is one of everything. */
  private take(g: Game) {
    const r = g.r, sc = g.scene, bg = sc.background, was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, col = r.getClearColor(new T.Color()), al = r.getClearAlpha(), clear = r.autoClear; sc.background = null; r.shadowMap.autoUpdate = false; r.setClearColor('#000', 0); r.autoClear = true;
    for (let k = 0; k < 1 && this.at < this.trees.length; ) { const t = this.trees[this.at]; if (this.view >= t.n) { this.at++; this.view = 0; continue; } const a = t.a0 + t.da * this.view, s = t.box.getSize(V), W = Math.hypot(s.x, s.z) / 2, H = s.y / 2; HALF.left = -W; HALF.right = W; HALF.top = H; HALF.bottom = -H; HALF.far = W * 2 + 24; HALF.updateProjectionMatrix(); HALF.position.set(t.c.x + Math.sin(a) * (W + 10), t.c.y, t.c.z + Math.cos(a) * (W + 10)); HALF.lookAt(t.c); HALF.updateMatrixWorld();
      const m = t.parts.map((p) => p.layers.mask); t.parts.forEach((p) => p.layers.set(LAY)); r.setRenderTarget(this.shot!); r.clear(); clearAir(() => r.render(sc, HALF)); t.parts.forEach((p, i) => (p.layers.mask = m[i])); const n = t.first + this.view, q = this.tile, A = this.atlas!; copy.uniforms.s.value = this.shot!.texture; A.viewport.set(n % COLS * q, Math.floor(n / COLS) * q, q, q); A.scissor.copy(A.viewport); A.scissorTest = true; r.autoClear = false; r.setRenderTarget(A); r.render(flat, g.cam); r.autoClear = true; this.view++; k++; }
    sc.background = bg; r.shadowMap.autoUpdate = auto; r.setClearColor(col, al); r.autoClear = clear; r.setRenderTarget(was); if (this.at >= this.trees.length) this.stand(g);
  }
  /** One draw for all the cards: which are up is one number each. */
  private stand(_: Game) {
    this.done = true; this.shot!.dispose(); const L = this.trees.filter((t) => t.n), g = new T.InstancedBufferGeometry(), p = new T.PlaneGeometry(2, 2); g.setIndex(p.index); g.setAttribute('position', p.attributes.position); g.instanceCount = L.length; const f = (n: number, w: (t: Tree) => number[]) => new T.InstancedBufferAttribute(new Float32Array(L.flatMap(w)), n);
    g.setAttribute('iC', f(3, (t) => t.c.toArray())); g.setAttribute('iS', f(2, (t) => { const s = t.box.getSize(V); return [Math.hypot(s.x, s.z) / 2, s.y / 2]; })); g.setAttribute('iV', f(4, (t) => [t.first, t.n, t.a0, t.da])); g.setAttribute('iD', (this.D = f(1, () => [0]))); this.D.setUsage(T.DynamicDrawUsage);
    const m = new T.ShaderMaterial({ fog: true, side: T.DoubleSide, uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), s: { value: null }, G: { value: new T.Vector3(COLS, this.rows, .5 / this.tile) } }, vertexShader: `#include <common>
      #include <fog_pars_vertex>
      attribute vec3 iC;attribute vec2 iS;attribute vec4 iV;attribute float iD;uniform vec3 G;varying vec2 vA,vB;varying float vM;
      void main(){vec2 d=cameraPosition.xz-iC.xz;float l=max(length(d),1e-3);d/=l;float a=atan(d.x,d.y),n=iV.y,all=step(6.28,iV.w*n+.01),f=mod(a-iV.z+PI2*2.,PI2)/iV.w;if(all<.5)f=f>n-1.+(PI2/iV.w-n+1.)*.5?0.:min(f,n-1.);float i0=floor(f),i1=all>.5?mod(i0+1.,n):min(i0+1.,n-1.);i0=mod(i0,n);vM=smoothstep(.2,.8,fract(f));
      vec2 u=clamp(position.xy*.5+.5,G.z,1.-G.z);i0+=iV.x;i1+=iV.x;vA=(vec2(mod(i0,G.x),floor(i0/G.x))+u)/G.xy;vB=(vec2(mod(i1,G.x),floor(i1/G.x))+u)/G.xy;
      vec4 mvPosition=viewMatrix*vec4(iC+vec3(d.y,0.,-d.x)*position.x*iS.x+vec3(0.,position.y*iS.y,0.),1.);gl_Position=iD>.5?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);
      #include <fog_vertex>
      }`, fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      uniform sampler2D s;varying vec2 vA,vB;varying float vM;void main(){vec4 a=texture2D(s,vA),b=texture2D(s,vB);vec4 c=mix(vec4(a.rgb*a.a,a.a),vec4(b.rgb*b.a,b.a),vM);if(c.a<.42)discard;c.rgb/=c.a;gl_FragColor=vec4(c.rgb*c.rgb*4.,1.);
      #include <fog_fragment>
      }` }); m.uniforms.s.value = this.atlas!.texture;
    const o = (this.cards = new T.Mesh(g, m)); o.frustumCulled = false; o.layers.enable(1); this.w.root.add(o); this.trees.filter((t) => t.n).forEach((t, i) => (t.first = i));
  }
  /** Has the shaders for its pictures made ahead: a picture is not the screen, so they are others than those the trees are drawn with. */
  warm(r: T.WebGLRenderer, compile: (o: T.Object3D) => void) { if (!this.trees.length) return; const was = r.getRenderTarget(), a = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType }), b = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }); if (LITE.on) { r.setRenderTarget(a); for (const q of new Set(this.trees.map((t) => t.parts[0].parent!))) compile(q); } r.setRenderTarget(b); r.compile(flat, HALF); r.setRenderTarget(was); a.dispose(); b.dispose(); }
  tick(g: Game) {
    const on = g.opt.cards; if (!this.trees.length) return; if (!this.done) { if (!on || g.mode === 'dive' || g.frames < 20) return; if (!this.atlas) this.plan(g); if (!this.done) this.take(g); return; } if (!this.cards) return;
    for (let k = Math.ceil(this.trees.length / 6); k > 0; k--) { this.i = (this.i + 1) % this.trees.length; const t = this.trees[this.i]; if (!t.n) continue; const d = Math.hypot(g.cam.position.x - t.c.x, g.cam.position.z - t.c.z), away = on && d > t.far + (t.away ? -2 : 2); if (away !== t.away) this.turn(t, away); }
  }
  private turn(t: Tree, away: boolean) { t.away = away; for (const p of t.parts) { p.userData.away = away; p.layers.mask = away ? 0 : 3; } this.D.setX(t.first, away ? 1 : 0); this.D.needsUpdate = true; }
  get up() { return this.trees.filter((t) => t.away).length; }
  dispose() { this.atlas?.dispose(); this.shot?.dispose(); }
}
