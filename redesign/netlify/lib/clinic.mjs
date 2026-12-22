// What patients and staff can do. `store` is the database (store.mjs).
import { STEP, addDays, clinicNow, freeTimes, problem, toMinutes, toTime } from './schedule.mjs';

export class Refused extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const need = (ok, code, status = 400) => { if (!ok) throw new Refused(status, code); };

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const DOCTORS = ['therapy', 'surgery', 'prosthetics', 'orthodontics', 'implant'];
const MAX_UPCOMING = 2;

function person(input) {
  const name = text(input.name, 80);
  const phone = text(input.phone, 30).replace(/\D/g, '').replace(/^995(?=\d{9}$)/, '');
  need(name.length >= 2, 'name');
  need(/^\d{9}$/.test(phone), 'phone');
  return { name, phone, notes: text(input.notes, 500) };
}

const find = (services, id) => {
  const service = services.find(s => s.id === id);
  need(service, 'service');
  return service;
};

/* ── Patients ───────────────────────────────────────────────── */

// Too soon for a booking from the site.
function soonest(settings, now) {
  const min = now.min + settings.leadMinutes;
  return min < 1440 ? { day: now.day, min } : { day: addDays(now.day, 1), min: min - 1440 };
}

/** Free times for one service. Says nothing about who is booked. */
export async function slots(store, serviceId, now = clinicNow()) {
  const { services, settings } = await store.config();
  const { minutes, doctor } = find(services, serviceId);
  const last = addDays(now.day, settings.horizonDays);
  const state = { ...await store.agenda(now.day, last), chairs: settings.chairs };
  const days = {};
  for (let day = now.day; day <= last; day = addDays(day, 1)) {
    const times = freeTimes({ day, minutes, doctor, earliest: soonest(settings, now) }, state);
    if (times.length) days[day] = times.map(toTime);
  }
  return { today: now.day, last, minutes, days };
}

export async function book(store, input, now = clinicNow()) {
  need(input.consent === true, 'consent');
  need(isDay(input.day), 'day');
  need(isTime(input.time), 'time');
  const who = person(input);
  const email = text(input.email, 120);
  need(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'email');

  return store.exclusive(async tx => {
    const { services, settings } = await tx.config();
    const { id, minutes, doctor } = find(services, input.service);
    need(input.day <= addDays(now.day, settings.horizonDays), 'day');
    need(await tx.countUpcoming(who.phone, now.day) < MAX_UPCOMING, 'too_many', 429);
    const state = { ...await tx.agenda(input.day, input.day), chairs: settings.chairs };
    const start = toMinutes(input.time);
    const free = freeTimes({ day: input.day, minutes, doctor, earliest: soonest(settings, now) }, state);
    need(free.includes(start), 'taken', 409);
    await tx.addVisit({ day: input.day, start, end: start + minutes, service: id, doctor, ...who, email, source: 'site' });
    return { day: input.day, time: input.time, minutes };
  });
}

/* ── Staff ──────────────────────────────────────────────────── */

export async function overview(store, from, to, now = clinicNow()) {
  need(isDay(from) && isDay(to) && from <= to && to <= addDays(from, 31), 'day');
  const [config, agenda, upcomingBlocks] = [await store.config(), await store.agenda(from, to), await store.blocksFrom(now.day)];
  return { now, ...config, ...agenda, upcomingBlocks };
}

/** Free times for a phone booking or a move. `except` is the visit being moved. */
export async function staffTimes(store, { day, service, minutes, except }, now = clinicNow()) {
  need(isDay(day), 'day');
  const length = duration(minutes);
  const { services, settings } = await store.config();
  const { doctor } = find(services, service);
  const agenda = await store.agenda(day, day);
  const visits = agenda.visits.filter(v => v.id !== except);
  return freeTimes({ day, minutes: length, doctor, earliest: now }, { ...agenda, visits, chairs: settings.chairs }).map(toTime);
}

function duration(v) {
  need(Number.isInteger(+v) && +v >= 15 && +v <= 480, 'minutes');
  return +v;
}

async function place(tx, input, except, now) {
  need(isDay(input.day), 'day');
  need(isTime(input.time), 'time');
  const start = toMinutes(input.time);
  const end = start + duration(input.minutes);
  need(start % STEP === 0, 'time');
  need(input.day > now.day || (input.day === now.day && start >= now.min), 'past');
  const { services, settings } = await tx.config();
  const { id, doctor } = find(services, input.service);
  const agenda = await tx.agenda(input.day, input.day);
  const visits = agenda.visits.filter(v => v.id !== except);
  const why = problem({ day: input.day, start, end, doctor }, { ...agenda, visits, chairs: settings.chairs });
  need(!why, why, 409);
  return { day: input.day, start, end, service: id, doctor };
}

export const addVisit = (store, input, now = clinicNow()) => store.exclusive(async tx => {
  const who = person(input);
  await tx.addVisit({ ...await place(tx, input, null, now), ...who, email: '', source: 'staff' });
});

export const moveVisit = (store, id, input, now = clinicNow()) => store.exclusive(async tx => {
  need(await tx.moveVisit(id, await place(tx, input, id, now)), 'gone', 404);
});

export async function cancelVisit(store, id) {
  need(await store.cancelVisit(id), 'gone', 404);
}

/** Returns the visits already booked in the blocked time, so the clinic can phone them. */
export const addBlock = (store, input) => store.exclusive(async tx => {
  need(isDay(input.firstDay) && isDay(input.lastDay) && input.firstDay <= input.lastDay, 'day');
  need(input.lastDay <= addDays(input.firstDay, 366), 'day');
  const whole = !input.from && !input.to;
  need(whole || (isTime(input.from) && isTime(input.to) && input.from < input.to), 'time');
  need(!input.doctor || DOCTORS.includes(input.doctor), 'doctor');
  const block = {
    firstDay: input.firstDay,
    lastDay: input.lastDay,
    start: whole ? 0 : toMinutes(input.from),
    end: whole ? 1440 : toMinutes(input.to),
    doctor: input.doctor || null,
    note: text(input.note, 120),
  };
  await tx.addBlock(block);
  const { visits } = await tx.agenda(block.firstDay, block.lastDay);
  return visits.filter(v => v.start < block.end && block.start < v.end && (!block.doctor || block.doctor === v.doctor));
});

export async function removeBlock(store, id) {
  need(await store.removeBlock(id), 'gone', 404);
}

/** Saving marks the visit lengths as checked by the clinic. Existing visits keep their length. */
export const saveSettings = (store, input) => store.exclusive(async tx => {
  need(input.chairs === 1 || input.chairs === 2, 'chairs');
  const { services } = await tx.config();
  const lengths = Object.entries(input.minutes ?? {}).map(([id, m]) => [find(services, id).id, duration(m)]);
  await tx.saveSettings(input.chairs, lengths);
});
