import { PERSON } from './site';

/** The CV as the visitor's own copy. The file is only given to people (api/cv.mjs), so it is asked for, not linked to. */
export const CV_FILE = 'Ruchira_Edirisinghe_CV.pdf';
export const CV_SORRY = `The CV couldn’t be fetched. Write to ${PERSON.email} and I’ll send it to you.`;
const PATH = '/api/cv/';

let guard: Promise<void> | null = null, copy: Promise<Blob> | null = null;
/** The invisible check only comes along once somebody wants the CV. */
const guarded = () => (guard ??= import('botid/client/core').then(({ initBotId }) => initBotId({ protect: [{ path: PATH, method: 'POST' }] })));

export function getCv(): Promise<Blob> {
  copy ??= (async () => {
    await guarded(); const r = await fetch(PATH, { method: 'POST' });
    if (!r.ok || !r.headers.get('content-type')?.includes('pdf')) throw new Error(`cv: ${r.status}`);
    return r.blob();
  })();
  copy.catch(() => { copy = null; });
  return copy;
}

/** Saves the CV as a file. */
export async function saveCv() {
  const url = URL.createObjectURL(await getCv()), a = document.createElement('a');
  a.href = url; a.download = CV_FILE; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
