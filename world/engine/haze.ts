import * as T from 'three';
import type { World } from './world';
import { LITE } from './lite';

/**
 * The air of the light version. The full picture follows the sun step by step
 * through its shadows for this; here it is worked out in one go for every point
 * that is drawn anyway: how much air lies in between, thicker near the ground,
 * and how much of the sun hangs in it when one looks towards it. No picture is
 * drawn twice for it and nothing is read.
 */
export const HAZE = new Float32Array(16);
let kept: World | undefined;
/** Takes over the air of a world. */
export function haze(w: World | undefined) {
  kept = w; HAZE.fill(0); HAZE[7] = 200; const a = w?.air; if (!LITE.on || !a) return; const s = w!.sun, c = new T.Color(a.color);
  // indoors most of the sun stays outside, and out in the open some of it is stopped too
  const k = (s?.intensity ?? 0) * (a.sun ?? 0) * (a.far ? .3 : .62) * (a.lite ?? 1);
  HAZE.set([a.density, Math.max(a.height ?? .08, 1e-4), a.base ?? 0, a.g ?? .62]); if (s) HAZE.set(s.userData.dir.toArray(), 4); HAZE[7] = a.far ?? 200; if (s) HAZE.set([s.color.r * k, s.color.g * k, s.color.b * k], 8); HAZE.set([c.r, c.g, c.b], 12);
}
/** Clears the air while pictures are taken of things that get their own share of it later. */
export const clear = <V>(f: () => V): V => { const w = kept; HAZE[0] = 0; try { return f(); } finally { haze(w); } };
/** The surfaces ask for fog to have air, so a world without any gets a thin one. */
export const foggy = (w: World) => (LITE.on && w.air ? (w.fog ??= new T.FogExp2(w.air.color, w.air.density)) : w.fog) ?? null;

const AIR = `uniform mat4 haze;
vec3 inAir(vec3 c,vec3 r,float far){float L=min(far,haze[1].w),h=haze[0].y,k=h*r.y,x=k*L,low=exp(-h*(cameraPosition.y-haze[0].z)),tr=exp(-min(haze[0].x*min(low,4.)*(abs(x)<1e-3?L:(1.-exp(-clamp(x,-30.,30.)))/k),6.)),g=haze[0].w,q=1.+g*g-2.*g*dot(r,haze[1].xyz);
return c*tr+haze[3].rgb*(1.-tr)+haze[2].rgb*((.25*(1.-g*g)/(q*sqrt(q))+.05)*15.*(1.-exp(-haze[0].x*.6*min(L,64.)))*min(low,1.));}`;
/** Puts the air into every shader that asks for fog, and into the sky. */
export function airy() {
  const c = T.ShaderChunk as any, lib = T.ShaderLib as any, own = { value: HAZE }; (T.UniformsLib.fog as any).haze = own; for (const k in lib) if (lib[k].uniforms.fogColor || k === 'backgroundCube') lib[k].uniforms.haze = own;
  c.fog_pars_vertex = '\n#ifdef USE_FOG\nvarying vec3 vAir;\n#endif\n'; c.fog_vertex = '\n#ifdef USE_FOG\nvAir=mvPosition.xyz;\n#endif\n'; c.fog_pars_fragment = `\n#ifdef USE_FOG\nuniform vec3 fogColor;varying vec3 vAir;\n${AIR}\n#endif\n`; c.fog_fragment = '';
  // before the film look, like everything else that is light
  c.tonemapping_fragment = '\n#ifdef USE_FOG\n{float l=length(vAir);gl_FragColor.rgb=inAir(gl_FragColor.rgb,(vec4(vAir/l,0.)*viewMatrix).xyz,l);}\n#endif\n' + c.tonemapping_fragment;
  const s = lib.backgroundCube; s.fragmentShader = s.fragmentShader.replace('void main() {', AIR + '\nvoid main() {').replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=inAir(gl_FragColor.rgb,normalize(vWorldDirection),1e4);\n#include <tonemapping_fragment>');
}
