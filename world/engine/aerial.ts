import * as T from 'three';
import { clear as clearAir } from './haze';
import type { Game } from './game';

/** How much more than the plan's reach the picture shows, so that it can fade out at its edges. */
export const WIDE = 1.3;
const N = 1024, eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 200), flat = new T.Scene(), front = new T.Camera(), tone = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D s;uniform float k;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec4 q=texture2D(s,v+vec2(float(i%2)-.5,float(i/2)-.5)/${(N * 2).toFixed(1)});c+=vec4(min(q.rgb,vec3(6.)),q.a);}c*=.25;vec3 x=c.rgb*k;x=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);gl_FragColor=vec4(pow(clamp(x,0.,1.),vec3(1./2.2)),min(c.a,1.));}` });
{ const q = new T.Mesh(new T.PlaneGeometry(2, 2), tone); q.frustumCulled = false; flat.add(q); }

/**
 * A world seen from straight above, for its map: the real place, lit as it is,
 * with the roof cut away where there is one. Taken once, the first time the map is opened.
 */
export function aerial(g: Game) {
  const { r, w, scene } = g, P = w.plan, [x, z] = P.at ?? [0, 0], R = P.r * WIDE, top = P.top ?? 80, big = new T.WebGLRenderTarget(N * 2, N * 2, { type: T.HalfFloatType }), small = new T.WebGLRenderTarget(N, N, { depthBuffer: false });
  eye.left = eye.bottom = -R; eye.right = eye.top = R; eye.far = top + 60; eye.up.set(0, 0, -1); eye.position.set(x, top, z); eye.lookAt(x, 0, z); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
  // everything is shown, also what was left out for being far away or behind something
  const was: [T.Object3D, number][] = [], show = ([g.puffs.o, g.ring, g.trail.o, g.player.actor?.root, g.board?.o].filter(Boolean) as T.Object3D[]).map((o) => [o, o.visible] as const); show.forEach(([o]) => (o.visible = false)); w.root.traverse((o) => { if (o.layers.mask !== 3) { was.push([o, o.layers.mask]); o.layers.enable(0); } });
  const bg = scene.background, fog = scene.fog as T.FogExp2 | null, thick = fog?.density ?? 0, auto = r.shadowMap.autoUpdate, rt = r.getRenderTarget(), col = r.getClearColor(new T.Color()), al = r.getClearAlpha(), clear = r.autoClear, mir = w.mirror?.on.value ?? 0;
  scene.background = null; if (fog) fog.density = 0; if (w.mirror) w.mirror.on.value = 0; r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor('#000', 0);
  r.setRenderTarget(big); clearAir(() => r.render(scene, eye)); tone.uniforms.s.value = big.texture; tone.uniforms.k.value = r.toneMappingExposure * (P.light ?? 1); r.setRenderTarget(small); r.render(flat, front); const px = new Uint8Array(N * N * 4); r.readRenderTargetPixels(small, 0, 0, N, N, px);
  r.setRenderTarget(rt); r.setClearColor(col, al); r.autoClear = clear; r.shadowMap.autoUpdate = auto; scene.background = bg; if (fog) fog.density = thick; if (w.mirror) w.mirror.on.value = mir; show.forEach(([o, v]) => (o.visible = v)); was.forEach(([o, m]) => (o.layers.mask = m)); big.dispose(); small.dispose();
  const c = document.createElement('canvas'); c.width = c.height = N; const im = new ImageData(N, N); for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4); c.getContext('2d')!.putImageData(im, 0, 0); return c;
}
