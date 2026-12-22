// Runs the real functions against a real, throwaway Postgres. Everything in it is erased:
//   TEST_DATABASE_URL=postgres://postgres@localhost:5432/ivd_test npm test
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL;
const skip = !url && 'TEST_DATABASE_URL is not set';
if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('Tests erase the database, so they only run on localhost.');

const PASSWORD = 'made-up-test-password';
Object.assign(process.env, { NETLIFY_DB_URL: url, NETLIFY_DB_DRIVER: 'server', STAFF_PASSWORD: PASSWORD, SESSION_SECRET: 'x'.repeat(40) });

const { addDays, clinicNow, isSunday } = await import('../netlify/lib/schedule.mjs');
let day = addDays(clinicNow().day, 7);
if (isSunday(day)) day = addDays(day, 1);

let db, fn, cookie;
const call = async (name, method, path, data, headers = {}) => {
  const res = await fn[name](new Request(`https://test.local/api/${path}`, {
    method,
    headers: { ...(data && { 'Content-Type': 'application/json' }), ...headers },
    body: data && JSON.stringify(data),
  }));
  return { status: res.status, headers: res.headers, body: await res.json() };
};
const staff = (method, path, data) => call('staff', method, `staff/${path}`, data, { cookie });
let n = 0;
const patient = over => ({ service: 'caries', day, time: '12:00', name: 'სატესტო პაციენტი', phone: `5000000${10 + n++}`, consent: true, ...over });
const wipe = () => db.query('DELETE FROM visits; DELETE FROM blocks; UPDATE settings SET chairs = 1');

before(async () => {
  if (skip) return;
  db = new pg.Client(url);
  await db.connect();
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await db.query(await readFile(new URL('../netlify/database/migrations/0001_bookings.sql', import.meta.url), 'utf8'));
  fn = {};
  for (const name of ['slots', 'bookings', 'login', 'staff']) fn[name] = (await import(`../netlify/functions/${name}.mjs`)).default;
  cookie = (await call('login', 'POST', 'login', { password: PASSWORD })).headers.get('set-cookie').split(';')[0];
});
after(async () => {
  if (skip) return;
  const { getStore } = await import('../netlify/lib/store.mjs');
  await getStore().close();
  await db.end();
});

test('a booking takes its time off the list, for its whole length', { skip }, async () => {
  await wipe();
  assert.equal((await call('bookings', 'POST', 'bookings', patient())).status, 201);
  const { body } = await call('slots', 'GET', 'slots?service=extraction');
  assert.ok(body.days[day].includes('11:30'));
  for (const time of ['12:00', '12:30']) assert.ok(!body.days[day].includes(time));
  assert.ok(body.days[day].includes('13:00'));
  assert.ok(!JSON.stringify(body).includes('სატესტო'));
});

test('twenty people booking the same minute: one gets it', { skip }, async () => {
  await wipe();
  const answers = await Promise.all(Array.from({ length: 20 }, () => call('bookings', 'POST', 'bookings', patient())));
  assert.equal(answers.filter(a => a.status === 201).length, 1);
  assert.equal(answers.filter(a => a.status === 409 && a.body.error === 'taken').length, 19);
});

test('two chairs, twenty people, three doctors: exactly two get in', { skip }, async () => {
  await wipe();
  await db.query('UPDATE settings SET chairs = 2');
  const answers = await Promise.all(Array.from({ length: 21 }, (_, i) =>
    call('bookings', 'POST', 'bookings', patient({ service: ['caries', 'wisdom', 'crown_zr'][i % 3] }))));
  assert.equal(answers.filter(a => a.status === 201).length, 2);
  assert.equal((await db.query('SELECT count(DISTINCT doctor)::int AS n FROM visits')).rows[0].n, 2);
});

