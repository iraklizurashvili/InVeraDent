import { endedCookie, signedIn } from '../lib/auth.mjs';
import { json, body, handler } from '../lib/http.mjs';
import { getStore } from '../lib/store.mjs';
import { route } from '../lib/staff-routes.mjs';

export default handler(async req => {
  if (!signedIn(req)) return json({ error: 'signed_out' }, 401);
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/staff\//, '');
  if (path === 'logout' && req.method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': endedCookie });
  const input = req.method === 'GET' ? Object.fromEntries(url.searchParams) : req.method === 'DELETE' ? {} : await body(req);
  return json(await route(getStore(), req.method, path, input) ?? { ok: true });
});

export const config = { path: '/api/staff/*' };
