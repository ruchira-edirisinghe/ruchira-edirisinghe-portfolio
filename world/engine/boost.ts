import * as T from 'three';
import type { Game } from './game';
import type { Drone } from './audio';
import { clamp, lerp, NOISE } from './kit';

/** Where the two tanks of the backpack end, measured from the chest bone. */
const NOZZLES = [-.29, .29], DOWN = -.47, BACK = -.55, AT = new T.Vector3(), V = new T.Vector3(), Q = new T.Quaternion();

/** Two flames in one mesh: a hot core inside a longer, softer plume, flickering upwards from the tip. */
function flames() {
  const p: number[] = [], u: number[] = [], ix: number[] = [], N = 14, M = 6;
  for (const x of NOZZLES) for (const [r, L, core] of [[.1, 1, 0], [.055, .62, 1]]) { const b = p.length / 3; for (let j = 0; j <= M; j++) { const k = j / M, R = r * (1 + .5 * k) * Math.pow(1 - k, .55) + .001; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; p.push(x + Math.cos(a) * R, -k * L, Math.sin(a) * R); u.push(k, core); } } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = b + j * (N + 1) + i, c = a + N + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('u', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: `attribute vec2 u;uniform float t,k;varying vec2 U;varying vec3 P;${NOISE}void main(){U=u;vec3 q=position;P=q;q.y*=k*(.8+.35*vn(vec2(t*23.,q.x*4.)));q.x+=sin(t*31.+q.y*14.)*.012*u.x;q.z+=cos(t*27.+q.y*11.)*.014*u.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
    fragmentShader: `varying vec2 U;varying vec3 P;uniform float t,k;${NOISE}void main(){float n=vn(vec2(P.x*22.+P.z*22.,P.y*7.+t*9.));float a=pow(1.-U.x,mix(1.5,.9,U.y))*smoothstep(0.,.05,U.x+.03)*(.55+.6*n)*min(1.,k*2.);vec3 c=mix(mix(vec3(1.9,.55,.12),vec3(.75,.16,.05),U.x),vec3(1.9,1.7,1.4),U.y);gl_FragColor=vec4(c*a*mix(.7,1.5,U.y),1.);}` });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; o.visible = false; o.layers.enable(1); return { o, m };
}

/** The jets in the backpack. `k` runs from 0, off, to 1, full thrust; whatever carries the visitor asks it how hard to push. */
export class Boost {
  k = 0; private on = false; private f = flames(); private drone?: Drone; private spit = 0; private host?: T.Object3D;
  constructor(private g: Game) {}
  update(dt: number, want: boolean) {
    const g = this.g, a = g.player.actor; if (!a) return; if (!this.host && a.bones.chest) { this.host = a.bones.chest; this.host.add(this.f.o); this.f.o.position.set(0, DOWN, BACK); this.f.o.rotation.x = .5; }
    if (want && !this.on) { g.sound.hit('air', { k: .8, rate: 1.25 }); this.puff(4, 1.5); g.player.sv = Math.min(g.player.sv + .8, 2.4); } this.on = want;
    this.k = want ? Math.min(1, this.k + dt * 2.8) : Math.max(0, this.k - dt * 3.6); if (this.k <= 0) { if (this.f.o.visible) { this.f.o.visible = false; this.drone?.stop(); this.drone = undefined; } return; }
    this.f.o.visible = true; this.f.m.uniforms.t.value = g.clock; this.f.m.uniforms.k.value = lerp(.25, 1, this.k) * clamp(this.k * 3); (this.drone ??= g.sound.drone('jet')).set(this.k, want ? 1 : 0, dt);
    if (want && (this.spit -= dt) < 0) { this.spit = .034; this.puff(1, 1); }
  }
  /** Vapour and a spark from each tank, blown backwards. */
  private puff(n: number, k: number) {
    const g = this.g, h = this.host, p = g.player; if (!h) return; h.getWorldQuaternion(Q); V.set(0, -2.6 * k, -1.5 * k).applyQuaternion(Q); V.x += p.vel.x * .35; V.z += p.vel.z * .35;
    for (const x of NOZZLES) { h.localToWorld(AT.set(x, DOWN - .3, BACK - .16)); g.puffs.burst(AT, { n, color: '#e9eef6', k: .13, size: .16, spread: .3, life: .5, r: .03, v: V }); if (Math.random() < .5) g.puffs.burst(AT, { n: 1, glow: true, color: '#ff8a34', size: .045, spread: .5, life: .35, r: .03, v: V }); }
  }
  off() { this.k = 0; this.on = false; this.f.o.visible = false; this.drone?.stop(); this.drone = undefined; }
}
