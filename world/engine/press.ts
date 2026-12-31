import * as T from 'three';

/**
 * Packs the pictures on surfaces for the graphics card, on the graphics card.
 * They then take a quarter of its memory and are read faster, while what comes
 * over the network stays the small file it was. Colours become BC7, which the
 * eye cannot tell from the original; relief becomes BC5, which keeps the two
 * directions of a slope apart. Whatever a card cannot read is left as it was.
 */
const HEAD = `precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D t;uniform int from[13];uniform int lod;uniform bool srgb;layout(location=0) out uvec4 o;
vec4 px[16];
void grab(){ivec2 b=ivec2(gl_FragCoord.xy);b.y-=from[lod];ivec2 s=textureSize(t,lod)-1;for(int i=0;i<16;i++){vec4 c=texelFetch(t,min(b*4+ivec2(i&3,i>>2),s),lod);if(srgb)c.rgb=mix(c.rgb*12.92,1.055*pow(max(c.rgb,vec3(.0031308)),vec3(1./2.4))-.055,step(vec3(.0031308),c.rgb));px[i]=c;}}`;
/** One line through the colours of each 4x4 square, sixteen steps along it (BC7, mode 6). */
const COLOUR = HEAD + `
const float W[16]=float[16](0.,4.,9.,13.,17.,21.,26.,30.,34.,38.,43.,47.,51.,55.,60.,64.);
int ix[16];
float fit(uvec4 A,uvec4 B){vec4 a=vec4(A),d=vec4(B)-a;float e=0.,l=max(dot(d,d),1e-6);for(int i=0;i<16;i++){float u=clamp(dot(px[i]-a,d)/l,0.,1.)*15.;int k0=int(u),k=k0;float best=1e9;for(int j=0;j<2;j++){int q=min(k0+j,15);vec4 c=floor((a*(64.-W[q])+vec4(B)*W[q]+32.)/64.),v=c-px[i];float f=dot(v,v);if(f<best){best=f;k=q;}}ix[i]=k;e+=best;}return e;}
uvec4 snap(vec4 c,uint p){return (uvec4(clamp(floor((c-float(p))*.5+.5),0.,127.))<<1u)|p;}
void main(){grab();vec4 m=vec4(0);float low=1.;for(int i=0;i<16;i++){low=min(low,px[i].a);px[i]=floor(px[i]*255.+.5);m+=px[i];}m/=16.;bool solid=low>.998;
mat4 C=mat4(0.);vec4 lo=vec4(255.),hi=vec4(0.);for(int i=0;i<16;i++){vec4 d=px[i]-m;C+=outerProduct(d,d);lo=min(lo,px[i]);hi=max(hi,px[i]);}
vec4 v=hi-lo+vec4(.01,.013,.007,0.);{float bestc=-1.;for(int i=0;i<4;i++)if(C[i][i]>bestc){bestc=C[i][i];v=C[i]+vec4(1e-4);}}for(int i=0;i<8;i++){vec4 n=C*v;float l=length(n);if(l<1e-5)break;v=n/l;}if(length(v)<1e-6)v=vec4(.5);v=normalize(v);
float a=1e9,b=-1e9;for(int i=0;i<16;i++){float d=dot(px[i]-m,v);a=min(a,d);b=max(b,d);}vec4 E0=m+v*a,E1=m+v*b;
float best=1e12;uvec4 A=uvec4(0),B=uvec4(0);int keep[16];
for(int r=0;r<3;r++){for(uint p=0u;p<4u;p++){if(solid&&p!=3u)continue;uvec4 a0=snap(E0,p&1u),b0=snap(E1,p>>1u);if(solid){a0.a=255u;b0.a=255u;}float e=fit(a0,b0);if(e<best){best=e;A=a0;B=b0;keep=ix;}}
  float aa=0.,ab=0.,bb=0.;vec4 x=vec4(0),y=vec4(0);for(int i=0;i<16;i++){float w=W[keep[i]]/64.,u=1.-w;aa+=u*u;ab+=u*w;bb+=w*w;x+=u*px[i];y+=w*px[i];}float D=aa*bb-ab*ab;if(abs(D)<1e-4)break;E0=clamp((x*bb-y*ab)/D,0.,255.);E1=clamp((y*aa-x*ab)/D,0.,255.);}
if(keep[0]>7){uvec4 q=A;A=B;B=q;for(int i=0;i<16;i++)keep[i]=15-keep[i];}
uvec4 a7=A>>1u,b7=B>>1u;o=uvec4(64u|a7.r<<7|b7.r<<14|a7.g<<21|b7.g<<28,b7.g>>4|a7.b<<3|b7.b<<10|a7.a<<17|b7.a<<24|(A.r&1u)<<31,(B.r&1u)|uint(keep[0])<<1,0u);
for(int i=1;i<8;i++)o.z|=uint(keep[i])<<(i*4);for(int i=8;i<16;i++)o.w|=uint(keep[i])<<((i-8)*4);}`;
/** Two single channels of eight steps each (BC5); the third follows from them. */
const RELIEF = HEAD + `
uvec2 one(float v[16]){float lo=255.,hi=0.;for(int i=0;i<16;i++){lo=min(lo,v[i]);hi=max(hi,v[i]);}float a=floor(hi+.5),b=floor(lo+.5);if(a<=b)return uvec2(uint(a)|uint(a)<<8,0u);
uvec2 q=uvec2(uint(a)|uint(b)<<8,0u);for(int i=0;i<16;i++){uint s=uint(clamp(floor((a-v[i])/(a-b)*7.+.5),0.,7.)),k=s==0u?0u:s==7u?1u:s+1u;int at=16+i*3;if(at<32)q.x|=k<<at;if(at>=32)q.y|=k<<(at-32);else if(at>29)q.y|=k>>(32-at);}return q;}
void main(){grab();float x[16],y[16];for(int i=0;i<16;i++){vec3 n=normalize(px[i].xyz*2.-1.+vec3(0,0,1e-5));x[i]=(n.x*.5+.5)*255.;y[i]=(n.y*.5+.5)*255.;}o=uvec4(one(x),one(y));}`;

