import type { Game } from './engine/game';
import type { World, Item } from './engine/world';
import type { Actor } from './engine/actors';
import { WORLDS, type WorldDef } from './worlds';
import * as T from 'three';

export const $ = <E extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<E>(s)!;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const ico = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export interface Choice { label: string; run: () => void }
export interface Project { slug: string; title: string; tagline: string; accent: string; cover: string; label: string; tags: string[]; facts: { label: string; value: string }[]; shots: { src: string; caption: string }[]; play?: string; live?: string; href: string; portrait?: boolean }
export interface Data { projects: Record<string, Project>; games: string[]; own: string[]; client: string[]; gallery: any[]; about: any; experience: any; contact: any; stack: any[]; github: any; person: any }

/** Every piece of on-screen interface laid over the world. */
export class UI {
  data!: Data; root = $('#hud'); prompt!: HTMLElement; talkBox!: HTMLElement; panelBox!: HTMLDialogElement; mapBox!: HTMLDialogElement; setBox!: HTMLDialogElement; note!: HTMLElement; tag!: HTMLElement; lines: string[] = []; li = 0; typing = 0; full = ''; choices: Choice[] = []; talkEnd?: () => void; lastFocus: Item | null = null; v = new T.Vector3(); prog = 0;
  constructor(public g: Game) {
    this.root.innerHTML = `
    <a class="h-logo" href="/home/" aria-label="Ruchira Edirisinghe, open the website"><img src="/Images/logo.svg" alt="" width="1034" height="237"></a>
    <div class="h-place" aria-live="polite"><b></b><span></span></div>
    <nav class="h-bar" aria-label="World menu">
      <button data-a="map">${ico('M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14')}<span>Map</span></button>
      <button data-a="sound" aria-pressed="false">${ico('M4 9v6h4l5 4V5L8 9H4ZM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11')}<span>Sound</span></button>
      <button data-a="set">${ico('M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5')}<span>Settings</span></button>
      <a data-a="site" href="/home/">${ico('M4 5h16v14H4zM4 9h16')}<span>Website</span></a>
    </nav>
    <div class="h-found" title="Things you have found"><i></i><span></span></div>
    <button class="h-prompt" hidden><kbd>E</kbd><span><small></small><b></b></span></button>
    <div class="h-tag" hidden></div>
    <div class="h-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span><span><kbd>Shift</kbd> run</span><span><kbd>Space</kbd> jump</span><span><kbd>Drag</kbd> look</span><span><kbd>M</kbd> map</span></div>
    <div class="h-stick" aria-hidden="true"><i></i></div>
    <button class="h-jump" aria-label="Jump">${ico('M12 19V6M6 12l6-6 6 6')}</button>
    <section class="h-talk" hidden aria-live="polite"><header><b></b><span></span></header><p></p><div class="h-ch"></div></section>
    <div class="h-card" hidden><small></small><b></b><p></p></div>
    <div class="h-note" role="status" hidden></div>
    <div class="h-tour" hidden><div><small></small><b></b><p></p></div><button>End the tour</button></div>
    <dialog class="h-panel"></dialog><dialog class="h-map"></dialog><dialog class="h-set"></dialog>`;
    this.prompt = $('.h-prompt'); this.talkBox = $('.h-talk'); this.panelBox = $('.h-panel'); this.mapBox = $('.h-map'); this.setBox = $('.h-set'); this.note = $('.h-note'); this.tag = $('.h-tag');
    this.prompt.onclick = () => g.use(); this.talkBox.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) this.next(); };
    $('.h-bar').onclick = (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a; if (a === 'map') this.map(); if (a === 'set') this.settings(); if (a === 'sound') this.sound(!g.sound.on); };
    for (const d of [this.panelBox, this.mapBox, this.setBox]) { d.addEventListener('click', (e) => { if (e.target === d || (e.target as HTMLElement).closest('[data-x]')) d.close(); }); d.addEventListener('close', () => { g.keys.clear(); g.canvas.focus(); }); }
    this.touch(); try { if (localStorage.getItem('re-sound') === '1') addEventListener('pointerdown', () => this.sound(true), { once: true }); } catch { /* private window */ }
  }
  touch() {
    const s = $('.h-stick'), k = $('i', s); let id = -1; const g = this.g;
    s.addEventListener('pointerdown', (e) => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); const mv = (e: PointerEvent) => { if (e.pointerId !== id) return; const b = s.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } g.stick.x = x; g.stick.y = -y; k.style.transform = `translate(${x * r * .55}px,${y * r * .55}px)`; };
    s.addEventListener('pointermove', mv); const up = () => { id = -1; g.stick.x = g.stick.y = 0; k.style.transform = ''; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    const j = $('.h-jump'); j.onpointerdown = () => g.keys.add('Space'); j.onpointerup = j.onpointerleave = () => g.keys.delete('Space');
  }
  sound(on: boolean) { on ? this.g.sound.start() : this.g.sound.stop(); $('[data-a=sound]').setAttribute('aria-pressed', String(on)); try { localStorage.setItem('re-sound', on ? '1' : '0'); } catch { /* private window */ } }
  blocking() { return this.panelBox.open || this.mapBox.open || this.setBox.open; }
  closeAll() { for (const d of [this.panelBox, this.mapBox, this.setBox]) if (d.open) d.close(); this.endTalk(); this.prompt.hidden = true; this.tag.hidden = true; }
  progress(f: number) { this.prog = Math.max(this.prog, f); document.documentElement.style.setProperty('--load', String(this.prog)); }
  count() { const n = WORLDS.length, all = [...this.g.found], w = this.g.w, here = w?.items.filter((i) => !i.portal) ?? [], got = here.filter((i) => all.includes(w.id + '/' + i.id)).length; $('.h-found span').textContent = `${got} of ${here.length} found here`; $('.h-found i').style.setProperty('--f', String(here.length ? got / here.length : 0)); void n; }
  enter(w: World) { this.prog = 0; const d = this.g.def(w.id); document.documentElement.style.setProperty('--w', d.tint); $('.h-place b').textContent = d.name; $('.h-place span').textContent = d.page; $<HTMLAnchorElement>('[data-a=site]').href = d.href; $<HTMLAnchorElement>('.h-logo').href = d.href; this.count(); try { history.replaceState(null, '', w.id === 'station' ? '/' : '/?at=' + w.id); } catch { /* sandboxed */ } }
  travelling(d: WorldDef) { const c = $('.h-card'); c.hidden = false; c.className = 'h-card on'; $('small', c).textContent = d.page; $('b', c).textContent = d.name; $('p', c).textContent = d.line; document.documentElement.style.setProperty('--w', d.tint); }
  arrived(_: WorldDef) { const c = $('.h-card'); setTimeout(() => { c.className = 'h-card'; setTimeout(() => (c.hidden = true), 500); }, 1500); }
  toast(t: string) { this.note.textContent = t; this.note.hidden = false; clearTimeout((this.note as any).x); (this.note as any).x = setTimeout(() => (this.note.hidden = true), 3200); }

  frame() {
    const g = this.g, f = g.mode === 'play' && !this.blocking() ? g.focus : null;
    if (f !== this.lastFocus) { this.lastFocus = f; this.prompt.hidden = !f; if (f) { $('small', this.prompt).textContent = f.verb; $('b', this.prompt).textContent = f.name; g.sound.tick(); } }
    let b: Item | null = null, bd = 13; if (g.mode === 'play') for (const i of g.w.items) { if (i.portal || i.hidden) continue; const d = i.at.distanceTo(g.player.pos); if (d < bd && d > i.r) { bd = d; b = i; } }
    if (b && !f) { this.v.copy(b.at); this.v.y += b.top ?? 1.9; this.v.project(g.cam); if (this.v.z < 1 && Math.abs(this.v.x) < .95 && Math.abs(this.v.y) < .9) { this.tag.hidden = false; this.tag.textContent = b.name; this.tag.style.transform = `translate(${(this.v.x * .5 + .5) * innerWidth}px,${(.5 - this.v.y * .5) * innerHeight}px) translate(-50%,-100%)`; this.tag.style.opacity = String(Math.min(1, (13 - bd) / 3)); } else this.tag.hidden = true; } else this.tag.hidden = true;
  }

  talk(name: string, role: string, lines: string[], choices: Choice[] = [], a?: Actor) {
    const g = this.g; g.mode = 'talk'; g.talkTo = a?.root.position ?? null; if (a) a.talking = true; g.focus = null; this.prompt.hidden = true; this.tag.hidden = true; if (a) { const p = g.player; p.yaw = Math.atan2(a.root.position.x - p.pos.x, a.root.position.z - p.pos.z); }
    this.talkEnd = () => { if (a) a.talking = false; g.talkTo = null; if (g.mode === 'talk') g.mode = 'play'; }; $('header b', this.talkBox).textContent = name; $('header span', this.talkBox).textContent = role; this.lines = lines; this.choices = choices; this.li = -1; this.talkBox.hidden = false; this.next();
  }
  next() {
    const p = $('p', this.talkBox), ch = $('.h-ch', this.talkBox); if (this.typing) { clearInterval(this.typing); this.typing = 0; p.textContent = this.full; this.opts(); return; }
    if (++this.li >= this.lines.length) { if (!this.choices.length) this.endTalk(); return; } this.full = this.lines[this.li]; ch.innerHTML = ''; let n = 0; if (this.g.reduce) { p.textContent = this.full; this.opts(); return; }
    p.textContent = ''; this.typing = window.setInterval(() => { n += 2; p.textContent = this.full.slice(0, n); if (n % 6 === 0) this.g.sound.note(300 + Math.random() * 120, .05, .02, 'triangle'); if (n >= this.full.length) { clearInterval(this.typing); this.typing = 0; this.opts(); } }, 22);
  }
  opts() {
    const ch = $('.h-ch', this.talkBox), last = this.li >= this.lines.length - 1; ch.innerHTML = ''; const add = (t: string, f: () => void, k = '') => { const b = document.createElement('button'); b.textContent = t; b.className = k; b.onclick = f; ch.append(b); return b; };
    if (!last) add('Next', () => this.next()).focus({ preventScroll: true }); else { this.choices.forEach((c) => add(c.label, () => { this.endTalk(); c.run(); })); add(this.choices.length ? 'Not now' : 'Goodbye', () => this.endTalk(), 'q'); ch.querySelector('button')!.focus({ preventScroll: true }); }
  }
  endTalk() { clearInterval(this.typing); this.typing = 0; if (this.talkBox.hidden) return; this.talkBox.hidden = true; this.talkEnd?.(); this.talkEnd = undefined; this.g.canvas.focus(); }
  key(e: KeyboardEvent) { if (this.blocking()) return false; if (!this.talkBox.hidden) { if (e.code === 'Escape') { this.endTalk(); return true; } if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { const b = document.activeElement as HTMLElement; if (e.code !== 'KeyE' && b?.closest?.('.h-ch')) return false; this.typing || this.li < this.lines.length - 1 ? this.next() : (this.talkBox.querySelector('.h-ch button') as HTMLElement)?.click(); return true; } return false; } if (this.g.mode === 'shot' && e.code === 'Escape') { $('.h-tour button').click(); return true; } return false; }

  /** A side sheet with any content. */
  sheet(kicker: string, title: string, html: string, o: { accent?: string; wide?: boolean } = {}) {
    this.prompt.hidden = true; this.lastFocus = null; const d = this.panelBox; d.style.setProperty('--c', o.accent ?? 'var(--w)'); d.classList.toggle('wide', !!o.wide); d.innerHTML = `<div class="p-in"><button class="p-x" data-x aria-label="Close">${ico('M6 6l12 12M18 6 6 18')}</button><small>${esc(kicker)}</small><h2>${esc(title)}</h2>${html}</div>`; if (!d.open) d.showModal(); d.scrollTop = 0; $('.p-in', d).scrollTop = 0; return d;
  }
  project(slug: string) {
    const p = this.data.projects[slug]; if (!p) return; const s = p.shots.slice(0, 6);
    const d = this.sheet(p.label, p.title, `<img class="p-cover" src="${p.cover}" alt="" loading="eager"><p>${esc(p.tagline)}</p><dl>${p.facts.slice(0, 4).map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl><div class="p-act">${p.play ? `<a class="b1" href="${p.play}" target="_blank" rel="noopener">Play it now</a>` : p.live ? `<a class="b1" href="${p.live}" target="_blank" rel="noopener">Open it live</a>` : ''}<a class="${p.play || p.live ? 'b2' : 'b1'}" href="${p.href}">Read the full story</a></div><div class="p-shots ${p.portrait ? 'tall' : ''}">${s.map((x) => `<img src="${x.src}" alt="${esc(x.caption ?? '')}" loading="lazy">`).join('')}</div>`, { accent: p.accent });
    void d;
  }
  /** A grid to choose from. */
  grid(kicker: string, title: string, intro: string, items: { t: string; s?: string; img?: string; run?: () => void; href?: string; fit?: boolean }[]) {
    const d = this.sheet(kicker, title, `${intro ? `<p>${esc(intro)}</p>` : ''}<div class="p-grid">${items.map((i, n) => `<${i.href ? `a href="${i.href}"` : `button data-n="${n}"`}>${i.img ? `<img class="${i.fit ? 'fit' : ''}" src="${i.img}" alt="" loading="lazy">` : ''}<b>${esc(i.t)}</b>${i.s ? `<span>${esc(i.s)}</span>` : ''}</${i.href ? 'a' : 'button'}>`).join('')}</div>`, { wide: true });
    d.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => (b.onclick = () => items[+b.dataset.n!].run?.()));
  }
  map() {
    const g = this.g, d = this.mapBox, cur = g.w.id; d.innerHTML = `<div class="p-in"><button class="p-x" data-x aria-label="Close">${ico('M6 6l12 12M18 6 6 18')}</button><h2>Where to?</h2><div class="m-list">${WORLDS.map((w) => `<section style="--c:${w.tint}" class="${w.id === cur ? 'cur' : ''}"><button class="m-w" data-w="${w.id}"><img src="/world/still/${w.id}.webp" alt="" loading="lazy" width="512" height="512"><span><b>${w.name}</b><small>${w.page}${w.id === cur ? ', you are here' : ''}</small></span></button><ul>${w.stops.map((s) => `<li><button data-w="${w.id}" data-s="${s[0]}">${esc(s[1])}</button></li>`).join('')}</ul></section>`).join('')}</div></div>`;
    d.querySelectorAll<HTMLElement>('[data-w]').forEach((b) => (b.onclick = async () => { d.close(); const { w, s } = b.dataset; if (w === g.w.id) { if (s) g.goto(s); else g.stand(g.w.spawn.x, g.w.spawn.z, g.w.spawn.yaw); } else { await g.travel(w!); if (s) g.goto(s); } })); d.showModal();
  }
  settings() {
    const g = this.g, d = this.setBox, cur = g.auto ? 'auto' : g.tier; d.innerHTML = `<div class="p-in"><button class="p-x" data-x aria-label="Close">${ico('M6 6l12 12M18 6 6 18')}</button><h2>Settings</h2><fieldset><legend>Graphics</legend>${[['auto', 'Automatic', 'Keeps things smooth on this device'], ['high', 'High', 'Shadows, reflections and full detail'], ['medium', 'Medium', 'Softer reflections'], ['low', 'Low', 'For phones and older computers']].map(([v, t, s]) => `<label><input type="radio" name="tier" value="${v}" ${v === cur ? 'checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</fieldset><fieldset><legend>Motion</legend><label><input type="checkbox" name="calm" ${g.reduce ? 'checked' : ''}><span><b>Calm motion</b><small>No tunnel, no typed text</small></span></label></fieldset><div class="p-act"><button class="b2" data-t>Take the tour</button><a class="b2" href="/home/">Use the website instead</a></div></div>`;
    d.onchange = (e) => { const i = e.target as HTMLInputElement; if (i.name === 'tier') g.setTier(i.value as any); if (i.name === 'calm') g.reduce = i.checked; }; $('[data-t]', d).onclick = () => { d.close(); this.tour(); }; d.showModal();
  }
  /** About a minute: one slow camera move in each world. */
  async tour() {
    const g = this.g, box = $('.h-tour'); let go = true; box.hidden = false; document.body.classList.add('touring'); $('button', box).onclick = () => { go = false; g.onShotEnd?.(); };
    for (const w of WORLDS) { if (!go) break; if (g.w.id !== w.id) await g.travel(w.id); if (!go) break; g.mode = 'shot'; g.shotI = 0; g.shotT = 0; g.shotDur = 7.5; $('small', box).textContent = w.page; $('b', box).textContent = w.name; $('p', box).textContent = w.line; await new Promise<void>((f) => (g.onShotEnd = f)); }
    box.hidden = true; document.body.classList.remove('touring'); g.mode = 'play'; g.view.snap = true; if (go) { await g.travel('station'); this.toast('That is the tour. The gates are open, go wherever you like.'); }
  }
}
