import * as T from 'three';
import type { World } from './world';
import { patch, rnd, worldPos, TAU } from './kit';

/** Floating specks: dust, embers, snow, fireflies, rain. All motion is in the shader. */
export function motes(o: { n?: number; box: [number, number, number]; at?: [number, number, number]; color?: string; size?: number; speed?: [number, number, number]; sway?: number; k?: number; blink?: number; seed?: number }) {
  const { n = 400, box, at = [0, 0, 0], color = '#ffffff', size = 0.05, speed = [0, .1, 0], sway = .4, k = 1, blink = 0, seed = 1 } = o, R = rnd(seed);
  const p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([R() * box[0], R() * box[1], R() * box[2]], i * 3); s[i] = R(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { t: { value: 0 }, h: { value: 1000 }, c: { value: new T.Color(color).multiplyScalar(k) }, bx: { value: new T.Vector3(...box) }, at: { value: new T.Vector3(...at) }, sp: { value: new T.Vector3(...speed) }, z: { value: size }, sw: { value: sway }, bl: { value: blink } },
    vertexShader: `attribute float s;uniform float t,h,z,sw,bl;uniform vec3 bx,at,sp;varying float vA;void main(){vec3 p=position+sp*t*(.6+s*.8);p.x+=sin(t*(.4+s)+s*40.)*sw;p.z+=cos(t*(.3+s)+s*70.)*sw;p=mod(p,bx)-bx*vec3(.5,0.,.5)+at;
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(z*(.5+s)*h/-v.z,0.,40.);float e=smoothstep(.3,1.6,-v.z);vA=e*mix(1.,.5+.5*sin(t*(1.+s*3.)+s*90.),bl);}`,
    fragmentShader: 'varying float vA;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*vA*pow(max(1.-d,0.),1.6),1.);}' });
  const o3 = new T.Points(g, m); o3.frustumCulled = false; o3.renderOrder = 6;
  o3.onBeforeRender = (r) => { m.uniforms.t.value = performance.now() / 1000; m.uniforms.h.value = r.domElement.height * .9; };
  return o3;
}

/** A soft light cone, for lamps and stage light. */
export function beam(h: number, r0: number, r1: number, color: string, k = .35) {
  const g = new T.CylinderGeometry(r0, r1, h, 28, 1, true); g.translate(0, -h / 2, 0);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying vec3 vN,vV;varying float y;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);vV=-p.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 vN,vV;varying float y;uniform vec3 c;void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),2.2);gl_FragColor=vec4(c*f*y*y,1.);}' });
  const o = new T.Mesh(g, m); o.renderOrder = 5; return o;
}

/** Flame sprite for candles, lamps and fires. */
export function flames(pts: [number, number, number][], size = .16, color = '#ffb45a') {
  const p = new Float32Array(pts.flat()), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 1000 }, z: { value: size }, c: { value: new T.Color(color) } },
    vertexShader: 'uniform float t,h,z;varying float s;void main(){s=fract(position.x*7.1+position.z*3.7);vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(z*3.*h/-v.z,2.,220.);}',
    fragmentShader: `varying float s;uniform float t;uniform vec3 c;void main(){vec2 p=(gl_PointCoord-.5)*2.;p.y=-p.y;float f=.85+.15*sin(t*11.+s*60.)*sin(t*7.3+s*20.);p.x+=sin(t*6.+s*50.+p.y*3.)*.05*(p.y+1.);
      float w=.22*smoothstep(.62,-.25,p.y);float core=smoothstep(w,w*.2,abs(p.x))*smoothstep(-.34,-.2,p.y)*smoothstep(.62*f,.2,p.y);float halo=exp(-dot(p,p)*5.)*.32*f;gl_FragColor=vec4(c*halo+mix(c,vec3(1.,.95,.8),core)*core*4.*f,1.);}` });
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 6;
  o.onBeforeRender = (r) => { m.uniforms.t.value = performance.now() / 1000; m.uniforms.h.value = r.domElement.height * .9; };
  return o;
}

