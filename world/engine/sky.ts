import * as T from 'three';
import { NOISE, rnd, TAU } from './kit';
import { texture } from './assets';

export interface SkySpec {
  top: string; mid: string; low: string;          // the gradient, from overhead to below the horizon
  nebula?: [string, string]; amount?: number;     // two cloud colours
  stars?: number; sun?: { dir: [number, number, number]; color: string; size?: number; k?: number };
  band?: number; seed?: number; clouds?: number;
}
const quadVS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Paints a sky once into a texture, so a rich sky costs almost nothing per frame. */
export function bakeSky(r: T.WebGLRenderer, s: SkySpec, w = 2048) {
  const rt = new T.WebGLRenderTarget(w, w / 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
  rt.texture.mapping = T.EquirectangularReflectionMapping; rt.texture.wrapS = T.RepeatWrapping;
  const c = (x: string) => new T.Color(x), sun = s.sun ?? { dir: [0, -1, 0], color: '#000', k: 0 };
  const m = new T.ShaderMaterial({
    vertexShader: quadVS, depthTest: false, depthWrite: false,
    uniforms: { top: { value: c(s.top) }, mid: { value: c(s.mid) }, low: { value: c(s.low) }, na: { value: c(s.nebula?.[0] ?? '#000') }, nb: { value: c(s.nebula?.[1] ?? '#000') }, amt: { value: s.amount ?? 0 }, sd: { value: new T.Vector3(...sun.dir as [number, number, number]).normalize() }, sc: { value: c(sun.color).multiplyScalar(sun.k ?? 1) }, ss: { value: sun.size ?? 0.02 }, band: { value: s.band ?? 0 }, seed: { value: s.seed ?? 0 }, clouds: { value: s.clouds ?? 0 } },
    fragmentShader: `varying vec2 vUv;uniform vec3 top,mid,low,na,nb,sd,sc;uniform float amt,ss,band,seed,clouds;${NOISE}
    void main(){float ph=(vUv.x-.5)*6.2831853,th=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));
    vec3 col=d.y>0.?mix(mid,top,pow(d.y,.55)):mix(mid,low,pow(-d.y,.4));
    vec3 q=d*2.2+seed;float w=fbm3(q+fbm3(q*1.7)*1.6);float w2=fbm3(q*2.3+9.);
    float mask=band>0.?exp(-pow(abs(dot(d,normalize(vec3(.35,.8,.45))))/band,2.)):1.;
    float cl=smoothstep(.42,.85,w)*mask;col+=amt*(mix(na,nb,smoothstep(.35,.7,w2))*cl*1.4+nb*pow(cl,3.)*1.6);
    col*=1.-amt*.55*smoothstep(.5,.75,fbm3(q*3.1+30.))*mask;
    if(clouds>0.&&d.y>.0){vec2 u=d.xz/(d.y+.12);float c=fbm(u*1.1+seed)*.65+fbm(u*3.3)*.35;c=smoothstep(.48,.82,c)*smoothstep(0.,.18,d.y);vec3 lit=mix(mid*1.3,sc*.35+mid,pow(max(dot(d,sd),0.),4.));col=mix(col,lit,c*clouds);}
    float a=dot(d,sd);col+=sc*(smoothstep(1.-ss,1.-ss*.55,a)*2.+pow(max(a,0.),90.)*.7+pow(max(a,0.),9.)*.16);
    gl_FragColor=vec4(col,1.);}`,
  });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(); sc.add(q); q.frustumCulled = false;
  const cam = new T.Camera(), old = r.getRenderTarget();
  r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(old);
  m.dispose(); q.geometry.dispose();
  return rt;
}

export interface Hdr { rot?: number; k?: number; top?: string; low?: string; night?: number; stars?: number; paint?: string }
/**
 * A photographed high-range sky, unpacked from a small image. `top` and `low`
 * colour it, `night` pulls the zenith dark, `stars` brings the Milky Way through
 * and `paint` adds anything else (moons, aurora) as shader code on `col` and `d`.
 */
export async function hdrSky(r: T.WebGLRenderer, name: string, o: Hdr = {}, w = 2048) {
  const get = (n: string) => new Promise<T.Texture>((f) => texture(`/world/sky/${n}.webp`, false, f)), [a, b] = await Promise.all([get(name), o.stars ? get('stars') : null]);
  const rt = new T.WebGLRenderTarget(w, w / 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }); rt.texture.mapping = T.EquirectangularReflectionMapping; rt.texture.wrapS = T.RepeatWrapping;
  for (const t of [a, b]) if (t) { t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.needsUpdate = true; }
  const m = new T.ShaderMaterial({ vertexShader: quadVS, depthTest: false, depthWrite: false, uniforms: { a: { value: a }, b: { value: b }, tc: { value: new T.Color(o.top ?? '#ffffff') }, lc: { value: new T.Color(o.low ?? '#ffffff') }, p: { value: new T.Vector4((o.rot ?? 0) / TAU, o.k ?? 1, o.night ?? 0, o.stars ?? 0) } },
    fragmentShader: `varying vec2 vUv;uniform sampler2D a,b;uniform vec3 tc,lc;uniform vec4 p;${NOISE}
    vec3 hdr(sampler2D s,vec2 u){vec3 q=textureLod(s,u,0.).rgb;q*=q;return q/(1.004-q)*1.2;}
    void main(){float ph=(vUv.x-.5)*6.2831853,th=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(th)*cos(ph),sin(th),cos(th)*sin(ph));vec2 u=vec2(vUv.x-p.x,vUv.y);
      vec3 col=hdr(a,u)*p.y*mix(lc,tc,smoothstep(-.05,.6,d.y));col*=mix(1.,1.-p.z,smoothstep(0.,.7,d.y));if(p.w>0.)col+=hdr(b,vec2(vUv.x+.1298828125,vUv.y))*p.w*smoothstep(.0,.35,d.y);
      ${o.paint ?? ''}
      gl_FragColor=vec4(min(col,vec3(400.)),1.);}` });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(), old = r.getRenderTarget(); q.frustumCulled = false; sc.add(q); r.setRenderTarget(rt); r.render(sc, new T.Camera()); r.setRenderTarget(old); m.dispose(); q.geometry.dispose(); a.dispose(); b?.dispose(); return rt; // the photograph itself has done its work
}

