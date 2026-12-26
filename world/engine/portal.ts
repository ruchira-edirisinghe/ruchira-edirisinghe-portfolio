import * as T from 'three';
import { NOISE } from './kit';
import { texture } from './assets';

/**
 * A wormhole mouth: a sphere that shows the place on the other side, bent the
 * way real lensing bends it, with a ring of stretched starlight at the rim.
 */
export function wormhole(img: string, tint: string, r = 1.7) {
  const m = new T.ShaderMaterial({ transparent: true, uniforms: { i: { value: texture(img) }, t: { value: 0 }, c: { value: new T.Color(tint) }, near: { value: 0 } },
    vertexShader: 'varying vec3 vN,vW;uniform float t,near;void main(){vec3 p=position*(1.+.012*sin(t*2.+position.y*4.)+near*.05);vN=normalize(normalMatrix*normal);vW=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: `varying vec3 vN,vW;uniform sampler2D i;uniform float t,near;uniform vec3 c;${NOISE}
    void main(){vec2 n=vN.xy;float r=clamp(length(n),0.,1.);float a=atan(n.y,n.x);vec3 v=normalize(vW-cameraPosition);
      float sw=.35*pow(r,4.)*sin(t*.4)+.12*pow(r,3.);float ca=cos(sw),sa=sin(sw);vec2 q=mat2(ca,-sa,sa,ca)*n;
      vec2 uv=vec2(.5)+q*(.30+.42*pow(r,5.))+vec2(atan(v.x,-v.z)*.06,-v.y*.12);uv=abs(mod(uv+1.,2.)-1.);uv=1.-abs(1.-uv);
      vec3 col=texture2D(i,uv).rgb*1.35;
      float st=pow(vn(vec2(a*14.+t*.3,r*3.-t*.5)),3.)*smoothstep(.72,.97,r);float rim=smoothstep(.86,.985,r);
      col=mix(col,c*(.35+st*5.),rim*.75);col+=c*pow(r,9.)*1.5+c*near*.12;float e=smoothstep(1.,.965,r);gl_FragColor=vec4(col,e);
      #include <colorspace_fragment>
    }` });
  const o = new T.Mesh(new T.SphereGeometry(r, 48, 32), m); o.renderOrder = 3;
  o.onBeforeRender = () => { m.uniforms.t.value = performance.now() / 1000; };
  return o;
}

/** The tunnel flown through between worlds; drawn over everything. */
export class Tunnel {
  scene = new T.Scene(); cam = new T.Camera(); k = 0; u;
  constructor() {
    this.u = { t: { value: 0 }, k: { value: 0 }, a: { value: 1.7 }, c: { value: new T.Color('#fff') }, d: { value: new T.Color('#fff') }, w: { value: 0 } };
    const m = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 v;uniform float t,k,a,w;uniform vec3 c,d;${NOISE}
      void main(){vec2 p=vec2(v.x*a,v.y);p+=.16*vec2(sin(t*.9),cos(t*.7));float r=length(p),g=atan(p.y,p.x)/6.2831853;float z=.34/max(r,.02);float tw=g+z*.05+t*.03;
        float s1=pow(vn(vec2(fract(tw)*90.,z*.8-t*5.)),7.)*4.;float s2=pow(vn(vec2(fract(tw+.37)*190.,z*1.6-t*9.)),11.)*7.;
        float cl=fbm(vec2(abs(fract(tw)-.5)*9.,z*1.1-t*1.7));float ed=smoothstep(.0,.55,r);
        vec3 col=mix(d,c,smoothstep(.25,.75,cl))*pow(cl,2.2)*1.5*ed+(s1+s2)*mix(vec3(1.),c,.35)*ed;
        float eye=exp(-r*r*16.);col+=mix(c,vec3(1.),.65)*eye*(.7+2.*w);
        float open=smoothstep(k*1.9+.12,k*1.9-.12,length(vec2(v.x*a,v.y))*.9);col=mix(col,vec3(1.,.97,.93),w*.9);
        gl_FragColor=vec4(pow(col/(col+.55)*1.35,vec3(.85)),k>=1.?1.:open);}` });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; this.scene.add(q);
  }
  render(r: T.WebGLRenderer, dt: number) {
    if (this.k <= 0) return;
    this.u.t.value += dt; this.u.k.value = this.k; const s = r.getSize(new T.Vector2()); this.u.a.value = s.x / s.y;
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, this.cam); r.autoClear = ac;
  }
}
