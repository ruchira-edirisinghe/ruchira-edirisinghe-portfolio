import * as T from 'three';

/**
 * The world for computers that were never made for this: old office machines,
 * chips that share a few gigabytes with everything else, browsers that draw on
 * the processor. The picture is as sharp as anywhere, but every surface has one
 * short shader, nothing is drawn twice, and it goes straight to the screen
 * instead of through a row of finishing steps. Only the pictures that shader
 * can use are fetched.
 */
export const LITE = { on: false };

const keep = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** Drawn by the processor, or by a chip from before 2015 or so. */
const OLD = /swiftshader|llvmpipe|basic render|software|warp|Intel.*HD Graphics(?! [56]\d\d\b)|Intel.*GMA|Radeon HD|Radeon(\(TM\))? R[2-5]\b|GeForce (GT |GTS )?\d{3}M?\b|Mali-(T|4|G31|G5[127])|Adreno[^\d]*[2-5]\d\d\b|PowerVR/i;
const STRONG = /RTX|GTX 1[06]|Radeon (RX|Pro)|Apple M\d/i;
/** Sums done on every point of a small picture, timed. Two of the oldest chips that count as able take about as long as this. */
const SLOW = 4.5;
function timed(gl: WebGL2RenderingContext) {
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram()!, px = new Uint8Array(4);
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;out vec4 o;void main(){vec4 a=gl_FragCoord.xyxy*.001,b=a.yzwx;for(int i=0;i<256;i++){a=a*b+.37;b=b*.99+a*.01;}o=fract(a+b);}')); gl.linkProgram(p); gl.useProgram(p);
  const t0 = performance.now(); let best = 1e9; for (let i = 0; i < 24; i++) { const t = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const d = performance.now() - t; if (i) best = Math.min(best, d); if (best < SLOW * .6 || performance.now() - t0 > 90) break; } return best;
}
/** Decides which of the two worlds this is, before anything has been fetched. `want` is a quality asked for in the address. */
export function decide(want: string | null) {
  if (want) return (LITE.on = want === 'lite'); const own = keep('re-tier'); if (own === 'medium' || own === 'high' || (own === 'low' && keep('re-lite') === '0')) return false; if (own === 'lite' || keep('re-lite') === '1') return (LITE.on = true);
  const ram = (navigator as any).deviceMemory ?? 8, phone = matchMedia('(pointer: coarse)').matches; if (ram <= (phone ? 2 : 4)) return (LITE.on = true);
  const c = document.createElement('canvas'); c.width = c.height = 1024; const gl = c.getContext('webgl2', { depth: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return false; const x = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  LITE.on = OLD.test(name) || (!STRONG.test(name) && timed(gl) > SLOW); gl.getExtension('WEBGL_lose_context')?.loseContext(); return LITE.on;
}

// ---- one short shader for every solid surface. The names in it are those of the usual one, so whatever a world adds to its surfaces still fits
const VERTEX = `#define STANDARD
varying vec3 vViewPosition;varying vec3 vSky;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
uniform vec3 ambientLightColor;
#ifdef USE_LIGHT_PROBES
uniform vec3 lightProbe[9];
#endif
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight{vec3 direction;vec3 skyColor;vec3 groundColor;};uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
void main(){
#include <uv_vertex>
#include <color_vertex>
#include <morphcolor_vertex>
#include <beginnormal_vertex>
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <normal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
#include <project_vertex>
vViewPosition=-mvPosition.xyz;
#include <worldpos_vertex>
#include <shadowmap_vertex>
#include <fog_vertex>
vec3 lN=normalize(transformedNormal);vSky=ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
vSky+=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,.5+.5*dot(lN,hemisphereLights[0].direction));
#endif
#ifdef USE_LIGHT_PROBES
{vec3 n=(vec4(lN,0.)*viewMatrix).xyz;vSky+=max(lightProbe[0]*.886227+1.023328*(lightProbe[1]*n.y+lightProbe[2]*n.z+lightProbe[3]*n.x)+.858086*(lightProbe[4]*n.x*n.y+lightProbe[5]*n.y*n.z+lightProbe[7]*n.x*n.z)+lightProbe[6]*(.743125*n.z*n.z-.247708)+lightProbe[8]*.429043*(n.x*n.x-n.y*n.y),vec3(0.));}
#endif
}`;
const FRAGMENT = `#define STANDARD
uniform vec3 diffuse,emissive;uniform float roughness,metalness,opacity;varying vec3 vViewPosition;varying vec3 vSky;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];varying vec4 vDirectionalShadowCoord[NUM_DIR_LIGHT_SHADOWS];
float dark(sampler2DShadow s,vec4 c,float b){vec3 p=c.xyz/c.w;p.z+=b;return p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.?1.:texture(s,p);}
#endif
void main() {
vec4 diffuseColor=vec4(diffuse,opacity);ReflectedLight reflectedLight=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));vec3 totalEmissiveRadiance=emissive;
#include <map_fragment>
#include <color_fragment>
#include <alphamap_fragment>
#include <alphatest_fragment>
#include <roughnessmap_fragment>
#include <metalnessmap_fragment>
#include <normal_fragment_begin>
#include <normal_fragment_maps>
#include <emissivemap_fragment>
vec3 V=normalize(vViewPosition),sun=vec3(0.),lamp=vec3(0.);float shine=0.;
#if NUM_DIR_LIGHTS > 0
{vec3 L=directionalLights[0].direction;float nl=dot(normal,L);if(nl>0.){float lit=nl;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
if(receiveShadow){lit*=dark(directionalShadowMap[0],vDirectionalShadowCoord[0],-.0006);
#if NUM_DIR_LIGHT_SHADOWS > 1
if(lit>0.)lit*=dark(directionalShadowMap[1],vDirectionalShadowCoord[1],-.0006);
#endif
}
#endif
sun=directionalLights[0].color*lit;float g=exp2(9.-7.*roughnessFactor);shine=pow(max(dot(normal,normalize(L+V)),0.),g)*(g+8.)*.04;}}
#endif
#if NUM_POINT_LIGHTS > 0
for(int i=0;i<NUM_POINT_LIGHTS;i++){vec3 l=pointLights[i].position+vViewPosition;float d2=dot(l,l),R=pointLights[i].distance,q=d2/(R*R);if(q<1.){q=1.-q*q;lamp+=pointLights[i].color*(max(dot(normal,l),0.)*inversesqrt(d2)*q*q/max(d2,.01));}}
#endif
#if NUM_SPOT_LIGHTS > 0
for(int i=0;i<NUM_SPOT_LIGHTS;i++){vec3 l=spotLights[i].position+vViewPosition;float d2=dot(l,l),R=spotLights[i].distance,q=d2/(R*R);if(q<1.){l*=inversesqrt(d2);q=1.-q*q;lamp+=spotLights[i].color*(max(dot(normal,l),0.)*smoothstep(spotLights[i].coneCos,spotLights[i].penumbraCos,dot(l,spotLights[i].direction))*q*q/max(d2,.01));}}
#endif
vec3 body=diffuseColor.rgb*(1.-metalnessFactor*.84)*RECIPROCAL_PI,F=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
reflectedLight.directDiffuse=body*(sun+lamp)+F*sun*shine;reflectedLight.indirectDiffuse=body*vSky;
#ifdef USE_LIGHT_PROBES
{vec3 r=(vec4(reflect(-V,normal),0.)*viewMatrix).xyz;float f=1.-max(dot(V,normal),0.);f*=f;f*=f;reflectedLight.indirectSpecular=max(lightProbe[0]*.282095+.6*(lightProbe[1]*r.y+lightProbe[2]*r.z+lightProbe[3]*r.x),vec3(0.))*(F+(1.-roughnessFactor)*f*.5)*(1.-roughnessFactor*.55);}
#endif
vec3 outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular+totalEmissiveRadiance;
#include <opaque_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
#include <premultiplied_alpha_fragment>
}`;

/** Call it once, before anything is made. */
export function simplify() {
  const lib = T.ShaderLib as any, chunk = T.ShaderChunk as any; for (const k of ['standard', 'physical']) { lib[k].vertexShader = VERTEX; lib[k].fragmentShader = FRAGMENT; }
  // the film look the finishing steps would have given: a soft curve and a little more colour, only on what goes to the screen
  chunk.colorspace_fragment += '\n#ifdef TONE_MAPPING\n{vec3 c=clamp(gl_FragColor.rgb,0.,1.);c=mix(c,c*c*(3.-2.*c),.26)*1.02;gl_FragColor.rgb=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.06);}\n#endif\n';
  // something brighter than the screen keeps its colour instead of running into yellow
  chunk.tonemapping_fragment = '\n#ifdef TONE_MAPPING\n{float m=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));gl_FragColor.rgb/=mix(1.,max(m,1.),.72);}\n#endif\n' + chunk.tonemapping_fragment;
  // what draws itself leaves its light as it is, for the finishing steps to deal with; here it does that on its own
  // (light added onto the picture is added before the screen's own curve elsewhere; added after it, it has to be softer)
  T.ShaderMaterial.prototype.onBeforeCompile = function (this: T.ShaderMaterial, s: any) { if (this.blending === T.AdditiveBlending) s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, '\ngl_FragColor.rgb=pow(clamp(gl_FragColor.rgb,0.,1.),vec3(.8))*.66;\n}'); else if (!s.fragmentShader.includes('colorspace_fragment')) s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'); };
  Object.defineProperty(T.Material.prototype, 'toneMapped', { get: () => true, set() {} });
}
