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
