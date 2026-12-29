import type { UI } from './ui';
import { esc, $ } from './ui';
import { ico, type IconName } from './icons';
import { WORLDS } from './worlds';
import { length } from './engine/route';
import type { Item } from './engine/world';
import { aerial, WIDE } from './engine/aerial';

const turnTo = (a: number) => { const d = Math.round(((a * 180 / Math.PI + 540) % 360) - 180), m = Math.abs(d); return m < 25 ? 'straight ahead' : m > 150 ? 'behind you' : `${m < 65 ? 'ahead, to your ' : 'to your '}${d > 0 ? 'left' : 'right'}`; };
const n2 = (v: number) => v.toFixed(2);

/**
 * The map of the world you are standing in: the place itself, seen from high
 * above. Choose somewhere and the way there is drawn from your feet.
 */
export function openMap(ui: UI, first?: string) {
  const g = ui.g, w = g.w, d = ui.mapBox, def = g.def(w.id), P = w.plan, [cx, cz] = P.at ?? [0, 0], R = P.r, me = g.player.pos;
  const stops = def.stops.map(([id, name, icon]) => ({ name, icon, i: w.items.find((x) => x.id === id) })).filter((s): s is { name: string; icon: IconName; i: Item } => !!s.i), gates = w.items.filter((i) => i.portal);
  const pc = (i: { x: number; z: number }) => `left:${((i.x - cx) / R * 50 + 50).toFixed(2)}%;top:${((i.z - cz) / R * 50 + 50).toFixed(2)}%`, deg = 180 - g.view.yaw * 180 / Math.PI;
  d.style.setProperty('--c', def.tint); d.innerHTML = `<div class="m-in"><div class="m-map"><h2>${esc(def.name)}</h2>
      <div class="m-sq" style="--wide:${WIDE}"><svg class="m-ways" viewBox="${n2(cx - R)} ${n2(cz - R)} ${n2(R * 2)} ${n2(R * 2)}" aria-hidden="true"><polyline class="m-way back" stroke-width="${n2(R * .034)}"/><polyline class="m-way" stroke-width="${n2(R * .016)}" stroke-dasharray="0 ${n2(R * .04)}" style="--d:${n2(R * -.04)}"/></svg>
      ${gates.map((i, n) => `<button class="m-pin gate" data-i="${i.id}" style="${pc(i.at)};--c:${g.def(i.portal!).tint};--n:${n}"><i>${ico(i.portal as IconName)}</i><span>${esc(i.name)}</span></button>`).join('')}
      ${stops.map((s, n) => `<button class="m-pin" data-i="${s.i.id}" style="${pc(s.i.at)};--n:${n + gates.length}"><i>${ico(s.icon)}</i><span>${esc(s.name)}</span></button>`).join('')}
      <div class="m-me" style="${pc(me)}"><svg viewBox="-20 -20 40 40" style="transform:rotate(${deg.toFixed(0)}deg)"><path class="cone" d="M0 0 -12 -19 A22 22 0 0 1 12 -19Z"/><circle r="8.5"/><path class="ar" d="M0 -5 3.900 4 0 2 -3.900 4Z"/></svg></div></div>
      <div class="m-go" hidden><p><b></b><span></span></p><button class="b2" data-lead aria-label="Walk me there">${ico('walk')}Walk me there</button><button class="b1" data-jump>Go now</button></div></div>
    <div class="m-side" tabindex="-1"><header><h3>Go to</h3><button class="p-x" data-x aria-label="Close the map">${ico('x')}</button></header>
      <div class="m-chips">${stops.map((s) => `<button data-i="${s.i.id}">${ico(s.icon)}${esc(s.name)}</button>`).join('')}</div>
      <ul>${WORLDS.filter((x) => x.id !== w.id).map((x) => { const i = gates.find((q) => q.portal === x.id); return `<li><button data-w="${x.id}" ${i ? `data-hov="${i.id}"` : ''} style="--c:${x.tint}"><img src="/world/still/${x.id}.webp" alt=""><span><b>${esc(x.name)}</b><small>${esc(x.page)}</small></span>${ico('go')}</button></li>`; }).join('')}</ul></div></div>`;
  const pic = (w.aerial ??= aerial(g)); pic.className = 'm-pic'; pic.setAttribute('aria-hidden', 'true'); $('.m-sq', d).prepend(pic);
  const ways = d.querySelectorAll('.m-way'), bar = $('.m-go', d), cache = new Map<string, { pts: string; m: number; dir: string }>();
  const path = (id: string) => { let c = cache.get(id); if (!c) { const i = w.items.find((x) => x.id === id)!, p = g.route.find(me, i.at), a = p.find((q) => Math.hypot(q.x - me.x, q.z - me.z) > 1.5) ?? i.at; cache.set(id, (c = { pts: p.map((q) => `${n2(q.x)},${n2(q.z)}`).join(' '), m: Math.round(length(p)), dir: turnTo(Math.atan2(a.x - me.x, a.z - me.z) - g.view.yaw) })); } return c; };
  let sel = ''; const show = (id: string) => { const pts = id ? path(id).pts : ''; ways.forEach((x) => x.setAttribute('points', pts)); d.querySelectorAll<HTMLElement>('[data-i]').forEach((x) => x.classList.toggle('on', x.dataset.i === id)); };
  const pick = (id: string) => { const i = w.items.find((x) => x.id === id)!, c = path(id); sel = id; show(id); g.sound.hit('blip', { k: .6 }); bar.hidden = false; $('b', bar).textContent = i.portal ? i.name : stops.find((s) => s.i.id === id)?.name ?? i.name; $('span', bar).textContent = c.m < 4 ? 'You are standing by it' : `${c.m} m, ${c.dir}`; };
  d.querySelectorAll<HTMLElement>('[data-i],[data-hov]').forEach((b) => { const id = (b.dataset.i ?? b.dataset.hov)!; b.onpointerenter = () => show(id); b.onpointerleave = () => show(sel); if (b.dataset.i) b.onclick = () => pick(id); });
  $('[data-lead]', d).onclick = () => { ui.shut(d); g.lead(w.items.find((x) => x.id === sel)!); };
  $('[data-jump]', d).onclick = () => { const i = w.items.find((x) => x.id === sel)!; ui.shut(d); if (i.portal) g.travel(i.portal); else { g.sound.hit('warp', { k: .5 }); g.goto(sel); } };
  d.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => (b.onclick = () => { ui.shut(d); g.travel(b.dataset.w!); }));
  ui.open(d); if (first) pick(first); $('.m-side', d).focus({ preventScroll: true });
  // Pins that would lie on each other, or on the title, step apart until each can be tapped.
  { const top = $('h2', d).getBoundingClientRect(), P2 = [...d.querySelectorAll<HTMLElement>('.m-pin')].map((e) => { const i = e.firstElementChild as HTMLElement, b = i.getBoundingClientRect(); /* it is still growing in, so its full size is the laid-out one */ return { e, r: i.offsetWidth / 2 + 2, x: b.left + b.width / 2, y: b.top + b.height / 2, x0: 0, y0: 0 }; }); for (const p of P2) { p.x0 = p.x; p.y0 = p.y; }
    for (let k = 0; k < 24; k++) { for (const a of P2) { for (const b of P2) { if (a === b) continue; const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy), over = a.r + b.r - m; if (over <= 0) continue; const ux = m > .5 ? dx / m : 1, uy = m > .5 ? dy / m : 0; a.x -= ux * over / 2; a.y -= uy * over / 2; b.x += ux * over / 2; b.y += uy * over / 2; } if (a.x - a.r < top.right && a.x + a.r > top.left && a.y - a.r < top.bottom) a.y = top.bottom + a.r; } }
    for (const p of P2) if (p.x !== p.x0 || p.y !== p.y0) { p.e.style.marginLeft = `${(p.x - p.x0).toFixed(1)}px`; p.e.style.marginTop = `${(p.y - p.y0).toFixed(1)}px`; } }
  // Each name goes under, beside or over its pin, wherever it covers nothing; one with no room waits for the pointer.
  type R4 = [number, number, number, number]; const box = (e: Element): R4 => { const b = e.getBoundingClientRect(); return [b.left - 2, b.top - 2, b.right + 2, b.bottom + 2]; }, pins = [...d.querySelectorAll<HTMLElement>('.m-pin')], taken = [...pins.map((e) => box(e.firstElementChild!)), box($('.m-me', d)), box($('h2', d))], edge = box($('.m-map', d));
  for (const e of pins) { const l = e.lastElementChild as HTMLElement, [a, b, c, f] = box(l), [x0, y0, x1, y1] = box(e.firstElementChild!), w2 = (c - a) / 2, h = f - b; if (!w2) continue;
    const way4 = [[0, 0], [(x1 - x0) / 2 + w2 + 1, (y0 + y1) / 2 - h / 2 - b], [-(x1 - x0) / 2 - w2 - 1, (y0 + y1) / 2 - h / 2 - b], [0, y0 - h - 1 - b]], spot = way4.find(([x, y]) => a + x > edge[0] && c + x < edge[2] && f + y < edge[3] && taken.every((t) => a + x >= t[2] || c + x <= t[0] || b + y >= t[3] || f + y <= t[1]));
    if (spot) { l.style.translate = `${spot[0].toFixed(1)}px ${spot[1].toFixed(1)}px`; taken.push([a + spot[0], b + spot[1], c + spot[0], f + spot[1]]); } else e.classList.add('quiet'); }
}
