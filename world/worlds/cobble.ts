import * as T from 'three';
import { glow, grime, NOISE, patch, std, worldPos } from '../engine/kit';

/** Cobble: a five-legged engineer made of stone. Drawn and moved entirely in code. */
export function makeCobble() {
  const rock = std({ color: '#7d6a58', roughness: .92 }); patch(rock, 'cob', (s) => { worldPos(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float cn=fbm(vWp.xy*5.+vWp.z*4.);diffuseColor.rgb*=.45+cn*1.2;').replace('#include <emissivemap_fragment>', 'float cr=smoothstep(.012,.0,abs(fbm(vWp.xz*3.+vWp.y*5.)-.5));totalEmissiveRadiance+=vec3(1.,.45,.1)*cr*.9;'); }); void NOISE; void grime;
  const root = new T.Group(), body = new T.Group(); root.add(body); body.position.y = .95; const chunk = (r: number, d = 1) => { const g = new T.IcosahedronGeometry(r, d), p = g.attributes.position; const v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + .16 * Math.sin(v.x * 23 + v.y * 17) * Math.cos(v.z * 19); p.setXYZ(i, v.x * n, v.y * n * .8, v.z * n); } g.computeVertexNormals(); return g; };
  const shell = new T.Mesh(chunk(.62, 2), rock); shell.castShadow = true; body.add(shell); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, p = new T.Mesh(chunk(.2), rock); p.position.set(Math.sin(a) * .36, .2, Math.cos(a) * .36); p.castShadow = true; body.add(p); } const vent = new T.Mesh(new T.TorusGeometry(.16, .025, 6, 20), glow('#ffa04a', 2.4)); vent.rotation.x = Math.PI / 2; vent.position.y = .43; body.add(vent);
  const legs: { hip: T.Group; knee: T.Group; a: number }[] = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .3, hip = new T.Group(), knee = new T.Group(); hip.position.set(Math.sin(a) * .42, -.02, Math.cos(a) * .42); hip.rotation.order = 'YXZ'; hip.rotation.y = a; const up = new T.Mesh(new T.CylinderGeometry(.1, .14, .5, 7), rock); up.position.y = .25; const lo = new T.Mesh(new T.CylinderGeometry(.13, .07, 1.15, 7), rock); lo.position.y = -.57; knee.position.y = .5; const j = new T.Mesh(chunk(.13), rock); knee.add(lo, j); for (let f = 0; f < 3; f++) { const c = new T.Mesh(new T.ConeGeometry(.032, .2, 5), rock); c.position.set(Math.sin(f * 2.1) * .06, -1.22, Math.cos(f * 2.1) * .06); c.rotation.z = Math.sin(f * 2.1) * -.5; c.rotation.x = Math.cos(f * 2.1) * -.5 + Math.PI; knee.add(c); } hip.add(up, knee); body.add(hip); hip.traverse((m) => { (m as T.Mesh).castShadow = true; }); legs.push({ hip, knee, a }); }
  const mv = life(root, body, legs), hot = (vent.material as T.MeshBasicMaterial).color;
  return { root, cheer: () => mv.dance(), update(dt: number, t: number, me: T.Vector3, talk: boolean) { mv.update(Math.min(dt, .05), t, me, talk); hot.setRGB(2.4 + mv.joy * 3, 1.2 + Math.sin(t * 3) * .3 + mv.joy, .4); } };
}

type Leg = { hip: T.Group; knee: T.Group; a: number };
type Act = 'walk' | 'rest' | 'wave' | 'tap' | 'stretch' | 'work' | 'dance';
/** How long the two parts of a leg are, how far out the feet stand and how far Cobble may walk from the middle of the tank. */
const UP = .5, LOW = 1.3, STAND = .86, ROOM = .78;
const ease = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt)), pick = <X,>(l: X[]) => l[Math.floor(Math.random() * l.length)];