test('bad bookings are refused', { skip }, async () => {
  await wipe();
  const cases = [
    [{ consent: false }, 'consent'], [{ name: 'ა' }, 'name'], [{ phone: '123' }, 'phone'], [{ email: 'x' }, 'email'],
    [{ service: 'nope' }, 'service'], [{ day: '2027-02-31' }, 'day'], [{ time: '25:00' }, 'time'], [{ time: '12:10' }, 'taken'],
    [{ time: '17:30' }, 'taken'], [{ day: '2020-01-06' }, 'taken'], [{ day: '2090-01-06' }, 'day'],
  ];
  for (const [over, error] of cases) assert.equal((await call('bookings', 'POST', 'bookings', patient(over))).body.error, error, JSON.stringify(over));
  assert.equal((await call('bookings', 'POST', 'bookings', patient({ website: 'spam' }))).status, 400);
  assert.equal((await db.query('SELECT 1 FROM visits')).rowCount, 0);
});

test('one phone number holds at most two upcoming site bookings', { skip }, async () => {
  await wipe();
  const status = [];
  for (const time of ['10:00', '12:00', '14:00']) status.push((await call('bookings', 'POST', 'bookings', patient({ time, phone: '+995 599 00 00 01' }))).status);
  assert.deepEqual(status, [201, 201, 429]);
});

test('the staff side is closed without a valid login', { skip }, async () => {
  assert.equal((await call('login', 'POST', 'login', { password: 'wrong' })).status, 401);
  const forged = `ivd_staff=${Date.now() + 1e9}.${cookie.split('.')[1]}`;
  for (const c of ['', 'ivd_staff=', 'ivd_staff=abc', forged]) {
    for (const [method, path, data] of [['GET', `staff/overview?from=${day}&to=${day}`], ['POST', 'staff/visits', patient()], ['DELETE', 'staff/visits/1']]) {
      assert.equal((await call('staff', method, path, data, { cookie: c })).status, 401);
    }
  }
  const set = (await call('login', 'POST', 'login', { password: PASSWORD })).headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(set.includes(flag));
});

test('staff can add, move and cancel, and cannot double-book', { skip }, async () => {
  await wipe();
  const at = (time, over) => patient({ time, minutes: 60, ...over });
  assert.equal((await staff('POST', 'visits', at('10:00'))).status, 200);
  assert.equal((await staff('POST', 'visits', at('14:00'))).status, 200);
  assert.equal((await staff('POST', 'visits', at('10:30'))).body.error, 'busy');
  const list = async () => (await staff('GET', `overview?from=${day}&to=${day}`)).body.visits;
  const [first] = await list();
  assert.equal((await staff('PATCH', `visits/${first.id}`, at('14:30'))).body.error, 'busy');
  assert.equal((await staff('PATCH', `visits/${first.id}`, at('10:30'))).status, 200, 'may overlap its own old time');
  assert.ok((await staff('GET', `times?day=${day}&service=caries&minutes=60&except=${first.id}`)).body.includes('10:30'));
  assert.equal((await staff('DELETE', `visits/${first.id}`)).status, 200);
  assert.equal((await staff('DELETE', `visits/${first.id}`)).status, 404);
  assert.equal((await list()).length, 1);
  assert.ok((await call('slots', 'GET', 'slots?service=caries')).body.days[day].includes('10:30'));
});

test('a day off closes the day and names the visits already in it', { skip }, async () => {
  await wipe();
  await staff('POST', 'visits', patient({ minutes: 60 }));
  const { body } = await staff('POST', 'blocks', { firstDay: day, lastDay: day });
  assert.equal(body.length, 1);
  assert.equal((await call('slots', 'GET', 'slots?service=caries')).body.days[day], undefined);
  const { upcomingBlocks } = (await staff('GET', `overview?from=${day}&to=${day}`)).body;
  assert.equal((await staff('DELETE', `blocks/${upcomingBlocks[0].id}`)).status, 200);
  assert.ok((await call('slots', 'GET', 'slots?service=caries')).body.days[day]);
});

test('saved visit lengths apply to new bookings and count as checked', { skip }, async () => {
  await wipe();
  assert.equal((await staff('PUT', 'settings', { chairs: 1, minutes: { fissure: 120 } })).status, 200);
  const { body } = await call('slots', 'GET', 'slots?service=fissure');
  assert.equal(body.minutes, 120);
  assert.equal(body.days[day].at(-1), '16:00');
  assert.equal((await staff('PUT', 'settings', { chairs: 3, minutes: {} })).status, 400);
});
