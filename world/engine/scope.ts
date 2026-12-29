import * as T from 'three';
import type { Game } from './game';
import { clamp, NOISE } from './kit';
import { atlas, drawn, INK, MIX, PLACE, type Sign } from './signs';

export type SightKind = 'sign' | 'gas' | 'ringed' | 'moon' | 'home' | 'galaxy' | 'hole' | 'ice';
/** Something worth finding: where it is (radians right of and above the middle), how large, and what is said about it. */
export interface Sight { n: string; s: string; k: SightKind; at: [number, number]; r: number; a: string; b: string; /** What it is made of, named one by one from close up. */ parts?: { n: string; s: string; at: [number, number] }[] }
/** The sky over one world. `top` and `low` colour the dark, `gas` the clouds between the stars. */
export interface Night { name: string; top: string; low: string; gas: [string, string, string]; seed: number; sights: Sight[]; /** Star signs, each at the sight of the same number. */ signs?: Sign[]; /** How far the view can be drawn in. */ close?: number; /** How much light is still left in the sky. */ day?: number; /** How many of the stars to leave out, from 0 to 1. */ few?: number }

const KIND: Record<SightKind, number> = { gas: 0, ringed: 1, moon: 2, home: 3, galaxy: 4, hole: 5, ice: 6, sign: 7 }, W = 1.75, LOW = -.45, HIGH = 1.15;
const quad = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** The clouds are soft, so they are painted once, wider than the view can turn, and only looked up afterwards. */
const CLOUDS = `varying vec2 vUv;uniform vec3 top,low,g0,g1,g2;uniform float seed,day;${NOISE}
void main(){vec2 p=(vUv-.5)*vec2(4.6,3.2);vec3 q=vec3(p*.62,seed);vec3 w=vec3(fbm3(q+3.1),fbm3(q+9.7),0.)-.5;float a=fbm3(q*1.3+w*2.4),b=fbm3(q*2.7+w*3.1+20.),c=fbm3(q*5.5+w*4.+40.);
  float band=exp(-pow((p.y-.32*p.x+.35*(a-.5)*2.)*.95,2.)*1.6);float d=smoothstep(.3,.8,a)*(.25+band*1.25);
  float dust=smoothstep(.44,.72,b)*band;float lane=smoothstep(.5,.66,fbm3(q*3.4+w*2.+70.))*band;
  float f=smoothstep(.42,.78,a),h=smoothstep(.4,.75,b),e=smoothstep(.44,.72,c);vec3 col=mix(low,top,smoothstep(-.1,1.,vUv.y));
  col+=g0*f*(.12+band*.75)*(.25+h);col+=g1*f*h*(.08+band)*(.3+1.1*e)*.8;col+=g2*pow(h*e,1.3)*(.15+band)*.9;col+=mix(g1,vec3(1.),.5)*pow(h*e*f,1.6)*band*1.3;
  col+=mix(g0,vec3(1.),.6)*band*dust*.07;col*=1.-.8*lane;
  gl_FragColor=vec4(max(col,0.),band*(1.-.7*lane));}`;
