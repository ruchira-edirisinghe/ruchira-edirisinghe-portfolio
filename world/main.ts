import '../styles/cosmic.css';
import '../styles/mode-switch.css';
import type { Data, UI } from './ui';
import type { Game } from './engine/game';
import { all, early, marked } from './engine/early';
import { decide } from './engine/lite';
import { WORLDS } from './worlds';
import type { PageTransitions } from '../lib/cosmic/transition';

/**
 * The start: the website's liquid intro plays while the world really loads, then
 * drains away onto the astronaut, who waves and asks which way you want to go.
 */
const html = document.documentElement, $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!, gate = $('#gate'), status = $('#gate-status'), say = $('.g-say'), name = $('.g-name'), q = new URLSearchParams(location.search);
const fail = (why: string) => { html.classList.add('no3d'); status.textContent = why; };
const hasGL = () => 'WebGL2RenderingContext' in window;
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));

let step = (_: number) => {}; const marks: { at: number; go: () => void }[] = [];
const part = (at: number) => new Promise<void>((go) => marks.push({ at, go }));
step = (f) => { for (const m of marks) if (f >= m.at) m.go(); };

const covered = () => html.classList.contains('intro') || html.classList.contains('pt-cover');
/** The website's page transition, with the short logo. One for both ways, as its canvas can only be set up once. */
let short: Promise<PageTransitions> | null = null;
const transition = () => (short ??= Promise.all([import('../lib/cosmic/transition'), import('../lib/cosmic/controller')]).then(([{ PageTransitions }, { onTagline }]) => { onTagline((t) => { $('#leave .pt-tag').textContent = t ? String(t) : ''; }); return new PageTransitions($('#leave'), (h) => location.assign(h)); }));

/** Resolves when whatever covers the start begins to drain (or at once without it): the full intro on the first page of a visit, the short transition after that. */
async function intro(world: Promise<unknown>) {
  if (!covered()) return world;
  const tasks = [...[.1, .25, .4, .55, .7, .8].map((n) => ({ name: 'world ' + n, work: Promise.race([part(n), world.catch(() => {})]), weight: 2 })), { name: 'the world', work: world, weight: 4 }], { whenRevealed, setTagline } = await import('../lib/cosmic/controller');
  if (html.classList.contains('intro')) (await import('../lib/cosmic/intro')).runIntro($('#cosmic'), { warm: false, watchdog: 60000, tasks });
  else { (await transition()).initial({ tasks, cap: 60000 }); setTagline($('.cz-tag').textContent); }
  await new Promise<void>((f) => whenRevealed(f));
}

