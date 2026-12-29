import * as T from 'three';
import { texture } from '../engine/assets';
import { canvasTex, coat, glow, Kit, mat4, rnd, std } from '../engine/kit';

/* The games in the gaming room: boxes on the shelves and posters on the walls,
   all out of one sheet. See world/tools/games.py. And the light over the desk. */

/** How many there are, and the ones that hang over the desk, by their place on the sheet. */
const COUNT = 28;
export interface Shelf { x: number; y: number; z: number; ry: number; w: number }
export interface Poster { x: number; y: number; z: number; ry: number; h: number; game: number }

/** Every box and every poster, drawn in one go. */
export function games(shelves: Shelf[], posters: Poster[], seed = 12) {
  const r = rnd(seed), M: T.Matrix4[] = [], what: number[] = [], H = .58, W = .405, D = .072, AIR = .17, ROWS = [[7, 0, 0, 5], [0, 0, 8, 0], [5, 0, 6, 0], [0, 7, 0, 0], [8, 0, 0, 0]]; let last = 0, line = 0; const next = () => { let g = Math.floor(r() * COUNT); if (g === last) g = (g + 5) % COUNT; return (last = g); };
  // a cover faces the room twice at the most: once every game has had its turn, they all go round again
  const deck = [...Array(COUNT)].map((_, i) => i); for (let i = COUNT - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } let faced = 0;
  for (const p of shelves) {
    // along the shelf, out from the wall, and turned from facing the room
    const put = (u: number, out: number, turn: number, lean = 0, game = next()) => { M.push(mat4(p.x, p.y, p.z, p.ry).multiply(mat4(u, H / 2, out)).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, turn, 0, 'ZXY'))).multiply(new T.Matrix4().makeScale(W, H, D))); what.push(game, 0); };
    // a few things on a shelf and room to breathe: numbers stand for so many spines, a 0 for a cover, and the whole of it sits in the middle
    const row = ROWS[line++ % ROWS.length], long = (n: number) => (n ? n * (D + .004) : W), all = row.reduce((l, n) => l + long(n), 0) + (row.length - 1) * AIR; let u = -all / 2;
    for (const n of row) { if (n) for (let i = 0; i < n; i++) put(u + (i + .5) * (D + .004), .02 + r() * .014, Math.PI / 2); else put(u + W / 2, .1, (r() - .5) * .08, -.12, deck[faced++ % COUNT]); u += long(n) + AIR; }
  }
  for (const p of posters) { M.push(mat4(p.x, p.y, p.z, p.ry, 0, 0, [p.h * 2 / 3, p.h, .035])); what.push(p.game % COUNT, 1); }
  const m = new T.MeshStandardMaterial({ roughness: .36 }), sheet = { value: texture('/world/img/games.webp') };
  m.onBeforeCompile = (s) => { s.uniforms.sheet = sheet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 what;varying vec2 wh;varying vec3 bp,bn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbp=position;bn=normal;wh=what;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sheet;varying vec2 wh;varying vec3 bp,bn;').replace('#include <color_fragment>', `
    const vec2 S=vec2(2940.,2982.);float g=floor(wh.x+.5);vec2 u=bp.xy+.5,q;float own=1.;vec2 px=vec2(.14,.2);vec3 plain=wh.y>.5?vec3(.012):vec3(.012,.045,.3);vec2 cell=vec2(mod(g,7.)*420.,floor(g/7.)*630.);
    if(wh.y>.5){vec2 e=(u-.5)*1.035+.5;own=step(.5,bn.z)*step(max(abs(e.x-.5),abs(e.y-.5)),.5);q=cell+vec2(clamp(e.x,.004,.996)*420.,(1.-clamp(e.y,.003,.997))*630.);}
    else if(bn.z>.5){own=step(abs(bp.x),.482)*step(abs(bp.y),.488);if(u.y>.888)q=vec2(u.x*270.,2941.5+(1.-(u.y-.888)/.1)*39.);else q=cell+vec2(clamp((u.x-.018)/.964,.004,.996)*420.,mix(40.,590.,1.-(u.y-.012)/.876));}
    else if(bn.x<-.5){px=vec2(.035,.14);q=vec2(g*105.+mix(2.,103.,bp.z+.5),2520.+mix(2.,418.,1.-u.y));}
    else own=0.;
    vec3 art=textureGrad(sheet,vec2(q.x,S.y-q.y)/S,dFdx(bp.xy+bp.zz*vec2(1.,0.))*px,dFdy(bp.xy+bp.zz*vec2(1.,0.))*px).rgb;diffuseColor.rgb=mix(plain,art,own);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*mix(.16,.24,wh.y);'); }; m.customProgramCacheKey = () => 'games';
  const box = new T.BoxGeometry(1, 1, 1); box.setAttribute('what', new T.InstancedBufferAttribute(new Float32Array(what), 2)); const o = new T.InstancedMesh(box, m, M.length); M.forEach((x, i) => o.setMatrixAt(i, x)); o.receiveShadow = true; o.computeBoundingSphere(); return o;
}

