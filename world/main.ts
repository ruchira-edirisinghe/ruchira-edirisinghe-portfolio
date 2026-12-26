import type { Data, UI } from './ui';
/** The start screen. The page itself is plain HTML; the 3D code only loads from here. */
const gate = document.getElementById('gate')!, status = document.getElementById('gate-status')!, q = new URLSearchParams(location.search);
const fail = (why: string) => { document.documentElement.classList.add('no3d'); status.textContent = why; };
const hasGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

async function boot() {
  if (!hasGL()) return fail('This browser cannot show the 3D world, but the website has everything.');
  const data: Promise<Data> = fetch('/world/data.json').then((r) => r.json());
  const [{ Game }, { UI }] = await Promise.all([import('./engine/game'), import('./ui'), document.fonts.load('700 20px Unbounded'), document.fonts.load('600 20px Montserrat'), document.fonts.load("800 20px Gemunu", 'ක')]);
  const g = new Game(document.getElementById('world') as HTMLCanvasElement, (q.get('q') as any) || undefined), ui: UI = new UI(g); g.ui = ui; ui.data = await data; (window as any).__g = g;
  const at = q.get('at') ?? '', [w, stop] = at.split('/'), first = g.def(w) ? w : 'station';
  await g.open(first); g.mode = 'gate'; requestAnimationFrame(g.loop); document.documentElement.classList.add('ready'); status.textContent = '';
  const start = (how: 'play' | 'tour') => { gate.classList.add('gone'); document.body.classList.add('playing'); setTimeout(() => (gate.hidden = true), 700); g.view.snap = false; g.mode = 'play'; g.canvas.focus(); if (stop) g.goto(stop); if (how === 'tour') ui.tour(); };
  document.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((b) => { b.disabled = false; b.onclick = () => { if (b.dataset.start !== 'quiet') ui.sound(true); start(b.dataset.start === 'tour' ? 'tour' : 'play'); }; });
  if (q.has('go')) start('play');
}
boot().catch((e) => { console.error(e); fail('The 3D world could not start here, but the website has everything.'); });