/** Instanced copies of one geometry with a matrix (and colour) each. */
export function scatter(g: T.BufferGeometry, m: T.Material, mats: T.Matrix4[], colors?: T.Color[], cast = true, o: { near?: number; size?: number; cell?: number } = {}): T.Object3D {
  // in patches, so the ones out of sight cost nothing
  const b = new T.Box3(), v = new T.Vector3(); mats.forEach((x) => b.expandByPoint(v.setFromMatrixPosition(x))); const s = b.getSize(v).clone(), side = Math.max(o.cell ?? 24, Math.max(s.x, s.z) / 7), cells = new Map<string, number[]>();
  mats.forEach((x, i) => { const e = x.elements, k = mats.length < 12 ? '' : Math.floor((e[12] - b.min.x) / side) + ',' + Math.floor((e[14] - b.min.z) / side); (cells.get(k) ?? cells.set(k, []).get(k)!).push(i); });
  const all = [...cells.values()].map((l) => { const q = new T.InstancedMesh(g, m, l.length); l.forEach((i, j) => { q.setMatrixAt(j, mats[i]); if (colors?.[i]) q.setColorAt(j, colors[i]); }); q.castShadow = cast; q.receiveShadow = true; q.computeBoundingSphere(); if (o.near) q.userData.near = o.near; if (o.size) q.userData.size = o.size; return q; });
  if (all.length === 1) return all[0]; const grp = new T.Group(); if (all.length) grp.add(...all); return grp;
}
/** Plants a tree at every matrix; far away each becomes a picture of itself. */
export function plant(w: World, root: T.Object3D, mats: T.Matrix4[]) {
  root.updateMatrixWorld(true); const L: T.Mesh[] = []; root.traverse((o: any) => { if (o.isMesh) L.push(o); });
  for (const m of mats) w.grove.add(L.map((o) => { const q = new T.Mesh(o.geometry, o.material); q.matrixAutoUpdate = false; q.matrix.copy(m).multiply(o.matrixWorld); q.castShadow = q.receiveShadow = true; return q; }));
}

/** Makes leaves, flags and grass move with the wind. */
export const sway = <M extends T.Material>(m: M, amt = .06, from = 0) => patch(m, `sw${amt}_${from}`, (s) => {
  s.uniforms.uT = { value: 0 }; (m as any).userData.tick = s.uniforms.uT; ticks.add(s.uniforms.uT);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
  {vec3 wq=(modelMatrix*vec4(transformed,1.)).xyz;
  #ifdef USE_INSTANCING
  wq=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
  #endif
  float hh=max(transformed.y-${from.toFixed(2)},0.);transformed.x+=sin(uT*1.4+wq.x*.35+wq.z*.2)*hh*${amt.toFixed(3)};transformed.z+=cos(uT*1.1+wq.z*.4)*hh*${(amt * .6).toFixed(3)};}`);
}) as M;
export const ticks = new Set<{ value: number }>();

/** Lit windows drawn over any wall whose texture coordinates are in metres. */
export const windows = <M extends T.Material>(m: M, o: { w?: number; h?: number; lit?: number; warm?: string; cool?: string; k?: number; strip?: boolean } = {}) => {
  const { w = 2.6, h = 3.3, lit = .55, warm = '#ffc27a', cool = '#a9d4ff', k = 1.6, strip = false } = o;
  const c = (x: string) => { const q = new T.Color(x); return `vec3(${q.r.toFixed(3)},${q.g.toFixed(3)},${q.b.toFixed(3)})`; };
  return patch(m, `win${JSON.stringify(o)}`, (s) => {
    worldPos(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wUv;varying vec3 wNo;').replace('#include <uv_vertex>', '#include <uv_vertex>\nwUv=uv;wNo=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 wUv;varying vec3 wNo;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 wc=wUv/vec2(${w.toFixed(2)},${h.toFixed(2)});vec2 wi=floor(wc),wf=fract(wc);float side=step(abs(wNo.y),.5);
      vec2 aa=fwidth(wc)*1.2;float wm=${strip ? 'smoothstep(.2-aa.y,.2+aa.y,wf.y)*smoothstep(.86+aa.y,.86-aa.y,wf.y)' : 'smoothstep(.16-aa.x,.16+aa.x,wf.x)*smoothstep(.84+aa.x,.84-aa.x,wf.x)*smoothstep(.22-aa.y,.22+aa.y,wf.y)*smoothstep(.86+aa.y,.86-aa.y,wf.y)'}*side;
      wm*=mix(1.,.55,clamp(max(aa.x,aa.y)*1.4,0.,1.));float hs=h21(wi+floor(vWp.xz*.013)*7.);float on=step(1.-${lit.toFixed(2)},hs);
      roughnessFactor=mix(roughnessFactor,.08,wm);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.03,.045),wm*.92);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {float h2=h21(wi*1.7+3.1);vec3 wcol=mix(${c(warm)},${c(cool)},step(.74,h2));float sh=.35+.65*smoothstep(.1,.9,wf.y);float cur=mix(1.,.45,step(.5,fract(wf.x*3.+h2))*step(.6,h2));
      totalEmissiveRadiance+=wcol*wm*on*sh*cur*(.25+h2)*${k.toFixed(2)};}`);
  }) as M;
};

