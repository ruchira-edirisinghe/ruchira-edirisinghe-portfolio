import * as T from 'three';
import { NOISE, patch, worldPos } from './kit';
import { MIRROR } from './sift';
import { LITE } from './lite';

const list = new Set<Mirror>();
const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
/** The scene seen in a flat floor: one low-resolution mirror per world, blurred by roughness. */
export class Mirror {
  rt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  cam = (() => { const c = new T.PerspectiveCamera(); c.layers.set(MIRROR); return c; })(); mat = new T.Matrix4(); on = { value: 1 }; hide: T.Object3D[] = [];
  tex: { value: T.Texture } = { value: this.rt.texture }; time = { value: 0 };
  constructor(public y = 0) { list.add(this); }
  dispose() { this.rt.dispose(); list.delete(this); }
  render(r: T.WebGLRenderer, scene: T.Scene, c: T.PerspectiveCamera, scale = .5) {
    this.time.value = performance.now() / 1000;
    if (!this.on.value || c.position.y < this.y) return false;
    const s = r.getDrawingBufferSize(new T.Vector2()).multiplyScalar(scale).floor(); if (this.rt.width !== s.x || this.rt.height !== s.y) this.rt.setSize(s.x, s.y);
    const v = this.cam, p = c.getWorldPosition(new T.Vector3()), d = c.getWorldDirection(new T.Vector3()), look = p.clone().add(d);
    p.y = 2 * this.y - p.y; look.y = 2 * this.y - look.y;
    const up = new T.Vector3(0, 1, 0).applyQuaternion(c.quaternion); up.y *= -1; v.up.copy(up); v.position.copy(p); v.lookAt(look);
    v.projectionMatrix.copy(c.projectionMatrix); v.near = c.near; v.far = c.far; v.updateMatrixWorld();
    this.mat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // everything below the plane is cut away with an oblique near plane
    const pl = new T.Plane(new T.Vector3(0, 1, 0), -this.y + .02).applyMatrix4(v.matrixWorldInverse), cp = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = v.projectionMatrix.elements, q = new T.Vector4();
    q.x = (Math.sign(cp.x) + pm[8]) / pm[0]; q.y = (Math.sign(cp.y) + pm[9]) / pm[5]; q.z = -1; q.w = (1 + pm[10]) / pm[14];
    cp.multiplyScalar(2 / cp.dot(q)); pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1; pm[14] = cp.w;
    const old = r.getRenderTarget(), vis = this.hide.map((h) => h.visible);
    this.hide.forEach((h) => (h.visible = false)); this.tex.value = blank;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(old);
    this.tex.value = this.rt.texture; this.hide.forEach((h, i) => (h.visible = vis[i])); return true;
  }
  /** Makes a standard material reflect: `amt` strength, `wet` puddles, `bump` ripples. */
  apply<M extends T.Material>(m: M, o: { amt?: number; wet?: number; bump?: number; blur?: number; tint?: string } = {}) {
    if (LITE.on) return m; const { amt = 1, wet = 0, bump = .02, blur = 5 } = o;
    return patch(m, `mir${amt}_${wet}_${bump}_${blur}`, (s) => {
      worldPos(s); s.uniforms.mT = this.tex; s.uniforms.mM = { value: this.mat }; s.uniforms.mOn = this.on; s.uniforms.mt = this.time;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mT;uniform mat4 mM;uniform float mOn,mt;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${wet ? `float pud=smoothstep(${(1 - wet).toFixed(2)},${(1 - wet + .22).toFixed(2)},fbm(vWp.xz*.16)+.12*vn(vWp.xz*1.3));diffuseColor.rgb*=mix(.8,.42,pud);roughnessFactor=mix(roughnessFactor*.62,.03,pud);` : 'float pud=1.;'}`)
        .replace('#include <opaque_fragment>', `
        {vec4 mp=mM*vec4(vWp.x,${this.y.toFixed(3)},vWp.z,1.);vec2 mu=mp.xy/mp.w;vec3 wn=inverseTransformDirection(normal,viewMatrix);mu+=wn.xz*${bump.toFixed(3)}*(1.+3.*(1.-pud));
        float mr=clamp(roughnessFactor,0.,1.);float ml=mr*${blur.toFixed(1)};vec2 mo=exp2(ml)*.55/vec2(textureSize(mT,0));vec3 mc=(textureLod(mT,mu,ml)*2.+textureLod(mT,mu+mo*vec2(1.,.4),ml)+textureLod(mT,mu+mo*vec2(-.4,1.),ml)+textureLod(mT,mu-mo*vec2(1.,.4),ml)+textureLod(mT,mu-mo*vec2(-.4,1.),ml)).rgb/6.;float fr=.06+.94*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
        float ma=mOn*${amt.toFixed(2)}*clamp(fr+.18*metalnessFactor,0.,1.)*(1.-mr*.85)*step(.9,wn.y+.25);outgoingLight=mix(outgoingLight,min(mc,vec3(12.)),clamp(ma,0.,.95));}
        #include <opaque_fragment>`);
    }) as M;
  }
}
export const mirrors = list;

