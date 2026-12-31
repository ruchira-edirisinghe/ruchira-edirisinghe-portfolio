import * as T from 'three';
import type { Lamp } from './lamps';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';

const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = `uniform highp sampler2D dep;uniform mat4 iP,iV;uniform vec3 eye;
vec3 wAt(vec2 u,float d){vec4 p=iP*vec4(u*2.-1.,d*2.-1.,1.);p.xyz/=p.w;return (iV*vec4(p.xyz,1.)).xyz;}`;

export interface Air { color: string; density: number; sun?: number; g?: number; height?: number; base?: number; lamps?: number; far?: number; /** How much of the sun in it the light version shows, which cannot tell where it is stopped. */ lite?: number }

/** Stands in for a shadow map where there is no sun. */
const blank = new T.DepthTexture(1, 1, T.UnsignedIntType); blank.compareFunction = T.LessEqualCompare; blank.minFilter = blank.magFilter = T.LinearFilter; blank.needsUpdate = true;
/**
 * Light you can see in the air. The sun is followed step by step through its
 * shadow map, so pillars and leaves cut real shafts; lamps use the exact sum of
 * their light along the line of sight, which costs almost nothing.
 */
export class Volume extends Effect {
  rt = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }); scene = new T.Scene(); c = new T.Camera(); m: T.ShaderMaterial; lights: Lamp[] = []; sun?: T.DirectionalLight; frame = 0;
  static readonly L = 14;
  constructor(public cam: T.PerspectiveCamera, steps = 18) {
    super('Volume', `uniform sampler2D vol;uniform vec2 vpx;
      void mainImage(const in vec4 a,const in vec2 uv,const in float depth,out vec4 o){vec4 s=vec4(0.);float w=0.,z=getViewZ(depth);
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=uv+vec2(i,j)*vpx*1.3;vec4 v=texture2D(vol,q);float zz=getViewZ(texture2D(depthBuffer,q).r);float k=1./(1.+abs(zz-z)*3./(1.+abs(z)*.1));s+=v*k;w+=k;}s/=w;o=vec4(a.rgb*s.a+s.rgb,a.a);}`,
      { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC, uniforms: new Map<string, T.Uniform>([['vol', new T.Uniform(null)], ['vpx', new T.Uniform(new T.Vector2())]]) });
    this.uniforms.get('vol')!.value = this.rt.texture;
    this.m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { STEPS: steps }, vertexShader: quad,
      uniforms: { dep: { value: null }, iP: { value: null }, iV: { value: null }, eye: { value: new T.Vector3() }, sM: { value: new T.Matrix4() }, sT: { value: null }, sC: { value: new T.Color(0) }, sD: { value: new T.Vector3(0, 1, 0) }, hasS: { value: 0 }, fC: { value: new T.Color(0) }, fK: { value: new T.Vector4() }, lP: { value: Array.from({ length: Volume.L }, () => new T.Vector4()) }, lC: { value: Array.from({ length: Volume.L }, () => new T.Vector3()) }, nL: { value: 0 }, fr: { value: 0 }, far: { value: 200 } },
      fragmentShader: `precision highp float;precision highp sampler2DShadow;varying vec2 vUv;${DEPTH}
      uniform sampler2DShadow sT;uniform mat4 sM;uniform vec3 sC,sD,fC;uniform vec4 fK;uniform float hasS,fr,far;uniform vec4 lP[${Volume.L}];uniform vec3 lC[${Volume.L}];uniform int nL;
      float ign(vec2 p){return fract(52.9829189*fract(dot(p+5.588*fr,vec2(.06711056,.00583715))));}
      void main(){float d=textureLod(dep,vUv,0.).r;vec3 w=wAt(vUv,d),r=w-eye;float L=min(length(r),far);r=normalize(r);vec3 s=vec3(0.);
        float den=fK.x,hf=fK.y,base=fK.z,jit=ign(gl_FragCoord.xy);
        // how much air there is along the way: thicker near the ground
        float k=max(hf,1e-4)*r.y,h0=exp(-max(hf,0.)*(eye.y-base)),od=den*min(h0,4.)*(abs(k*L)<1e-3?L:(1.-exp(-clamp(k*L,-30.,30.)))/k);float tr=exp(-min(od,6.));
        s+=fC*(1.-tr);
        if(hasS>.5){float mL=min(L,64.),st=mL/float(STEPS),t=st*jit,a=0.;float mu=dot(r,sD),g=fK.w,ph=.25*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)+.05;
          for(int i=0;i<STEPS;i++){vec3 p=eye+r*t;vec4 q=sM*vec4(p,1.);q.xyz/=q.w;float v=1.;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.)v=texture(sT,vec3(q.xy,q.z-.001));a+=v*exp(-hf*max(p.y-base,0.))*exp(-den*t*.6);t+=st;}
          s+=sC*a*st*ph*den*9.;}
        for(int i=0;i<nL;i++){vec3 q=lP[i].xyz-eye;float b=dot(q,r),h=sqrt(max(dot(q,q)-b*b,.02)),R=lP[i].w;if(h>R)continue;float e=1.-h/R;s+=lC[i]*(atan((L-b)/h)-atan(-b/h))/h*e*e;}
        gl_FragColor=vec4(min(s,vec3(24.)),tr);}` });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), this.m); q.frustumCulled = false; this.scene.add(q);
  }
  set(a: Air | undefined, sun: T.DirectionalLight | undefined, lights: Lamp[], shade?: T.DirectionalLight) {
    this.shade = shade; const u = this.m.uniforms, z = a ?? { color: '#000', density: 0 }; u.fC.value.set(z.color); u.fK.value.set(z.density, z.height ?? .08, z.base ?? 0, z.g ?? .62); this.sun = z.sun ? sun : undefined; u.sC.value.set(sun?.color ?? 0).multiplyScalar((sun?.intensity ?? 0) * (z.sun ?? 0)); if (sun) u.sD.value.copy(sun.userData.dir); this.lights = z.lamps === 0 ? [] : lights; this.k = z.lamps ?? 1; u.far.value = z.far ?? 200; this.beams.copy(u.sC.value); this.calm = 1;
  }
  /** How much of the sun's own light hangs in the air just here. */ calm = 1; private beams = new T.Color(0); k = 1; private v = new T.Vector3(); private shade?: T.DirectionalLight;
  setDepthTexture(t: T.Texture) { this.m.uniforms.dep.value = t; }
  setSize(w: number, h: number) { this.rt.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.uniforms.get('vpx')!.value.set(2 / w, 2 / h); }
  update(r: T.WebGLRenderer) {
    const u = this.m.uniforms, c = this.cam; u.iP.value = c.projectionMatrixInverse; u.iV.value = c.matrixWorld; c.getWorldPosition(u.eye.value); u.sC.value.copy(this.beams).multiplyScalar(this.calm); u.fr.value = this.frame = (this.frame + 1) % 64;
    const s = (this.shade ?? this.sun)?.shadow, map = (s?.map as any)?.depthTexture ?? null; u.hasS.value = map ? 1 : 0; u.sT.value = map ?? blank; if (s) u.sM.value.copy(s.matrix);
    const near = this.lights.filter((l) => l.halo && l.intensity > 0).map((l) => { l.getWorldPosition(this.v); return { l, p: this.v.clone(), d: this.v.distanceTo(u.eye.value) }; }).sort((a, b) => a.d - b.d).slice(0, Volume.L); u.nL.value = near.length;
    near.forEach(({ l, p, d }, i) => { const e = Math.max(0, 1 - d / 60), k = l.intensity * .0011 * this.k * e; u.lP.value[i].set(p.x, p.y, p.z, Math.min(l.distance || 14, 16)); u.lC.value[i].set(l.color.r * k, l.color.g * k, l.color.b * k); });
    const o = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.scene, this.c); r.setRenderTarget(o);
  }
  dispose() { this.rt.dispose(); this.m.dispose(); super.dispose(); }
}

