import * as T from 'three';
import { texture } from './assets';
import type { World } from './world';

/**
 * Something so far off that nobody can ever get to it, as pictures instead of a
 * model: one card that turns towards the camera and shows the side seen from
 * there. The pictures come from art/afar.mjs, taken in the world's own light
 * from every direction it can be looked at.
 */
export interface Afar { /** Middle. */ c: [number, number, number]; /** Half its width and height. */ s: [number, number]; /** First direction, the step between two, how many. */ a: [number, number, number]; /** Pictures beside and above one another. */ g: [number, number] }
export function afar(w: World, name: string, o: Afar) {
  const m = new T.ShaderMaterial({ fog: true, transparent: true, side: T.DoubleSide, uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), s: { value: null }, C: { value: new T.Vector3(...o.c) }, S: { value: new T.Vector2(...o.s) }, A: { value: new T.Vector3(...o.a) }, G: { value: new T.Vector2(...o.g) } }, vertexShader: `#include <common>
    #include <fog_pars_vertex>
    uniform vec3 C,A;uniform vec2 S,G;varying vec2 vA,vB;varying float vM;
    void main(){vec2 d=normalize(cameraPosition.xz-C.xz);float a=atan(d.x,d.y)-A.x;a-=PI2*floor(a/PI2+.5-(A.z-1.)*A.y*.5/PI2);float f=clamp(a/A.y,0.,A.z-1.),i=min(floor(f),A.z-2.);vM=smoothstep(.3,.7,f-i);
    vec2 u=uv*.996+.002;vA=(vec2(mod(i,G.x),floor(i/G.x))+u)/G;i+=1.;vB=(vec2(mod(i,G.x),floor(i/G.x))+u)/G;
    vec4 mvPosition=viewMatrix*vec4(C+vec3(d.y,0.,-d.x)*position.x*S.x+vec3(0.,position.y*S.y,0.),1.);gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`, fragmentShader: `#include <common>
    #include <fog_pars_fragment>
    uniform sampler2D s;varying vec2 vA,vB;varying float vM;void main(){vec4 a=texture2D(s,vA),b=texture2D(s,vB),c=vec4(mix(a.rgb*a.a,b.rgb*b.a,vM),mix(a.a,b.a,vM));if(c.a<.08)discard;c.rgb/=c.a;gl_FragColor=vec4(c.rgb*c.rgb*4.,c.a);
    #include <fog_fragment>
    }` });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; w.root.add(q);
  w.loads.push(new Promise<void>((done) => { m.uniforms.s.value = texture(`/world/far/${name}.webp`, false, (t) => { t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.needsUpdate = true; done(); }); }));
  return q;
}
