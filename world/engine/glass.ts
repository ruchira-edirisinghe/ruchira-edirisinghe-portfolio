import * as T from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';

const quad = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', WIDE = 640, lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const small = () => { const t = new T.WebGLRenderTarget(WIDE, 360, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); return t; };
const shrink = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: { value: null }, px: { value: new T.Vector2() } }, vertexShader: quad, fragmentShader: 'varying vec2 v;uniform sampler2D s;uniform vec2 px;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++)c+=min(texture2D(s,v+(vec2(float(i%2),float(i/2))-.5)*px),vec4(4.));gl_FragColor=vec4(c.rgb*.25,1.);}' });
const flat = new T.Scene(), front = new T.Camera(); { const q = new T.Mesh(new T.PlaneGeometry(2, 2), shrink); q.frustumCulled = false; flat.add(q); }

/** How the glass stands: how thick it is, how dark, and how far the last world has run off it. */
export interface Pane { k: number; dark: number; mix: number }

/**
 * Liquid glass between two worlds. The picture falls out of focus behind it, is
 * bent by slow waves and goes dark enough to read a name on. The old world runs
 * off the glass while the new one comes up behind it.
 */
export class Glass extends Effect {
  private now = small(); private old = small(); private fresh = true; at: Pane = { k: 0, dark: 0, mix: 1 }; private t = 0; private n = 0; /** There is no new picture, only the last one to look at. */ still = false;
  constructor() {
    super('Glass', `uniform sampler2D now,old;uniform vec4 g;uniform vec3 ink;uniform float asp;
      float wave(vec2 p){float t=g.w;p+=.4*vec2(sin(p.y*2.1+t*.7),cos(p.x*1.8-t*.6));return sin(p.x*3.1+t*.8)*sin(p.y*2.7-t*.7)+.45*sin(p.x*5.3-p.y*4.1+t*1.1);}
      vec3 seen(sampler2D s,vec2 u,vec2 bend,float r,float lod){vec3 c=vec3(0.);for(int i=0;i<9;i++){float a=float(i)*2.39996,d=sqrt((float(i)+.5)/9.)*r;vec2 q=u+vec2(cos(a)/asp,sin(a))*d;c+=vec3(textureLod(s,q+bend*1.12,lod).r,textureLod(s,q+bend,lod).g,textureLod(s,q+bend*.88,lod).b);}return c/9.;}
      void mainImage(const in vec4 a,const in vec2 uv,out vec4 o){float k=g.x;vec2 p=vec2(uv.x*asp,uv.y)*1.25;float h=wave(p);vec2 n=vec2(wave(p+vec2(.02,0.))-h,wave(p+vec2(0.,.02))-h)/.02;
        vec2 bend=-n*.0105*k;float r=.05*k,lod=3.4*k;vec3 c=seen(now,uv,bend,r,lod);
        if(g.z<1.){float e=.5+h*.3;c=mix(seen(old,uv,bend,r,lod),c,smoothstep(e-.22,e+.22,g.z*1.6-.3));}
        c=mix(a.rgb,c,smoothstep(0.,.22,k));float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c*mix(1.,.13,g.y),ink*(1.+l*.4),g.y*.55);
        vec3 N=normalize(vec3(-n*.42,1.));float s=pow(max(dot(N,normalize(vec3(-.5,.62,.75))),0.),34.);c+=(ink*2.+.05)*s*k*.55;o=vec4(c,a.a);}`,
      { attributes: EffectAttribute.CONVOLUTION, blendFunction: BlendFunction.SRC, uniforms: new Map<string, T.Uniform>([['now', new T.Uniform(null)], ['old', new T.Uniform(null)], ['g', new T.Uniform(new T.Vector4())], ['ink', new T.Uniform(new T.Color('#0b1022'))], ['asp', new T.Uniform(1.78)]]) });
  }
  /** The colour it goes dark in: a deep night with a little of the next world's own light. */
  tint(c: string) { this.uniforms.get('ink')!.value.set(c).multiplyScalar(.035).add(new T.Color('#0a0c1c').multiplyScalar(.8)); }
  /** Holds on to the picture as it is, to let it run off once the next one is there. */
  keep() { if (this.fresh) return; [this.now, this.old] = [this.old, this.now]; this.at.mix = 0; }
  /** Moves the glass from how it stands to how it should; a later call takes over from an earlier one. */
  to(want: Partial<Pane>, s: number, curve = (x: number) => x * x * (3 - 2 * x)) {
    const n = ++this.n, from = { ...this.at }, t0 = performance.now(); return new Promise<void>((f) => { const go = () => { if (n !== this.n) return f(); const x = Math.min(1, (performance.now() - t0) / 1000 / s), e = curve(x); for (const q of ['k', 'dark', 'mix'] as const) if (want[q] !== undefined) this.at[q] = lerp(from[q], want[q]!, e); x < 1 ? requestAnimationFrame(go) : f(); }; go(); });
  }
  get on() { return this.at.k > .002 || this.at.dark > .002; }
  update(r: T.WebGLRenderer, input: T.WebGLRenderTarget, dt = .016) {
    const u = this.uniforms, was = r.getRenderTarget(); this.t += dt; if (!this.still) { shrink.uniforms.s.value = input.texture; shrink.uniforms.px.value.set(1 / WIDE, 1 / this.now.height).multiplyScalar(.5); r.setRenderTarget(this.now); r.render(flat, front); r.setRenderTarget(was); this.fresh = false; }
    u.get('now')!.value = this.now.texture; u.get('old')!.value = this.old.texture; u.get('g')!.value.set(this.at.k, this.at.dark, this.at.mix, this.t); u.get('asp')!.value = input.width / input.height;
  }
  /** Has the shader of the small picture built ahead. */
  warm(r: T.WebGLRenderer) { const was = r.getRenderTarget(); r.setRenderTarget(this.now); r.compile(flat, front); r.setRenderTarget(was); }
  dispose() { this.now.dispose(); this.old.dispose(); super.dispose(); }
}