/** Floods the screen with the website's page transition, then goes there. */
async function leave(g: Game | null, href: string) {
  try { sessionStorage.setItem('re-intro', '1'); } catch { /* private window */ } g?.sound.stop(); const t = await transition(); html.classList.add('leaving'); t.go(href); setTimeout(() => location.assign(href), 2600);
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

/** Whether the graphics card ran out of room here before: the next try is a lighter one, and after that the website takes over. */
const lost = () => { try { return sessionStorage.getItem('re-lost') === '1'; } catch { return false; } };

/** Visits and page speed, as on the website's pages (app/layout.tsx). */
const count = () => Promise.all([import('@vercel/analytics'), import('@vercel/speed-insights')]).then(([a, s]) => { a.inject(); s.injectSpeedInsights(); }).catch(() => {});

async function boot() {
  if (!hasGL()) { html.classList.remove('intro', 'pt-cover'); return fail('This browser cannot show the 3D world, but the website has everything.'); }
  // Only a link that says go leads straight to a place. It is taken out of the address at once, so that whoever comes back later starts at the beginning.
  let g!: Game, ui!: UI; const at = q.has('go') ? q.get('at') ?? '' : '', [w, stop] = at.split('/');
  if (q.has('at') || q.has('go')) try { const u = new URL(location.href); u.searchParams.delete('at'); u.searchParams.delete('go'); history.replaceState(null, '', u); } catch { /* sandboxed */ }
  // (a quality that does not exist is no quality)
  if (q.has('q') && !['lite', 'low', 'medium', 'high'].includes(q.get('q')!)) q.delete('q');
  const first = WORLDS.find((d) => d.id === w) ?? WORLDS[0]; html.classList.toggle('lite', decide(q.get('q'))); if (!html.classList.contains('lite')) html.dataset.lite = 'no'; early(first.id, true); void first.load();
  const world = (async () => {
    const data: Promise<Data> = fetch(marked('/world/data.json')).then((r) => r.json());
    const [{ Game }, { UI }] = await Promise.all([import('./engine/game'), import('./ui'), document.fonts.load('20px "Epic Pro"'), document.fonts.load('20px Burgundia'), document.fonts.load('600 20px Montserrat'), document.fonts.load("800 20px Gemunu", 'ක')]);
    g = new Game($<HTMLCanvasElement>('#world'), (q.get('q') as any) || (lost() ? 'low' : undefined)); ui = new UI(g); g.ui = ui; ui.onLoad = step; ui.leave = (h) => leave(g, h); ui.data = await data; (window as any).__g = g;
    g.onLost = () => { const again = lost(); try { sessionStorage.setItem('re-lost', '1'); } catch { return; } if (again) location.assign('/home/'); else location.reload(); };
    await g.open(first.id); await g.gauge(); g.mode = 'gate'; g.veiled = covered(); requestAnimationFrame(g.loop); html.classList.add('ready'); status.textContent = ''; void all(WORLDS.map((d) => d.id)).then(() => WORLDS.forEach((d) => void d.load()));
  })();
  world.catch(() => html.classList.remove('intro', 'pt-cover')); await Promise.all([intro(world), world]); g.veiled = false; requestAnimationFrame(() => gate.classList.add('in')); if (import.meta.env.PROD && !/^(localhost|127\.)/.test(location.hostname)) setTimeout(count, 1500);

  const me = g.player.actor!, bubble = (t: string, voice = false) => { say.hidden = !t; say.textContent = t; if (t) { say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop'); } if (t && voice) g.sound.say(t, { f: 172, size: .95 }); }, HI = 'Hi! Which way shall we go?';
  const head = () => { if (g.mode !== 'gate') return; const h = me.bones.Head; if (h) { const v = h.getWorldPosition(g.player.pos.clone()); v.y += 1.08; v.project(g.cam); say.style.transform = `translate(${Math.min((v.x * .5 + .5) * innerWidth, innerWidth - say.offsetWidth - 46)}px,${Math.max((.5 - v.y * .5) * innerHeight, say.offsetHeight * 1.05 + (innerHeight < 561 ? 66 : innerWidth < 901 ? name.offsetTop + name.offsetHeight + 6 : 0))}px)`; } requestAnimationFrame(head); };
  let gone = false; const start = (how: 'play' | 'tour') => { gone = true; bubble(''); gate.classList.add('gone'); document.body.classList.add('playing'); setTimeout(() => (gate.hidden = true), 700); g.view.snap = false; g.view.settle = 2.2; g.turnRound = !g.w.ride && me.busy > 0 ? me.busy + .6 : .89; g.view.pitch = g.w.cam.pitch; g.view.dist = g.w.cam.dist; g.mode = 'play'; g.equip(); g.canvas.focus(); if (stop) g.goto(stop); if (how === 'tour') ui.tour(); else if (!stop) ui.arrived(g.def(g.w.id)); else ui.coach(); };
  document.querySelectorAll<HTMLElement>('[data-start]').forEach((b) => { (b as HTMLButtonElement).disabled = false; const how = b.dataset.start!; const hi = how === 'site' ? 'Good choice. It is all there too.' : how === 'about' ? 'I had a lot of help.' : how === 'tour' ? 'Sit back, I will show you round.' : 'Yes! I will walk with you.';
    b.onpointerenter = () => { if (!gone) bubble(hi); }; b.onfocus = () => { if (!gone && b.matches(':focus-visible')) bubble(hi); }; b.onpointerleave = b.onblur = () => { if (!gone) bubble(HI); };
    b.onclick = async (e) => {
      if (how === 'site' && ((e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey)) return; e.preventDefault(); if (gone) return; if (how === 'about') { ui.about(); return; } gone = true; ui.sound(true); const r = b.getBoundingClientRect(); ui.burst((e as MouseEvent).clientX || r.left + r.width / 2, (e as MouseEvent).clientY || r.top + r.height / 2, true);
      gate.classList.add('chosen'); me.gesture('Wave', how === 'site' ? 2.6 : 3); g.sound.hit('confirm'); setTimeout(() => bubble(how === 'site' ? 'See you there!' : 'Let us go!', true), 120); await wait(g.reduce ? 300 : how === 'site' ? 1500 : 750); if (how === 'site') leave(g, (b as HTMLAnchorElement).href); else start(how === 'tour' ? 'tour' : 'play');
    }; });
  if (q.has('go')) return start('play'); await wait(covered() ? 900 : 300); if (gone) return; head(); me.gesture('Wave', 2.6); bubble(HI);
  // Left alone for a while, the astronaut waves again or finds something to do.
  setInterval(() => { if (!gone && !document.hidden && me.busy <= 0) { const own = g.reduce ? [] : ['Stretch', 'Dance', 'Rock', 'Guitar', 'Check'], n = Math.random() < .4 || !own.length ? 'Wave' : own[Math.floor(Math.random() * own.length)]; me.gesture(n, n === 'Wave' ? 2.6 : undefined); } }, 11000);
}
boot().catch((e) => { console.error(e); html.classList.remove('intro', 'pt-cover'); fail('The 3D world could not start here, but the website has everything.'); });
