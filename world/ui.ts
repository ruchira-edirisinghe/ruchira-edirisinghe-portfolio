import type { Game } from './engine/game';
import type { World, Item } from './engine/world';
import type { Actor } from './engine/actors';
import { WORLDS, type WorldDef } from './worlds';
import * as T from 'three';
import type { Voice } from './engine/audio';
import { Spark } from './spark';
import { openMap } from './map';
import { CREDITS } from './credits';

export const $ = <E extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<E>(s)!;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const ico = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICONS: Record<string, string> = {
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14', on: 'M4 9v6h4l5 4V5L8 9H4ZM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11', off: 'M4 9v6h4l5 4V5L8 9H4ZM17 9.5l5 5M22 9.5l-5 5', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5', about: 'M12 11v5.5M12 7.6v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', x: 'M6 6l12 12M18 6 6 18',
  site: 'M3.5 5h17v14h-17zM3.5 9.2h17M6.4 7.1h.1M8.8 7.1h.1', world: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9',
  station: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM3 15.5C1.8 13 7 9.300 12.500 7.500S22 6.300 21.500 9 16 15 11 16.500 3.800 17.500 3 15.500Z', library: 'M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500ZM12 6.500v13', sea: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0', colombo: 'M12 3v5M9.500 8h5l1.500 4h-8l1.500-4ZM10.500 12l-1 9M13.500 12l1 9M7 21h10', ice: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500', gallery: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.1', signal: 'M5 12a8 8 0 0 0 8 8M5 12l8 8M5 12 12.500 4.500M9 16l5-5M15 5a4 4 0 0 1 4 4M15 2a7 7 0 0 1 7 7',
};
export interface Choice { label: string; run: () => void }
export interface Project { slug: string; title: string; tagline: string; accent: string; cover: string; label: string; tags: string[]; facts: { label: string; value: string }[]; shots: { src: string; caption: string }[]; play?: string; live?: string; href: string; portrait?: boolean }
export interface Data { projects: Record<string, Project>; games: string[]; own: string[]; client: string[]; gallery: any[]; about: any; experience: any; contact: any; stack: any[]; github: any; person: any }
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private window */ } return null; };