/**
 * Motion blur from the camera's own movement. Whatever travels with the camera
 * (the visitor) moves with it and stays sharp.
 */
export class MotionBlur extends Effect {
  last = new T.Matrix4(); first = true; who = new T.Vector3(); was = new T.Vector3(); on = true;
  constructor(public cam: T.PerspectiveCamera, n = 9) {
    super('MotionBlur', `uniform mat4 iP,iV,lVP;uniform vec3 eye,who,mov;uniform float amt;
      vec2 velo(vec2 u,float d){vec4 p=iP*vec4(u*2.-1.,d*2.-1.,1.);p.xyz/=p.w;vec3 w=(iV*vec4(p.xyz,1.)).xyz;vec3 q=w-who;float me=smoothstep(1.25,.75,length(q.xz))*step(-.15,q.y)*step(q.y,2.4);vec4 l=lVP*vec4(w-mov*me,1.);vec2 v=(u-(l.xy/l.w*.5+.5))*amt;float k=length(v);return k>.045?v*.045/k:v;}
      void mainImage(const in vec4 a,const in vec2 uv,const in float depth,out vec4 o){vec2 v=velo(uv,depth);if(dot(v,v)<1.5e-6){o=a;return;}
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5,z=getViewZ(depth),w=1.;vec3 s=a.rgb;
        for(int i=0;i<${n};i++){vec2 q=uv+v*((float(i)+.5+j)/${n}.-.5);float dz=getViewZ(readDepth(q))-z;float k=dz>.6?.12:1.;s+=texture2D(inputBuffer,q).rgb*k;w+=k;}o=vec4(s/w,a.a);}`,
      { attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.SRC, uniforms: new Map<string, T.Uniform>([['iP', new T.Uniform(new T.Matrix4())], ['iV', new T.Uniform(new T.Matrix4())], ['lVP', new T.Uniform(new T.Matrix4())], ['eye', new T.Uniform(new T.Vector3())], ['who', new T.Uniform(new T.Vector3())], ['mov', new T.Uniform(new T.Vector3())], ['amt', new T.Uniform(0)]]) });
  }
  update(_r: T.WebGLRenderer, _i: T.WebGLRenderTarget, dt = .016) {
    const u = this.uniforms, c = this.cam, vp = new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    u.get('iP')!.value.copy(c.projectionMatrixInverse); u.get('iV')!.value.copy(c.matrixWorld); u.get('lVP')!.value.copy(this.first ? vp : this.last); u.get('who')!.value.copy(this.who); u.get('mov')!.value.copy(this.who).sub(this.was);
    // the same smear at any frame rate, as if the shutter were open for 1/50 s
    u.get('amt')!.value = this.on && !this.first ? Math.min(1.4, .02 / Math.max(dt, .004)) : 0; this.last.copy(vp); this.was.copy(this.who); this.first = false;
  }
}

