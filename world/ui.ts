import type { Game } from './engine/game';
import { Touch } from './touch';
import type { World, Item } from './engine/world';
import type { Actor } from './engine/actors';
import { WORLDS, type WorldDef } from './worlds';
import * as T from 'three';
import type { Voice } from './engine/audio';
import { Spark } from './spark';
import { openMap } from './map';
import { CREDITS } from './credits';
import { ico } from './icons';
import { SKINS } from './engine/decks';
import type { Ride } from './engine/ride';

export { ico };

export const $ = <E extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<E>(s)!;
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** How a popup looks: its colour, whether the picture lies along the top, and what stands there instead of a picture of the place. */
export interface Look { accent?: string; wide?: boolean; here?: boolean; film?: string; art?: string; logo?: string }
/** Whether a colour is dark enough to need white words on it. */
const dim = (c: string) => { const n = parseInt(c.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 128; };
/** How many to put side by side so that the last row is full, or at least not one alone. */
export const even = (n: number, tries: number[]) => n <= tries[0] ? Math.max(n, 2) : tries.find((c) => n % c === 0) ?? tries.find((c) => n % c > c / 2) ?? tries.find((c) => n % c > 1) ?? tries[0];
export interface Choice { label: string; run: () => void }
export interface Project { slug: string; title: string; tagline: string; accent: string; cover: string; label: string; tags: string[]; facts: { label: string; value: string }[]; shots: { src: string; caption: string }[]; play?: string; live?: string; href: string; portrait?: boolean }
export interface Data { projects: Record<string, Project>; games: string[]; own: string[]; client: string[]; gallery: any[]; about: any; experience: any; contact: any; stack: any[]; github: any; person: any }
/** The picture on the button that calls each board. */
const WHEEL = { skate: 'wheel', hover: 'station', carpet: 'wand', brush: 'brush', panel: 'signal' } as const;
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private window */ } return null; };

