import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkBotId } from 'botid/server';

/**
 * Hands out the CV, to people only: it carries a phone number and the private
 * addresses of the people who vouch for me, which is just what harvesters look
 * for. The site asks for it through lib/cv.ts. How hard the check looks (Basic
 * or Deep Analysis) is set in the Vercel dashboard, under Firewall.
 */
export async function POST() {
  try {
    if ((await checkBotId()).isBot) return Response.json({ error: 'People only' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    // The check itself is down: better a robot with a CV than a person without one.
    console.error('BotID could not answer', e);
  }
  const pdf = await readFile(join(process.cwd(), 'private/Ruchira_Edirisinghe_CV.pdf'));
  return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}
