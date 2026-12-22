// The day and time fields of the booking form. Shows only times the clinic has free.
import { loadSlots } from './booking.js';
import { SHORT_DAYS, addDays, dateNumber, fullDay, length, month, monday } from './dates.js';

const $ = id => document.getElementById(id);
const WEEKS = 2;
let slots, first, asked = 0;

const days = () => Object.keys(slots?.days ?? {});
const set = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('change')); };

function radio(name, value, label, spoken, { checked, disabled }) {
  const box = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name, value, checked, disabled });
  input.setAttribute('aria-label', spoken);
  const text = document.createElement('span');
  text.textContent = label;
  box.append(input, text);
  return box;
}

function drawDays() {
  const shown = [];
  for (let w = 0; w < WEEKS; w++) for (let d = 0; d < 6; d++) shown.push(addDays(first, w * 7 + d));
  const months = [...new Set([shown[0], shown.at(-1)].map(month))];
  $('month').textContent = months.join(' – ');
  $('days').replaceChildren(
    ...SHORT_DAYS.map(d => Object.assign(document.createElement('span'), { textContent: d, className: 'wd', ariaHidden: 'true' })),
    ...shown.map(d => radio('day-pick', d, dateNumber(d), fullDay(d), { checked: d === $('day').value, disabled: !slots.days[d] })),
  );
  $('earlier').disabled = first <= monday(slots.today);
  $('later').disabled = addDays(first, WEEKS * 7) > slots.last;
}

function drawTimes() {
  const day = $('day').value;
  $('time-f').hidden = !day;
  if (!day) return;
  $('time-t').textContent = `თავისუფალი დრო, ${fullDay(day)}`;
  $('times').replaceChildren(...slots.days[day].map(t => radio('time-pick', t, t, t, { checked: t === $('time').value })));
}

function show(state) {
  $('slots-wait').hidden = state !== 'wait';
  $('slots-fail').hidden = state !== 'fail';
  $('slots-none').hidden = state !== 'none';
  $('calendar').hidden = state !== 'ready';
}

/** Loads free times for the chosen service, keeping the day and time if they are still free. */
export async function refresh() {
  const turn = ++asked;
  show('wait');
  $('time-f').hidden = true;
  try {
    const answer = await loadSlots($('service').value);
    if (turn !== asked) return;
    slots = answer;
  } catch {
    if (turn === asked) show('fail');
    return;
  }
  $('visit-length').textContent = `ვიზიტი დაახლოებით ${length(slots.minutes)} გრძელდება.`;
  if (!slots.days[$('day').value]) $('day').value = '';
  if (!slots.days[$('day').value]?.includes($('time').value)) $('time').value = '';
  if (!days().length) { show('none'); return; }
  first = monday($('day').value || days()[0]);
  show('ready');
  drawDays();
  drawTimes();
}

$('service').addEventListener('change', refresh);
$('slots-retry').addEventListener('click', refresh);
$('earlier').addEventListener('click', () => { first = addDays(first, -7 * WEEKS); drawDays(); });
$('later').addEventListener('click', () => { first = addDays(first, 7 * WEEKS); drawDays(); });
$('days').addEventListener('change', e => {
  $('time').value = '';
  $('time-err')?.remove();
  set('day', e.target.value);
  drawTimes();
});
$('times').addEventListener('change', e => set('time', e.target.value));

// Asks for times only when the form comes near, so visitors who just read prices don't wake the database.
const near = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  near.disconnect();
  if (!asked) refresh();
}, { rootMargin: '600px' });
near.observe($('book'));
