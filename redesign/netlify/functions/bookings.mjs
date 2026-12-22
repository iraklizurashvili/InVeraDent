import { book } from '../lib/clinic.mjs';
import { body, handler, json } from '../lib/http.mjs';
import { getStore } from '../lib/store.mjs';

export default handler(async req => {
  const input = await body(req);
  // People never see this field, so only a bot fills it in.
  if (input.website) return json({ error: 'server' }, 400);
  return json(await book(getStore(), input), 201);
});

export const config = {
  path: '/api/bookings',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
