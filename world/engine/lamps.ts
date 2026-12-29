import * as T from 'three';
import { clamp } from './kit';

/** A place that gives light. It costs nothing by itself: the few nearest ones are lent a real light. */
export class Lamp extends T.Object3D {
  isLamp = true; color: T.Color; /** Whether the air around it is lit too. */ halo = true;
  constructor(color: T.ColorRepresentation, public intensity = 1, public distance = 14, public decay = 2) { super(); this.color = new T.Color(color); }
}
interface Slot { l: T.PointLight; from: Lamp | null; k: number }
const P = new T.Vector3(), SPOTS = 2;
/**
 * Every world has the same number of lights, always: one sun, one sky light, two
 * spots and a handful of points. The number is written into each surface's shader,
 * so keeping it the same lets every world use the shaders the last one compiled,
 * and a street with thirty lamps costs no more to draw than a room with three.
 */
export class Lamps {
  slots: Slot[] = []; all: Lamp[] = [];
  /** Call it before the baked sun is added: the first sun in line is the one that shines. */
  constructor(root: T.Object3D, n: number) {
    let sun = 0, sky = 0, spots = 0; root.traverse((o: any) => { if (o.isLamp) this.all.push(o); if (o.isDirectionalLight) sun++; if (o.isHemisphereLight) sky++; if (o.isSpotLight) spots++; });
    if (!sun) { const d = new T.DirectionalLight('#000', 0); d.castShadow = true; d.shadow.mapSize.set(8, 8); root.add(d); } if (!sky) root.add(new T.HemisphereLight('#000', '#000', 0)); for (; spots < SPOTS; spots++) root.add(new T.SpotLight('#000', 0, 1));
    for (let i = 0; i < n; i++) { const l = new T.PointLight('#000', 0, 10, 2); this.slots.push({ l, from: null, k: 0 }); root.add(l); }
  }
  /** Moves the lights to the lamps that matter most from here, fading each change. */
  update(at: T.Vector3, dt: number, snap = false) {
    const best = this.all.map((l) => { l.getWorldPosition(P); const d = P.distanceTo(at), R = l.distance; return { l, s: l.visible && l.intensity > 0 ? l.intensity * (.4 + R / 20) / (1 + Math.max(0, d - R * .5) ** 2 * .06) : 0 }; }).filter((b) => b.s > .02).sort((a, b) => b.s - a.s).slice(0, this.slots.length).map((b) => b.l), used = new Set(this.slots.map((s) => s.from)), fresh = best.filter((l) => !used.has(l));
    for (const s of this.slots) {
      const stay = !!s.from && best.includes(s.from); s.k = snap ? (stay ? 1 : 0) : clamp(s.k + (stay ? dt : -dt) * 2.5); if (!stay && s.k <= 0) { s.from = fresh.shift() ?? null; if (snap && s.from) s.k = 1; }
      const f = s.from; if (!f) { s.l.intensity = 0; continue; } f.getWorldPosition(s.l.position); s.l.color.copy(f.color); s.l.distance = f.distance; s.l.decay = f.decay; s.l.intensity = f.intensity * s.k;
    }
  }
}
