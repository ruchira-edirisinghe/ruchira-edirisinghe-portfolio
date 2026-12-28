import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { BASE } from './base';
import { getCv } from './cv';

/* Reading the CV's pages with pdf.js, for the two places that show them: the
   website's viewer (components/about/CvViewer.tsx) and the 3D world's popup
   (world/cv.ts). */

interface PageLink { href: string; label: string; x: number; y: number; w: number; h: number; newTab: boolean }
export interface PageInfo { w: number; h: number; links: PageLink[] }

// Links that point at this portfolio stay on whichever copy of it is open.
const SITE_HOSTS = ['ruchiraedirisinghe.com', 'www.ruchiraedirisinghe.com', 'ruchiraedirisinghe.vercel.app'];

let cvDoc: Promise<PDFDocumentProxy> | null = null;

/** Start fetching the PDF (and pdf.js) ahead of time. */
export function preloadCv(): Promise<PDFDocumentProxy> {
  if (!cvDoc) {
    const p = (async () => {
      const [pdfjs, file] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), getCv()]);
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
      }
      // No WebAssembly: the site's CSP doesn't allow compiling it, and this
      // PDF has nothing that needs the wasm decoders.
      return pdfjs.getDocument({ data: await file.arrayBuffer(), useWasm: false, verbosity: pdfjs.VerbosityLevel.ERRORS }).promise;
    })();
    p.catch(() => { cvDoc = null; });
    cvDoc = p;
  }
  return cvDoc;
}

function toLink(url: string, rect: number[], vp: { width: number; height: number; convertToViewportPoint: (x: number, y: number) => number[] }): PageLink | null {
  let href = url;
  let newTab = true;
  let label = url;
  try {
    const u = new URL(url);
    if (u.protocol === 'mailto:') { label = `Email ${u.pathname}`; newTab = false; }
    else if (u.protocol === 'tel:') { label = `Call ${decodeURIComponent(u.pathname)}`; newTab = false; }
    else if (!/^https?:$/.test(u.protocol)) return null;
    else if (SITE_HOSTS.includes(u.hostname)) { href = BASE + u.pathname + u.search + u.hash; label = `Open ${u.pathname + u.search + u.hash}`; newTab = false; }
    else label = `Open ${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`;
  } catch { return null; }
  const [x1, y1] = vp.convertToViewportPoint(rect[0], rect[1]);
  const [x2, y2] = vp.convertToViewportPoint(rect[2], rect[3]);
  return {
    href, label, newTab,
    x: (Math.min(x1, x2) / vp.width) * 100,
    y: (Math.min(y1, y2) / vp.height) * 100,
    w: (Math.abs(x2 - x1) / vp.width) * 100,
    h: (Math.abs(y2 - y1) / vp.height) * 100,
  };
}

/** The size of every page and the links printed on it. */
export async function cvPages(doc: PDFDocumentProxy): Promise<PageInfo[]> {
  const info: PageInfo[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const annots = await page.getAnnotations();
    const links = annots
      .filter((a: { subtype?: string; url?: string }) => a.subtype === 'Link' && a.url)
      .map((a: { url: string; rect: number[] }) => toLink(a.url, a.rect, vp))
      .filter((l: PageLink | null): l is PageLink => !!l);
    info.push({ w: vp.width, h: vp.height, links });
  }
  return info;
}

export const ZOOMS = [1, 1.25, 1.5, 2, 2.5];
const MAX_CANVAS = 4096;

/** Draws a page for a given width on screen: sharp at the device's resolution,
    with room for a pinch-zoom on phones. */
export function paintCv(page: PDFPageProxy, canvas: HTMLCanvasElement, width: number) {
  const w = page.getViewport({ scale: 1 }).width;
  const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  const vp = page.getViewport({ scale: Math.min((width * ratio) / w, MAX_CANVAS / w) });
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  canvas.setAttribute('aria-hidden', 'true');
  return page.render({ canvas, viewport: vp });
}