/** The light that says the stream is on: letters and a frame bent out of red light, a red ball that breathes, and over them the face of the channel in a ring. */
export function onAir(G: T.Group, at: { x: number; z: number; ry: number }) {
  const C = new T.Group(), k = new Kit(C), black = coat({ color: '#0c0709', roughness: .3 }), steel = std({ color: '#2c2a31', roughness: .4, metalness: .7 }), W = 1.46, H = .46, Y = 3.04, F = 4.42, R = .74;
  const led = glow('#ff0610', 1.35), ball = new T.ShaderMaterial({ uniforms: { k: { value: 1 } }, vertexShader: 'varying vec3 n,e;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,e;uniform float k;void main(){float f=max(dot(normalize(n),normalize(e)),0.);vec3 c=mix(vec3(.32,0.,.006),vec3(1.5,.012,.02),smoothstep(0.,.75,f));c+=vec3(1.4,.5,.4)*pow(f,14.);gl_FragColor=vec4(c*k,1.);\n#include <colorspace_fragment>\n}' }), ringed = (w: number, h: number, r: number) => { const p = new T.Shape(); p.moveTo(-w / 2 + r, -h / 2); p.lineTo(w / 2 - r, -h / 2); p.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false); p.lineTo(w / 2, h / 2 - r); p.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false); p.lineTo(-w / 2 + r, h / 2); p.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false); p.lineTo(-w / 2, -h / 2 + r); p.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false); return p; };
  const strip = (s: T.Shape, z: number, t: number) => new T.TubeGeometry(new T.CatmullRomCurve3(s.getSpacedPoints(120).slice(0, -1).map((p) => new T.Vector3(p.x, p.y, z)), true), 240, t, 8, true);
  k.geo(black, new T.ExtrudeGeometry(ringed(W, H, .13), { depth: .05, bevelThickness: .015, bevelSize: .015, bevelSegments: 4, curveSegments: 12 }), 0, Y, 0); k.geo(led, strip(ringed(W - .05, H - .05, .11), .078, .013), 0, Y, 0);
  // the ball sits in a cup of its own
  const bx = -W / 2 + .21; k.geo(steel, new T.TorusGeometry(.115, .016, 12, 48), bx, Y, .075); k.geo(ball, new T.SphereGeometry(.092, 32, 20), bx, Y, .1);
  // two rods hold the sign under the ring
  for (const s of [-1, 1]) k.cyl(steel, .012, .012, F - Y - H / 2 - Math.sqrt(R * R - .09) + .03, s * .3, Y + H / 2, .03, 12);
  k.geo(black, new T.CylinderGeometry(R, R, .07, 80).rotateX(Math.PI / 2), 0, F, .035); k.geo(led, new T.TorusGeometry(R - .012, .018, 10, 110), 0, F, .08);
  const flat = (map: T.Texture, w: number, h: number, y: number, z: number, o: T.MeshBasicMaterialParameters = {}, x = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...o })); m.position.set(x, y, z); C.add(m); return m; };
  const draw = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); return canvasTex(c); }, add = { blending: T.AdditiveBlending };
  const face = flat(texture('/world/img/zenitron-face.webp', true, () => (face.visible = true)), R * 2 - .07, R * 2 - .07, F, .078, { color: new T.Color(1.25, 1.25, 1.25) }); face.visible = false;
  const words = flat(draw(1024, 360, (x) => { x.font = "400 176px 'Epic Pro',Montserrat,sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const w = Math.min(1, 930 / x.measureText('ON AIR').width); x.translate(512, 190); x.scale(w, w * 1.42); x.shadowColor = '#ff1018'; x.strokeStyle = '#ff1c26'; x.fillStyle = 'rgba(255,16,28,.3)'; x.shadowBlur = 46; x.fillText('ON AIR', 0, 0); x.lineWidth = 15; x.strokeText('ON AIR', 0, 0); x.shadowBlur = 16; x.strokeText('ON AIR', 0, 0); x.shadowBlur = 0; x.strokeStyle = '#ff8f86'; x.lineWidth = 5; x.strokeText('ON AIR', 0, 0); }), 1.1, .387, Y, .082, { color: new T.Color(1.9, 1.9, 1.9), ...add }, .16);
  // what the light does to the wall, and the air round the ball
  const soft = draw(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,30,30,1)'); g.addColorStop(.35, 'rgba(255,20,24,.42)'); g.addColorStop(1, 'rgba(255,10,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }), wash = flat(soft, 3.5, 2.1, Y, -.02, { opacity: .5, ...add }), wash2 = flat(soft, 2.9, 2.9, F, -.021, { opacity: .5, ...add }), halo = flat(soft, .66, .66, Y, .2, { opacity: .8, ...add }, bx); halo.renderOrder = 3;
  k.flush(false, false); C.position.set(at.x, 0, at.z); C.rotation.y = at.ry; G.add(C); const wm = wash.material, w2 = wash2.material, hm = halo.material;
  return (t: number) => { const b = .5 + .5 * Math.sin(t * 2.6), q = b * b * (3 - 2 * b); ball.uniforms.k.value = .3 + q * .85; hm.opacity = .15 + q * .75; wm.opacity = .4 + q * .16; w2.opacity = .42 + q * .06; words.material.color.setScalar(1.75 + q * .3); };
}
