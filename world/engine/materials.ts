import * as T from 'three';
import { LITE } from './lite';

/**
 * What makes every surface look worn and real: fine procedural relief, uneven
 * polish and soft stains, light that scatters inside skin, wax, leaves and ice,
 * and shadows that are sharp where things touch and soft further out.
 */
const chunk = T.ShaderChunk as unknown as Record<string, string>;
const swap = (name: string, from: string, to: string) => { if (!chunk[name].includes(from)) { console.warn('shader part moved:', name); return; } chunk[name] = chunk[name].replace(from, to); };

// ---- light under the surface, for every kind of light at once
swap('lights_physical_pars_fragment', 'vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
	#ifdef SSS
	{ float nl = dot( geometryNormal, directLight.direction );
		vec3 wrap = clamp( ( vec3( nl ) + uSss.rgb * .55 ) / ( 1. + uSss.rgb * .55 ), 0., 1. );
		float back = pow( clamp( dot( geometryViewDir, -normalize( directLight.direction + geometryNormal * .35 ) ), 0., 1. ), 3. );
		reflectedLight.directDiffuse += max( wrap - vec3( dotNL ), vec3( 0. ) ) * directLight.color * BRDF_Lambert( material.diffuseColor ) * ( .35 + uSss.rgb );
		reflectedLight.directDiffuse += uSss.rgb * uSss.a * ( back + .12 ) * directLight.color * BRDF_Lambert( material.diffuseColor ) * 1.6; }
	#endif`);

/** The lamps are gone through in a real loop, written once, so the check costs next to nothing to build. */
const lamps = (c: string) => { const a = c.indexOf('NUM_POINT_LIGHTS > 0'), b = c.indexOf('NUM_SPOT_LIGHTS > 0'); return c.slice(0, a) + c.slice(a, b).replace(/#pragma unroll_loop_(start|end)/g, '').replace(/#if defined\( USE_SHADOWMAP \) && \( UNROLLED[\s\S]*?#endif/, '').replace(/RE_Direct\( directLight,[^;]*;/, 'if ( REACHES ) { $& }') + c.slice(b); };
// ---- light that cannot reach a surface is not worked out for it: lamps out of range, and any light behind it
if (/RE_Direct\( directLight,[^;]*;/.test(chunk.lights_fragment_begin)) chunk.lights_fragment_begin = `
#if defined( SSS ) || defined( USE_CLEARCOAT )
	#define REACHES directLight.visible
#else
	#define REACHES ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0. )
#endif
` + lamps(chunk.lights_fragment_begin); else console.warn('shader part moved: lights');

// ---- soft shadows: the further the thing casting it, the softer the edge
const pcf = 'float radius = shadowRadius * texelSize.x;', five = /shadow = \([\s\S]*?\) \* 0\.2;/;
if (chunk.shadowmap_pars_fragment.includes(pcf) && five.test(chunk.shadowmap_pars_fragment)) {
  // things that move: most places have none of their shadow, and are let go after four looks
  const sig = 'float getShadow( sampler2DShadow shadowMap,'; if (!chunk.shadowmap_pars_fragment.includes(sig)) console.warn('shader part moved: moving shadows');
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(sig, `float getShadowMoving( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			shadowCoord.xyz /= shadowCoord.w; shadowCoord.z += shadowBias; if ( shadowCoord.x < 0. || shadowCoord.x > 1. || shadowCoord.y < 0. || shadowCoord.y > 1. || shadowCoord.z > 1. ) return 1.;
			vec2 px = shadowRadius / shadowMapSize; float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, s = 0.; for ( int i = 0; i < 4; i ++ ) s += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 4, phi ) * px * 1.3, shadowCoord.z ) );
			if ( s > 3.99 ) return 1.; for ( int i = 0; i < 5; i ++ ) s += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 5, phi + 1.9 ) * px, shadowCoord.z ) ); return mix( 1., s / 9., shadowIntensity );
		}
		${sig}`);
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(pcf, `float phi0 = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, far = 0.;
				for ( int i = 0; i < 4; i ++ ) far += 1. - texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 4, phi0 ) * texelSize.x * shadowRadius * 2.2, shadowCoord.z - .022 ) );
				float radius = shadowRadius * texelSize.x * mix( .55, 2.4, far * .25 );`)
    .replace(five, `shadow = 0.; for ( int i = 5; i < 9; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 9, phi ) * radius, shadowCoord.z ) );
				if ( shadow < .01 || shadow > 3.99 ) shadow *= .25; else { for ( int i = 0; i < 5; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 9, phi ) * radius, shadowCoord.z ) ); shadow /= 9.; }`);
} else console.warn('shader part moved: shadows');

// ---- the same shadows with fewer looks, for chips that a full look would bring to a crawl
/** Call it before anything is drawn: it is written into every shader. */
export function lighten() {
  const c = 'shadowmap_pars_fragment'; chunk[c] = chunk[c].replace(/float phi0 =[\s\S]*?far \* \.25 \);/, 'float radius = shadowRadius * texelSize.x * 1.2;').replace(/shadow = 0\.; for \( int i = 5;[\s\S]*?shadow \/= 9\.; \}/, 'shadow = 0.; for ( int i = 0; i < 4; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 4, phi ) * radius, shadowCoord.z ) ); shadow *= .25;').replace(/if \( s > 3\.99 \) return 1\.;[\s\S]*?return mix\( 1\., s \/ 9\., shadowIntensity \);/, 'return mix( 1., s * .25, shadowIntensity );');
}

// ---- the detail map: two channels of relief, one of stains, one of fine grain
const N = 512;
function detailMap() {
  const h = new Float32Array(N * N), stain = new Float32Array(N * N), grid = (n: number, seed: number) => { const a = new Float32Array(n * n); let s = seed; for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; };
  const add = (to: Float32Array, n: number, k: number, seed: number, ridge = false) => { const g = grid(n, seed), f = n / N; for (let y = 0; y < N; y++) { const v = y * f, j = v | 0, t = v - j, ty = t * t * (3 - 2 * t), a = j * n, b = ((j + 1) % n) * n; for (let x = 0; x < N; x++) { const u = x * f, i = u | 0, q = u - i, tx = q * q * (3 - 2 * q), i1 = (i + 1) % n; let r = (g[a + i] * (1 - tx) + g[a + i1] * tx) * (1 - ty) + (g[b + i] * (1 - tx) + g[b + i1] * tx) * ty; if (ridge) r = 1 - Math.abs(r * 2 - 1); to[y * N + x] += r * k; } } };
  add(h, 8, .3, 3); add(h, 24, .22, 9); add(h, 64, .16, 21); add(h, 128, .13, 5); add(h, 256, .12, 8);
  add(stain, 4, .4, 31); add(stain, 9, .3, 77, true); add(stain, 22, .2, 12); add(stain, 60, .1, 40);
  // hairline scratches
  let s = 99; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 240; i++) { let x = R() * N, y = R() * N; const a = R() * 6.28, l = 12 + R() * 90, k = .03 + R() * .09, dx = Math.cos(a), dy = Math.sin(a); for (let j = 0; j < l; j++) { x += dx; y += dy; h[((y | 0) & 511) * N + ((x | 0) & 511)] -= k; } }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const at = (i: number, j: number) => h[((j + N) & 511) * N + ((i + N) & 511)], o = (y * N + x) * 4, k = 3.2; d[o] = 128 + Math.max(-127, Math.min(127, (at(x - 1, y) - at(x + 1, y)) * k * 127)); d[o + 1] = 128 + Math.max(-127, Math.min(127, (at(x, y - 1) - at(x, y + 1)) * k * 127)); d[o + 2] = Math.min(255, stain[y * N + x] * 255); d[o + 3] = Math.min(255, at(x, y) * 265); }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData.keep = true; return t;
}
export const DETAIL: { value: T.Texture } = { value: null as unknown as T.Texture };
/** 1 on good hardware, 0 where every texture read counts. */
export const FINE = { value: 1 };

export interface Rich { scale?: number; bump?: number; stain?: number; rough?: number; sss?: T.ColorRepresentation; glow?: number; own?: boolean }
/** Gives a standard material procedural relief, uneven polish and stains. */
export function rich<M extends T.Material>(m: M, o: Rich = {}): M {
  if (!(m as any).isMeshStandardMaterial || m.userData.rich) return m; m.userData.rich = true; if (LITE.on) { const { scale = 1.6, bump = .5, stain = .35, rough = .3 } = o; m.userData.k = { dK: { value: new T.Vector4(1 / scale, bump, stain, rough) } }; const had = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey.bind(m) : () => ''; if (o.sss === undefined) { m.customProgramCacheKey = () => had() + '|rich00'; return m; }
    // light that scatters inside, also here: it costs next to nothing, and leaves look like paper without it
    const c = new T.Color(o.sss), u = { value: new T.Vector4(c.r, c.g, c.b, o.glow ?? .6) }, on = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { on?.call(m, s, r); s.uniforms.uSss = u; s.fragmentShader = `#define SSS\n${o.own ? '#define LEAF\n' : ''}` + s.fragmentShader; };
    m.customProgramCacheKey = () => had() + `|rich1${o.own ? 1 : 0}`; return m; } DETAIL.value ??= detailMap();
  const { scale = 1.6, bump = .5, stain = .35, rough = .3, own = false } = o, sss = o.sss !== undefined ? new T.Color(o.sss) : null;
  const u = { dT: DETAIL, dF: FINE, dK: { value: new T.Vector4(1 / scale, bump, stain, rough) }, uSss: { value: sss ? new T.Vector4(sss.r, sss.g, sss.b, o.glow ?? .6) : null } };
  m.userData.k = u; const prev = m.onBeforeCompile, had = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey'), pk = had ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, u.uSss.value ? u : { dT: u.dT, dF: u.dF, dK: u.dK });
    if (sss) s.fragmentShader = '#define SSS\n' + s.fragmentShader;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dP,dN;').replace('#include <project_vertex>', own ? '#include <project_vertex>\ndP=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));dN=normal;' : `#include <project_vertex>
    {vec4 q=vec4(transformed,1.);vec3 n=objectNormal;
    #ifdef USE_INSTANCING
    q=instanceMatrix*q;n=mat3(instanceMatrix)*n;
    #endif
    dP=(modelMatrix*q).xyz;dN=mat3(modelMatrix)*n;}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 dP,dN;uniform sampler2D dT;uniform vec4 dK;uniform float dF;${sss ? 'uniform vec4 uSss;' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 dW=pow(abs(normalize(dN)),vec3(5.));dW=max(dW/(dW.x+dW.y+dW.z)-.03,0.);dW/=dW.x+dW.y+dW.z;vec3 dQ=dP*dK.x,dX=dFdx(dP),dY=dFdy(dP),dL=dP*.137+3.7;
      vec4 dA=vec4(.502),dB=dA,dC=dA;float dS=0.;
      if(dW.x>0.){dA=textureGrad(dT,dQ.zy,dX.zy*dK.x,dY.zy*dK.x);dS+=textureGrad(dT,dL.zy,dX.zy*.137,dY.zy*.137).b*dW.x;}
      if(dW.y>0.){dB=textureGrad(dT,dQ.xz,dX.xz*dK.x,dY.xz*dK.x);dS+=textureGrad(dT,dL.xz,dX.xz*.137,dY.xz*.137).b*dW.y;}
      if(dW.z>0.){dC=textureGrad(dT,dQ.xy,dX.xy*dK.x,dY.xy*dK.x);dS+=textureGrad(dT,dL.xy,dX.xy*.137,dY.xy*.137).b*dW.z;}
      vec4 dM=dA*dW.x+dB*dW.y+dC*dW.z;
      diffuseColor.rgb*=1.+dK.z*((dS-.52)*1.5+(dM.b-.52)*.7+(dM.a-.5)*.35);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*(1.+dK.w*((dS-.5)*1.8+(dM.b-.5)*1.4))+dK.w*(dM.a-.5)*.25,.03,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec2 a=(dA.xy-.502)*2.,b=(dB.xy-.502)*2.,c=(dC.xy-.502)*2.;vec3 g=vec3(0.,a.y,a.x)*dW.x+vec3(b.x,0.,b.y)*dW.y+vec3(c.x,c.y,0.)*dW.z;float fd=dF*dK.y*smoothstep(46.,8.,length(vViewPosition));
      ${own ? 'normal=normalize(normal+normalMatrixOwn(g)*fd);' : 'normal=normalize(normal+(viewMatrix*vec4(g,0.)).xyz*fd);'}}`);
    if (own) s.fragmentShader = s.fragmentShader.replace('normal=normalize(normal+normalMatrixOwn(g)*fd);', 'normal=normalize(normal+g*fd);');
  };
  m.customProgramCacheKey = () => pk() + `|rich${sss ? 1 : 0}${own ? 1 : 0}`; return m;
}
/** Leaves let the light behind them through. */
export const leaf = <M extends T.Material>(m: M, tint = '#7fae3a') => rich(m, { own: true, scale: .4, bump: .1, stain: .25, rough: .2, sss: tint, glow: .9 });

/* One bad number in a picture this bright spreads through the glow and flashes
   across the whole screen, so nothing leaves a material without being checked. */
T.ShaderChunk.opaque_fragment = T.ShaderChunk.opaque_fragment.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( min( max( outgoingLight, vec3( 0. ) ), vec3( 60. ) ), diffuseColor.a );');