/** Thousands of stars, each with its own colour and twinkle. */
export function starField(n = 5000, seed = 3, r = 900) {
  const R = rnd(seed), p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n);
  const tints = [[1, .82, .62], [1, .95, .88], [.72, .84, 1], [.85, .9, 1], [1, .7, .5]];
  for (let i = 0; i < n; i++) {
    const u = R() * 2 - 1, a = R() * TAU, k = Math.sqrt(1 - u * u), b = Math.pow(R(), 9), t = tints[Math.floor(R() * 5)];
    p.set([k * Math.cos(a) * r, u * r, k * Math.sin(a) * r], i * 3); const m = .3 + b * 3; c.set([t[0] * m, t[1] * m, t[2] * m], i * 3); s[i] = 1.1 + b * 3.4 + R() * .7;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('sz', new T.BufferAttribute(s, 1));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 1 } },
    vertexShader: 'attribute float sz;attribute vec3 color;varying vec3 vC;uniform float t,px;void main(){float tw=.75+.25*sin(t*(1.+fract(position.x)*2.)+position.y);vC=color*tw;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=sz*px;}',
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*smoothstep(.5,.0,d),1.);}' });
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = -5;
  o.onBeforeRender = (r) => { m.uniforms.px.value = r.getPixelRatio(); m.uniforms.t.value = performance.now() / 1000; };
  return o;
}

/**
 * A black hole drawn from real light paths. Rays are traced once on the CPU
 * (bent by the hole's mass) and the places where they cross the disc are kept
 * in two small textures; the shader then only paints the moving gas there.
 */
