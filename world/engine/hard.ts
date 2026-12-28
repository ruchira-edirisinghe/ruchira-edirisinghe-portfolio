import type { Vector3 } from 'three';

const FILES = import.meta.glob<{ default: number[] }>('../solid/*.json');
/** Small enough steps that a wall made of them feels smooth. */
const STEP = .05;

/**
 * The true outline of the scenery, for the visitor's suit: tree trunks, letters,
 * gate rims, rocks. The simple boxes and circles of a world stop most of it;
 * these points, measured from the scenery itself by `npm run solid:world`,
 * stop the rest. Every point is x, z, the ground it stands on and its top.
 */
export class Hard {
  private at = new Map<number, number[]>();
  constructor(d: number[]) { let x = 0; for (let i = 0; i < d.length; i += 4) { x += d[i]; const X = x * STEP, Z = d[i + 1] * STEP, k = this.key(Math.floor(X), Math.floor(Z)); let l = this.at.get(k); if (!l) this.at.set(k, (l = [])); l.push(X, Z, d[i + 2] * .1, d[i + 3] ? d[i + 3] * .1 : 1e3); } }
  static async of(id: string) { const f = FILES[`../solid/${id}.json`]; return f ? new Hard((await f()).default) : undefined; }
  private key(x: number, z: number) { return (x + 2048) * 4096 + z + 2048; }
  push(p: Vector3, rad: number) {
    const X = Math.floor(p.x), Z = Math.floor(p.z);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const l = this.at.get(this.key(X + i, Z + j)); if (!l) continue;
      for (let k = 0; k < l.length; k += 4) { if (p.y > l[k + 3] - .43 || p.y < l[k + 2] - 1.2) continue; const dx = p.x - l[k], dz = p.z - l[k + 1], q = dx * dx + dz * dz; if (q >= rad * rad || q < 1e-8) continue; const m = rad / Math.sqrt(q); p.x = l[k] + dx * m; p.z = l[k + 1] + dz * m; }
    }
  }
}
