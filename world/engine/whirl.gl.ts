/**
 * The passage between worlds: the last picture leans in towards the gate with a
 * small turn and melts into soft light in the next world's colour, which waits
 * there, quietly, for as long as it is needed. It has no part in the main scene,
 * so it can run in a worker and stay smooth while the next world is made ready.
 */
export interface Go { frame: ImageBitmap; from: string; to: string; w: number; h: number }
export const ENTER = .5;
const VS = `#version 300 es
out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(v,0.,1.);}`;
const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform float t,k,a;uniform vec3 c,d;uniform sampler2D A;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y);}
void main(){
  vec2 p=v*vec2(a,1.);float r=length(p),g=atan(p.y,p.x);
  vec2 q=p*(1.1-.1*t/(1.+t));float m=n(q*1.1+vec2(t*.12,-t*.08))*.6+n(q*2.3-vec2(t*.1,t*.14))*.4;
  vec3 col=mix(mix(d*.16,vec3(.02,.02,.06),.55),c*.62,smoothstep(1.5,.1,r)*(.55+.45*m));col+=mix(c,vec3(1.),.55)*exp(-r*r*3.2)*.5;
  vec2 s=q*9.;vec2 id=floor(s);float hs=h(id);vec2 f=fract(s)-.5-(vec2(h(id+3.),h(id+9.))-.5)*.6;col+=step(.86,hs)*smoothstep(.055,0.,length(f))*(.35+.35*sin(t*2.+hs*40.));
  if(k<1.){float tw=k*k*.55*exp(-r*1.1),z=1.-.3*k*k;vec2 u=vec2(cos(g+tw),sin(g+tw))*r*z/vec2(a,1.)*.5+.5;vec3 F=texture(A,clamp(u,.001,.999)).rgb;float w=smoothstep(0.,1.,clamp(k*1.9-r*.42,0.,1.));F+=c*w*(1.-w)*1.1;col=mix(F,col,w);}
  o=vec4(col,1.);}`;

const ease = (x: number) => x * x * (3 - 2 * x), rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
export class Whirl {
  private gl: WebGL2RenderingContext; private u: Record<string, WebGLUniformLocation | null> = {}; private t0 = 0; private live = false;
  constructor(private c: OffscreenCanvas | HTMLCanvasElement, private say: (m: 'in') => void) {
    const gl = (this.gl = c.getContext('webgl2', { alpha: false, antialias: false }) as WebGL2RenderingContext), p = gl.createProgram()!; for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as [number, string][]) { const x = gl.createShader(k)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); gl.useProgram(p); for (const n of 'tkacdA') this.u[n] = gl.getUniformLocation(p, n); gl.uniform1i(this.u.A, 0); gl.bindVertexArray(gl.createVertexArray()); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  go(g: Go) {
    const gl = this.gl; this.c.width = g.w; this.c.height = g.h; gl.viewport(0, 0, g.w, g.h); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, g.frame); g.frame.close();
    gl.uniform1f(this.u.a, g.w / g.h); gl.uniform3fv(this.u.c, rgb(g.to)); gl.uniform3fv(this.u.d, rgb(g.from)); this.t0 = performance.now(); let told = false; const run = this.live; this.live = true; this.told = () => { if (!told) { told = true; this.say('in'); } }; if (run) return;
    const step = () => { if (!this.live) return; const t = (performance.now() - this.t0) / 1000, k = Math.min(t / ENTER, 1); gl.uniform1f(this.u.t, t); gl.uniform1f(this.u.k, ease(k)); gl.drawArrays(gl.TRIANGLES, 0, 3); if (k >= 1) this.told(); requestAnimationFrame(step); }; step();
  }
  private told = () => {};
  stop() { this.live = false; }
}