type Packed = { source: T.Source<any>; mips: T.CompressedTextureMipmap[]; format: T.CompressedPixelFormat };
const done = new WeakMap<object, Promise<Packed | null>>(), quad = new T.PlaneGeometry(2, 2), cam = new T.Camera(); let looks: [T.RawShaderMaterial, T.RawShaderMaterial] | undefined;
const look = (f: string) => Object.assign(new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position,1.);}', fragmentShader: f, uniforms: { t: { value: null }, from: { value: new Array(13).fill(0) }, lod: { value: 0 }, srgb: { value: false } }, depthTest: false, depthWrite: false, blending: T.NoBlending }), { /* the light version adds to every shader, which is not for this one */ onBeforeCompile() {} });
/** Whether this card can read what is made here. */
export const can = (r: T.WebGLRenderer) => r.extensions.has('EXT_texture_compression_bptc') && r.extensions.has('EXT_texture_compression_rgtc');
/** What things are made of, and only where it is marked as that (`userData.press`): posters, photographs, logos and writing are looked at closely and stay as they are. */
const fits = (t: any) => t.userData.press && !t.isCompressedTexture && t.generateMipmaps && t.format === T.RGBAFormat && t.type === T.UnsignedByteType && !t.premultiplyAlpha && t.image?.width * t.image?.height >= 65536 && t.image.width % 4 === 0 && t.image.height % 4 === 0;
/** Puts the packed picture in the place of the plain one, in copies made of it later too. */
function swap(t: any, k: Packed) { t.dispose(); t.source = k.source; t.mipmaps = k.mips; t.format = k.format; t.generateMipmaps = false; t.flipY = false; t.isCompressedTexture = true; t.clone = () => { const c = T.Texture.prototype.clone.call(t) as any; c.isCompressedTexture = true; return c; }; t.needsUpdate = true; }

