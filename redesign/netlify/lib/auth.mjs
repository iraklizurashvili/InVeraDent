// One shared clinic password, kept in the site's environment variables:
//   STAFF_PASSWORD  at least 12 characters
//   SESSION_SECRET  a long random string
// Changing either one signs everyone out.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const DAYS = 14;
const COOKIE = 'ivd_staff';
const FLAGS = 'Path=/api; HttpOnly; Secure; SameSite=Strict';

const { STAFF_PASSWORD = '', SESSION_SECRET = '' } = process.env;
export const configured = STAFF_PASSWORD.length >= 12 && SESSION_SECRET.length >= 32;

const sha = v => createHash('sha256').update(v).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));
const sign = v => createHmac('sha256', `${SESSION_SECRET}:${STAFF_PASSWORD}`).update(v).digest('base64url');

export const passwordOk = v => configured && typeof v === 'string' && same(v, STAFF_PASSWORD);

export function sessionCookie() {
  const expires = String(Date.now() + DAYS * 864e5);
  return `${COOKIE}=${expires}.${sign(expires)}; Max-Age=${DAYS * 86400}; ${FLAGS}`;
}
export const endedCookie = `${COOKIE}=; Max-Age=0; ${FLAGS}`;

export function signedIn(req) {
  const value = (req.headers.get('cookie') ?? '').split('; ').find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, signature] = value?.split('.') ?? [];
  return configured && !!signature && same(signature, sign(expires)) && +expires > Date.now();
}