const HEAD = `precision highp float;uniform vec2 look,size;uniform float fov,t,seed,day,open,bare;${NOISE}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 tint(float h){return h<.2?vec3(1.,.72,.5):h<.45?vec3(1.,.93,.82):h<.8?vec3(.86,.92,1.):vec3(.62,.76,1.);}
/* the eyepiece: dark round the edge, and the way bright light rolls off */
vec4 glass(vec3 col,float a){vec2 e=abs(gl_FragCoord.xy/size*2.-1.);float rim=pow(pow(e.x,3.)+pow(e.y,3.),1./3.),k=(1.-smoothstep(.95,1.06,rim))*(1.-.38*smoothstep(.5,1.,rim));col=1.-exp(-col*1.25);return vec4(col*k*open,a);}`;
const SKY = (small: boolean) => `${HEAD}varying vec2 vUv;uniform sampler2D clouds;float sq=1.;
/* a layer of stars: one to a cell, sharp to the pixel however far the view is drawn in */
vec3 stars(vec2 p,float n,float px,float few,float k){vec2 g=p*n,c=floor(g);vec3 s=vec3(0.);for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 q=c+vec2(i,j)+step(.5,fract(g))-1.;float h=h12(q+seed*7.3+n);if(h<few||h12(q+77.7+n)<bare)continue;vec2 o=vec2(h12(q+331.7+n),h12(q+157.1+n));float d=length((g-q-o)*vec2(sq,1.))/n,m=pow((h-few)/(1.-few),9.);float r=px*(.62+m*1.5);float tw=.82+.18*sin(t*(1.2+h*3.)+h*90.);s+=tint(h12(q+411.3))*(exp(-d*d/(r*r))*(.09+m*2.6)+m*exp(-d/(r*3.))*.2)*tw;}return s*k;}
/* the few brightest, with the fine cross a mirror gives them */
vec3 bright(vec2 p,float n,float px){vec2 c=floor(p*n);vec3 s=vec3(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 q=c+vec2(i,j);float h=h12(q+seed*3.1+205.);if(h<.62||h12(q+77.7)<bare)continue;vec2 o=vec2(h12(q+303.7),h12(q+108.3))*.7+.15,d=(p-(q+o)/n)*vec2(sq,1.);float m=(h-.62)/.38,R=px*(1.6+m*1.6),l=length(d),tw=.88+.12*sin(t*2.1+h*60.);vec2 a=abs(d);float x=exp(-a.x/(R*.55))*exp(-a.y/(R*(7.+m*12.)))+exp(-a.y/(R*.55))*exp(-a.x/(R*(7.+m*12.)));s+=tint(h12(q+522.9))*(exp(-l*l/(R*R))*4.+x*.75*(.35+m)+exp(-l/(R*7.))*.12)*tw;}return s;}
void main(){float zoom=tan(fov*.5),px=2.*zoom/size.y;vec2 p=(vUv*2.-1.)*vec2(size.x/size.y,1.)*zoom,a;sq=max(.6,cos(look.y));a=look+vec2(p.x/sq,p.y);
  vec4 c=texture2D(clouds,a/vec2(4.6,3.2)+vec2(.5,.5-.35/3.2));float thick=c.a;vec3 col=c.rgb;
  float dim=1.-day*.8;col+=(stars(a,46.,px,.45,.55+thick*.6)+stars(a+9.1,120.,px*.9,.74-thick*.45,.5+thick*.7)${small ? '' : '+stars(a+4.7,250.,px*.85,.8-thick*.6,.35+thick*.6)'}+stars(a+2.3,19.,px*1.1,.35,1.))*dim+bright(a,2.1,px)*dim;
  /* now and then something burns up */ float slot=floor(t/6.5),ft=fract(t/6.5)*6.5,h=h12(vec2(slot,seed+40.));if(ft<.9&&h>.25){vec2 st=look+(vec2(h12(vec2(slot,3.)),h12(vec2(slot,79.)))-.5)*vec2(1.6,.9)*zoom*vec2(size.x/size.y,1.),dr=normalize(vec2(h-.6,-.35));vec2 hd=st+dr*ft*zoom*1.5,v=a-hd;float al=dot(v,-dr),pe=length(v+dr*al);col+=vec3(.85,.94,1.)*exp(-pe*pe/(px*px*2.2))*smoothstep(0.,px*2.,al)*exp(-al/(zoom*.34))*sin(ft/.9*3.1416)*2.2;}
  gl_FragColor=glass(col,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(h12(gl_FragCoord.xy+fract(t)*71.)-.5)/170.;}`;
