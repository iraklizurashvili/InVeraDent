import { Refused } from './clinic.mjs';

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Requiring JSON also stops other sites from posting plain forms here. */
export async function body(req) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'json');
  const raw = await req.text();
  if (raw.length > 10_000) throw new Refused(413, 'too_long');
  let data;
  try { data = JSON.parse(raw); } catch { throw new Refused(400, 'json'); }
  if (!data || typeof data !== 'object') throw new Refused(400, 'json');
  return data;
}

/** Turns refusals into JSON answers. Logs never include what the patient typed. */
export const handler = fn => async (req, context) => {
  try {
    return await fn(req, context);
  } catch (err) {
    if (err instanceof Refused) return json({ error: err.message }, err.status);
    console.error('request failed:', err.code ?? err.name);
    return json({ error: 'server' }, 500);
  }
};
