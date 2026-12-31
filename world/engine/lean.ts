import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World } from './world';

/** How wide one patch of joined scenery is, in metres: big enough to save draws, small enough to leave out what is behind you. */
const CELL = 26;
const NO = new T.Matrix4().makeScale(0, 0, 0), ONE = new T.Matrix4(), P = new T.Vector3(), still = T.Object3D.prototype.onBeforeRender;
const tris = (g: T.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** One number that changes when a thing is moved, turned, resized or hidden. */
export const mark = (o: T.Object3D) => { const m = o.matrixWorld.elements; return m[12] * 3.1 + m[13] * 5.7 + m[14] * 7.3 + m[0] * 11.9 + m[1] * 13.3 + m[2] * 17.1 + m[5] * 19.7; };
const shown = (o: T.Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
/** The same material for instanced shapes. With one for both, its shader would be looked up again at every change from one to the other. */
const twins = new WeakMap<T.Material, T.Material>();
export function many(m: T.Material) { let t = twins.get(m); if (!t) { const u = m.userData; m.userData = {}; t = m.clone(); m.userData = t.userData = u; if (Object.hasOwn(m, 'onBeforeCompile')) t.onBeforeCompile = m.onBeforeCompile; if (Object.hasOwn(m, 'customProgramCacheKey')) t.customProgramCacheKey = m.customProgramCacheKey; twins.set(m, t); } return t; }
interface Joined { o: T.Mesh; at: number; mat: unknown; out: () => void }

/**
 * Joins scenery that never moves. Copies of the same thing become one instanced
 * draw, different things of the same material one shape, both in patches so that
 * what is behind the camera still costs nothing. Shapes that cover the whole
 * world are cut into patches too. If something that was joined is moved, hidden
 * or repainted after all, it is taken out again and drawn by itself.
 */
export class Lean {
  private all: Joined[] = []; private i = 0; /** Called with whatever had to be taken out again. */ onOut: (o: T.Mesh) => void = () => {};
  constructor(private w: World, public moves: Set<T.Object3D>) {}
  async join() {
    const { root } = this.w, by = new Map<string, T.Mesh[]>(), ids = new Map<unknown, number>(), id = (x: unknown) => ids.get(x) ?? (ids.set(x, ids.size), ids.size - 1); root.updateMatrixWorld(true); const rooms = Object.entries(this.w.rooms);
    if (rooms.length) root.traverse((o: any) => { if (!o.isMesh || o.isSkinnedMesh || !o.frustumCulled || o.userData.room || this.moves.has(o)) return; if (o.isInstancedMesh ? !o.boundingSphere : !o.geometry.boundingSphere) (o.isInstancedMesh ? o : o.geometry).computeBoundingSphere(); const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere, k = s.radius * o.matrixWorld.getMaxScaleOnAxis(); P.copy(s.center).applyMatrix4(o.matrixWorld); for (const [id, q] of rooms) if (Math.hypot(P.x - q.x, P.z - q.z) + k < q.r + 1.5) o.userData.room = id; });
    for (const a of this.w.actors) if (!a.s.path && !a.s.wander) for (const [id, q] of rooms) if (Math.hypot(a.root.position.x - q.x, a.root.position.z - q.z) < q.r) a.root.traverse((o) => (o.userData.room = id));
    root.traverse((o: any) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || this.moves.has(o) || Array.isArray(o.material) || o.material.transparent || !o.frustumCulled || o.onBeforeRender !== still || o.customDepthMaterial || o.userData.near || o.userData.size || !shown(o) || o.geometry.drawRange.count !== Infinity || Object.keys(o.geometry.morphAttributes).length || o.matrixWorld.determinant() <= 0) return;
      if (/\|(sw|blk|cl\b)/.test(o.material.customProgramCacheKey?.() ?? '')) return; const k = [id(o.material), +o.castShadow, +o.receiveShadow, o.renderOrder, o.userData.room ?? ''].join(); (by.get(k) ?? by.set(k, []).get(k)!).push(o);
    });
    for (const list of by.values()) {
      const same = new Map<T.BufferGeometry, T.Mesh[]>(); for (const o of list) (same.get(o.geometry) ?? same.set(o.geometry, []).get(o.geometry)!).push(o); const rest: T.Mesh[] = [];
      for (const [g, l] of same) if (l.length < 3) rest.push(...l); else for (const c of this.cells(l, tris(g) * l.length > 6000)) this.copies(c);
      const kinds = new Map<string, T.Mesh[]>(); for (const o of rest) { const a = o.geometry.attributes, k = Object.keys(a).sort().map((n) => n + (a[n] as any).array?.constructor.name + a[n].itemSize + (a[n] as any).isInterleavedBufferAttribute).join() + !!o.geometry.index; (kinds.get(k) ?? kinds.set(k, []).get(k)!).push(o); }
      for (const l of kinds.values()) { const a = l[0].geometry.attributes, own = a.position.array instanceof Float32Array && !Object.values(a).some((x: any) => x.isInterleavedBufferAttribute); if (l.length > 1 && own) for (const c of this.cells(l, l.reduce((s, o) => s + tris(o.geometry), 0) > 9000)) { if (c.length > 1) await this.merge(c); else await this.cut(c[0]); } else for (const o of l) await this.cut(o); }
      await this.w.rest();
    }
  }
  private cells(l: T.Mesh[], split: boolean) { if (!split) return [l]; const c = new Map<string, T.Mesh[]>(); for (const o of l) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); P.copy(o.geometry.boundingSphere!.center).applyMatrix4(o.matrixWorld); const k = Math.round(P.x / CELL) + ',' + Math.round(P.z / CELL); (c.get(k) ?? c.set(k, []).get(k)!).push(o); } return [...c.values()]; }
  private like(q: T.Mesh, o: T.Mesh) { q.castShadow = o.castShadow; q.receiveShadow = o.receiveShadow; q.renderOrder = o.renderOrder; if (o.userData.room) q.userData.room = o.userData.room; this.w.root.add(q); if (q.matrixAutoUpdate) q.updateMatrix(); q.matrixAutoUpdate = false; q.updateMatrixWorld(true); }
  /** Sets a thing aside: it keeps its place in the world but is no longer walked past on every frame. */
  private hold(o: T.Mesh, out: () => void) { this.all.push({ o, at: mark(o), mat: o.material, out }); const c = o.parent!.children, i = c.indexOf(o); if (!o.children.length && i >= 0) c.splice(i, 1); o.userData.joined = true; o.layers.mask = 0; }
  private copies(l: T.Mesh[]) {
    const q = new T.InstancedMesh(l[0].geometry, many(l[0].material as T.Material), l.length); l.forEach((o, i) => { q.setMatrixAt(i, o.matrixWorld); this.hold(o, () => { q.setMatrixAt(i, NO); q.instanceMatrix.needsUpdate = true; }); }); q.computeBoundingSphere(); q.userData.size = l[0].geometry.boundingSphere!.radius; this.like(q, l[0]);
  }
  private async merge(l: T.Mesh[]) {
    const parts = l.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld)); await this.w.rest(); const g = mergeGeometries(parts); if (!g) return; let at = 0, big = 0; const spans = l.map((o) => { const n = o.geometry.index?.count ?? o.geometry.attributes.position.count, from = at; at += n; o.geometry.computeBoundingSphere(); big = Math.max(big, o.geometry.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis()); return { o, n, from }; });
    // what was joined over the whole world is cut into patches again, or it would lie round the camera and always be drawn
    await this.w.rest(); const cut = await this.patches(g, ONE, l[0]); if (cut) { for (const { e } of cut) e.userData.size = big; for (const { o, n, from } of spans) this.hold(o, () => { for (const { e, was } of cut) { const q = e.geometry, a = q.index!.array; let hit = false; for (let i = 0; i < was.length; i++) if (was[i] >= from && was[i] < from + n) { a[i] = 0; hit = true; } if (hit) { q.userData.changed = true; q.userData.steps = null; q.index!.needsUpdate = true; } } }); return; }
    const q = new T.Mesh(g, l[0].material);
    for (const { o, n, from } of spans) this.hold(o, () => { g.userData.changed = true; g.userData.steps = null; if (g.index) { (g.index.array as Uint32Array).fill(0, from, from + n); g.index.needsUpdate = true; } else { (g.attributes.position.array as Float32Array).fill(0, from * 3, (from + n) * 3); g.attributes.position.needsUpdate = true; } });
    q.userData.size = big; this.like(q, l[0]);
  }
  /** Cuts one wide, heavy shape into patches that share its points, and puts them into the world. `was` tells which corner of the whole each corner of a patch is. */
  private async patches(g: T.BufferGeometry, m: T.Matrix4, o: T.Mesh) {
    const ix = g.index, p = g.attributes.position; if (!ix || tris(g) < 16000) return null; if (!g.boundingSphere) g.computeBoundingSphere(); const R = g.boundingSphere!.radius * m.getMaxScaleOnAxis(); if (R < 12) return null;
    const side = Math.max(R < 22 ? R * .9 : CELL, R * 2 / Math.ceil(Math.sqrt(tris(g) / 12000))), c = new Map<string, { l: number[]; was: number[] }>(), a = ix.array; for (let i = 0; i < ix.count; i += 3) { if (i % 9000 === 0) await this.w.rest(); P.set((p.getX(a[i]) + p.getX(a[i + 1]) + p.getX(a[i + 2])) / 3, (p.getY(a[i]) + p.getY(a[i + 1]) + p.getY(a[i + 2])) / 3, (p.getZ(a[i]) + p.getZ(a[i + 1]) + p.getZ(a[i + 2])) / 3).applyMatrix4(m); const k = Math.floor(P.x / side) + ',' + Math.floor(P.z / side), q = c.get(k) ?? c.set(k, { l: [], was: [] }).get(k)!; q.l.push(a[i], a[i + 1], a[i + 2]); q.was.push(i, i + 1, i + 2); }
    if (c.size < 2) return null;
    const out: { e: T.Mesh; was: number[] }[] = []; for (const { l, was } of c.values()) { await this.w.rest(); const q = new T.BufferGeometry(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(new T.BufferAttribute(new Uint32Array(l), 1)); const b = new T.Box3(), v = new T.Vector3(); for (const i of l) b.expandByPoint(v.fromBufferAttribute(p, i)); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new T.Sphere()); const e = new T.Mesh(q, o.material); e.userData.piece = true; e.matrixAutoUpdate = false; e.matrix.copy(m); out.push({ e, was }); }
    for (const { e } of out) this.like(e, o); return out;
  }
  private async cut(o: T.Mesh) { const l = await this.patches(o.geometry, o.matrixWorld, o); if (l) this.hold(o, () => l.forEach(({ e }) => e.removeFromParent())); }
  /** Bones are not looked through for things to draw, unless something hangs on them. They move all the same. */
  bones() { const bare = (o: T.Object3D): boolean => !(o as any).isMesh && !(o as any).isPoints && !(o as any).isLight && o.children.every(bare), go = (o: T.Object3D) => { if ((o as any).isBone && bare(o)) o.visible = false; else o.children.forEach(go); }; for (const a of this.w.actors) go(a.root); }
  /** Looks at a few of the joined things each frame. */
  watch() {
    for (let j = Math.ceil(this.all.length / 12); j > 0; j--) { this.i = (this.i + 1) % this.all.length; const e = this.all[this.i], p = e.o.parent; if (p) { if (e.o.matrixAutoUpdate) e.o.updateMatrix(); e.o.matrixWorld.multiplyMatrices(p.matrixWorld, e.o.matrix); } if (mark(e.o) === e.at && e.o.material === e.mat && shown(e.o)) continue; e.out(); this.all.splice(this.i, 1); if (p && !p.children.includes(e.o)) p.children.push(e.o); e.o.userData.joined = false; e.o.layers.mask = 3; this.onOut(e.o); if (!this.all.length) return; }
  }
  /** Keeps the originals out of the picture after something has touched every layer. */
  hide() { this.all.forEach((e) => (e.o.layers.mask = 0)); }
}
