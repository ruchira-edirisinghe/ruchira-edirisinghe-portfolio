import NEEDS from '../needs.json';
import { LITE } from './lite';

declare const __MARKS__: Record<string, string>; const MARKS = __MARKS__;
/** A model's or data file's address with the mark of its contents. */
export const marked = (u: string) => { const m = MARKS[u.replace('/world/', '')]; return m ? `${u}?${m}` : u; };

/**
 * Files on their way before anything has asked for them. A world finds out what
 * it needs piece by piece while it is being built; `needs.json` (written by
 * `npm run needs:world`) says it all at the start, so the wait for the network
 * and the building happen side by side.
 */
const coming = new Map<string, Promise<Blob>>(), asked = new Set<string>();
const get = async (u: string, low = false) => { const r = await fetch(u, low ? { priority: 'low' } : {}); if (!r.ok) throw new Error(u); return r.blob(); };
export function early(id: string, now = false): Promise<unknown> {
  if (asked.has(id)) return Promise.resolve(); asked.add(id); const on: Promise<unknown>[] = [];
  for (const f of (NEEDS as Record<string, string[]>)[id] ?? []) { if (LITE.on && /_[na]\.webp$/.test(f)) continue; const u = marked(f); if (asked.has(u)) continue; asked.add(u); const p = get(u, !now || /\/(t|img|still)\//.test(u)); on.push(p.catch(() => coming.delete(u))); coming.set(u, p); }
  return Promise.all(on);
}
/** Everything every world needs, fetched quietly one world after another, so no gate ever waits for the network. Not for somebody who is saving data. */
export async function all(ids: string[]) { if (LITE.on || (navigator as any).connection?.saveData) return; for (const id of ids) await early(id); }
/** The contents of a file: the one already on its way, or fetched now. */
export function grab(u: string) { const p = coming.get(u); asked.add(u); if (!p) return get(u); coming.delete(u); return p.catch(() => get(u)); }
