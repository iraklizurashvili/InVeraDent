import test from 'node:test';
import assert from 'node:assert/strict';
import { clinicNow, freeTimes, problem, toMinutes as t, toTime } from '../netlify/lib/schedule.mjs';

const MON = '2027-01-11', SUN = '2027-01-17';
const visit = (start, end, doctor) => ({ day: MON, start: t(start), end: t(end), doctor });
const state = (over = {}) => ({ visits: [], blocks: [], chairs: 1, ...over });
const ask = (start, end, doctor, s) => problem({ day: MON, start: t(start), end: t(end), doctor }, s);
const free = (o, s) => freeTimes({ day: MON, minutes: 60, doctor: 'therapy', ...o }, s).map(toTime);

test('an empty day offers every start that ends by 18:00', () => {
  const times = free({}, state());
  assert.equal(times[0], '10:00');
  assert.equal(times.at(-1), '17:00');
  assert.equal(times.length, 15);
});

test('Sunday is closed', () => assert.deepEqual(free({ day: SUN }, state()), []));

test('one chair: any visit blocks every doctor, and back-to-back visits are fine', () => {
  const s = state({ visits: [visit('12:00', '13:00', 'surgery')] });
  assert.equal(ask('12:30', '13:30', 'therapy', s), 'busy');
  assert.equal(ask('11:00', '12:00', 'therapy', s), null);
  assert.equal(ask('13:00', '14:00', 'therapy', s), null);
});

test('two chairs: another doctor may work, the same doctor may not, and never three at once', () => {
  const s = state({ chairs: 2, visits: [visit('12:00', '13:00', 'surgery')] });
  assert.equal(ask('12:00', '13:00', 'therapy', s), null);
  assert.equal(ask('12:30', '13:30', 'surgery', s), 'busy');
  s.visits.push(visit('12:30', '13:30', 'implant'));
  assert.equal(ask('12:00', '13:00', 'therapy', s), 'busy');
  assert.equal(ask('13:00', '14:00', 'therapy', s), null);
});

test('two chairs: two visits one after the other only use one chair', () => {
  const s = state({ chairs: 2, visits: [visit('12:00', '13:00', 'surgery'), visit('13:00', '14:00', 'implant')] });
  assert.equal(ask('12:00', '14:00', 'therapy', s), null);
});

test('days off: whole clinic, part of a day, or one doctor', () => {
  const block = over => state({ blocks: [{ firstDay: MON, lastDay: MON, start: 0, end: 1440, doctor: null, ...over }] });
  assert.deepEqual(free({}, block()), []);
  assert.equal(free({}, block({ start: t('10:00'), end: t('14:00') }))[0], '14:00');
  assert.deepEqual(free({}, block({ doctor: 'therapy' })), []);
  assert.equal(free({ doctor: 'surgery' }, block({ doctor: 'therapy' })).length, 15);
});

test('times that are too soon are hidden', () => {
  assert.equal(free({ earliest: { day: MON, min: t('13:10') } }, state())[0], '13:30');
});

test('the clock is Tbilisi time', () => {
  assert.deepEqual(clinicNow(new Date('2027-01-10T21:30:00Z')), { day: MON, min: 90 });
});
