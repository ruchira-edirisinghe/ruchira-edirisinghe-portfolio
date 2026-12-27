/**
 * The whirlpool between worlds. The last picture of the world being left is wound
 * round a hole in space and pulled in; then a spinning throat of stars, with the
 * next world small at its far end, until that fills the screen and goes white.
 * It has no part in the main scene, so it can run in a worker and stay smooth
 * while the next world is being built.
 */
export interface Go { frame: ImageBitmap; img: string; from: string; to: string; w: number; h: number }
const VS = `#version 300 es
out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(v,0.,1.);}`;
const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform float t,k,e,f,a;uniform vec3 c,d;uniform sampler2D A,B;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
float fb(vec2 p){float s=0.,w=.5;for(int i=0;i<5;i++){s+=w*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;w*=.5;}return s;}
vec3 stars(float ang,float dep,float N,float sp,float th){float u=fract(ang/6.2831853)*N;vec2 id=vec2(floor(u),floor(dep*sp));float r=h(id);vec2 q=vec2(fract(u)-.5,fract(dep*sp)-.5);float s=step(th,r)*smoothstep(.34,.0,abs(q.x-(h(id+7.)-.5)*.5))*smoothstep(.5,.05,abs(q.y));return s*mix(vec3(1.),mix(c,vec3(.6,.8,1.),h(id+3.)),.55)*(.5+r);}
void main(){
  vec2 p=v*vec2(a,1.)+.05*vec2(sin(t*.8),cos(t*.63))*k;float r=length(p),g=atan(p.y,p.x),l=log(r+.015);
  float dep=-l*.9+t*1.5,ang=g+l*2.1+t*.75;vec2 w=vec2(cos(ang),sin(ang));
  float m=fb(w*1.7+vec2(dep*1.5,-dep*1.1)),m2=fb(w*3.4-vec2(dep*2.6,dep)+4.);
  vec3 deep=mix(d*d*.12,vec3(.012,.010,.05),.6);vec3 col=mix(deep,mix(d,c,smoothstep(.2,.8,m2)),smoothstep(.36,.82,m)*.9);
  col+=mix(c,vec3(1.),.5)*pow(smoothstep(.52,.92,m*.55+m2*.55),3.)*1.7;
  float ga=abs(fract((ang+m*.5)*24./6.2831853)-.5),gd=abs(fract(dep*3.+m*.35)-.5);float grid=smoothstep(.47,.5,ga)+smoothstep(.46,.5,gd);col+=mix(c,vec3(.75,.85,1.),.5)*grid*.1*smoothstep(.06,.5,r);
  col+=stars(ang+.4,dep,56.,1.3,.9)*1.6+stars(ang,dep*1.6+3.,120.,2.2,.93)*1.4+stars(ang*1.+2.,dep*2.4,210.,3.4,.95);col*=smoothstep(.0,.35,r)*.9+.1;
  // the far end
  float er=.055+.02*sin(t*3.)+e*e*2.6;vec2 b=p/er;float br=length(b);if(br<1.){vec2 q=b*(.72+.28*br*br);float s=(1.-e)*1.2*br*br;q=mat2(cos(s),-sin(s),sin(s),cos(s))*q;vec3 B0=texture(B,q*vec2(.5/max(a*.62,1.),-.5)+.5).rgb;col=mix(B0*1.15,col,smoothstep(.86,1.,br));}
  col+=mix(c,vec3(1.),.6)*(exp(-abs(br-1.)*7.)*.9+exp(-r*r*(26.-20.*e))*.35);
  // the picture being pulled in
  float hole=k*k*k*2.5,R=length(vec2(a,1.))+.1;if(r>hole*.92&&k<1.){float x=(r-hole)/max(R-hole,.05),tw=k*(1.6+5.5*exp(-max(r-hole,0.)*2.6));float rr=max(x,0.)*R*(1.+.25*k)+hole*.12;float ch=.012*k*k;vec3 F;for(int i=0;i<3;i++){vec2 q=vec2(cos(g+tw),sin(g+tw))*rr*(1.+ch*float(i-1));F[i]=texture(A,clamp(q/vec2(a,1.)*.5+.5,.001,.999))[i];}
    float rim=exp(-max(r-hole,0.)*(9.-4.*k))*smoothstep(0.,.25,k);F=F*(1.-.45*rim)+mix(c,vec3(1.),.35)*rim*rim*1.5;col=mix(col,F,smoothstep(hole*.92,hole+.03,r));}
  col=col/(1.+max(col-.8,0.)*.6);o=vec4(mix(col,mix(vec3(1.),c,.09),f),1.);}`;

const ease = (x: number) => x * x * (3 - 2 * x), rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
export class Whirl {
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}; private tex: WebGLTexture[] = []; private t0 = 0; private at = 0; private live = false;
  constructor(private c: OffscreenCanvas | HTMLCanvasElement, private say: (m: 'in' | 'white') => void) {
    const gl = (this.gl = c.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext), p = gl.createProgram()!; for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as [number, string][]) { const x = gl.createShader(k)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); gl.useProgram(p); for (const n of 'tkefacdAB') this.u[n] = gl.getUniformLocation(p, n); gl.uniform1i(this.u.A, 0); gl.uniform1i(this.u.B, 1); gl.bindVertexArray(gl.createVertexArray()); for (const i of [0, 1]) { const x = gl.createTexture()!; this.tex.push(x); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 16, 40, 255])); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  }
  private put(i: number, b: ImageBitmap, flip: boolean) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); }
  go(g: Go) {
    const gl = this.gl; this.c.width = g.w; this.c.height = g.h; gl.viewport(0, 0, g.w, g.h); this.put(0, g.frame, true); fetch(g.img).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((b) => this.put(1, b, false)).catch(() => {});
    gl.uniform1f(this.u.a, g.w / g.h); gl.uniform3fv(this.u.c, rgb(g.to)); gl.uniform3fv(this.u.d, rgb(g.from)); this.t0 = performance.now(); this.at = 0; let told = false, white = false; if (this.live) return; this.live = true;
    const step = () => { if (!this.live) return; const now = performance.now(), t = (now - this.t0) / 1000, k = Math.min(t / 1.35, 1), e = this.at ? Math.max(0, Math.min((now - this.at) / 900, 1)) : 0; gl.uniform1f(this.u.t, t); gl.uniform1f(this.u.k, ease(k)); gl.uniform1f(this.u.e, ease(e)); gl.uniform1f(this.u.f, ease(Math.max(0, Math.min(1, e * 1.7 - .7)))); gl.drawArrays(gl.TRIANGLES, 0, 3); if (k >= 1 && !told) { told = true; this.say('in'); } if (e >= 1 && !white) { white = true; this.say('white'); this.live = false; return; } requestAnimationFrame(step); }; step();
  }
  /** The next world is ready: fly out of the far end, not before a breath in the throat. */
  end() { this.at = Math.max(performance.now(), this.t0 + 2600); }
}
