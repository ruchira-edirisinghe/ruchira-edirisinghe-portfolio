import type { UI } from './ui';
import { esc, $ } from './ui';
import { ico, type IconName } from './icons';
import { WORLDS } from './worlds';
import { length } from './engine/route';
import type { Item, Mark } from './engine/world';

const turnTo = (a: number) => { const d = Math.round(((a * 180 / Math.PI + 540) % 360) - 180), m = Math.abs(d); return m < 25 ? 'straight ahead' : m > 150 ? 'behind you' : `${m < 65 ? 'ahead, to your ' : 'to your '}${d > 0 ? 'left' : 'right'}`; };
const n2 = (v: number) => v.toFixed(2);
const shape = (s: Mark) => 'c' in s ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.c[2]}"/>` : 'box' in s ? `<rect x="${s.box[0] - s.box[2] / 2}" y="${s.box[1] - s.box[3] / 2}" width="${s.box[2]}" height="${s.box[3]}" rx="${s.rx ?? Math.min(s.box[2], s.box[3]) * .14}" transform="rotate(${n2(-(s.box[4] ?? 0) * 180 / Math.PI)} ${s.box[0]} ${s.box[1]})"/>` : 'line' in s ? `<polyline class="ln" points="${s.line.map((p) => p.join()).join(' ')}" stroke-width="${s.w ?? 1}"/>` : `<path d="${s.d}"/>`;

/**
 * The map of the world you are standing in, cut from the same few tones as the
 * world itself. Choose a place and the way there is drawn from your feet.
 */
