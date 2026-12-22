import { slots } from '../lib/clinic.mjs';
import { handler, json } from '../lib/http.mjs';
import { getStore } from '../lib/store.mjs';

export default handler(async req => json(await slots(getStore(), new URL(req.url).searchParams.get('service'))));

export const config = { path: '/api/slots', method: 'GET' };