/** The rush into a gate: the picture is drawn out towards the edges and its colours come apart. */
export class Rush extends Effect {
  constructor() {
    super('Rush', `uniform float k;
      void mainImage(const in vec4 a,const in vec2 uv,out vec4 o){vec2 d=uv-.5;float r=dot(d,d)*2.;vec3 s=vec3(0.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        for(int i=0;i<7;i++){float t=(float(i)+j)/7.;float b=k*r*(.05+.13*t);s.r+=texture2D(inputBuffer,.5+d*(1.-b*1.55-k*r*.035)).r;s.g+=texture2D(inputBuffer,.5+d*(1.-b)).g;s.b+=texture2D(inputBuffer,.5+d*(1.-b*.45+k*r*.035)).b;}
        o=vec4(s/7.,a.a);}`, { attributes: EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.SRC, uniforms: new Map<string, T.Uniform>([['k', new T.Uniform(0)]]) });
  }
  get k() { return this.uniforms.get('k')!.value; }
  set k(v: number) { this.uniforms.get('k')!.value = v; }
}

export interface Look { shadows?: string; lights?: string; lift?: number; gamma?: number; gain?: number; contrast?: number; sat?: number; grain?: number; fringe?: number }
/** The final colour: a tint for the darks and one for the brights, contrast, grain and a trace of lens fringe. */
export class Grade extends Effect {
  constructor() {
    super('Grade', `uniform vec3 sh,hi;uniform vec4 lg;uniform vec2 cs;uniform float gr,tm;
      void mainImage(const in vec4 a,const in vec2 uv,out vec4 o){vec3 c=pow(clamp(a.rgb,0.,1.),vec3(1./2.2));float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(c,c*c*(3.-2.*c),lg.w);c*=mix(sh,vec3(1.),smoothstep(0.,.42,l));c*=mix(vec3(1.),hi,smoothstep(.35,1.,l));
        c=pow(max(c*lg.z+lg.x*(1.-c),0.),vec3(1./lg.y));l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,cs.x);
        float n=fract(sin(dot(gl_FragCoord.xy+tm*61.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=n*gr*(1.-l*.7);o=vec4(pow(clamp(c,0.,1.),vec3(2.2)),a.a);}`,
      { uniforms: new Map<string, T.Uniform>([['sh', new T.Uniform(new T.Color())], ['hi', new T.Uniform(new T.Color())], ['lg', new T.Uniform(new T.Vector4(0, 1, 1, .2))], ['cs', new T.Uniform(new T.Vector2(1, 0))], ['gr', new T.Uniform(.02)], ['tm', new T.Uniform(0)]]) });
  }
  set(l: Look = {}) { const u = this.uniforms; u.get('sh')!.value.set(l.shadows ?? '#e9efff').convertLinearToSRGB(); u.get('hi')!.value.set(l.lights ?? '#fffaf0').convertLinearToSRGB(); u.get('lg')!.value.set(l.lift ?? 0, l.gamma ?? 1, l.gain ?? 1.02, l.contrast ?? .28); u.get('cs')!.value.set(l.sat ?? 1.06, 0); u.get('gr')!.value = l.grain ?? .022; }
  update(_r: any, _i: any, dt = 0) { this.uniforms.get('tm')!.value = (this.uniforms.get('tm')!.value + dt) % 10; }
}
