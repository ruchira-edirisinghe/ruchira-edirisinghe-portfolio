import * as T from 'three';
import { tooWeak } from '../../lib/lite';
import { airy } from './haze';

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
/** Set for the tab when even Low turned out to be too much (see `gauge`). */
const told = () => { try { return sessionStorage.getItem('re-lite') === '1'; } catch { return false; } };
/** Decides which of the two worlds this is, before anything has been fetched. `want` is a quality asked for in the address. Without one, or one picked in the settings, it is measured. */
export function decide(want: string | null) {
  if (want) return (LITE.on = want === 'lite');
  // (earlier versions remembered it for good, and could be wrong)
  if (keep('re-lite') === '1') try { localStorage.removeItem('re-lite'); } catch { /* private window */ }
  const own = keep('re-tier'); if (own === 'medium' || own === 'high' || (own === 'low' && keep('re-lite') === '0')) return false;
  return (LITE.on = own === 'lite' || told() || tooWeak(true));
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
// (`deep`: leaves and blades of grass stand in each other's way, so little of the sky gets to them)
const FRAGMENT = `#define STANDARD
#ifdef SSS
uniform vec4 uSss;
#endif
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
vec3 V=normalize(vViewPosition),sun=vec3(0.),lamp=vec3(0.),shine=vec3(0.),F=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);float nv=max(dot(V,normal),1e-3),deep=1.;
#ifdef LEAF
deep=.4;
#endif
#if NUM_DIR_LIGHTS > 0
{vec3 L=directionalLights[0].direction;float nl=dot(normal,L),lit=1.;
#ifndef SSS
if(nl>0.)
#endif
{
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
if(receiveShadow){lit*=dark(directionalShadowMap[0],vDirectionalShadowCoord[0],-.0006);
#if NUM_DIR_LIGHT_SHADOWS > 1
if(lit>0.)lit*=dark(directionalShadowMap[1],vDirectionalShadowCoord[1],-.0006);
#endif
}
#endif
vec3 S=directionalLights[0].color*lit;
#ifdef SSS
vec3 wrap=clamp((vec3(nl)+uSss.rgb*.55)/(1.+uSss.rgb*.55),0.,1.);float back=pow(clamp(dot(V,-normalize(L+normal*.35)),0.,1.),3.);
sun=S*(max(wrap-max(nl,0.),vec3(0.))*(.35+uSss.rgb)+uSss.rgb*uSss.a*(back+.12)*1.6);
#endif
if(nl>0.){S*=nl;sun+=S;vec3 H=normalize(L+V);float a=max(roughnessFactor*roughnessFactor,.003),a2=a*a,nh=max(dot(normal,H),0.),d=nh*nh*(a2-1.)+1.,lh=max(dot(L,H),0.);shine=(F+(1.-F)*exp2((-5.55473*lh-6.98316)*lh))*(a2*RECIPROCAL_PI/(d*d)*.5/mix(2.*nl*nv,nl+nv,a))*S;}}}
#endif
#if NUM_POINT_LIGHTS > 0
for(int i=0;i<NUM_POINT_LIGHTS;i++){vec3 l=pointLights[i].position+vViewPosition;float d2=dot(l,l),R=pointLights[i].distance,q=d2/(R*R);if(q<1.){q=1.-q*q;lamp+=pointLights[i].color*(max(dot(normal,l),0.)*inversesqrt(d2)*q*q/max(d2,.01));}}
#endif
#if NUM_SPOT_LIGHTS > 0
for(int i=0;i<NUM_SPOT_LIGHTS;i++){vec3 l=spotLights[i].position+vViewPosition;float d2=dot(l,l),R=spotLights[i].distance,q=d2/(R*R);if(q<1.){l*=inversesqrt(d2);q=1.-q*q;lamp+=spotLights[i].color*(max(dot(normal,l),0.)*smoothstep(spotLights[i].coneCos,spotLights[i].penumbraCos,dot(l,spotLights[i].direction))*q*q/max(d2,.01));}}
#endif
vec3 body=diffuseColor.rgb*RECIPROCAL_PI;
reflectedLight.directDiffuse=body*(1.-metalnessFactor*.84)*(sun+lamp)+shine;reflectedLight.indirectDiffuse=body*(1.-metalnessFactor)*vSky*deep;
#ifdef USE_LIGHT_PROBES
{vec3 r=(vec4(reflect(-V,normal),0.)*viewMatrix).xyz;vec4 q=roughnessFactor*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float g=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;reflectedLight.indirectSpecular=max(lightProbe[0]*.282095+.6*(lightProbe[1]*r.y+lightProbe[2]*r.z+lightProbe[3]*r.x),vec3(0.))*(F*(q.z-1.04*g)+(q.w+1.04*g)*.6)*deep;}
#endif
vec3 outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular+totalEmissiveRadiance;
#include <opaque_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
#include <premultiplied_alpha_fragment>
}`;

const LOOK = new Float32Array(16);
/** The colours of a world, as the finishing steps have them, and how large the picture is. */
export function tint(l: { shadows?: string; lights?: string; gain?: number; contrast?: number; sat?: number } = {}, w = 1, h = 1) {
  const c = (s: string) => new T.Color(s).convertLinearToSRGB().toArray();
  LOOK.set([...c(l.shadows ?? '#e9efff'), l.contrast ?? .28, ...c(l.lights ?? '#fffaf0'), l.sat ?? 1.06, l.gain ?? 1.02, 0, 0, 0, 1 / w, 1 / h, 0, 1]);
}

/** Call it once, before anything is made. */
export function simplify() {
  const lib = T.ShaderLib as any, chunk = T.ShaderChunk as any; for (const k of ['standard', 'physical']) { lib[k].vertexShader = VERTEX; lib[k].fragmentShader = FRAGMENT; }
  // the film look the finishing steps would have given, only on what goes to the screen: each world's own tints, contrast and colour, and darker corners
  const own = { value: LOOK }; for (const k in lib) lib[k].uniforms.look = own;
  chunk.tonemapping_pars_fragment += '\nuniform mat4 look;\n';
  chunk.colorspace_fragment += `
#ifdef TONE_MAPPING
if(look[3].w>0.){vec3 c=clamp(gl_FragColor.rgb,0.,1.);const vec3 Y=vec3(.2126,.7152,.0722);float l=dot(c,Y);c=mix(c,c*c*(3.-2.*c),look[0].w);c*=mix(look[0].rgb,vec3(1.),smoothstep(0.,.42,l))*mix(vec3(1.),look[1].rgb,smoothstep(.35,1.,l))*look[2].x;l=dot(c,Y);c=mix(vec3(l),c,look[1].w);
gl_FragColor.rgb=c*sqrt(smoothstep(.8,.24,.76*distance(gl_FragCoord.xy*look[3].xy,vec2(.5))));}
#endif
`;
  // something brighter than the screen keeps its colour instead of running into yellow
  chunk.tonemapping_fragment = '\n#ifdef TONE_MAPPING\n{float m=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));gl_FragColor.rgb/=mix(1.,max(m,1.),.72);}\n#endif\n' + chunk.tonemapping_fragment;
  airy();
  // what draws itself leaves its light as it is, for the finishing steps to deal with; here it does that on its own
  // (light added onto the picture is added before the screen's own curve elsewhere, which leaves less of it on what is bright already; blending it like two lamps on one wall comes to the same and costs nothing)
  T.ShaderMaterial.prototype.onBeforeCompile = function (this: T.ShaderMaterial, s: any) { s.uniforms.look = own; if (this.blending === T.AdditiveBlending || this.userData.lamp) { this.userData.lamp = true; this.blending = T.CustomBlending; this.blendSrc = T.OneFactor; this.blendDst = T.OneMinusSrcColorFactor; s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, '\ngl_FragColor.rgb=pow(clamp(gl_FragColor.rgb*gl_FragColor.a,0.,1.),vec3(.62))*.85;\n}'); } else if (!s.fragmentShader.includes('colorspace_fragment')) s.fragmentShader = s.fragmentShader.replace(/\}\s*$/, '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'); };
  Object.defineProperty(T.Material.prototype, 'toneMapped', { get: () => true, set() {} });
}