/** Every piece of on-screen interface laid over the world. */
export class UI {
  data!: Data; root = $('#hud'); prompt!: HTMLElement; talkBox!: HTMLElement; panelBox!: HTMLDialogElement; mapBox!: HTMLDialogElement; setBox!: HTMLDialogElement; pageBox!: HTMLDialogElement; note!: HTMLElement; tag!: HTMLElement; spark: Spark; voice?: Voice; who = ''; lines: string[] = []; li = 0; typing = 0; full = ''; choices: Choice[] = []; talkEnd?: () => void; lastFocus: Item | null = null; v = new T.Vector3(); prog = 0; onLoad?: (f: number) => void; leave: (href: string) => void = (h) => location.assign(h);
  constructor(public g: Game) {
    this.root.innerHTML = `
    <div class="h-tl"><a class="h-logo" href="/home/" data-site aria-label="Ruchira Edirisinghe, open the website"><img src="/Images/logo.svg" alt="" width="1034" height="237"></a>
      <div class="h-place" aria-live="polite"><b></b><span></span></div></div>
    <div class="h-tr"><nav class="h-bar" aria-label="World menu">
      <button data-a="map" data-tip="Map">${ico(ICONS.map)}</button><button data-a="sound" data-tip="Sound" aria-pressed="false">${ico(ICONS.off)}</button><button data-a="set" data-tip="Settings">${ico(ICONS.set)}</button><button data-a="about" data-tip="About">${ico(ICONS.about)}</button></nav>
      <nav class="msw" aria-label="How you are looking around"><a href="/home/" data-site>${ico(ICONS.site)}<span>Website</span></a><button class="is-on" aria-current="page" data-a="here">${ico(ICONS.world)}<span>3D world</span></button></nav></div>
    <div class="h-found"><i></i><span></span></div>
    <button class="h-lead" hidden>${ico('M12 4v16M6 10l6-6 6 6')}<span></span>${ico(ICONS.x)}</button>
    <button class="h-prompt" hidden><kbd>E</kbd><span><small></small><b></b></span></button>
    <div class="h-tag" hidden></div>
    <div class="h-keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span><span><kbd>Shift</kbd> run</span><span><kbd>Space</kbd> jump</span><span><kbd>Drag</kbd> look</span><span><kbd>Click</kbd> go there</span><span><kbd>G</kbd> wave</span><span><kbd>M</kbd> map</span></div>
    <div class="h-stick" aria-hidden="true"><i></i></div>
    <button class="h-jump" aria-label="Jump">${ico('M12 19V6M6 12l6-6 6 6')}</button>
    <section class="h-talk" hidden aria-live="polite"><header><b></b><span></span></header><p></p><div class="h-ch"></div></section>
    <div class="h-card" hidden><small></small><b></b><p></p></div>
    <div class="h-note" role="status" hidden></div>
    <div class="h-tour" hidden><div><small></small><b></b><p></p></div><button>End the tour</button></div>`;
    document.body.insertAdjacentHTML('beforeend', '<dialog class="h-panel"></dialog><dialog class="h-map"></dialog><dialog class="h-set"></dialog><dialog class="h-page"></dialog>');
    this.prompt = $('.h-prompt'); this.talkBox = $('.h-talk'); this.panelBox = $('.h-panel'); this.mapBox = $('.h-map'); this.setBox = $('.h-set'); this.pageBox = $('.h-page'); this.note = $('.h-note'); this.tag = $('.h-tag'); this.spark = new Spark(g);
    this.prompt.onclick = () => g.use(); this.talkBox.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) this.next(); }; $('.h-lead').onclick = () => { g.lead(null); g.sound.hit('close', { k: .5 }); };
    $('.h-bar').onclick = (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a; if (a === 'map') this.map(); if (a === 'set') this.settings(); if (a === 'about') this.about(); if (a === 'sound') this.sound(!g.sound.on); };
    for (const d of this.boxes) { d.addEventListener('cancel', (e) => { e.preventDefault(); this.shut(d); }); let down = false; d.addEventListener('pointerdown', (e) => { down = e.target === d; }); d.addEventListener('click', (e) => { if ((e.target === d && down) || (e.target as HTMLElement).closest('[data-x]')) this.shut(d); }); }
    // A page of the website opens over the world; its own files and other sites open as links do.
    document.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest?.('a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return; if (a.hasAttribute('data-site')) { e.preventDefault(); this.leave(a.href); } else if (a.origin === location.origin && !/\.[a-z0-9]+$/i.test(a.pathname) && a.closest('dialog')) { e.preventDefault(); this.page(a.pathname + a.hash, a.querySelector('b')?.textContent ?? undefined); } });
    document.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest?.('button,a,label'), f = (e.relatedTarget as HTMLElement | null)?.closest?.('button,a,label'); if (b && b !== f && e.pointerType !== 'touch') g.sound.hit('hover', { k: .3, wait: .05 }); });
    document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest?.('button,a,label'); if (b && !b.closest('.h-ch')) g.sound.hit('click', { k: .55, wait: .06 }); }, true);
    addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 're-world') this.shut(this.pageBox); });
    for (const k of ['music', 'fx', 'voice'] as const) { const v = keep('re-lv-' + k); if (v) g.sound.level(k, +v); }
    this.touch(); if (keep('re-sound') === '1') addEventListener('pointerdown', () => this.sound(true), { once: true });
  }
  get boxes() { return [this.panelBox, this.mapBox, this.setBox, this.pageBox]; }
  /** Popups rise from below and sink back the same way. */
  open(d: HTMLDialogElement) { this.prompt.hidden = true; this.tag.hidden = true; this.lastFocus = null; d.classList.remove('out'); if (!d.open) { d.showModal(); this.g.sound.hit(d === this.mapBox ? 'paper' : 'open', { k: .7 }); } this.g.keys.clear(); this.g.stick.x = this.g.stick.y = 0; this.g.sound.hush(true); }
  shut(d: HTMLDialogElement, quiet = false) {
    if (!d.open || d.classList.contains('out')) return; const g = this.g; d.classList.add('out'); g.paused = false; g.last = 0; if (!quiet) g.sound.hit('close', { k: .6 });
    setTimeout(() => { d.close(); d.classList.remove('out'); if (d === this.pageBox) d.innerHTML = ''; if (!this.blocking()) { g.sound.hush(false); g.keys.clear(); g.canvas.focus(); } }, g.reduce || quiet ? 0 : d === this.pageBox ? 420 : 260);
  }
  touch() {
    const s = $('.h-stick'), k = $('i', s); let id = -1; const g = this.g;
    s.addEventListener('pointerdown', (e) => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); const mv = (e: PointerEvent) => { if (e.pointerId !== id) return; const b = s.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } g.stick.x = x; g.stick.y = -y; k.style.transform = `translate(${x * r * .55}px,${y * r * .55}px)`; };
    s.addEventListener('pointermove', mv); const up = () => { id = -1; g.stick.x = g.stick.y = 0; k.style.transform = ''; }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    const j = $('.h-jump'); j.onpointerdown = () => { g.keys.add('Space'); g.player.wish = .14; }; j.onpointerup = j.onpointerleave = () => g.keys.delete('Space');
  }
  sound(on: boolean) { on ? this.g.sound.start() : this.g.sound.stop(); const b = $('.h-bar [data-a=sound]'); b.setAttribute('aria-pressed', String(on)); b.innerHTML = ico(on ? ICONS.on : ICONS.off); keep('re-sound', on ? '1' : '0'); }
  blocking() { return this.boxes.some((d) => d.open); }
  closeAll() { for (const d of this.boxes) this.shut(d, true); this.endTalk(); this.prompt.hidden = true; this.tag.hidden = true; }
  progress(f: number) { this.prog = Math.max(this.prog, f); this.onLoad?.(this.prog); document.documentElement.style.setProperty('--load', String(this.prog)); }
  count() { const n = WORLDS.length, all = [...this.g.found], w = this.g.w, here = w?.items.filter((i) => !i.portal) ?? [], got = here.filter((i) => all.includes(w.id + '/' + i.id)).length; $('.h-found span').textContent = `${got} of ${here.length} found here`; $('.h-found i').style.setProperty('--f', String(here.length ? got / here.length : 0)); void n; }
  enter(w: World) { this.prog = 0; const d = this.g.def(w.id); document.documentElement.style.setProperty('--w', d.tint); $('.h-place b').textContent = d.name; $('.h-place span').textContent = d.page; for (const a of this.root.querySelectorAll<HTMLAnchorElement>('[data-site]')) a.href = d.href; this.count(); try { history.replaceState(null, '', w.id === 'station' ? '/' : '/?at=' + w.id); } catch { /* sandboxed */ } }
  travelling(d: WorldDef) { const c = $('.h-card'); c.hidden = false; c.className = 'h-card on'; $('small', c).textContent = d.page; $('b', c).textContent = d.name; $('p', c).textContent = d.line; document.documentElement.style.setProperty('--w', d.tint); }
  arrived(_: WorldDef) { const c = $('.h-card'); setTimeout(() => { c.className = 'h-card'; setTimeout(() => (c.hidden = true), 500); }, 1500); }
  toast(t: string) { this.note.textContent = t; this.note.hidden = false; clearTimeout((this.note as any).x); (this.note as any).x = setTimeout(() => (this.note.hidden = true), 3200); }

  burst(x: number, y: number, on: boolean) { this.spark.burst(x, y, on); }
  private leadOn = '';
  frame() {
    this.spark.frame(); const L = this.g.guide, lt = L ? `${L.name}, ${Math.round(this.g.left)} m` : ''; if (lt !== this.leadOn) { this.leadOn = lt; const b = $('.h-lead'); b.hidden = !L; $('span', b).textContent = lt; }
    const g = this.g, f = g.mode === 'play' && !this.blocking() ? g.focus : null;
    if (f !== this.lastFocus) { this.lastFocus = f; this.prompt.hidden = !f; if (f) { $('small', this.prompt).textContent = f.verb; $('b', this.prompt).textContent = f.name; g.sound.hit('blip', { k: .3 }); } }
    let b: Item | null = null, bd = 13; if (g.mode === 'play') for (const i of g.w.items) { if (i.portal || i.hidden) continue; const d = i.at.distanceTo(g.player.pos); if (d < bd && d > i.r) { bd = d; b = i; } }
    if (b && !f) { this.v.copy(b.at); this.v.y += b.top ?? 1.9; this.v.project(g.cam); if (this.v.z < 1 && Math.abs(this.v.x) < .95 && Math.abs(this.v.y) < .9) { this.tag.hidden = false; this.tag.textContent = b.name; this.tag.style.transform = `translate(${(this.v.x * .5 + .5) * innerWidth}px,${(.5 - this.v.y * .5) * innerHeight}px) translate(-50%,-100%)`; this.tag.style.opacity = String(Math.min(1, (13 - bd) / 3)); } else this.tag.hidden = true; } else this.tag.hidden = true;
  }

  talk(name: string, role: string, lines: string[], choices: Choice[] = [], a?: Actor, voice?: Voice) {
    if (voice) this.voice = voice; else if (name !== this.who) this.voice = undefined; this.who = name;
    const g = this.g; g.mode = 'talk'; g.talkTo = a?.root.position ?? null; if (a) a.talking = true; g.focus = null; this.prompt.hidden = true; this.tag.hidden = true; if (a) { const p = g.player; p.yaw = Math.atan2(a.root.position.x - p.pos.x, a.root.position.z - p.pos.z); }
    this.talkEnd = () => { if (a) a.talking = false; g.talkTo = null; if (g.mode === 'talk') g.mode = 'play'; }; $('header b', this.talkBox).textContent = name; $('header span', this.talkBox).textContent = role; this.lines = lines; this.choices = choices; this.li = -1; this.talkBox.hidden = false; this.next();
  }
  next() {
    const p = $('p', this.talkBox), ch = $('.h-ch', this.talkBox), S = this.g.sound; if (this.typing) { clearInterval(this.typing); this.typing = 0; p.textContent = this.full; S.quiet(); this.opts(); return; }
    if (++this.li >= this.lines.length) { if (!this.choices.length) this.endTalk(); return; } this.full = this.lines[this.li]; ch.innerHTML = ''; const said = this.voice ? S.say(this.full, this.voice) : 0; if (this.g.reduce) { p.textContent = this.full; this.opts(); return; }
    // The words appear at the pace they are spoken.
    p.textContent = ''; const t0 = performance.now(), cps = said ? this.full.length / said : 46; let n = 0; this.typing = window.setInterval(() => { const m = Math.min(this.full.length, Math.floor((performance.now() - t0) / 1000 * cps) + 1); if (m === n) return; n = m; p.textContent = this.full.slice(0, n); if (!this.voice && n % 3 === 0) S.hit('type', { k: .16, wait: .05 }); if (n >= this.full.length) { clearInterval(this.typing); this.typing = 0; this.opts(); } }, 24);
  }
  opts() {
    const ch = $('.h-ch', this.talkBox), last = this.li >= this.lines.length - 1; ch.innerHTML = ''; const add = (t: string, f: () => void, k = '') => { const b = document.createElement('button'); b.textContent = t; b.className = k; b.onclick = () => { this.g.sound.hit('click', { k: .5 }); f(); }; ch.append(b); return b; };
    if (!last) add('Next', () => this.next()).focus({ preventScroll: true }); else { this.choices.forEach((c) => add(c.label, () => { this.endTalk(); c.run(); })); add(this.choices.length ? 'Not now' : 'Goodbye', () => this.endTalk(), 'q'); ch.querySelector('button')!.focus({ preventScroll: true }); }
  }
  endTalk() { clearInterval(this.typing); this.typing = 0; this.g.sound.quiet(); if (this.talkBox.hidden) return; this.talkBox.hidden = true; this.talkEnd?.(); this.talkEnd = undefined; this.g.canvas.focus(); }
  key(e: KeyboardEvent) { if (this.blocking()) return false; if (!this.talkBox.hidden) { if (e.code === 'Escape') { this.endTalk(); return true; } if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { const b = document.activeElement as HTMLElement; if (e.code !== 'KeyE' && b?.closest?.('.h-ch')) return false; this.typing || this.li < this.lines.length - 1 ? this.next() : (this.talkBox.querySelector('.h-ch button') as HTMLElement)?.click(); return true; } return false; } if (this.g.mode === 'shot' && e.code === 'Escape') { $('.h-tour button').click(); return true; } return false; }

  /** A sheet that rises from below, with any content. */
  sheet(kicker: string, title: string, html: string, o: { accent?: string; wide?: boolean } = {}) {
    const d = this.panelBox; d.style.setProperty('--c', o.accent ?? 'var(--w)'); d.classList.toggle('wide', !!o.wide); d.innerHTML = `<div class="p-in"><button class="p-x" data-x aria-label="Close">${ico(ICONS.x)}</button><small>${esc(kicker)}</small><h2>${esc(title)}</h2>${html}</div>`; this.open(d); $('.p-in', d).scrollTop = 0; return d;
  }
  /** A page of the website, whole, over the world. */
  page(href: string, title = '', accent = '') {
    const g = this.g, d = this.pageBox, def = g.def(g.w.id); d.style.setProperty('--c', accent || 'var(--w)');
    d.innerHTML = `<div class="pg-bar"><button class="pg-back" data-x>${ico('M19 12H5M11 6l-6 6 6 6')}<span>Back to ${esc(def.name)}</span></button><b>${esc(title)}</b><nav class="msw" aria-label="How you are looking around"><a href="${href}" data-site>${ico(ICONS.site)}<span>Website</span></a><button class="is-on" data-x>${ico(ICONS.world)}<span>3D world</span></button></nav></div><div class="pg-v"><i></i><iframe title="${esc(title || 'Page')}" src="${href}"></iframe></div>`;
    const f = $<HTMLIFrameElement>('iframe', d), site = $<HTMLAnchorElement>('[data-site]', d); f.onload = () => { d.classList.add('in'); const W = f.contentWindow; if (!W) return; try { const sync = () => { site.href = W.location.href; if (W.document.title) $('.pg-bar b', d).textContent = W.document.title.split(/ [-|·] /)[0]; }; sync(); W.addEventListener('click', () => setTimeout(sync, 1600)); W.addEventListener('popstate', sync); W.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !W.document.querySelector('dialog[open], body.modal-open, body.modal-active, body.menu-open')) this.shut(d); }); } catch { /* it moved to another site */ } f.focus(); };
    d.classList.remove('in'); this.open(d); if (this.panelBox.open) setTimeout(() => this.shut(this.panelBox, true), 500); setTimeout(() => { if (d.open && !d.classList.contains('out')) g.paused = true; }, 750);
  }
  project(slug: string) { const p = this.data.projects[slug]; if (p) this.page(p.href, p.title, p.accent); }
  /** A grid to choose from. */
  grid(kicker: string, title: string, intro: string, items: { t: string; s?: string; img?: string; run?: () => void; href?: string; fit?: boolean }[]) {
    const d = this.sheet(kicker, title, `${intro ? `<p>${esc(intro)}</p>` : ''}<div class="p-grid ${items.some((i) => i.img) ? '' : 'plain'}">${items.map((i, n) => `<${i.href ? `a href="${i.href}" ${/^https?:/.test(i.href) ? 'target="_blank" rel="noopener"' : ''}` : `button data-n="${n}"`} style="--n:${Math.min(n, 14)}">${i.img ? `<img class="${i.fit ? 'fit' : ''}" src="${i.img}" alt="" loading="lazy">` : ''}<b>${esc(i.t)}</b>${i.s ? `<span>${esc(i.s)}</span>` : ''}</${i.href ? 'a' : 'button'}>`).join('')}</div>`, { wide: true });
    d.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => (b.onclick = () => items[+b.dataset.n!].run?.()));
  }
  map(pick?: string) { if (this.g.mode === 'play') openMap(this, pick); }
  settings() {
    const g = this.g, d = this.setBox, cur = g.auto ? 'auto' : g.tier, S = g.sound; const sw = (n: string, t: string, s: string, on: boolean) => `<label class="s-sw"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" role="switch" name="${n}" ${on ? 'checked' : ''}><i></i></label>`, sl = (n: 'music' | 'fx' | 'voice', t: string) => `<label class="s-sl"><b>${t}</b><input type="range" name="${n}" min="0" max="1" step=".05" value="${S.lv[n]}" style="--v:${S.lv[n]}"></label>`;
    d.innerHTML = `<div class="p-in"><button class="p-x" data-x aria-label="Close">${ico(ICONS.x)}</button><h2>Settings</h2>
      <fieldset><legend>Graphics</legend><div class="s-seg">${[['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']].map(([v, t]) => `<label><input type="radio" name="tier" value="${v}" ${v === cur ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div><small>Automatic keeps things smooth on this device.</small></fieldset>
      <fieldset><legend>Picture and motion</legend>${sw('blur', 'Motion blur', g.q.blur ? 'Softens fast turns and quick movement' : 'Needs medium or high graphics', g.motion)}${sw('calm', 'Calm motion', 'No tunnel between worlds, no typed text', g.reduce)}</fieldset>
      <fieldset><legend>Sound</legend>${sw('sound', 'Sound', 'Music, voices and everything you touch', S.on)}${sl('music', 'Music')}${sl('fx', 'Effects')}${sl('voice', 'Voices')}</fieldset>
      <div class="p-act"><button class="b2" data-t>Take the tour</button><button class="b2" data-ab>About and credits</button></div></div>`;
    d.onchange = (e) => { const i = e.target as HTMLInputElement; if (i.name === 'tier') g.setTier(i.value as any); if (i.name === 'calm') g.reduce = i.checked; if (i.name === 'blur') g.setMotion(i.checked); if (i.name === 'sound') this.sound(i.checked); if (i.type === 'checkbox') S.hit('toggle', { k: .6 }); if (i.type === 'range') { if (i.name === 'voice') S.say('Like this?', { f: 190 }); else if (i.name === 'fx') S.hit('sparkle'); } };
    d.oninput = (e) => { const i = e.target as HTMLInputElement; if (i.type !== 'range') return; i.style.setProperty('--v', i.value); S.level(i.name as 'music', +i.value); keep('re-lv-' + i.name, i.value); };
    $('[data-t]', d).onclick = () => { this.shut(d); this.tour(); }; $('[data-ab]', d).onclick = () => { this.shut(d, true); this.about(); }; this.open(d);
  }
  about() {
    this.sheet('About this world', 'Made by hand, with help', `<p>I am Ruchira Edirisinghe, a UI/UX engineer and game developer from Sri Lanka. This is my portfolio as a place you can walk through: a station by a black hole, with gates to six worlds that each hold a part of my work. The same work is on the website, one switch away.</p><p>These people made things I built it with. Thank you, all of you.</p><div class="p-act"><a class="b1" href="/about/">More about me</a><a class="b2" href="/contact/">Say hello</a></div>${CREDITS.map((c) => `<section class="cr"><h3>${c.title}</h3>${c.note ? `<p>${c.note}</p>` : ''}<ul>${c.list.map((i) => `<li>${i.url ? `<a href="${i.url}" target="_blank" rel="noopener">${i.what}</a>` : `<b>${i.what}</b>`}<span>${i.who}</span><small>${i.how}</small></li>`).join('')}</ul></section>`).join('')}`, { wide: true, accent: '#ffcf8a' });
  }
  /** About a minute: one slow camera move in each world. */
  async tour() {
    const g = this.g, box = $('.h-tour'); let go = true; box.hidden = false; document.body.classList.add('touring'); $('button', box).onclick = () => { go = false; g.onShotEnd?.(); };
    for (const w of WORLDS) { if (!go) break; if (g.w.id !== w.id) await g.travel(w.id); if (!go) break; g.mode = 'shot'; g.shotI = 0; g.shotT = 0; g.shotDur = 7.5; $('small', box).textContent = w.page; $('b', box).textContent = w.name; $('p', box).textContent = w.line; await new Promise<void>((f) => (g.onShotEnd = f)); }
    box.hidden = true; document.body.classList.remove('touring'); g.mode = 'play'; g.view.snap = true; if (go) { await g.travel('station'); this.toast('That is the tour. The gates are open, go wherever you like.'); }
  }
}