/** The same water worked out at its corners: two long waves, small ripples from a pair of sines, and foam where it meets the shore. */
function plainSea(m: T.Material, t: { value: number }, amp: number, shore: string, foam: number, c: T.Color) {
  (m as T.MeshStandardMaterial).roughness = .2; patch(m, `ol${amp}${shore}${foam}${c.getHexString()}`, (s) => {
    s.uniforms.oT = t; const W = 'uniform float oT;varying vec3 vWp;';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + W + 'float wv(vec2 p){return sin(dot(p,vec2(.12,.31))+oT*.9)*.5+sin(dot(p,vec2(-.23,.19))+oT*1.15)*.3+sin(dot(p,vec2(.41,.13))+oT*1.5)*.16;}').replace('#include <begin_vertex>', `#include <begin_vertex>\n{vec4 w=modelMatrix*vec4(transformed,1.);transformed.y+=wv(w.xz)*${amp.toFixed(3)};vWp=(modelMatrix*vec4(transformed,1.)).xyz;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + W + 'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 op=vWp.xz;float od=length(vViewPosition),rp=1./(1.+od*.02);vec2 oa=op*vec2(1.3,2.1)+vec2(oT*.4,oT*.25),ob=op.yx*vec2(4.1,2.9)-oT*.55;float n0=vn(oa),n1=vn(ob);
      vec3 on=normalize(vec3((vn(oa+vec2(.35,0.))-n0)*.8+(vn(ob+vec2(0.,.35))-n1)*.62,1./rp,(vn(oa+vec2(0.,.35))-n0)*.8+(vn(ob+vec2(.35,0.))-n1)*.62));normal=normalize((viewMatrix*vec4(on,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `{float sh=${shore};outgoingLight=mix(outgoingLight,vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})*.6,clamp(.25+clamp(1.-sh/9.,0.,1.),0.,.8));if(sh<4.5){float fl=vn(op*2.2+oT*.3);outgoingLight+=vec3(.75,.85,.9)*smoothstep(4.5,0.,sh)*smoothstep(.35,.75,fl+.3*sin(sh*1.3+oT*1.1))*${foam.toFixed(2)}*.6;}}
      #ifdef USE_FOG
      {float fr=1.-max(dot(V,normal),0.),f2=fr*fr;outgoingLight+=fogColor*f2*f2*fr*.4;}
      #endif
      #include <opaque_fragment>`);
  });
}

