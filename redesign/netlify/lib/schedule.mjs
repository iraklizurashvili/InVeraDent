// The booking rules. No database and no network, so they can be read and tested alone.
export const OPEN = 10 * 60;
export const CLOSE = 18 * 60;
export const STEP = 30;

export const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const isSunday = day => new Date(day).getUTCDay() === 0;
export const toMinutes = hhmm => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
export const toTime = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Today's date and the minute of the day in Tbilisi. */
export function clinicNow(date = new Date()) {
  const local = date.toLocaleString('sv-SE', { timeZone: 'Asia/Tbilisi' });
  return { day: local.slice(0, 10), min: toMinutes(local.slice(11, 16)) };
}

const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/**
 * Why a visit can't take place, or null if it can.
 * One doctor never has two patients at once, and the clinic never has more patients
 * at once than `chairs` allows. With chairs = 1 the second rule covers the first.
 */
export function problem({ day, start, end, doctor }, { visits, blocks, chairs }) {
  if (isSunday(day) || start < OPEN || end > CLOSE) return 'closed';
  const wanted = { start, end };
  if (blocks.some(b => b.firstDay <= day && day <= b.lastDay && (!b.doctor || b.doctor === doctor) && overlaps(b, wanted))) return 'off';
  const near = visits.filter(v => v.day === day && overlaps(v, wanted));
  if (near.some(v => v.doctor === doctor)) return 'busy';
  // The number of patients only rises when a visit starts, so those are the moments to check.
  const moments = [start, ...near.map(v => v.start).filter(s => s > start)];
  return moments.some(m => near.filter(v => v.start <= m && m < v.end).length >= chairs) ? 'busy' : null;
}

/** Free start times on one day. `earliest` hides times that are too soon. */
export function freeTimes({ day, minutes, doctor, earliest }, state) {
  const times = [];
  for (let start = OPEN; start + minutes <= CLOSE; start += STEP) {
    if (earliest && (day < earliest.day || (day === earliest.day && start < earliest.min))) continue;
    if (!problem({ day, start, end: start + minutes, doctor }, state)) times.push(start);
  }
  return times;
}
