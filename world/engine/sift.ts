import * as T from 'three';
import type { World } from './world';

/** The layer the floor mirrors look at. */
export const MIRROR = 1;
interface Entry { o: any; c: T.Vector3; r: number; size: number; near: number; n: number; at: number }
const V = new T.Vector3();
/** One number that changes when a thing is moved, turned or resized. */
const mark = (o: T.Object3D) => { const m = o.matrixWorld.elements; return m[12] * 3.1 + m[13] * 5.7 + m[14] * 7.3 + m[0] * 11.9 + m[1] * 13.3 + m[2] * 17.1 + m[5] * 19.7; };
/**
 * Leaves out what nobody would miss: things too small to see from here, blades
 * of grass far off, and small things in reflections. A few are looked at each
 * frame, so this costs next to nothing.
 */
export class Sift {
  private all: Entry[] = []; private i = 0;
  constructor(private w: World) {
    const root = w.root; root.updateMatrixWorld(true);
    root.traverse((o: any) => {
      o.layers.enable(MIRROR); if (!o.isMesh || o.isSkinnedMesh || o.frustumCulled === false) return;
      const g = o.geometry as T.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.isInstancedMesh ? (o.boundingSphere ?? (o.computeBoundingSphere(), o.boundingSphere)) : g.boundingSphere!, k = o.matrixWorld.getMaxScaleOnAxis(); if (!(s.radius > 0) || !isFinite(s.radius)) return;
      this.all.push({ o, c: s.center.clone(), r: s.radius * k, size: (o.userData.size ?? (o.isInstancedMesh ? g.boundingSphere!.radius * 1.6 : s.radius)) * k, near: o.userData.near ?? 0, n: o.isInstancedMesh ? o.count : 0, at: mark(o) });
    });
  }
  /** `fine` is how much smaller than usual a thing may be and still be drawn. */
  update(cam: T.Camera, fine: number, everything = false) {
    const n = this.all.length, m = everything ? n : Math.min(n, Math.ceil(n / 8));
    for (let j = 0; j < m; j++) {
      this.i = (this.i + 1) % n; const e = this.all[this.i], o = e.o, d = Math.max(.1, V.copy(e.c).applyMatrix4(o.matrixWorld).distanceTo(cam.position) - e.r), a = e.size / d; let on = a > .0017 / fine; const here = mark(o); if (here !== e.at) { e.at = here; this.w.baked?.wake(o); }
      if (e.near) { const k = Math.min(1, Math.max(0, (e.near * fine - d) / (e.near * .4))); o.count = Math.ceil(e.n * k); on = k > 0; }
      o.layers.mask = on ? (a > .03 ? 3 : 1) : 0;
    }
  }
}
