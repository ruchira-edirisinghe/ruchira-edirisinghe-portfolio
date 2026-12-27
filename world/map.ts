import type { UI } from './ui';
import { esc, ico, ICONS, $ } from './ui';
import { WORLDS } from './worlds';
import { length } from './engine/route';
import type { Item } from './engine/world';

const turnTo = (a: number) => { const d = Math.round(((a * 180 / Math.PI + 540) % 360) - 180), m = Math.abs(d); return m < 25 ? 'straight ahead' : m > 150 ? 'behind you' : `${m < 65 ? 'ahead, to your ' : 'to your '}${d > 0 ? 'left' : 'right'}`; };

/**
 * The map of the world you are standing in: its ground and buildings drawn from
 * above, every stop and gate on it, where you are and which way you face. Pick a
 * place and the way there is drawn from your feet.
 */
export function openMap(ui: UI, first?: string) {
  const g = ui.g, w = g.w, d = ui.mapBox, def = g.def(w.id), P = w.plan, [cx, cz] = P.at ?? [0, 0], R = P.r, me = g.player.pos, n2 = (v: number) => v.toFixed(2);
  const stops = def.stops.map(([id, name]) => ({ name, i: w.items.find((x) => x.id === id) })).filter((s): s is { name: string; i: Item } => !!s.i), gates = w.items.filter((i) => i.portal), known = new Set(stops.map((s) => s.i.id)), folk = w.items.filter((i) => i.actor && !known.has(i.id) && !i.hidden);
  const pc = (i: { x: number; z: number }) => `left:${((i.x - cx) / R * 50 + 50).toFixed(2)}%;top:${((i.z - cz) / R * 50 + 50).toFixed(2)}%`, deg = 180 - g.view.yaw * 180 / Math.PI;
  const draw = P.shapes.map((s) => { const a = `fill="${s.fill && s.d === undefined && s.line ? 'none' : s.fill ?? 'none'}"`; if (s.t) return `<text x="${s.at![0]}" y="${s.at![1]}" font-size="${s.size ?? R * .05}" fill="${s.fill ?? '#fff'}">${esc(s.t)}</text>`; if (s.c) return `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.c[2]}" ${a}/>`; if (s.box) return `<rect x="${s.box[0] - s.box[2] / 2}" y="${s.box[1] - s.box[3] / 2}" width="${s.box[2]}" height="${s.box[3]}" rx="${Math.min(s.box[2], s.box[3]) * .12}" ${a} transform="rotate(${-(s.box[4] ?? 0) * 180 / Math.PI} ${s.box[0]} ${s.box[1]})"/>`; if (s.line) return `<polyline points="${s.line.map((p) => p.join()).join(' ')}" fill="none" stroke="${s.fill}" stroke-width="${s.w ?? 1}" stroke-linecap="round" stroke-linejoin="round"/>`; return `<path d="${s.d}" ${a} ${s.w ? `stroke="${s.fill}" stroke-width="${s.w}" fill="none"` : ''}/>`; }).join('');
  const solid = w.cols.filter((c) => ('r' in c ? c.r > .25 : Math.max(c.w, c.d) > .5) && Math.hypot(c.x - cx, c.z - cz) < R * 1.02).map((c) => ('r' in c ? `<circle cx="${n2(c.x)}" cy="${n2(c.z)}" r="${n2(c.r)}"/>` : `<rect x="${n2(c.x - c.w / 2)}" y="${n2(c.z - c.d / 2)}" width="${n2(c.w)}" height="${n2(c.d)}" rx=".15" transform="rotate(${n2(-(c.ry ?? 0) * 180 / Math.PI)} ${n2(c.x)} ${n2(c.z)})"/>`)).join('');
  d.innerHTML = `<div class="m-in" style="--sea:${P.sea ?? '#0c1430'};--land:${P.land ?? '#2a3256'}">
    <div class="m-map"><header><h2>${esc(def.name)}</h2><p>${esc(def.page)}. Pick a place to see the way there.</p></header>
      <div class="m-sq"><svg viewBox="${n2(cx - R)} ${n2(cz - R)} ${n2(R * 2)} ${n2(R * 2)}" aria-hidden="true">${draw}<g class="m-solid">${solid}</g><polyline class="m-way2" stroke-width="${n2(R * .03)}"/><polyline class="m-way" stroke-width="${n2(R * .014)}" stroke-dasharray="${n2(R * .03)} ${n2(R * .026)}" style="--dash:${n2(-R * .056)}"/>
      ${folk.map((f) => `<circle class="m-folk" cx="${n2(f.at.x)}" cy="${n2(f.at.z)}" r="${n2(R * .012)}"><title>${esc(f.name)}</title></circle>`).join('')}</svg>
      ${gates.map((i) => `<button class="m-pin gate" data-i="${i.id}" style="${pc(i.at)};--c:${g.def(i.portal!).tint}"><i>${ico(ICONS[i.portal!])}</i><span>${esc(i.name)}</span></button>`).join('')}
      ${stops.map((s, n) => `<button class="m-pin" data-i="${s.i.id}" style="${pc(s.i.at)}"><i>${n + 1}</i><span>${esc(s.name)}</span></button>`).join('')}
      <div class="m-me" style="${pc(me)}"><svg viewBox="-20 -20 40 40" style="transform:rotate(${deg.toFixed(0)}deg)"><path class="cone" d="M0 0 -13 -19 A23 23 0 0 1 13 -19Z"/><path d="M0 -9 7 7 0 3.5 -7 7Z"/></svg><span>You</span></div></div>
    </div>
    <div class="m-side"><button class="p-x" data-x aria-label="Close the map">${ico(ICONS.x)}</button><h3>In this world</h3><ul>${stops.map((s, n) => `<li data-l="${s.i.id}"><button class="m-row" data-i="${s.i.id}" aria-expanded="false"><i>${n + 1}</i><b>${esc(s.name)}</b><small></small></button><div class="m-do"><p></p><div><button class="b1" data-lead="${s.i.id}">Show me the way</button><button class="b2" data-jump="${s.i.id}">Take me there</button></div></div></li>`).join('')}</ul>
      <h3>Other worlds</h3><ul class="m-ws">${WORLDS.filter((x) => x.id !== w.id).map((x) => { const i = gates.find((q) => q.portal === x.id); return `<li data-l="${i?.id ?? ''}"><button class="m-row" data-w="${x.id}" ${i ? `data-hov="${i.id}"` : ''} style="--c:${x.tint}"><img src="/world/still/${x.id}.webp" alt="" width="96" height="96" loading="lazy"><b>${esc(x.name)}</b><small>${esc(x.page)}</small>${ico('M5 12h14M13 6l6 6-6 6')}</button></li>`; }).join('')}</ul></div></div>`;
  const way = d.querySelectorAll('.m-way,.m-way2'), cache = new Map<string, { pts: string; m: number; dir: string }>();
  const path = (id: string) => { let c = cache.get(id); if (!c) { const i = w.items.find((x) => x.id === id)!, p = g.route.find(me, i.at), a = p.find((q) => Math.hypot(q.x - me.x, q.z - me.z) > 1.5) ?? i.at; cache.set(id, (c = { pts: p.map((q) => `${n2(q.x)},${n2(q.z)}`).join(' '), m: Math.round(length(p)), dir: turnTo(Math.atan2(a.x - me.x, a.z - me.z) - g.view.yaw) })); } return c; };
  let sel = ''; const show = (id: string) => { const c = id && path(id); way.forEach((x) => x.setAttribute('points', c ? c.pts : '')); d.querySelectorAll<HTMLElement>('.m-pin').forEach((x) => x.classList.toggle('on', x.dataset.i === id)); };
  const pick = (id: string) => { const i = w.items.find((x) => x.id === id)!; if (i.portal && sel === id) { ui.shut(d); g.travel(i.portal); return; } sel = id; show(id); g.sound.hit('blip', { k: .6 }); const c = path(id); d.querySelectorAll<HTMLElement>('.m-side li').forEach((l) => { const on = l.dataset.l === id; l.classList.toggle('on', on); l.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', String(on)); if (on) { const p = l.querySelector('p'); if (p) p.textContent = c.m < 4 ? 'You are standing right by it.' : `${c.m} metres, ${c.dir}.`; l.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }); };
  d.querySelectorAll<HTMLElement>('.m-row small').forEach((s) => { const id = (s.closest('[data-i]') as HTMLElement)?.dataset.i; if (id) s.textContent = `${path(id).m} m`; });
  d.querySelectorAll<HTMLElement>('[data-i],[data-hov]').forEach((b) => { const id = (b.dataset.i ?? b.dataset.hov)!; b.onpointerenter = () => show(id); b.onpointerleave = () => show(sel); if (b.dataset.i) b.onclick = () => pick(id); });
  d.querySelectorAll<HTMLElement>('[data-lead]').forEach((b) => (b.onclick = () => { ui.shut(d); g.lead(w.items.find((x) => x.id === b.dataset.lead)!); ui.toast('Follow the arrows on the ground.'); }));
  d.querySelectorAll<HTMLElement>('[data-jump]').forEach((b) => (b.onclick = () => { ui.shut(d); g.sound.hit('warp', { k: .5 }); g.goto(b.dataset.jump!); }));
  d.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => (b.onclick = () => { ui.shut(d); g.travel(b.dataset.w!); }));
  ui.open(d); if (first) pick(first); $('.p-x', d).focus({ preventScroll: true });
  // Labels move apart so none hides another.
  const L = [...d.querySelectorAll<HTMLElement>('.m-pin span')]; const boxes = L.map((e) => e.getBoundingClientRect()).map((b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom, y: 0 }));
  for (let k = 0; k < 30; k++) for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.l > b.r + 3 || b.l > a.r + 3) continue; const o = Math.min(a.b + a.y, b.b + b.y) - Math.max(a.t + a.y, b.t + b.y) + 3; if (o <= 0) continue; const s = a.t + a.y < b.t + b.y ? 1 : -1; a.y -= s * o / 2; b.y += s * o / 2; } L.forEach((e, i) => { if (Math.abs(boxes[i].y) > .5) e.style.translate = `0 ${boxes[i].y.toFixed(1)}px`; });
}
