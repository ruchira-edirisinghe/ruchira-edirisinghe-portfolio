import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { CV_FILE, CV_SORRY, getCv, saveCv } from '../lib/cv';
import { type PageInfo, ZOOMS, cvPages, paintCv, preloadCv } from '../lib/cv-pages';
import { CONFETTI } from '../lib/confetti';
import { $, esc, ico, type UI } from './ui';
import '../styles/download-card.css';

const live = (d: HTMLDialogElement) => d.open && !d.classList.contains('out');

/** The CV rises over the world like any other page: its pages one under the other, with Download and Close in the bar. */
export async function showCv(ui: UI) {
  const d = ui.cvBox; if (live(d)) return; let z = 0, doc: PDFDocumentProxy, info: PageInfo[] = [], turn = 0, wait = 0;
  d.innerHTML = `<div class="pg-bar"><b class="msw"><i>My CV</i></b><div class="msw cv-z" role="group" aria-label="Zoom"><button data-z="-1" aria-label="Zoom out" disabled>${ico('less')}</button><output>100%</output><button data-z="1" aria-label="Zoom in" disabled>${ico('more')}</button></div><div class="msw cv-do"><button class="is-on" data-cv="save">${ico('save')}<span>Download</span></button><button data-x aria-label="Close">${ico('x')}<span>Close</span></button></div></div><div class="pg-v"><i></i><div class="cv-s" tabindex="0" aria-label="The pages of my CV"></div></div>`;
  const box = $('.cv-s', d), out = $('output', d), keys = [...d.querySelectorAll<HTMLButtonElement>('[data-z]')];
  const fit = () => Math.max(240, Math.min(880, box.clientWidth - (box.clientWidth < 600 ? 24 : 64)));
  /** Every page at the width it has now; a page already drawn stays up until the sharper one is ready. */
  const paint = async () => {
    const me = ++turn, w = Math.round(fit() * ZOOMS[z]); box.style.setProperty('--cw', w + 'px');
    for (let i = 0; i < info.length; i++) { const c = document.createElement('canvas'); await paintCv(await doc.getPage(i + 1), c, w).promise; if (me !== turn || !live(d)) return; const p = box.children[i]; p.querySelector('canvas')?.remove(); p.prepend(c); }
  };
  const zoom = (by: number) => {
    const n = Math.max(0, Math.min(ZOOMS.length - 1, z + by)); if (n === z || !info.length) return; const y = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight, x = (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth; z = n;
    out.textContent = Math.round(ZOOMS[z] * 100) + '%'; keys[0].disabled = !z; keys[1].disabled = z === ZOOMS.length - 1; void paint(); box.scrollTop = y * box.scrollHeight - box.clientHeight / 2; box.scrollLeft = x * box.scrollWidth - box.clientWidth / 2;
  };
  for (const b of keys) b.onclick = () => zoom(+b.dataset.z!);
  d.onkeydown = (e) => { if (e.ctrlKey || e.metaKey) return; if (e.key === '+' || e.key === '=') zoom(1); if (e.key === '-') zoom(-1); };
  const load = async () => {
    d.classList.remove('in'); box.innerHTML = '';
    try {
      doc = await preloadCv(); info = await cvPages(doc); if (!live(d)) return;
      box.innerHTML = info.map((p, i) => `<div class="cv-p" role="img" aria-label="Page ${i + 1} of ${info.length}" style="aspect-ratio:${p.w}/${p.h}">${p.links.map((l) => `<a href="${esc(l.href)}" aria-label="${esc(l.label)}" title="${esc(l.label)}"${l.newTab ? ' target="_blank" rel="noopener noreferrer"' : ''} style="left:${l.x}%;top:${l.y}%;width:${l.w}%;height:${l.h}%"></a>`).join('')}</div>`).join('');
      keys[1].disabled = false; d.classList.add('in'); await paint();
    } catch { if (!live(d)) return; d.classList.add('in'); box.innerHTML = `<div class="cv-no"><p>${esc(CV_SORRY)}</p><button class="b1">Try again</button></div>`; $('button', box).onclick = load; }
  };
  const see = new ResizeObserver(() => { clearTimeout(wait); wait = window.setTimeout(() => { if (!live(d)) see.disconnect(); else if (info.length && Math.round(fit() * ZOOMS[z]) + 'px' !== box.style.getPropertyValue('--cw')) void paint(); }, 160); });
  ui.openPage(d); see.observe(box); box.focus(); await load();
}

/** The same card the artworks have: 3, 2, 1, then the file is saved and the card says thank you. */
export function keepCv(ui: UI) {
  const d = ui.saveBox; if (live(d)) return; let left = 3, tick = 0; const get = getCv(); get.catch(() => {});
  const btn = (cls: string, label: string, run: () => void) => { const b = document.createElement('button'); b.className = 'gx-dl-btn ' + cls; b.innerHTML = label; b.onclick = run; return b; };
  d.innerHTML = `<div class="gx-dl-card"><div class="gx-dl-ring" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="gx-dl-track" cx="50" cy="50" r="44"/><circle class="gx-dl-prog" cx="50" cy="50" r="44" pathLength="100"/></svg><b>3</b></div><h2 id="gx-dl-t">My CV is on its way</h2><p id="gx-dl-d"></p><div class="gx-dl-meta" hidden><span class="gx-dl-chip">PDF</span></div><span class="gx-sr" aria-live="polite"></span><p class="gx-dl-hint" hidden>Didn't start? Use Download again.</p><div class="gx-dl-acts"></div></div>`;
  const card = $('.gx-dl-card', d), ring = $('.gx-dl-ring', d), text = $('#gx-dl-d', d), say = $('.gx-sr', d), acts = $('.gx-dl-acts', d), close = () => ui.shut(d);
  const count = () => { const b = document.createElement('b'); b.textContent = String(left); ring.lastElementChild!.replaceWith(b); say.textContent = String(left); text.innerHTML = `<strong>${CV_FILE}</strong> will start downloading in ${left} second${left === 1 ? '' : 's'}.`; };
  const failed = () => { if (!live(d)) return; ring.hidden = true; $('h2', d).textContent = 'That did not work'; text.textContent = say.textContent = CV_SORRY; const b = btn('is-main', 'Close', close); acts.replaceChildren(b); b.focus(); };
  const start = async () => {
    clearInterval(tick); acts.querySelector<HTMLButtonElement>('.is-main')!.disabled = true; card.classList.add('is-wait'); text.textContent = 'Fetching the file.';
    try { await get; if (!live(d)) return; await saveCv(); } catch { failed(); return; }
    ui.g.sound.hit('confirm', { k: .5 }); card.classList.replace('is-wait', 'is-done'); ring.lastElementChild!.outerHTML = '<svg class="gx-dl-tick" viewBox="0 0 20 20"><path d="m5 10.5 3.2 3.2L15 7"/></svg>'; $('h2', d).textContent = 'Thank you!'; say.textContent = 'Download started. Thank you!'; text.innerHTML = `<strong>${CV_FILE}</strong> is downloading. I look forward to hearing from you.`;
    card.insertAdjacentHTML('afterbegin', `<div class="gx-dl-confetti" aria-hidden="true">${CONFETTI.map((p) => `<i${p.round ? ' class="is-dot"' : ''} style="--x:${p.x}px;--y:${p.y}px;--rot:${p.r}deg;--c:${p.c};--d:${p.d}ms"></i>`).join('')}</div>`); d.querySelectorAll<HTMLElement>('.gx-dl-meta, .gx-dl-hint').forEach((e) => { e.hidden = false; });
    const done = btn('is-main', 'Done', close); acts.replaceChildren(btn('is-ghost', ico('save') + 'Download again', () => { saveCv().catch(failed); }), done); done.focus();
  };
  const now = btn('is-main', 'Download now', () => void start()); acts.append(btn('', 'Cancel', close), now); count(); ui.open(d); now.focus();
  tick = window.setInterval(() => { if (!live(d) || !card.isConnected) { clearInterval(tick); return; } if (--left > 0) count(); else void start(); }, 1000);
}
