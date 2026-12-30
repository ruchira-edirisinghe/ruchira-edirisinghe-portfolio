import * as T from 'three';

/**
 * Two savings for the processor that cannot be seen: things that have not moved
 * keep the place already worked out for them, and everything drawn with the same
 * shader is drawn together.
 */
const own = T.Object3D.prototype as any;
/** What an object's place was worked out from the last time. */
interface Kept { p: T.Object3D | null; v: Float64Array }
own.updateMatrixWorld = function (this: any, force?: boolean) {
  if (this.matrixAutoUpdate) {
    const p = this.position, q = this.quaternion, s = this.scale, k: Kept = this.kept ??= { p: null, v: new Float64Array(10).fill(NaN) }, v = k.v;
    if (this.pivot || v[0] !== p.x || v[1] !== p.y || v[2] !== p.z || v[3] !== q.x || v[4] !== q.y || v[5] !== q.z || v[6] !== q.w || v[7] !== s.x || v[8] !== s.y || v[9] !== s.z) { v[0] = p.x; v[1] = p.y; v[2] = p.z; v[3] = q.x; v[4] = q.y; v[5] = q.z; v[6] = q.w; v[7] = s.x; v[8] = s.y; v[9] = s.z; this.updateMatrix(); }
    if (k.p !== this.parent) { k.p = this.parent; this.matrixWorldNeedsUpdate = true; }
  }
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
    this.matrixWorldNeedsUpdate = false; force = true;
  }
  const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force);
};

/** Draws what shares a shader together, and what shares a surface together within that. */
export function grouped(r: T.WebGLRenderer) {
  const of = (m: any): number => m.shader ?? 0;
  r.setOpaqueSort((a: any, b: any) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || of(a.material) - of(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
}
/** Draws what is nearest first, so that what it hides is never worked out. For cards where a point costs more than a change of surface. */
export function nearFirst(r: T.WebGLRenderer) { r.setOpaqueSort((a: any, b: any) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id); }
/** Notes which shader each surface ended up with. */
export function note(r: T.WebGLRenderer, root: T.Object3D) { const P = (r as any).properties; root.traverse((o: any) => { if (o.isMesh && !Array.isArray(o.material) && P.has(o.material)) Object.defineProperty(o.material, 'shader', { value: P.get(o.material).currentProgram?.id ?? 0, configurable: true, writable: true }); }); }
