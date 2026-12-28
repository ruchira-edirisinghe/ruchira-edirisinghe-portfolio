import NEEDS from '../needs.json';

declare const __MARKS__: Record<string, string>; const MARKS = __MARKS__;
/** A model's address with the mark of its contents. */
export const marked = (u: string) => { const m = /^\/world\/m\/(.+)\.glb$/.exec(u); return m ? `${u}?${MARKS[m[1]] ?? ''}` : u; };

/**
 * Files on their way before anything has asked for them. A world finds out what
 * it needs piece by piece while it is being built; `needs.json` (written by
 * `npm run needs:world`) says it all at the start, so the wait for the network
 * and the building happen side by side.
 */
const coming = new Map<string, Promise<Blob>>(), asked = new Set<string>();
const get = async (u: string, low = false) => { const r = await fetch(u, low ? { priority: 'low' } : {}); if (!r.ok) throw new Error(u); return r.blob(); };
export function early(id: string, now = false) {
  if (asked.has(id)) return; asked.add(id);
  for (const f of (NEEDS as Record<string, string[]>)[id] ?? []) { const u = marked(f); if (asked.has(u)) continue; asked.add(u); const p = get(u, !now || /\/(t|img|still)\//.test(u)); p.catch(() => coming.delete(u)); coming.set(u, p); }
}
/** The contents of a file: the one already on its way, or fetched now. */
export function grab(u: string) { const p = coming.get(u); asked.add(u); if (!p) return get(u); coming.delete(u); return p.catch(() => get(u)); }
