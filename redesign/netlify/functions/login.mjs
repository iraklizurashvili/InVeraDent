import { configured, passwordOk, sessionCookie } from '../lib/auth.mjs';
import { body, handler, json } from '../lib/http.mjs';

export default handler(async req => {
  if (!configured) return json({ error: 'not_configured' }, 503);
  const { password } = await body(req);
  if (!passwordOk(password)) return json({ error: 'password' }, 401);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie() });
});

export const config = {
  path: '/api/login',
  method: 'POST',
  rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