/* every kind of thing has a small shader of its own on a card just large enough for it */
const CARD = 'uniform vec2 look,size;uniform float fov,far;uniform vec4 o;varying vec2 vD;void main(){vD=position.xy*2.*far*o.z;float z=tan(fov*.5);vec2 p=vec2((o.x-look.x)*max(.6,cos(look.y)),o.y-look.y)+vD;gl_Position=vec4(p/z*vec2(size.y/size.x,1.),0.,1.);}';
const THING = (small: boolean) => `${HEAD}varying vec2 vD;uniform vec4 o;uniform vec3 ca,cb;
/* one of the things to find; returns its colour and how much of the sky it covers */
vec4 thing(vec2 d,vec4 o,vec3 A,vec3 B,float px){float R=o.z,l=length(d)/R,aa=px/R*1.4;vec3 L=normalize(vec3(-.62,.42,.62));
  if(K==5){ // a black hole: the disc, bent up over the top
    if(l>4.)return vec4(0.);vec2 u=rot(.28)*d/R;float r=length(u);float hole=smoothstep(1.-aa,1.+aa,r);vec3 c=vec3(0.);float e=length(u*vec2(1.,5.2));float an=atan(u.y*5.2,u.x);float st=.55+.6*fbm(vec2(e*5.,3.)+vec2(cos(an-t*.35),sin(an-t*.35))*1.4);float dop=1.+.65*-u.x/max(e,.1);float disc=smoothstep(1.25,1.6,e)*smoothstep(3.6,1.7,e);float front=step(u.y,0.)*disc+step(0.,u.y)*disc*hole;c+=mix(A,B,smoothstep(3.2,1.3,e))*front*st*dop*2.6;
    float over=exp(-pow((r-1.42)*5.2,2.))*(u.y>0.?1.:.5);c+=mix(A,B,.6)*over*(.7+.5*fbm(vec2(atan(u.y,u.x)*3.-t*.2,r*6.)))*hole*1.7;c+=B*exp(-pow((r-1.07)*26.,2.))*1.6;c+=A*exp(-r*1.5)*.16*hole;return vec4(c,(1.-hole)*(1.-clamp(front,0.,1.)));}
  if(K==4){ // a galaxy, tipped away
    if(l>1.6)return vec4(0.);vec2 u=rot(-.55)*d/R*vec2(1.,2.1);float r=length(u),a=atan(u.y,u.x);float arm=pow(.5+.5*cos(2.*(a+log(r+.06)*2.6)+t*.02),2.2),n=fbm(u*7.+3.),f=exp(-r*3.1);float g=vn(u*150.);vec3 c=mix(B,A,smoothstep(.05,.55,r))*f*(.35+arm*1.5)*(.45+n*1.2)*2.1;c+=vec3(1.,.9,.74)*exp(-r*13.)*3.2;c+=mix(B,vec3(1.),.6)*pow(g,14.)*arm*f*9.;c*=1.-.6*smoothstep(.45,.7,fbm(u*9.+20.))*smoothstep(.1,.3,r);c*=smoothstep(1.5,.8,r);return vec4(c,0.);}
  const bool ring=K==1;if(l>(ring?2.6:1.5))return vec4(0.);vec3 col=vec3(0.);float cov=0.;vec2 u=d/R;
  if(l<1.+aa){vec3 n=vec3(u,sqrt(max(0.,1.-dot(u,u))));float sun=max(0.,dot(n,L)),edge=1.-n.z;vec3 s;vec3 m=n;m.xy=rot(ring?.42:.2)*m.xy;m.xz=rot(t*.025)*m.xz;
    if(K<2){float b=m.y+(fbm3(m*3.2)-.5)*.16,z=fbm(vec2(b*9.,1.7)),w=fbm(vec2(b*24.,4.));vec3 q=m*vec3(2.,9.,2.);float curl=fbm3(q+vec3(fbm3(q*1.3)*1.6));s=mix(A,B,smoothstep(.3,.72,z));s=mix(s,mix(A,vec3(1.),.55),smoothstep(.5,.8,w)*.55);s*=.78+.42*curl;if(!ring){vec2 e=(vec2(atan(m.x,m.z),m.y)-vec2(.35,-.32))*vec2(1.,2.1);float sp=smoothstep(.34,.2,length(e));s=mix(s,mix(B,vec3(.75,.3,.18),.6)*(.8+.5*fbm(e*14.+atan(e.y,e.x))),sp);}}
    else if(K==2){float c=0.,dk=smoothstep(.42,.62,fbm3(m*2.2+5.));vec3 bump=vec3(0.);float F=3.;for(int i=0;i<${small ? 3 : 4};i++){vec3 g=m*F,ce=floor(g+.5);vec3 o2=vec3(h31(ce),h31(ce+7.),h31(ce+13.))-.5;vec3 v=g-ce-o2*.5;float rd=.2+.2*h31(ce+21.),q=length(v)/rd;c+=(smoothstep(.75,1.,q)*smoothstep(1.35,1.,q)*.5-smoothstep(1.,.6,q)*.22)/float(i+1);bump+=normalize(v)*smoothstep(1.3,.95,q)*smoothstep(.5,.9,q)*(.55/float(i+1));F*=2.1;}s=mix(A,B,dk*.8)*(.86+.3*fbm3(m*18.))*(1.+c);bump.xz=rot(-t*.025)*bump.xz;bump.xy=rot(-.2)*bump.xy;sun=max(0.,dot(normalize(n+bump*.55),L))*smoothstep(-.05,.12,dot(n,L));}
    else if(K==3){float la=fbm3(m*2.1+vec3(8.3,1.2,4.4)),ld=smoothstep(.5,.535,la+fbm3(m*9.)*.07);vec3 sea=A*(.75+.3*la),gr=mix(vec3(.16,.36,.16),vec3(.62,.52,.32),smoothstep(.45,.65,fbm3(m*5.+2.)));s=mix(sea,gr,ld);s=mix(s,vec3(.95),smoothstep(.82,.9,abs(m.y)+fbm3(m*7.)*.1));float cl=smoothstep(.5,.74,fbm3(m*3.4+vec3(t*.012,0.,0.)+fbm3(m*6.)*.7));s=mix(s,vec3(1.),cl*.92);sun+=pow(max(0.,dot(reflect(-L,n),vec3(0.,0.,1.))),40.)*(1.-ld)*(1.-cl)*.7;}
    else{float cr=1.-abs(fbm3(m*4.)*2.-1.);cr=smoothstep(.9,.985,cr);s=mix(B,A,smoothstep(.3,.7,fbm3(m*2.6)))*(.85+.25*fbm3(m*12.));s=mix(s,A*.45,cr*.7);}
    col=s*(sun*1.35+.018);if(ring){float sh=abs(m.y+.16);col*=1.-.45*smoothstep(.07,.0,abs(sh-.04))*step(0.,n.x+.9);}
    vec3 air=K==3?vec3(.4,.65,1.):mix(B,vec3(1.),.3);col+=air*pow(edge,3.2)*smoothstep(-.25,.7,dot(n,L))*(K==2?.04:.85);cov=smoothstep(1.+aa,1.-aa,l);col*=cov;}
  if(K!=2){float g=max(0.,l-1.);col+=(K==3?vec3(.35,.6,1.):B)*exp(-g*15.)*step(1.,l)*.34*smoothstep(-.6,.9,dot(normalize(u),normalize(L.xy)));}
  if(ring){vec2 v=rot(.42)*u;v.y*=3.4;float r=length(v);float in0=smoothstep(1.28,1.31,r)*smoothstep(2.34,2.3,r);float n=.45+.55*fbm(vec2(r*22.,2.))+.35*(vn(vec2(r*90.,5.))-.5);n*=1.-.9*smoothstep(.022,.008,abs(r-1.93));n*=mix(.45,1.,smoothstep(1.3,1.6,r));float al=in0*clamp(n,0.,1.);bool back=v.y>0.;if(back)al*=1.-cov;float sd=1.-.88*smoothstep(1.02,.94,abs(dot(v*vec2(1.,.3),vec2(.55,.8))))*step(0.,dot(v,vec2(.8,-.45)));vec3 rc=mix(A,vec3(1.,.95,.86),.55)*(.55+.6*n)*sd;col=mix(col,rc,al*.94);cov=max(cov,al*.9);}
  return vec4(col,cov);}
void main(){vec4 c=thing(vD,o,ca,cb,2.*tan(fov*.5)/size.y);gl_FragColor=glass(c.rgb,clamp(c.a,0.,1.));
  #include <colorspace_fragment>
}`;