/** A comet trail along a curve, for magic and data. */
export function ribbon(curve: T.Curve<T.Vector3>, color: string, r = .03, speed = .25, k = 3) {
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new T.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float u;uniform float t;uniform vec3 c;void main(){float f=fract(u-t*${speed.toFixed(3)});gl_FragColor=vec4(c*(pow(f,7.)+.04),1.);}` });
  const o = new T.Mesh(new T.TubeGeometry(curve, 90, r, 5), m); o.onBeforeRender = () => { m.uniforms.t.value = performance.now() / 1000; }; return o;
}
export { TAU };

/** Small bursts: dust under boots, snow, splashes, sparks from a click or a spell. */
const TINT = new T.Color();
export class Puffs {
  n = 420; p = new Float32Array(this.n * 3); v = new Float32Array(this.n * 3); a = new Float32Array(this.n * 2); c = new Float32Array(this.n * 4); i = 0; o: T.Points; live = 0;
  constructor() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('a', new T.BufferAttribute(this.a, 2)); g.setAttribute('c', new T.BufferAttribute(this.c, 4));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 1000 } }, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec2 a;attribute vec4 c;uniform float h;varying vec4 vC;varying float vG;void main(){vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=a.x>0.?clamp(a.y*h/-q.z,1.,190.):0.;vG=step(1.5,c.a);vC=vec4(c.rgb,clamp(a.x,0.,1.)*min(c.a,1.));}',
      fragmentShader: 'varying vec4 vC;varying float vG;void main(){float d=length(gl_PointCoord-.5)*2.;float k=mix(pow(max(1.-d,0.),1.3),pow(max(1.-d,0.),2.4)*3.,vG)*vC.a;gl_FragColor=vec4(vC.rgb*k,k*(1.-vG)*.8);}' });
    this.o = new T.Points(g, m); this.o.frustumCulled = false; this.o.renderOrder = 7; this.o.onBeforeRender = (r) => { m.uniforms.h.value = r.domElement.height * .9; };
  }
  burst(at: { x: number; y: number; z: number }, o: { n?: number; color?: string; spread?: number; up?: number; size?: number; life?: number; glow?: boolean; k?: number; r?: number; v?: T.Vector3; fall?: boolean } = {}) {
    const { n = 8, color = '#b9a98f', spread = .8, up = .5, size = .28, life = .8, glow = false, k = .5, r = .12, v, fall = false } = o, q = TINT.set(color).multiplyScalar(glow ? 2.2 : 1);
    for (let j = 0; j < n; j++) { const i = this.i = (this.i + 1) % this.n, a = Math.random() * TAU, s = Math.sqrt(Math.random()) * spread, x = Math.cos(a), z = Math.sin(a), e = .7 + Math.random() * .6, P = this.p, V = this.v, C = this.c, j3 = i * 3, j4 = i * 4; P[j3] = at.x + x * r; P[j3 + 1] = at.y + Math.random() * .06; P[j3 + 2] = at.z + z * r; V[j3] = x * s + (v ? v.x * e : 0); V[j3 + 1] = up * (.4 + Math.random() * .9) + (v ? v.y * e : 0); V[j3 + 2] = z * s + (v ? v.z * e : 0); this.a[i * 2] = 1; this.a[i * 2 + 1] = size * (.6 + Math.random() * .8); C[j4] = q.r; C[j4 + 1] = q.g; C[j4 + 2] = q.b; C[j4 + 3] = glow ? 2 : k; this.t[i] = 1 / (life * (.7 + Math.random() * .6)); this.g[i] = fall ? 4 : glow ? 1.8 : -.1; } this.live = 1; (this.o.geometry.attributes.c as T.BufferAttribute).needsUpdate = true;
  }
  private t = new Float32Array(this.n); private g = new Float32Array(this.n);
  update(dt: number) { if (!this.live) return; let on = 0; const p = this.p, v = this.v, a = this.a; for (let i = 0; i < this.n; i++) { if (a[i * 2] <= 0) continue; on = 1; a[i * 2] -= dt * this.t[i]; const j = i * 3, f = Math.exp(-dt * 2.4); v[j] *= f; v[j + 2] *= f; v[j + 1] = v[j + 1] * f - this.g[i] * dt; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; if (this.g[i] < 0) a[i * 2 + 1] += dt * .5; } this.live = on; this.o.geometry.attributes.position.needsUpdate = true; this.o.geometry.attributes.a.needsUpdate = true; }
}