/** Every piece of on-screen interface laid over the world. */
export class UI {
  data!: Data; root = $('#hud'); prompt!: HTMLElement; talkBox!: HTMLElement; panelBox!: HTMLDialogElement; mapBox!: HTMLDialogElement; setBox!: HTMLDialogElement; pageBox!: HTMLDialogElement; cvBox!: HTMLDialogElement; saveBox!: HTMLDialogElement; note!: HTMLElement; tag!: HTMLElement; spark: Spark; voice?: Voice; who = ''; lines: string[] = []; li = 0; typing = 0; pageTick = 0; full = ''; choices: Choice[] = []; talkEnd?: () => void; lastFocus: Item | null = null; v = new T.Vector3(); prog = 0; onLoad?: (f: number) => void; leave: (href: string) => void = (h) => location.assign(h);
  constructor(public g: Game) {
    this.root.innerHTML = `
    <div class="h-tl"><a class="h-logo" href="/home/" data-site aria-label="Ruchira Edirisinghe, open the website"><img src="/Images/logo.svg" alt="" width="1034" height="237"></a><b class="h-place" aria-live="polite"></b></div>
    <div class="h-tr"><nav class="h-bar" aria-label="World menu">
      <button data-a="sound" data-tip="Sound" aria-label="Sound" aria-pressed="false">${ico('off')}</button><button data-a="map" data-tip="Map" aria-label="Map">${ico('map')}</button><button data-a="set" data-tip="Settings" aria-label="Settings">${ico('set')}</button><button data-a="about" data-tip="About" aria-label="About this world">${ico('about')}</button></nav>
      <nav class="msw" aria-label="How you are looking around"><a href="/home/" data-site>${ico('site')}<span>Website</span></a><button class="is-on" aria-current="page" data-a="here">${ico('world')}<span>3D world</span></button></nav></div>
    <button class="h-lead" hidden>${ico('nav')}<span></span>${ico('x')}</button>
    <button class="h-prompt" hidden><kbd>E</kbd><span></span></button>
    <div class="h-tag" hidden></div>
    <div class="h-hint" hidden></div>
    <div class="h-stick" aria-hidden="true"><i></i></div>
    <button class="h-jump" aria-label="Jump">${ico('jump')}<small>Jump</small></button><button class="h-boost" aria-label="Boost">${ico('zap')}<small>Boost</small></button>
    <div class="h-coach" hidden aria-live="polite"><i>${ico('finger')}</i><p></p></div>
    <button class="h-board" hidden></button><div class="h-hint h-tip" hidden></div>
    <div class="h-eye" hidden><div aria-live="polite"><b></b><p></p></div><button><span class="k">Press <kbd>ESC</kbd> to exit telescope view</span><span class="t">${ico('x')}Exit telescope</span></button><small><span class="k">Drag to look around, scroll to zoom</span><span class="t">Drag to look around, pinch to zoom</span></small></div>
    <section class="h-talk" hidden aria-live="polite"><header><b></b><span></span></header><p></p><div class="h-ch"></div></section>
    <div class="h-title" hidden><b></b><p></p></div>
    <div class="h-pts" aria-live="polite"></div>
    <div class="h-note" role="status" hidden></div>
    <div class="h-tour" hidden><div><b></b><p></p></div><button>End the tour</button></div>`;
    document.body.insertAdjacentHTML('beforeend', '<dialog class="h-panel"></dialog><dialog class="h-map"></dialog><dialog class="h-set"></dialog><dialog class="h-page"></dialog><dialog class="h-page h-cv" aria-label="My CV"></dialog><dialog class="h-save gx-dl" aria-labelledby="gx-dl-t" aria-describedby="gx-dl-d"></dialog>');
    this.prompt = $('.h-prompt'); this.talkBox = $('.h-talk'); this.panelBox = $('.h-panel'); this.mapBox = $('.h-map'); this.setBox = $('.h-set'); this.pageBox = $('.h-page'); this.cvBox = $('.h-cv'); this.saveBox = $('.h-save'); this.note = $('.h-note'); this.tag = $('.h-tag'); this.spark = new Spark(g);
    this.prompt.onclick = () => g.use(); this.talkBox.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) this.next(); }; $('.h-lead').onclick = () => { g.lead(null); g.sound.hit('close', { k: .5 }); };
    $('.h-bar').onclick = (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a; if (a === 'map') this.map(); if (a === 'set') this.settings(); if (a === 'about') this.about(); if (a === 'sound') this.sound(!g.sound.on); };
    for (const d of this.boxes) { d.addEventListener('cancel', (e) => { e.preventDefault(); this.shut(d); }); let down = false; d.addEventListener('pointerdown', (e) => { down = e.target === d; }); d.addEventListener('click', (e) => { if ((e.target === d && down) || (e.target as HTMLElement).closest('[data-x]')) this.shut(d); }); }
    // A page of the website opens over the world; its own files and other sites open as links do.
    document.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest?.('a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') return; if (a.hasAttribute('data-site')) { e.preventDefault(); this.leave(a.href); } else if (a.origin === location.origin && !/\.[a-z0-9]+$/i.test(a.pathname) && a.closest('dialog')) { e.preventDefault(); this.page(a.pathname + a.hash, a.querySelector('b')?.textContent ?? undefined); } });
    document.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest?.('button,a,label'), f = (e.relatedTarget as HTMLElement | null)?.closest?.('button,a,label'); if (b && b !== f && e.pointerType !== 'touch') g.sound.hit('hover', { k: .3, wait: .05 }); });
    document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest?.('button,a,label'); if (b && !b.closest('.h-ch')) g.sound.hit('click', { k: .55, wait: .06 }); }, true);
    addEventListener('message', (e) => { if (e.origin !== location.origin) return; if (e.data === 're-world') this.shut(this.pageBox); if (e.data === 're-cv' || e.data === 're-cv-save') this.cv(e.data === 're-cv-save'); });
    document.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest?.<HTMLElement>('[data-cv]'); if (b) this.cv(b.dataset.cv === 'save'); });
    for (const k of ['music', 'fx', 'voice'] as const) { const v = keep('re-lv-' + k); if (v) g.sound.level(k, +v); }
    this.text(keep('re-text') === '1'); this.touch(); if (keep('re-sound') === '1') addEventListener('pointerdown', () => this.sound(true), { once: true });
  }
  get boxes() { return [this.panelBox, this.mapBox, this.setBox, this.pageBox, this.cvBox, this.saveBox]; }
  /** Popups rise from below and sink back the same way. */
  open(d: HTMLDialogElement) { this.prompt.hidden = true; this.tag.hidden = true; this.lastFocus = null; d.classList.remove('out'); if (!d.open) { d.showModal(); this.g.sound.hit(d === this.mapBox ? 'paper' : 'open', { k: .7 }); } this.g.keys.clear(); this.g.pad?.drop(); this.g.stick.x = this.g.stick.y = 0; this.g.sound.hush(true); }
  shut(d: HTMLDialogElement, quiet = false) { d.querySelectorAll('video').forEach((v) => v.pause());
    if (!d.open || d.classList.contains('out')) return; const g = this.g; d.classList.add('out'); g.paused &&= this.boxes.some((b) => b.open && b.matches('.h-page:not(.out)')); g.last = 0; if (!quiet) g.sound.hit('close', { k: .6 });
    setTimeout(() => { d.close(); d.classList.remove('out'); if (d.matches('.h-page, .h-save')) d.innerHTML = ''; if (!this.blocking()) { g.sound.hush(false); g.keys.clear(); g.canvas.focus(); } }, g.reduce || quiet ? 0 : d.matches('.h-page') ? 420 : 260);
  }
  touch() {
    const g = this.g; if (matchMedia('(any-pointer: coarse)').matches) g.pad = new Touch(g, $('.h-stick'), { jump: $('.h-jump'), boost: $('.h-boost') });
    $('.h-board').onclick = () => { g.ride(!g.board?.on); g.canvas.focus(); };
  }
  sound(on: boolean) { on ? this.g.sound.start() : this.g.sound.stop(); const b = $('.h-bar [data-a=sound]'); b.setAttribute('aria-pressed', String(on)); b.innerHTML = ico(on ? 'on' : 'off'); keep('re-sound', on ? '1' : '0'); }
  blocking() { return this.boxes.some((d) => d.open); }
  closeAll() { for (const d of this.boxes) this.shut(d, true); this.endTalk(); this.prompt.hidden = true; this.tag.hidden = true; }
  progress(f: number) { this.prog = Math.max(this.prog, f); this.onLoad?.(this.prog); document.documentElement.style.setProperty('--load', String(this.prog)); }
  count() { /* what has been found is kept, not counted out loud */ }
  enter(w: World) { this.prog = 0; const d = this.g.def(w.id); document.documentElement.style.setProperty('--w', d.tint); $('.h-place').textContent = d.name; for (const a of this.root.querySelectorAll<HTMLAnchorElement>('[data-site]')) a.href = d.href; this.count(); }
  travelling() { document.body.classList.add('away'); $('.h-title').hidden = true; }
  /** The name of the place, large, while the camera comes down. */
  arrived(d: WorldDef, up = false) { document.body.classList.remove('away'); if (!up) this.title(d, ''); else $('.h-title').className = 'h-title is-off'; this.coach(); }
  /** The name on the glass between two worlds. It stays until the next one is there. */
  named(d: WorldDef) { this.title(d, 'is-on'); }
  /** Nothing came of it: back to where one was. */
  stayed() { document.body.classList.remove('away'); $('.h-title').hidden = true; this.toast('That world could not be reached. Check your connection and try again.'); }
  private title(d: WorldDef, how: string) { const c = $('.h-title'); c.hidden = true; void c.offsetWidth; c.className = 'h-title ' + how; $('b', c).textContent = d.name; $('p', c).textContent = d.line; c.hidden = false; c.onanimationend = (e) => { if (e.target === c && !c.classList.contains('is-on')) c.hidden = true; }; }
  /** The button for getting on and off the board, and how to ride it the first few times. */
  riding(kind: Ride | undefined, on: boolean) {
    const b = $('.h-board'), tip = $('.h-tip'), name = kind === 'snow' ? 'skis' : kind === 'water' ? 'surfboard' : SKINS[this.g.w.deck ?? 'skate'].name; b.hidden = !kind; clearTimeout(this.tipT); tip.hidden = true; if (!kind) return; b.innerHTML = `<kbd>F</kbd>${ico(on ? 'walk' : kind === 'snow' ? 'ice' : kind === 'water' ? 'sea' : WHEEL[this.g.w.deck ?? 'skate'])}<span>${on ? 'Step off' : kind === 'wheels' ? `Ride the ${name}` : 'Ride'}</span><small>${on ? 'Walk' : 'Ride'}</small>`; b.setAttribute('aria-label', on ? `Step off the ${name}` : `Ride the ${name}`);
    const key = 're-tip-' + kind, n = +(keep(key) ?? 0), k = (t: string) => `<kbd>${t}</kbd>`; if (!on || n > 2) return; keep(key, String(n + 1)); tip.innerHTML = matchMedia('(pointer: coarse)').matches ? 'Jump, then flick your left thumb any way for a trick' : `${k('W')} to ${kind === 'snow' ? 'ski' : 'ride'}, hold ${k('Shift')} to boost, ${k('Space')} to hop. In the air, ${k('W')}${k('A')}${k('S')}${k('D')} and ${k('Space')} do tricks`; this.tipT = window.setTimeout(() => { tip.hidden = false; this.tipT = window.setTimeout(() => (tip.hidden = true), 9000); }, 2600);
  }
  private tipT = 0; private step = -1;
  /** One thing to try at a time, until it has been tried. */
  coach() {
    if (keep('re-coach') === '1' || this.step >= 0 || this.g.board?.on) return; const g = this.g, h = $('.h-hint'), touch = matchMedia('(pointer: coarse)').matches, k = (t: string) => `<kbd>${t}</kbd>`; let yaw = 0; if (touch) return this.teach();
    const S: [string, () => boolean][] = [[`Hold ${k('W')} to walk`, () => g.player.speed > 1], ['Drag to look around', () => Math.abs(g.view.yaw - yaw) > .4], [`Hold ${k('Shift')} to boost, ${k('Space')} to jump`, () => g.player.air || g.boost.k > .4], [`Press ${k('M')} for the map`, () => this.mapBox.open]];
    const next = () => { if (++this.step >= S.length) { h.hidden = true; keep('re-coach', '1'); return; } yaw = g.view.yaw; h.className = 'h-hint'; h.innerHTML = S[this.step][0]; h.hidden = false; const t = setInterval(() => { if (g.mode !== 'play' && g.mode !== 'talk') return; if (!S[this.step][1]()) return; clearInterval(t); h.classList.add('ok'); h.insertAdjacentHTML('afterbegin', ico('check')); this.g.sound.hit('confirm', { k: .4 }); setTimeout(() => { h.hidden = true; setTimeout(next, 900); }, 900); }, 120); }; setTimeout(next, 1600);
  }
  /** On a phone: a finger shows each movement where it is made, until it has been made. */
  private teach() {
    const g = this.g, c = $('.h-coach'); let yaw = 0, n = this.step = 0; const S: [string, string, () => boolean][] = [['walk', 'Slide to walk, further to run', () => g.player.speed > 1.2], ['look', 'Drag to look around', () => Math.abs(g.view.yaw - yaw) > .5], ['tap', 'Tap a place or a person to go there', () => !!g.goal]];
    const next = () => { if (n >= S.length) { keep('re-coach', '1'); return; } const [k, t, done] = S[n++]; yaw = g.view.yaw; c.className = 'h-coach ' + k; $('p', c).textContent = t; c.hidden = false; const go = setInterval(() => { if (g.mode !== 'play' || !done()) return; clearInterval(go); c.classList.add('ok'); g.sound.hit('confirm', { k: .4 }); setTimeout(() => { c.hidden = true; setTimeout(next, 700); }, 450); }, 120); }; setTimeout(next, 2600);
  }
  /** What is on screen while looking through a telescope: the way out, and the name of whatever is in view. */
  gaze(out: (() => void) | null) { const e = $('.h-eye'); e.hidden = !out; $('div', e).className = ''; if (out) { const b = $('button', e); b.onclick = out; b.blur(); } }
  sight(n: string, s: string) { const d = $('.h-eye > div'); d.className = ''; if (!n) return; $('b', d).textContent = n; $('p', d).textContent = s; void d.offsetWidth; d.className = 'on'; }
  toast(t: string) { this.note.textContent = t; this.note.hidden = false; clearTimeout((this.note as any).x); (this.note as any).x = setTimeout(() => (this.note.hidden = true), 3200); }

  private ptAt = 0;
  /** Shows what something was worth, for a moment. Nothing keeps count. */
  points(name: string, n: number) {
    if (n >= 100) this.g.face.feel('joy', 1.7); const box = $('.h-pts'), now = performance.now(), wait = Math.max(0, this.ptAt - now); this.ptAt = now + wait + 170; setTimeout(() => {
      while (box.childElementCount > 3) box.firstElementChild!.remove(); const e = document.createElement('div'); e.className = n ? 'h-pt' : 'h-pt no'; e.innerHTML = `<span></span>${n ? '<b></b>' : ''}`; $('span', e).textContent = name; box.append(e); if (n) { const b = $('b', e), t0 = performance.now(), go = () => { const u = this.g.reduce ? 1 : Math.min(1, (performance.now() - t0) / 420); b.textContent = '+' + Math.round(n * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(go); }; go(); } setTimeout(() => e.classList.add('out'), 1900); setTimeout(() => e.remove(), 2300);
    }, wait);
  }

  burst(x: number, y: number, on: boolean) { this.spark.burst(x, y, on); }
  private leadOn = '';
  frame() {
    this.spark.frame(); const L = this.g.guide, lt = L ? `${L.name}, ${Math.round(this.g.left)} m` : ''; if (lt !== this.leadOn) { this.leadOn = lt; const b = $('.h-lead'); b.hidden = !L; $('span', b).textContent = lt; }
    const g = this.g, f = g.mode === 'play' && !this.blocking() ? g.focus : null;
    if (f !== this.lastFocus) { this.lastFocus = f; this.prompt.hidden = !f; if (f) { $('span', this.prompt).textContent = `${f.verb} ${f.name}`; g.sound.hit('blip', { k: .3 }); } }
    let b: Item | null = null, bd = 13; if (g.mode === 'play') for (const i of g.w.items) { if (i.portal || i.hidden) continue; const d = i.at.distanceTo(g.player.pos); if (d < bd && d > i.r) { bd = d; b = i; } }
    if (b && !f) { this.v.copy(b.at); this.v.y += b.top ?? 1.9; this.v.project(g.cam); if (this.v.z < 1 && Math.abs(this.v.x) < .95 && Math.abs(this.v.y) < .9) { this.tag.hidden = false; this.tag.textContent = b.name; this.tag.style.transform = `translate(${(this.v.x * .5 + .5) * innerWidth}px,${(.5 - this.v.y * .5) * innerHeight}px) translate(-50%,-100%)`; this.tag.style.opacity = String(Math.min(1, (13 - bd) / 3)); } else this.tag.hidden = true; } else this.tag.hidden = true;
  }

  talk(name: string, role: string, lines: string[], choices: Choice[] = [], a?: Actor, voice?: Voice) {
    if (voice) this.voice = voice; else if (name !== this.who) this.voice = undefined; this.who = name;
    const g = this.g; g.mode = 'talk'; g.talkTo = a?.root.position ?? null; if (a) a.talking = true; g.focus = null; this.prompt.hidden = true; this.tag.hidden = true; if (a) { const p = g.player; p.yaw = Math.atan2(a.root.position.x - p.pos.x, a.root.position.z - p.pos.z) + (g.board?.on ? Math.PI / 2 : 0); }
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
  sheet(kicker: string, title: string, html: string, o: Look = {}) {
    const d = this.panelBox; d.style.setProperty('--c', o.accent ?? 'var(--w)'); d.style.setProperty('--on', o.accent && dim(o.accent) ? '#fff' : '#17131f'); d.className = `h-panel${o.wide || o.film || o.art ? ' wide' : ''}${o.film ? ' film' : ''}${o.art ? ' art' : ''}`; d.innerHTML = this.front(kicker, title, html, o); this.open(d); this.shoot(d, o.here ? null : this.g.asked); return d;
  }
  /** The picture, the name and what there is to say. */
  private front(kicker: string, title: string, html: string, o: Look = {}) {
    return `<button class="p-x" data-x aria-label="Close">${ico('x')}</button><div class="p-in" tabindex="-1" autofocus><div class="p-cv">${o.film ?? (o.art ? `<img src="${o.art}" alt="${esc(title)}">` : '<div class="p-pic"><canvas aria-hidden="true"></canvas></div>')}</div><div class="p-b"><header class="p-h"><h2>${o.logo ?? esc(title)}</h2>${kicker ? `<p class="p-k">${esc(kicker)}</p>` : ''}</header>${html}</div></div>`;
  }
  private shoot(d: HTMLElement, i: Item | null) { const c = d.querySelector<HTMLCanvasElement>('.p-pic canvas'); if (c) this.g.portrait(c, i); }
  /** A page of the website, whole, over the world. */
  page(href: string, title = '', accent = '') {
    const g = this.g, d = this.pageBox, def = g.def(g.w.id); d.style.setProperty('--c', accent || 'var(--w)');
    d.innerHTML = `<div class="pg-bar"><div class="msw pg-back"><button>${ico('back')}<span></span></button></div><b class="msw" aria-hidden="true"><i>${esc(title)}</i></b><nav class="msw" aria-label="How you are looking around"><a href="${href}" data-site>${ico('site')}<span>Website</span></a><button class="is-on" data-x>${ico('world')}<span>3D world</span></button></nav></div><div class="pg-v"><i></i><iframe title="${esc(title || 'Page')}" src="${href}"></iframe></div>`;
    const f = $<HTMLIFrameElement>('iframe', d), site = $<HTMLAnchorElement>('[data-site]', d);
    const back = $('.pg-back button', d), said = $('span', back), name = $('.pg-bar b i', d);
    // The page's own way back moves into the bar once you have gone deeper than the page you opened.
    let first = '', up: HTMLElement | null = null; const home = `Back to ${def.name}`; said.textContent = home; back.onclick = () => (up?.isConnected ? up.click() : this.shut(d)); d.classList.remove('sc'); clearInterval(this.pageTick);
    f.onload = () => { d.classList.add('in'); const W = f.contentWindow; if (!W) return; try {
      const roll = () => { const on = W.scrollY > 24; d.classList.toggle('sc', on); d.querySelectorAll('.pg-bar > :not(b)').forEach((e) => e.classList.toggle('is-min', on)); };
      const sync = () => { try { const at = W.location.pathname.replace(/\/+$/, ''); first ||= at; site.href = W.location.href; if (W.document.title) name.textContent = W.document.title.split(/ [-|\u00b7] /)[0]; up = at === first ? null : W.document.querySelector<HTMLElement>('.back-link'); const t = up?.textContent?.trim() || home; if (said.textContent !== t) said.textContent = t; roll(); } catch { clearInterval(this.pageTick); } };
      sync(); clearInterval(this.pageTick); this.pageTick = window.setInterval(() => (d.open ? sync() : clearInterval(this.pageTick)), 400); W.addEventListener('scroll', roll, { passive: true }); W.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !W.document.querySelector('dialog[open], body.modal-open, body.modal-active, body.menu-open')) this.shut(d); }); } catch { /* it moved to another site */ } f.focus(); };
    d.classList.remove('in'); this.openPage(d); if (this.cvBox.open) this.shut(this.cvBox);
  }
  /** Once a page covers the world, what was open before it goes and the world holds still. */
  openPage(d: HTMLDialogElement) { this.open(d); if (this.panelBox.open) setTimeout(() => this.shut(this.panelBox, true), 500); setTimeout(() => { if (d.open && !d.classList.contains('out')) this.g.paused = true; }, 750); }
  /** The CV in its own popup, or the card that counts down and then saves it. */
  cv(save = false) { import('./cv').then((m) => (save ? m.keepCv(this) : m.showCv(this)), () => this.toast('That did not load. Please try again.')); }
  project(slug: string) { const p = this.data.projects[slug]; if (p) this.page(p.href, p.title, p.accent); }
  /** A grid to choose from. */
  grid(kicker: string, title: string, intro: string, items: { t: string; s?: string; img?: string; run?: () => void; href?: string; fit?: boolean; mark?: string; color?: string }[], o: Look = {}) {
    const cols = even(items.length, [4, 3, 5]);
    if (items[0]?.mark) { const d = this.sheet(kicker, title, `${intro ? `<p>${esc(intro)}</p>` : ''}<ul class="p-chan lines" style="--cols:${cols}">${items.map((i, n) => `<li style="--b:${i.color}"><${i.href ? `a href="${i.href}" ${/^https?:/.test(i.href) ? 'target="_blank" rel="noopener"' : ''}` : `button data-n="${n}"`}><b>${esc(i.t)}</b><span>${esc(i.s ?? '').replace('@', '@<wbr>')}</span>${i.mark}</${i.href ? 'a' : 'button'}></li>`).join('')}</ul>`, { wide: true, ...o }); d.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => (b.onclick = () => items[+b.dataset.n!].run?.())); return; }
    const d = this.sheet(kicker, title, `${intro ? `<p>${esc(intro)}</p>` : ''}<div class="p-grid" style="--cols:${cols}">${items.map((i, n) => `<${i.href ? `a href="${i.href}" ${/^https?:/.test(i.href) ? 'target="_blank" rel="noopener"' : ''}` : `button data-n="${n}"`} style="--n:${Math.min(n, 14)}">${i.img ? `<img class="${i.fit ? 'fit' : ''}" src="${i.img}" alt="" loading="lazy">` : ''}<b>${esc(i.t)}</b>${i.s ? `<span>${esc(i.s)}</span>` : ''}</${i.href ? 'a' : 'button'}>`).join('')}</div>`, { wide: true, ...o });
    d.querySelectorAll<HTMLElement>('[data-n]').forEach((b) => (b.onclick = () => items[+b.dataset.n!].run?.()));
  }
  map(pick?: string) { if (this.g.mode === 'play') openMap(this, pick); }
  settings() {
    const g = this.g, d = this.setBox, cur = g.auto ? 'auto' : g.tier, S = g.sound, O = g.opt, big = keep('re-text') === '1';
    const sw = (n: string, t: string, on: boolean, s = '') => `<label class="s-row"><span>${t}${s ? `<small>${s}</small>` : ''}</span><input type="checkbox" role="switch" name="${n}" ${on ? 'checked' : ''}><i></i></label>`, sl = (n: string, t: string, v: number, a = 0, b = 1) => `<label class="s-row"><span>${t}</span><input type="range" name="${n}" min="${a}" max="${b}" step=".05" value="${v}" style="--v:${(v - a) / (b - a)}"></label>`, seg = (n: string, o: [string, string][], v: string) => `<div class="s-seg" style="--n:${o.length}">${o.map(([k, t]) => `<label><input type="radio" name="${n}" value="${k}" ${k === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
    const SAY: Record<string, string> = { auto: 'Picks what runs smoothly on this device.', high: 'Everything on. If the device falls behind, a few extras rest until it keeps up.', medium: 'Softer light and simpler reflections.', low: 'Simpler light, no reflections. Good for phones and thin laptops.', lite: 'The simplest picture, as sharp as the rest. For old computers.' };
    d.innerHTML = this.front('', 'Settings', `<div class="s-cols"><div>
      <h3>Graphics</h3>${seg('tier', [['auto', 'Auto'], ['lite', 'Lite'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], cur)}<p class="s-say">${SAY[cur]}</p>${sw('shadow', 'Shadows', O.shadow)}${sw('mirror', 'Reflections', O.mirror)}${sw('blur', 'Motion blur', g.motion)}</div><div>
      <h3>Performance</h3>${sw('bake', 'Baked sunlight', O.bake)}${sw('cull', 'Skip what is hidden', O.cull)}${sw('detail', 'Simpler shapes far away', O.detail)}${sw('cards', 'Far trees as pictures', O.cards)}
      </div><div><h3>Sound</h3>${sw('sound', 'Sound', S.on)}${sl('music', 'Music', S.lv.music)}${sl('fx', 'Effects', S.lv.fx)}${sl('voice', 'Voices', S.lv.voice)}</div><div>
      <h3>Comfort</h3>${sl('look', 'Look speed', O.look, .3, 2)}${sw('flip', 'Flip up and down', O.flip)}${sw('calm', 'Calm motion', g.reduce, 'No rush into the gates or camera swoops')}${sw('text', 'Larger text', big)}</div></div>
      <div class="p-act"><button class="b2" data-r>${ico('reset')}Reset</button><button class="b2" data-t>One-minute tour</button></div>`);
    const fresh = () => { this.shut(d, true); setTimeout(() => this.settings(), 30); };
    d.onchange = (e) => { const i = e.target as HTMLInputElement, n = i.name; if (n === 'tier') { g.setTier(i.value as any); $('.s-say', d).textContent = SAY[i.value]; } if (n === 'calm') g.setCalm(i.checked); if (n === 'blur') g.setMotion(i.checked); if (n === 'sound') this.sound(i.checked); if (n === 'shadow' || n === 'mirror' || n === 'flip' || n === 'bake' || n === 'cull' || n === 'detail' || n === 'cards') g.setOpt(n, i.checked); if (n === 'text') this.text(i.checked); if (i.type === 'checkbox') S.hit('toggle', { k: .6 }); if (n === 'voice') S.say('Like this?', { f: 190 }); if (n === 'fx') S.hit('sparkle'); };
    d.oninput = (e) => { const i = e.target as HTMLInputElement; if (i.type !== 'range') return; i.style.setProperty('--v', String((+i.value - +i.min) / (+i.max - +i.min))); if (i.name === 'look') { g.setOpt('look', +i.value); return; } S.level(i.name as 'music', +i.value); keep('re-lv-' + i.name, i.value); };
    $('[data-t]', d).onclick = () => { this.shut(d); this.tour(); }; $('[data-r]', d).onclick = () => { g.setTier('auto'); g.setOpt('shadow', true); g.setOpt('mirror', true); for (const k of ['bake', 'cull', 'detail', 'cards'] as const) g.setOpt(k, true); g.setOpt('look', 1); g.setOpt('flip', false); g.setMotion(false); g.setCalm(false); this.text(false); for (const [k, v] of [['music', 1], ['fx', 1], ['voice', 1]] as const) { S.level(k, v); keep('re-lv-' + k, String(v)); } fresh(); }; this.open(d); this.shoot(d, null);
  }
  text(on: boolean) { keep('re-text', on ? '1' : '0'); document.documentElement.classList.toggle('big', on); }
  about() {
    this.sheet('About this world', 'Made by hand, with help', `<p>I am Ruchira Edirisinghe, a UI/UX engineer and game developer from Sri Lanka. This is my portfolio as a place you can walk through: a station by a black hole, with gates to six worlds that each hold a part of my work. The same work is on the website, one switch away.</p><p>These people made things I built it with. Thank you, all of you.</p><div class="p-act"><a class="b1" href="/about/">More about me</a><a class="b2" href="/contact/">Say hello</a></div>${CREDITS.map((c) => `<section class="cr"><h3>${c.title}</h3>${c.note ? `<p>${c.note}</p>` : ''}<ul>${c.list.map((i) => `<li>${i.url ? `<a href="${i.url}" target="_blank" rel="noopener">${i.what}</a>` : `<b>${i.what}</b>`}<span>${i.who}</span><small>${i.how}</small></li>`).join('')}</ul></section>`).join('')}`, { wide: true, accent: '#ffcf8a', here: true });
  }
  /** About a minute: one slow camera move in each world. */
  async tour() {
    const g = this.g, box = $('.h-tour'); let go = true; box.hidden = false; document.body.classList.add('touring'); $('button', box).onclick = () => { go = false; g.onShotEnd?.(); };
    for (const w of WORLDS) { if (!go) break; if (g.w.id !== w.id) await g.travel(w.id); if (!go) break; g.mode = 'shot'; g.shotI = 0; g.shotT = 0; g.shotDur = 7.5; $('b', box).textContent = w.name; $('p', box).textContent = w.line; await new Promise<void>((f) => (g.onShotEnd = f)); }
    box.hidden = true; document.body.classList.remove('touring'); g.mode = 'play'; g.view.snap = true; if (go) { await g.travel('station'); this.toast('That is the tour. The gates are open, go wherever you like.'); }
  }
}
