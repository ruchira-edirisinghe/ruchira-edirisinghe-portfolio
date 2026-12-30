import * as T from 'three';
import type { World } from './world';
import { mark } from './lean';
import { alive, ease, follow, type Steps } from './lod';

/** The layer the floor mirrors look at. */
export const MIRROR = 1;
/** Everything there is to know about one thing in order to leave it out: how big and how far it is, which version of it is drawn and whether something hides it. */
export interface Entry { o: any; c: T.Vector3; r: number; size: number; near: number; room: Room | null; n: number; at: number; tris: number; box: T.Box3 | null; on: boolean; small: boolean; /** How often in a row it was found behind something. */ gone: number; step: number; k: number; set: () => void }
interface Room { sees: (eye: T.Vector3) => boolean; open: boolean; /** What is drawn whichever way one looks, and so has no entry. */ rest: any[] }
const V = new T.Vector3();
/** How much the largest of many copies is scaled. */
const most = (o: T.InstancedMesh) => { const a = o.instanceMatrix.array; let k = 0; for (let i = 0; i < o.count * 16; i += 16) k = Math.max(k, a[i] ** 2 + a[i + 1] ** 2 + a[i + 2] ** 2, a[i + 4] ** 2 + a[i + 5] ** 2 + a[i + 6] ** 2, a[i + 8] ** 2 + a[i + 9] ** 2 + a[i + 10] ** 2); return Math.sqrt(k); };
/** Whether a thing has so many triangles that a plainer version is worth having. */
export const heavy = (o: any) => { const g = o.geometry as T.BufferGeometry, m = o.material, n = (g.index?.count ?? g.attributes.position.count) / 3; return !!o.isMesh && !o.isSkinnedMesh && o.frustumCulled !== false && !o.userData.waves && o.onBeforeRender === T.Object3D.prototype.onBeforeRender && !Array.isArray(m) && (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && /* a leaf is next to nothing, two thousand of them are not */ (n >= 1400 || (o.isInstancedMesh && n >= 12 && n * o.count >= 6000)) && !Object.keys(g.morphAttributes).length; };
/**
 * Leaves out what nobody would miss: things too small to see from here, things
 * behind others, blades of grass far off, and small things in reflections. What
 * is far away is drawn with fewer triangles. A few are looked at each frame, so
 * this costs next to nothing.
 */
export class Sift {
  all: Entry[] = []; private i = 0; private rooms = new Map<string, Room>();
  constructor(private w: World) { const root = w.root; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.userData.joined) this.add(o); }); }
  add(o: any) {
    o.layers.enable(MIRROR); if (!o.isMesh || o.isSkinnedMesh || o.frustumCulled === false) { this.room(o.userData.room)?.rest.push(o); return; }
    const g = o.geometry as T.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.isInstancedMesh ? (o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere)) : g.boundingSphere!, k = o.matrixWorld.getMaxScaleOnAxis(); if (!(s.radius > 0) || !isFinite(s.radius)) return;
    const n = o.isInstancedMesh ? o.count : 0, tris = (g.index?.count ?? g.attributes.position.count) / 3, stays = this.w.baked?.still.includes(o) || !o.castShadow; let box: T.Box3 | null = null; if (stays && !this.w.lean?.moves.has(o)) { if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); box = o.boundingBox.clone(); } else { if (!g.boundingBox) g.computeBoundingBox(); box = g.boundingBox!.clone(); } box!.applyMatrix4(o.matrixWorld).expandByScalar(.35 + s.radius * k * .03); }
    const e: Entry = { o, c: s.center.clone(), r: s.radius * k, size: (o.userData.size ?? (o.isInstancedMesh ? g.boundingSphere!.radius * 1.6 : s.radius)) * k, near: o.userData.near ?? 0, room: this.room(o.userData.room), n, at: mark(o), tris: tris * Math.max(1, n), box, on: true, small: false, gone: 0, step: -1, k: o.isInstancedMesh ? k * most(o) : k, set: () => { o.layers.mask = !e.on || o.userData.away || e.room?.open === false ? 0 : (e.gone > 2 ? 0 : 1) | (e.small ? 0 : 2); } }; this.all.push(e);
  }
  private room(id?: string) { if (!id) return null; let q = this.rooms.get(id); if (!q) this.rooms.set(id, (q = { sees: this.w.rooms[id].sees, open: true, rest: [] })); return q; }
  /** Set when the world is dropped, so nothing more is worked out for it. */
  over = false;
  /** Has plainer versions made of everything heavy, one after another, while the world is already being walked in. */
  async plainer(rest: () => Promise<void>, me?: T.Object3D) {
    const live: [any, boolean][] = []; me?.traverse((o: any) => { if (o.isSkinnedMesh) live.push([o, true]); }); this.w.root.traverse((o: any) => { if (o.isSkinnedMesh) live.push([o, false]); });
    for (const [o, near] of live) { const g = o.geometry as T.BufferGeometry; if ((g.index?.count ?? g.attributes.position.count) < 4200) continue; await rest(); if (this.over) return; await ease(g); if (g.userData.steps && o.onBeforeRender === T.Object3D.prototype.onBeforeRender) alive(o, near); }
    for (const e of [...this.all]) { if (!heavy(e.o)) continue; await rest(); if (this.over) return; await ease(e.o.geometry, !!e.o.userData.piece); if (e.o.geometry.userData.steps) follow(e.o, e); }
  }
  /** `fine` is how much smaller than usual a thing may be and still be drawn, `px` how many points on the screen a metre takes up a metre away. */
  update(cam: T.Camera, fine: number, px: number, everything = false) {
    for (const q of this.rooms.values()) { const s = q.sees(cam.position); if (s !== q.open) { q.open = s; for (const e of this.all) if (e.room === q) e.set(); for (const o of q.rest) o.layers.mask = s ? 1 | (1 << MIRROR) : 0; } }
    this.w.lean?.watch(); const n = this.all.length, m = everything ? n : Math.min(n, Math.ceil(n / 8));
    for (let j = 0; j < m; j++) {
      this.i = (this.i + 1) % n; const e = this.all[this.i], o = e.o, d = Math.max(.1, V.copy(e.c).applyMatrix4(o.matrixWorld).distanceTo(cam.position) - e.r), a = e.size / d; let on = a > .0017 / fine; const here = mark(o); if (here !== e.at) { e.at = here; e.box = null; e.gone = 0; this.w.baked?.wake(o); }
      if (e.near) { const k = Math.min(1, Math.max(0, (e.near * fine - d) / (e.near * .4))); o.count = Math.ceil(e.n * k); on = k > 0; }
      const s = o.geometry.userData.steps as Steps | null | undefined; e.step = -1; if (s && px) for (let i = 0; i < s.length; i++) if (s[i][2] * e.k * px / d < .9 / fine) e.step = i;
      e.on = on; e.small = a <= .1; e.set();
    }
  }
}