/** Cobble's own mind: it walks about the tank on feet that stay where they are put, comes to the glass for a
 * visitor, waves, taps, stretches, tinkers with the floor and dances. */
function life(root: T.Group, body: T.Group, legs: Leg[]) {
  const feet = legs.map((l) => { const p = new T.Vector3(Math.sin(l.a) * STAND, 0, Math.cos(l.a) * STAND); return { p, from: p.clone(), to: p.clone(), hold: p.clone(), k: 1, up: 0 }; });
  const at = new T.Vector3(), goal = new T.Vector3(), v = new T.Vector3(), home = new T.Vector3(), q = new T.Vector3(), you = new T.Vector3(), inv = new T.Matrix4(); let act: Act = 'rest', left = 1, age = 0, yaw = 0, turn = 0, high = .95, tx = 0, tz = 0, joy = 0, arm = 0, met = false, last: Act = 'rest';
  const start = (a: Act, s: number) => { if (a !== 'rest') last = a; act = a; left = s; age = 0; };
  /** The leg that points most nearly at a direction. */
  const toward = (x: number, z: number) => { let b = 0, m = -9; legs.forEach((l, i) => { const d = Math.sin(l.a + yaw) * x + Math.cos(l.a + yaw) * z; if (d > m) { m = d; b = i; } }); return b; };
  const next = (near: boolean) => {
    if (near && !met) { met = true; goal.set(you.x, 0, you.z).setLength(ROOM); start('walk', 4); return; }
    if (near) { const a = last === 'walk' ? 'wave' : pick((['wave', 'tap', 'stretch', 'walk'] as Act[]).filter((x) => x !== last)); if (a === 'walk') { const s = Math.atan2(you.x, you.z) + (Math.random() - .5) * 1.7; goal.set(Math.sin(s) * ROOM, 0, Math.cos(s) * ROOM); start(a, 4); } else { arm = toward(you.x, you.z); start(a, a === 'stretch' ? 2.4 : 2.6); } return; }
    if (act !== 'rest' && Math.random() < .5) { start('rest', .8 + Math.random() * 1.6); return; }
    const a = pick((['walk', 'walk', 'walk', 'work', 'stretch'] as Act[]).filter((x) => x === 'walk' || x !== last)); if (a === 'walk') { const s = Math.random() * 6.283, r = Math.sqrt(Math.random()) * ROOM; goal.set(Math.sin(s) * r, 0, Math.cos(s) * r); turn += (Math.random() - .5) * 1.6; start(a, 4); } else { arm = Math.floor(Math.random() * 5); start(a, a === 'work' ? 3.4 : 2.4); }
  };
  return {
    get joy() { return joy; }, dance() { start('dance', 3.2); goal.set(0, 0, 0); },
    update(dt: number, t: number, me: T.Vector3, talk: boolean) {
      root.worldToLocal(you.copy(me)); you.y = 0; const near = you.length() < 5.2; if (!near) met = false; age += dt; left -= dt; joy = ease(joy, act === 'dance' ? 1 : 0, 3, dt);
      if (near && !met && act !== 'dance') next(true); else if (left <= 0 || (act === 'walk' && at.distanceTo(goal) < .05)) next(near);
      // the body: where it is going, how high it stands and which way it leans
      const dancing = act === 'dance', walking = act === 'walk' || dancing; if (walking) { q.subVectors(goal, at); const d = q.length(); q.setLength(Math.min(d * 2.2, .62)); } else q.set(0, 0, 0); v.lerp(q, 1 - Math.exp(-5 * dt)); at.addScaledVector(v, dt); if (dancing) turn += dt * 2.6 * Math.sign(Math.sin(age * 1.96)); yaw = ease(yaw, turn, dancing ? 8 : 1.8, dt);
      const beat = Math.abs(Math.sin(age * 6.2)), swell = Math.sin(Math.min(1, age / 2.4) * Math.PI), lift = act === 'wave' || act === 'tap' || act === 'work', dir = legs[arm].a + yaw, back = lift ? (act === 'work' ? .13 : -.13) : 0;
      high = ease(high, act === 'stretch' ? .95 + swell * .34 : act === 'work' ? .8 : dancing ? .84 + beat * .26 : .95 + Math.sin(t * 1.5) * .025 + (talk ? Math.sin(t * 5.2) * .03 : 0), 9, dt);
      tx = ease(tx, Math.cos(dir) * back + v.z * .16 + (dancing ? Math.sin(age * 6.2) * .13 : act === 'stretch' ? Math.sin(age * 5) * .07 * swell : 0), 6, dt); tz = ease(tz, -Math.sin(dir) * back - v.x * .16 + (dancing ? Math.cos(age * 6.2) * .13 : act === 'stretch' ? Math.cos(age * 5) * .07 * swell : 0), 6, dt);
      body.position.set(at.x, high, at.z); body.rotation.set(tx, yaw, tz, 'XZY'); body.updateMatrix(); inv.copy(body.matrix).invert();
      // the feet: each stays put until the body has moved on, then takes a step, never next to one that is in the air
      let far = -1, most = walking ? .17 : .07; feet.forEach((f, i) => { if (f.k < 1 || feet[(i + 1) % 5].k < 1 || feet[(i + 4) % 5].k < 1 || (lift && i === arm)) return; const a = legs[i].a + yaw; home.set(at.x + Math.sin(a) * STAND, 0, at.z + Math.cos(a) * STAND); const d = home.distanceTo(f.p); if (d > most) { most = d; far = i; } });
      if (far >= 0) { const f = feet[far], a = legs[far].a + yaw; f.from.copy(f.p); f.to.set(at.x + Math.sin(a) * STAND + v.x * .24, 0, at.z + Math.cos(a) * STAND + v.z * .24); f.k = 0; }
      feet.forEach((f, i) => {
        if (f.k < 1) { f.k = Math.min(1, f.k + dt / (dancing ? .17 : .3)); const e = f.k * f.k * (3 - 2 * f.k); f.p.lerpVectors(f.from, f.to, e); f.p.y = f.k < 1 ? Math.sin(f.k * Math.PI) * .2 : 0; }
        // one leg is also an arm: it waves, knocks on the glass or works at the floor
        f.up = ease(f.up, lift && i === arm && age > .15 && left > .45 ? 1 : 0, 7, dt); q.copy(f.p); if (lift && i === arm) { const a = legs[i].a + yaw + (act === 'wave' ? Math.sin(age * 6) * .34 : act === 'work' ? Math.sin(age * 2.3) * .3 : 0), knock = Math.max(0, Math.sin(age * 8)), r = act === 'wave' ? 1.12 : act === 'tap' ? 1.02 + knock * .16 : .98; f.hold.set(at.x + Math.sin(a) * r, act === 'wave' ? 1.62 : act === 'tap' ? 1.2 : knock * .2, at.z + Math.cos(a) * r); } q.lerp(f.hold, f.up);
        // bend hip and knee so the foot lands exactly there
        const l = legs[i]; q.applyMatrix4(inv).sub(l.hip.position); l.hip.rotation.y = Math.atan2(q.x, q.z); const out = Math.hypot(q.x, q.z), D = Math.min(UP + LOW - .02, Math.max(LOW - UP + .02, Math.hypot(out, q.y))), hip = Math.atan2(out, q.y) - Math.acos(Math.max(-1, Math.min(1, (UP * UP + D * D - LOW * LOW) / (2 * UP * D)))), k = D / Math.max(.001, Math.hypot(out, q.y)); l.hip.rotation.x = hip; l.knee.rotation.x = Math.atan2(UP * Math.sin(hip) - out * k, UP * Math.cos(hip) - q.y * k) - hip;
      });
    },
  };
}