/** Open water: rolling waves, foam at a shoreline, and the mirror for reflections. */
export function ocean(o: { size?: [number, number]; seg?: number; deep?: string; shallow?: string; amp?: number; mirror?: Mirror; shore?: string; foam?: number; k?: number; far?: boolean }) {
  const { size = [300, 300], seg = 120, deep = '#04121c', shallow = '#0e4a55', amp = .25, mirror, shore = '100.', foam = 1, k = 1 } = o;
  const g = new T.PlaneGeometry(size[0], size[1], seg, seg); g.rotateX(-Math.PI / 2);
  const m = new T.MeshStandardMaterial({ color: deep, roughness: .11, metalness: 0, envMapIntensity: k });
  const c = new T.Color(shallow), t = { value: 0 };
  if (LITE.on) plainSea(m, t, amp, shore, foam, c); else patch(m, `oc${amp}${shore}${foam}${mirror ? 1 : 0}${shallow}`, (s) => {
    s.uniforms.oT = t; if (mirror) { s.uniforms.mT = mirror.tex; s.uniforms.mM = { value: mirror.mat }; s.uniforms.mOn = mirror.on; }
    const W = `${NOISE}uniform float oT;
    float wv(vec2 p){float s=0.;s+=sin(dot(p,vec2(.12,.31))+oT*.9)*.5;s+=sin(dot(p,vec2(-.23,.19))+oT*1.15)*.3;s+=sin(dot(p,vec2(.41,.13))+oT*1.5)*.16;s+=(vn(p*.35+oT*.25)-.5)*.6;return s;}
    float wd(vec2 p){float s=wv(p)*${amp.toFixed(3)};s+=(vn(p*1.7+vec2(oT*.6,oT*.4))-.5)*.1;s+=(vn(p*4.1-vec2(oT*.5,oT*.9))-.5)*.035;return s;}`;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + W).replace('#include <begin_vertex>', `#include <begin_vertex>
      {vec4 w=modelMatrix*vec4(transformed,1.);transformed.y+=wv(w.xz)*${amp.toFixed(3)};vWp=(modelMatrix*vec4(transformed,1.)).xyz;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;${W}${mirror ? 'uniform sampler2D mT;uniform mat4 mM;uniform float mOn;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float od=length(vWp-cameraPosition);float oe=.03+od*.002;vec2 op=vWp.xz;vec3 on=normalize(vec3(wd(op-vec2(oe,0.))-wd(op+vec2(oe,0.)),2.*oe,wd(op-vec2(0.,oe))-wd(op+vec2(0.,oe))));on=normalize(mix(on,vec3(0.,1.,0.),clamp(od/220.,0.,.75)));normal=normalize((viewMatrix*vec4(on,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `
      {vec3 V2=normalize(cameraPosition-vWp);float nv=clamp(dot(on,V2),0.,1.);float fr=.02+.98*pow(1.-nv,5.);
      float sh=${shore};float sc=clamp(1.-sh/9.,0.,1.);vec3 body=mix(outgoingLight,vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})*(.5+wv(op)*.4),clamp(.25+sc,0.,.85));outgoingLight=body;
      ${mirror ? `vec4 mp=mM*vec4(vWp.x,${mirror.y.toFixed(3)},vWp.z,1.);vec2 mu=mp.xy/mp.w+on.xz*.16;vec3 mc=textureLod(mT,mu,1.5).rgb;outgoingLight=mix(outgoingLight,min(mc,vec3(8.)),mOn*clamp(fr*.46+.02,0.,.36));` : ''}
      float fl=vn(op*2.2+oT*.3)*.6+vn(op*7.+oT*.5)*.4;float ln=sin(sh*1.3+oT*1.1+vn(op*.3)*4.);float fo=smoothstep(4.5,0.,sh)*smoothstep(.35,.75,fl+ln*.35)+smoothstep(.62,.9,wv(op)*.8+fl*.4)*.25;
      outgoingLight+=vec3(.75,.85,.9)*fo*${foam.toFixed(2)}*(.12+.5*length(directLight.color));}
      #include <opaque_fragment>`.replace('directLight.color', 'reflectedLight.indirectDiffuse+reflectedLight.directDiffuse'));
  });
  const o3 = new T.Mesh(g, m); o3.receiveShadow = true; o3.onBeforeRender = () => { t.value = performance.now() / 1000; }; return o3;
}