async function pack(r: T.WebGLRenderer, t: T.Texture, relief: boolean): Promise<Packed | null> {
  const im = t.image as TexImageSource & { width: number; height: number }, w = im.width, h = im.height, n = Math.floor(Math.log2(Math.max(w, h))) + 1, W = w / 4; looks ??= [look(COLOUR), look(RELIEF)];
  const from: number[] = [], size = (i: number) => [Math.max(1, w >> i), Math.max(1, h >> i)]; let H = 0; for (let i = 0; i < n; i++) { from.push(H); H += Math.ceil(size(i)[1] / 4); }
  const raw = new T.Texture(im); raw.colorSpace = t.colorSpace; raw.flipY = t.flipY; raw.needsUpdate = true; const rt = new T.WebGLRenderTarget(W, H, { format: T.RGBAIntegerFormat, type: T.UnsignedIntType, internalFormat: 'RGBA32UI', depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const m = looks[relief ? 1 : 0], q = new T.Mesh(quad, m), was = r.getRenderTarget(), auto = r.autoClear, u = m.uniforms; q.frustumCulled = false; u.t.value = raw; u.srgb.value = t.colorSpace === T.SRGBColorSpace; for (let i = 0; i < 13; i++) u.from.value[i] = from[i] ?? 0;
  r.autoClear = false; for (let i = 0; i < n; i++) { const [a, b] = size(i); rt.viewport.set(0, from[i], Math.ceil(a / 4), Math.ceil(b / 4)); u.lod.value = i; r.setRenderTarget(rt); r.render(q, cam); } r.autoClear = auto; r.setRenderTarget(was); u.t.value = null;
  try {
    const all = new Uint32Array(W * H * 4); /* whole numbers in four channels can always be read back; asking the card whether they can would hold everything up */ const can = r.capabilities, ask = [can.textureFormatReadable, can.textureTypeReadable] as const; can.textureFormatReadable = can.textureTypeReadable = () => true; const read = r.readRenderTargetPixelsAsync(rt, 0, 0, W, H, all); [can.textureFormatReadable, can.textureTypeReadable] = ask; await read;
    const mips = from.map((y, i) => { const [a, b] = size(i), bw = Math.ceil(a / 4), bh = Math.ceil(b / 4), d = new Uint32Array(bw * bh * 4); for (let j = 0; j < bh; j++) d.set(all.subarray((y + j) * W * 4, (y + j) * W * 4 + bw * 4), j * bw * 4); return { data: new Uint8Array(d.buffer), width: a, height: b }; });
    if (!mips[0].data.some((v) => v)) return null;
    return { source: new T.Source({ width: w, height: h }), mips: mips as unknown as T.CompressedTextureMipmap[], format: relief ? T.RED_GREEN_RGTC2_Format : T.RGBA_BPTC_Format };
  } catch { return null; } finally { raw.dispose(); rt.dispose(); }
}
/** Swaps the pictures for packed ones. `relief` holds the ones that describe slopes: the shaders have to know about those, so this waits for them; `all` is there when the rest is done as well. */
export async function press(r: T.WebGLRenderer, all: T.Texture[], relief: Set<T.Texture>, rest: () => Promise<void>) {
  const none = Promise.resolve(); if (!can(r)) return { all: none as Promise<unknown> }; const jobs: Promise<void>[] = [], first: Promise<void>[] = [];
  for (const t of [...all].sort((a, b) => +relief.has(b) - +relief.has(a))) {
    if (!fits(t)) continue; const s = t.source; let p = done.get(s); if (!p) { done.set(s, (p = pack(r, t, relief.has(t)))); await rest(); }
    (relief.has(t) ? first : jobs).push(p.then((k) => { if (!k) return; swap(t, k); /* the one it was copied from would keep the plain picture in memory */ const o = (t as any).from; if (o && fits(o)) swap(o, k); }));
  }
  await Promise.all(first); return { all: Promise.all(jobs) as Promise<unknown> };
}