/** Looking through a telescope: a sky of its own, drawn fresh for every frame and sharp however far it is drawn in. */
export class Scope {
  on = false; look = new T.Vector2(); private aim = new T.Vector2(); private fov = .62; private want = .62; private open = 0; private leaving = false; private t = 0; private night!: Night; private named = ''; 
  private sc = new T.Scene(); private cam = new T.Camera(); private m: T.ShaderMaterial; private things: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[] = []; private rt = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }); private wash = new T.Scene(); private whole = new T.PlaneGeometry(2, 2); private over: ((v: void) => void) | null = null; onName: (n: string, s: string) => void = () => {};
  private u = { look: { value: this.look }, size: { value: new T.Vector2(1, 1) }, fov: { value: .6 }, t: { value: 0 }, seed: { value: 1 }, day: { value: 0 }, open: { value: 0 }, bare: { value: 0 } }; private card = new T.PlaneGeometry(1, 1);
  constructor(private g: Game) { this.m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: quad, fragmentShader: SKY(g.tier === 'low'), uniforms: { ...this.u, clouds: { value: null } } }); const q = new T.Mesh(this.whole, this.m); q.frustumCulled = false; this.sc.add(q); }
  private figures?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private made?: { n: Night; paint: T.ShaderMaterial; done: Promise<unknown> };
  /** Has the shaders for a sky built in the background, for somebody who may be about to look. */
  ready(n: Night) {
    if (this.made?.n === n) return this.made; const r = this.g.r, small = this.g.tier === 'low'; const old = this.made, gone = [...this.things, ...(this.figures ? [this.figures] : [])], own = this.figures?.geometry; this.sc.remove(...gone); this.figures = undefined;
    // the last sky may still be on its way through the shader compiler, which asks after its materials until it is done
    if (old) void old.done.catch(() => {}).then(() => { old.paint.dispose(); own?.dispose(); for (const x of gone) x.material.dispose(); });
    if (n.signs) { const f = (this.figures = new T.Mesh(drawn(n.signs), new T.ShaderMaterial({ ...MIX, depthTest: false, uniforms: { ...this.u, sheet: { value: null }, show: { value: 1 }, hot: { value: -1 }, line: { value: .001 }, at: { value: n.sights.slice(0, n.signs.length).map((o) => new T.Vector2(...o.at)) } }, vertexShader: `uniform vec2 look,size,at[${n.signs.length}];uniform float fov;${PLACE}void main(){vec2 q=spot(),a=at[int(d.y+.5)];float z=tan(fov*.5);gl_Position=vec4((vec2((a.x-look.x)*max(.6,cos(look.y)),a.y-look.y)+q)/z*vec2(size.y/size.x,1.),0.,1.);}`, fragmentShader: `${HEAD.replace(',t,', ',')}${INK}void main(){vec4 c=ink();if(vT.x>1.5&&vT.z>.95)c*=step(.5,abs(vT.y-hot));if(vT.x>1.5)c.rgb=-log(1.-min(c.rgb,.985))/1.25;gl_FragColor=glass(c.rgb,c.a*open);\n#include <colorspace_fragment>\n}` }))); f.frustumCulled = false; f.renderOrder = 40; this.sc.add(f); }
    this.things = n.sights.filter((o) => o.k !== 'sign').map((o, i) => { const x = new T.Mesh(this.card, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, defines: { K: KIND[o.k] }, vertexShader: CARD, fragmentShader: THING(small), uniforms: { ...this.u, o: { value: new T.Vector4(...o.at, o.r, 0) }, far: { value: { hole: 4, galaxy: 1.6, ringed: 2.6 }[o.k as string] ?? 1.5 }, ca: { value: new T.Color(o.a) }, cb: { value: new T.Color(o.b) } } })); x.frustumCulled = false; x.renderOrder = i + 1; this.sc.add(x); return x; });
    const paint = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: quad, fragmentShader: CLOUDS, uniforms: { top: { value: new T.Color(n.top) }, low: { value: new T.Color(n.low) }, g0: { value: new T.Color(n.gas[0]) }, g1: { value: new T.Color(n.gas[1]) }, g2: { value: new T.Color(n.gas[2]) }, seed: { value: n.seed }, day: { value: n.day ?? 0 } } }), q = new T.Mesh(this.whole, paint), was = r.getRenderTarget(); q.frustumCulled = false; this.wash.clear(); this.wash.add(q);
    const done = [r.compileAsync(this.sc, this.cam)]; r.setRenderTarget(this.rt); done.push(r.compileAsync(this.wash, this.cam)); r.setRenderTarget(was); return (this.made = { n, paint, done: Promise.all(done) });
  }
  /** Puts an eye to it. Resolves when it is taken away again. */
  async enter(n: Night, first = 0) {
    const r = this.g.r, u = this.u; this.on = true; this.leaving = false; this.night = n; this.t = 20 + n.seed; this.open = 0; this.named = ''; await this.ready(n).done; const f = this.figures; if (f && n.signs) { f.material.uniforms.sheet.value?.dispose(); f.material.uniforms.sheet.value = await atlas(n.signs, this.g.tier === 'low' ? 1 : 1.5); }
    const H = this.g.tier === 'low' ? 1024 : 1536, was = r.getRenderTarget(); this.rt.setSize(H * 1.4375, H); r.setRenderTarget(this.rt); r.render(this.wash, this.cam); r.setRenderTarget(was); this.m.uniforms.clouds.value = this.rt.texture; u.seed.value = n.seed; u.day.value = n.day ?? 0; u.bare.value = n.few ?? 0;
    const o = n.sights[first % n.sights.length]; const near = o.k === 'sign' ? 1 : .82; this.aim.set(o.at[0] * near, o.at[1] * (near - (near < 1 ? .02 : 0)) - (o.k === 'sign' ? .08 : 0)); this.look.set(this.aim.x + .16, this.aim.y - .1); this.fov = .95; this.want = clamp(o.r * (o.k === 'hole' ? 7 : 5.2), .3, .7); return new Promise<void>((f) => (this.over = f));
  }
  leave() { this.leaving = true; }
  /** Follows a finger or the mouse: the sky moves with it. */
  drag(dx: number, dy: number) { const k = 2 * Math.tan(this.fov / 2) / innerHeight; this.aim.x -= dx * k; this.aim.y += dy * k; }
  zoom(k: number) { this.want = clamp(this.want * k, this.night.close ?? .16, 1.05); }
  frame(dt: number) {
    if (!this.over) return; const g = this.g, u = this.u, k = g.keys, has = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0), v = dt * this.fov * .9, e = 1 - Math.exp(-dt * 9); this.t += dt;
    this.aim.x += (has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft')) * v; this.aim.y += (has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown')) * v; this.aim.set(clamp(this.aim.x, -W, W), clamp(this.aim.y, LOW, HIGH)); this.look.lerp(this.aim, e); this.fov += (this.want - this.fov) * (1 - Math.exp(-dt * 4));
    this.open = clamp(this.open + (this.leaving ? -dt * 4 : dt * 1.6)); const o = this.open; u.open.value = o * o * (3 - 2 * o); u.fov.value = this.fov * (innerWidth < innerHeight ? 1.25 : 1); u.t.value = this.t; g.r.getDrawingBufferSize(u.size.value); g.r.info.reset(); g.r.setRenderTarget(null); g.r.render(this.sc, this.cam);
    let s: Sight | null = null, d = this.fov * .3; for (const x of this.night.sights) { const l = Math.hypot(x.at[0] - this.look.x, x.at[1] - this.look.y) - x.r * .5; if (l < d) { d = l; s = x; } } let part: { n: string; s: string } | null = null; if (s?.parts && this.fov < .5) { let q = .075; for (const x of s.parts) { const l = Math.hypot((x.at[0] - this.look.x) * Math.cos(this.look.y), x.at[1] - this.look.y); if (l < q) { q = l; part = x; } } } const say = part ?? s; if (this.figures) { const v = this.figures.material.uniforms; v.hot.value = s?.k === 'sign' ? this.night.sights.indexOf(s) : -1; v.line.value = Math.max(.0011, 1.2 * Math.tan(u.fov.value / 2) / u.size.value.y * 2); }
    if ((say?.n ?? '') !== this.named) { this.named = say?.n ?? ''; this.onName(say?.n ?? '', say?.s ?? ''); if (s) g.sound.hit('blip', { k: .4 }); }
    if (this.leaving && o <= 0) { const f = this.over; this.over = null; this.on = false; this.rt.setSize(8, 8); const v = this.figures?.material.uniforms.sheet; if (v) { v.value?.dispose(); v.value = null; } f(); }
  }
}