export function openMap(ui: UI, first?: string) {
  const g = ui.g, w = g.w, d = ui.mapBox, def = g.def(w.id), P = w.plan, [cx, cz] = P.at ?? [0, 0], R = P.r, me = g.player.pos;
  const stops = def.stops.map(([id, name, icon]) => ({ name, icon, i: w.items.find((x) => x.id === id) })).filter((s): s is { name: string; icon: IconName; i: Item } => !!s.i), gates = w.items.filter((i) => i.portal), all = (a?: Mark[]) => (a ?? []).map(shape).join('');
  const pc = (i: { x: number; z: number }) => `left:${((i.x - cx) / R * 50 + 50).toFixed(2)}%;top:${((i.z - cz) / R * 50 + 50).toFixed(2)}%`, deg = 180 - g.view.yaw * 180 / Math.PI, land = all(P.land);
  d.style.setProperty('--c', def.tint); d.innerHTML = `<div class="m-in"><div class="m-map"><h2>${esc(def.name)}</h2>
      <div class="m-sq"><svg viewBox="${n2(cx - R)} ${n2(cz - R)} ${n2(R * 2)} ${n2(R * 2)}" style="--s:${n2(R / 20)}" aria-hidden="true"><g class="m-shore">${land}</g><g class="m-edge" transform="translate(0 ${n2(R * .022)})">${land}</g><g class="m-land">${land}</g><g class="m-path">${all(P.path)}</g><g class="m-water">${all(P.water)}</g><g class="m-edge" transform="translate(0 ${n2(R * .012)})">${all(P.mark)}</g><g class="m-mark">${all(P.mark)}</g><g class="m-tree">${(P.tree ?? []).map((t) => `<circle cx="${t[0]}" cy="${t[1]}" r="${t[2]}"/>`).join('')}</g>
      <polyline class="m-way" stroke-width="${n2(R * .018)}" stroke-dasharray="0 ${n2(R * .042)}"/></svg>
      ${gates.map((i) => `<button class="m-pin gate" data-i="${i.id}" style="${pc(i.at)};--c:${g.def(i.portal!).tint}"><i>${ico(i.portal as IconName)}</i><span>${esc(i.name)}</span></button>`).join('')}
      ${stops.map((s) => `<button class="m-pin" data-i="${s.i.id}" style="${pc(s.i.at)}"><i>${ico(s.icon)}</i><span>${esc(s.name)}</span></button>`).join('')}
      <div class="m-me" style="${pc(me)}"><svg viewBox="-20 -20 40 40" style="transform:rotate(${deg.toFixed(0)}deg)"><path class="cone" d="M0 0 -12 -19 A22 22 0 0 1 12 -19Z"/><circle r="8.5"/><path class="ar" d="M0 -5 3.900 4 0 2 -3.900 4Z"/></svg></div></div>
      <div class="m-go" hidden><p><b></b><span></span></p><button class="b2" data-lead>${ico('walk')}Walk me there</button><button class="b1" data-jump>Go now</button></div></div>
    <div class="m-side"><header><h3>Go to</h3><button class="p-x" data-x aria-label="Close the map">${ico('x')}</button></header>
      <div class="m-chips">${stops.map((s) => `<button data-i="${s.i.id}">${ico(s.icon)}${esc(s.name)}</button>`).join('')}</div>
      <ul>${WORLDS.filter((x) => x.id !== w.id).map((x) => { const i = gates.find((q) => q.portal === x.id); return `<li><button data-w="${x.id}" ${i ? `data-hov="${i.id}"` : ''} style="--c:${x.tint}"><i>${ico(x.id as IconName)}</i><span><b>${esc(x.name)}</b><small>${esc(x.page)}</small></span>${ico('go')}</button></li>`; }).join('')}</ul></div></div>`;
  const way = $('.m-way', d), bar = $('.m-go', d), cache = new Map<string, { pts: string; m: number; dir: string }>();
  const path = (id: string) => { let c = cache.get(id); if (!c) { const i = w.items.find((x) => x.id === id)!, p = g.route.find(me, i.at), a = p.find((q) => Math.hypot(q.x - me.x, q.z - me.z) > 1.5) ?? i.at; cache.set(id, (c = { pts: p.map((q) => `${n2(q.x)},${n2(q.z)}`).join(' '), m: Math.round(length(p)), dir: turnTo(Math.atan2(a.x - me.x, a.z - me.z) - g.view.yaw) })); } return c; };
  let sel = ''; const show = (id: string) => { way.setAttribute('points', id ? path(id).pts : ''); d.querySelectorAll<HTMLElement>('[data-i]').forEach((x) => x.classList.toggle('on', x.dataset.i === id)); };
  const pick = (id: string) => { const i = w.items.find((x) => x.id === id)!, c = path(id); sel = id; show(id); g.sound.hit('blip', { k: .6 }); bar.hidden = false; $('b', bar).textContent = i.portal ? i.name : stops.find((s) => s.i.id === id)?.name ?? i.name; $('span', bar).textContent = c.m < 4 ? 'You are standing by it' : `${c.m} m, ${c.dir}`; };
  d.querySelectorAll<HTMLElement>('[data-i],[data-hov]').forEach((b) => { const id = (b.dataset.i ?? b.dataset.hov)!; b.onpointerenter = () => show(id); b.onpointerleave = () => show(sel); if (b.dataset.i) b.onclick = () => pick(id); });
  $('[data-lead]', d).onclick = () => { ui.shut(d); g.lead(w.items.find((x) => x.id === sel)!); };
  $('[data-jump]', d).onclick = () => { const i = w.items.find((x) => x.id === sel)!; ui.shut(d); if (i.portal) g.travel(i.portal); else { g.sound.hit('warp', { k: .5 }); g.goto(sel); } };
  d.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => (b.onclick = () => { ui.shut(d); g.travel(b.dataset.w!); }));
  ui.open(d); if (first) pick(first); $('.p-x', d).focus({ preventScroll: true });
  // Each name goes under, beside or over its pin, wherever it covers nothing; one with no room waits for the pointer.
  type R4 = [number, number, number, number]; const box = (e: Element): R4 => { const b = e.getBoundingClientRect(); return [b.left - 2, b.top - 2, b.right + 2, b.bottom + 2]; }, pins = [...d.querySelectorAll<HTMLElement>('.m-pin')], taken = [...pins.map((e) => box(e.firstElementChild!)), box($('.m-me', d)), box($('h2', d))], edge = box($('.m-map', d));
  for (const e of pins) { const l = e.lastElementChild as HTMLElement, [a, b, c, f] = box(l), [x0, y0, x1, y1] = box(e.firstElementChild!), w2 = (c - a) / 2, h = f - b; if (!w2) continue;
    const way4 = [[0, 0], [(x1 - x0) / 2 + w2 + 1, (y0 + y1) / 2 - h / 2 - b], [-(x1 - x0) / 2 - w2 - 1, (y0 + y1) / 2 - h / 2 - b], [0, y0 - h - 1 - b]], spot = way4.find(([x, y]) => a + x > edge[0] && c + x < edge[2] && f + y < edge[3] && taken.every((t) => a + x >= t[2] || c + x <= t[0] || b + y >= t[3] || f + y <= t[1]));
    if (spot) { l.style.translate = `${spot[0].toFixed(1)}px ${spot[1].toFixed(1)}px`; taken.push([a + spot[0], b + spot[1], c + spot[0], f + spot[1]]); } else e.classList.add('quiet'); }
}