export async function blackHole(size = 60, tilt = 0.12, res = 512) {
  const D = 26, FOV = 0.62, half = res / 2, A = new Float32Array(res * res * 4), B = new Float32Array(res * res * 4);
  const rin = 2.7, rout = 11.5, ct = Math.cos(tilt), st = Math.sin(tilt);
  const cam = [0, D * st, D * ct], fw = [0, -st, -ct], up = [0, ct, -st];
  let t0 = performance.now();
  for (let j = 0; j < res; j++) {
    for (let i = half; i < res; i++) {
      const u = ((i + .5) / res * 2 - 1) * FOV, v = ((j + .5) / res * 2 - 1) * FOV;
      let dx = u, dy = fw[1] + up[1] * v, dz = fw[2] + up[2] * v; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      let x = cam[0], y = cam[1], z = cam[2]; const hx = y * dz - z * dy, hy = z * dx - x * dz, hz = x * dy - y * dx, h2 = hx * hx + hy * hy + hz * hz;
      const hits: number[][] = []; let dead = 0;
      for (let k = 0; k < 420; k++) {
        const r2 = x * x + y * y + z * z, r = Math.sqrt(r2); if (r < 1) { dead = 1; break; } if (r > D * 1.15 && k > 20) break;
        const dt = r < 14 ? Math.max(.045, .05 * (r - .7)) : .8, a = -1.5 * h2 / (r2 * r2 * r) * dt, py = y, px = x, pz = z;
        dx += x * a; dy += y * a; dz += z * a; x += dx * dt; y += dy * dt; z += dz * dt;
        if (py * y < 0) { const f = py / (py - y), qx = px + (x - px) * f, qz = pz + (z - pz) * f, R = Math.hypot(qx, qz); if (R > rin && R < rout) hits.push([R, qx / R, qz / R]); }
      }
      for (let s = 0; s < 2; s++) {
        const n = (j * res + (s ? res - 1 - i : i)) * 4, sg = s ? -1 : 1, h = hits[0], g = hits[1] ?? hits[2];
        A.set(h ? [h[0], h[1] * sg, h[2], dead] : [0, 0, 0, dead], n); B.set(g ? [g[0], g[1] * sg, g[2], hits.length] : [0, 0, 0, hits.length], n);
      }
    }
    if (performance.now() - t0 > 24) { await new Promise((f) => setTimeout(f)); t0 = performance.now(); }
  }
  const mk = (d: Float32Array) => { const t = new T.DataTexture(d, res, res, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: mk(A) }, b: { value: mk(B) }, t: { value: 0 }, k: { value: 1 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv;uniform sampler2D a,b;uniform float t,k;${NOISE}
    vec4 gas(vec4 h){if(h.x<.1)return vec4(0.);float r=h.x,w=2.6/pow(r,1.5);float s1=t*w,q=smoothstep(${rin.toFixed(1)},${(rin + .5).toFixed(1)},r)*smoothstep(${rout.toFixed(1)},6.5,r);
      float c=cos(s1),s=sin(s1);vec2 d=mat2(c,-s,s,c)*h.yz;float n=fbm(vec2(r*5.,0.)+d*1.6)*.55+fbm(vec2(r*13.,3.)+d*3.2)*.45;n=pow(n*1.65,2.2);
      float dop=1.+.62*h.y/sqrt(r*.42);dop=pow(dop,3.);float heat=pow(${rin.toFixed(1)}/r,1.25);
      vec3 col=mix(vec3(1.,.34,.09),vec3(1.,.86,.66),clamp(heat*1.25*dop*.62,0.,1.));return vec4(col*heat*dop*(.35+n)*3.2,1.)*q*(.45+.55*clamp(n,0.,1.));}
    vec4 at(sampler2D s,vec2 u){return texture2D(s,u);}
    void main(){vec4 A=at(a,vUv),B=at(b,vUv);vec4 g=gas(A);vec4 g2=gas(B);vec3 c=g.rgb+g2.rgb*(1.-g.a*.7);
      float R=length(vUv-.5)*2.;float edge=smoothstep(1.,.72,R);float al=max(max(A.w,clamp(max(g.a,g2.a),0.,1.)),0.);
      vec3 halo=vec3(1.,.55,.24)*.05*exp(-pow((R-.32)*5.,2.))*(1.-A.w);gl_FragColor=vec4((c+halo)*k*edge,al*edge);
      gl_FragColor.rgb=gl_FragColor.rgb;}`,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor });
  const o = new T.Mesh(new T.PlaneGeometry(size, size), m); o.renderOrder = -4;
  o.onBeforeRender = () => { m.uniforms.t.value = performance.now() / 1000; };
  return o;
}