/** The five skies there are telescopes under. */
export const NIGHTS: Record<string, Night> = {
  station: { name: 'Telescope', top: '#03040b', low: '#0b0710', gas: ['#5a2a18', '#a8582a', '#3a4f9a'], seed: 3.7, sights: [{ n: 'The black hole', k: 'hole', at: [0, .3], r: .062, a: '#ff7a2a', b: '#ffe6c0', s: 'The bright band over the top is the back of the disc. Its light bends round to reach you.' }, { n: 'Home', k: 'home', at: [.95, .56], r: .05, a: '#1d5fae', b: '#ffffff', s: 'A pale blue dot, a good deal closer than usual. If you look hard, somebody is putting the kettle on.' }, { n: 'The amber giant', k: 'ringed', at: [-.85, .52], r: .085, a: '#c98a52', b: '#f3d9ae', s: 'Its rings are ice and rubble, thinner than a street is wide.' }, { n: 'A far spiral', k: 'galaxy', at: [-.12, .95], r: .18, a: '#6f8fff', b: '#ffd2a0', s: 'Two hundred billion suns. The light left before anybody was here to look.' }] },
  library: { name: 'Great telescope', top: '#050617', low: '#10102c', gas: ['#40307a', '#8a5ac8', '#4a8ad0'], seed: 8.2, sights: [{ n: 'The lantern planet', k: 'ringed', at: [-.1, .42], r: .1, a: '#b98ad8', b: '#f4d9ff', s: 'The old books call it a reading lamp somebody forgot to put out.' }, { n: 'A silver moon', k: 'moon', at: [.85, .6], r: .1, a: '#e6e2da', b: '#8a8792', s: 'Every crater has a name. Most of them are librarians.' }, { n: 'The whirlpool', k: 'galaxy', at: [-.95, .72], r: .2, a: '#8aa0ff', b: '#ffdcae', s: 'It turns once in two hundred million years. Do not wait for it.' }, { n: 'A world of ice', k: 'ice', at: [.45, .02], r: .055, a: '#8ad0ff', b: '#f2fbff', s: 'Blocks of frozen light, and somebody small explaining them to a goose.' }] },
  gallery: { name: 'Cloud telescope', top: '#1a1440', low: '#6a3350', gas: ['#5a2f6a', '#c06a6a', '#e0a070'], seed: 5.1, day: .3, sights: [{ n: 'The evening moon', k: 'moon', at: [0, .3], r: .13, a: '#fff0dc', b: '#a99a9a', s: 'Up early, so that it can see the paintings before they close.' }, { n: 'The peach giant', k: 'gas', at: [-.9, .55], r: .1, a: '#e08a5a', b: '#ffe0c0', s: 'Painted in stripes, by hand, by somebody with a great deal of time.' }, { n: 'A pink spiral', k: 'galaxy', at: [.9, .7], r: .14, a: '#ff8ac0', b: '#ffe6c8', s: 'Nobody signed it.' }] },
  signal: { name: 'Field glass', top: '#04060f', low: '#1c0d12', gas: ['#5a2030', '#b0503a', '#2f7a6a'], seed: 11.6, sights: [{ n: 'The striped giant', k: 'gas', at: [0, .36], r: .1, a: '#a8623a', b: '#f2d8b0', s: 'That red spot is a storm larger than home. It has been raining for three hundred years.' }, { n: 'Home', k: 'home', at: [.8, .5], r: .045, a: '#2468b8', b: '#ffffff', s: 'A pale dot with a kettle on. The signal takes four minutes; the tea takes five.' }, { n: 'The small moon', k: 'moon', at: [-.75, .28], r: .06, a: '#b98a70', b: '#6a4a42', s: 'Shaped by things that ran into it. It does not hold a grudge.' }, { n: 'The next one over', k: 'galaxy', at: [-.35, .9], r: .16, a: '#7ab0ff', b: '#ffe0b0', s: 'It is coming this way. There is no hurry.' }] },
};
