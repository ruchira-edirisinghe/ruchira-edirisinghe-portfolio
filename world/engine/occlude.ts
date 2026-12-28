import * as T from 'three';
import { Pass } from 'postprocessing';
import type { Entry } from './sift';

/**
 * Asks the graphics card what is behind something else. Right after the scene is
 * drawn, the plain boxes round a few things are tested against its depth; whatever
 * had no visible corner a few times running is left out until its box shows again.
 */
const ASK = 44, V = new T.Vector3(), F = new T.Frustum(), M = new T.Matrix4(), box = new T.BoxGeometry(1, 1, 1);
interface Probe { o: T.Mesh; q: WebGLQuery; e: Entry | null; f: number }
export class Occlude extends Pass {
  private probes: Probe[] = []; private sc = new T.Scene(); private a = 0; private b = 0; private frame = 0; list: Entry[] = []; on = true; hidden = 0; private gl: WebGL2RenderingContext;
  constructor(private r: T.WebGLRenderer, private eye: T.PerspectiveCamera) {
    super('Occlude'); this.needsSwap = false; const gl = (this.gl = r.getContext() as WebGL2RenderingContext), m = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); this.sc.matrixWorldAutoUpdate = false;
    for (let i = 0; i < ASK; i++) { const o = new T.Mesh(box, m), p: Probe = { o, q: gl.createQuery()!, e: null, f: 0 }; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = o.frustumCulled = o.visible = false; o.layers.enableAll(); o.onBeforeRender = () => gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, p.q); o.onAfterRender = () => gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); this.sc.add(o); this.probes.push(p); }
  }
  /** Forgets everything, for a cut to another view. */
  clear() { for (const e of this.list) if (e.gone) { e.gone = 0; e.set(); } this.probes.forEach((p) => (p.e = null)); this.hidden = 0; }
  set(l: Entry[]) { this.clear(); this.list = l.filter((e) => e.box && e.tris > 500 && !e.o.material.transparent); }
  render(_: T.WebGLRenderer, input: T.WebGLRenderTarget) {
    const { gl, r, eye, list } = this; this.frame++; if (!this.on || !list.length) return; const quiet = !this.hidden && this.frame % 4;
    for (const p of this.probes) if (p.e && this.frame > p.f && gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) { const e = p.e, seen = gl.getQueryParameter(p.q, gl.QUERY_RESULT), was = e.gone; p.e = null; e.gone = seen ? 0 : Math.min(9, e.gone + 1); if ((was > 2) !== (e.gone > 2)) { this.hidden += e.gone > 2 ? 1 : -1; e.set(); } }
    F.setFromProjectionMatrix(M.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)); if (quiet) return; const free = this.probes.filter((p) => !p.e); this.probes.forEach((p) => (p.o.visible = false)); let k = 0;
    // most of the questions go to what is hidden, so that nothing comes back late
    const n = list.length, take = (e: Entry) => { const b = e.box; if (!b || !F.intersectsBox(b)) { if (e.gone) { if (e.gone > 2) this.hidden--; e.gone = 0; e.set(); } return; } if (b.distanceToPoint(eye.position) < .7) { if (e.gone > 2) this.hidden--; if (e.gone) { e.gone = 0; e.set(); } return; } const p = free[k++]; p.e = e; p.f = this.frame; b.getCenter(V); p.o.matrixWorld.makeScale(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z).setPosition(V); p.o.visible = true; };
    const share = Math.min(free.length, this.hidden ? Math.ceil(free.length * .7) : 0); for (let i = 0; i < n && k < share; i++) { this.a = (this.a + 1) % n; const e = list[this.a]; if (e.gone > 2) take(e); }
    for (let i = 0; i < Math.min(n, 70) && k < Math.min(free.length, share + 12); i++) { this.b = (this.b + 1) % n; const e = list[this.b]; if (e.gone <= 2 && e.on && !e.o.userData.away) take(e); }
    if (!k) return; const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(input); r.render(this.sc, eye); r.shadowMap.autoUpdate = auto;
  }
  dispose() { this.probes.forEach((p) => this.gl.deleteQuery(p.q)); super.dispose(); }
}
