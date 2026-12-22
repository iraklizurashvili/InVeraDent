import { SHORT_DAYS, addDays, dateNumber, dayMonth, fullDay, length, monday, month } from './dates.js';

const $ = id => document.getElementById(id);
const OPEN = 600, CLOSE = 1080, STEP = 30;
const DOCTORS = { therapy: 'თერაპია', surgery: 'ქირურგია', prosthetics: 'ორთოპედია', orthodontics: 'ორთოდონტია', implant: 'იმპლანტოლოგია' };
const ERRORS = {
  busy: 'ეს დრო დაკავებულია. აირჩიეთ სხვა.',
  off: 'ამ დროს კლინიკა ან ექიმი ისვენებს.',
  closed: 'ვიზიტი სამუშაო საათებში უნდა დაეტიოს: 10:00–18:00, კვირის გარდა.',
  past: 'ეს დრო უკვე გავიდა.',
  phone: 'ნომერი 9 ციფრისგან უნდა შედგებოდეს.',
  name: 'ჩაწერეთ სახელი და გვარი.',
  day: 'შეამოწმეთ დღეები.',
  time: 'შეამოწმეთ დრო.',
  gone: 'ეს ჩანაწერი უკვე წაშლილია.',
  password: 'პაროლი არასწორია.',
  not_configured: 'პაროლი ჯერ არ არის დაყენებული.',
  limit: 'ბევრჯერ სცადეთ. დაელოდეთ ერთ წუთს.',
};
const problemText = err => ERRORS[err.code] ?? 'ვერ შეინახა. შეამოწმეთ ინტერნეტი და სცადეთ თავიდან.';
const time = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

let data, week, picked, loadedAt = 0;

async function api(method, path, body) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const answer = await res.json().catch(() => ({}));
  if (res.ok) return answer;
  if (answer.error === 'signed_out') showLogin();
  throw Object.assign(new Error(`HTTP ${res.status}`), { code: res.status === 429 ? 'limit' : answer.error });
}

/** Builds an element. Text always goes in as text, never as markup. */
function el(tag, props = {}, ...children) {
  const { style, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (style) for (const [k, v] of Object.entries(style)) node.style.setProperty(k, v);
  node.append(...children.filter(c => c != null));
  return node;
}

/* ── Login ──────────────────────────────────────────────────── */

function showLogin() {
  data = null;
  if ($('dialog').open) $('dialog').close();
  $('week').replaceChildren();
  $('app').hidden = true;
  $('login').hidden = false;
  $('password').focus();
}

$('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  $('login-msg').hidden = true;
  try {
    await api('POST', 'login', { password: $('password').value });
    $('password').value = '';
    await load();
  } catch (err) {
    $('login-msg').textContent = err.code ? problemText(err) : 'კავშირი ვერ მოხერხდა. სცადეთ თავიდან.';
    $('login-msg').hidden = false;
  }
});
$('logout').addEventListener('click', async () => { await api('POST', 'staff/logout', {}).catch(() => {}); showLogin(); });

/* ── The week ───────────────────────────────────────────────── */

async function load() {
  // The first load has no date yet: the device's own is close enough to ask for the right week.
  const from = week ?? monday(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tbilisi' }));
  const answer = await api('GET', `staff/overview?from=${from}&to=${addDays(from, 5)}`);
  if (week && week !== from) return;
  data = answer;
  loadedAt = Date.now();
  if (!week) {
    week = from;
    picked = data.now.day > addDays(from, 5) ? null : data.now.day;
    if (!picked) { go(addDays(from, 7)); return; }
  }
  $('login').hidden = true;
  $('app').hidden = false;
  $('offline').hidden = true;
  draw();
}
const reload = () => load().catch(err => { if (err.code !== 'signed_out') $('offline').hidden = false; });
function go(day) { week = monday(day); picked = day; reload(); }

const place = (start, end) => ({ top: `calc(${(start - OPEN) / 60} * var(--hour))`, height: `calc(${(end - start) / 60} * var(--hour))` });
const serviceName = id => data.services.find(s => s.id === id).name;

function dayColumn(day) {
  const visits = data.visits.filter(v => v.day === day);
  const offs = data.blocks.filter(b => b.firstDay <= day && day <= b.lastDay).map(b => {
    const start = Math.max(b.start, OPEN), end = Math.min(b.end, CLOSE);
    if (start >= end) return null;
    const label = [b.doctor ? `${DOCTORS[b.doctor]}: ისვენებს` : 'დასვენება', b.note].filter(Boolean).join('. ');
    // One doctor's day off leaves the rest of the day bookable, so it is only a strip at the edge.
    return el('div', { className: 'off', style: b.doctor ? { ...place(start, end), left: 'auto', width: '26px', padding: '6px 2px', 'writing-mode': 'vertical-rl' } : place(start, end), title: label }, label);
  });
  const cards = visits.map(v => {
    const beside = visits.filter(o => o.start < v.end && v.start < o.end);
    const lane = beside.indexOf(v);
    const past = day < data.now.day || (day === data.now.day && v.end <= data.now.min);
    const card = el('button', {
      type: 'button',
      className: `visit${past ? ' past' : ''}`,
      style: { ...place(v.start, v.end), left: `${lane / beside.length * 100}%`, width: `${100 / beside.length}%` },
      ariaLabel: `${time(v.start)}–${time(v.end)}, ${v.name}, ${serviceName(v.service)}`,
      onclick: e => { e.stopPropagation(); visitDialog(v); },
    }, el('b', {}, `${time(v.start)} ${v.name}`), serviceName(v.service));
    return card;
  });
  const clock = day === data.now.day && data.now.min > OPEN && data.now.min < CLOSE
    ? el('div', { className: 'clock', style: { top: place(data.now.min, CLOSE).top } }) : null;
  return el('div', {
    className: `col${day === picked ? ' on' : ''}`,
    onclick: e => {
      if (e.target !== e.currentTarget) return;
      const box = e.currentTarget.getBoundingClientRect();
      const min = OPEN + Math.floor((e.clientY - box.top) / box.height * (CLOSE - OPEN) / STEP) * STEP;
      formDialog({ day, start: min });
    },
  }, ...offs, ...cards, clock);
}

function draw() {
  const days = Array.from({ length: 6 }, (_, i) => addDays(week, i));
  if (!days.includes(picked)) picked = days[0];
  const last = days[5];
  $('week-title').textContent = month(week) === month(last) ? `${dateNumber(week)}–${dayMonth(last)}` : `${dayMonth(week)} – ${dayMonth(last)}`;
  $('unchecked').hidden = data.services.every(s => s.checked);
  const hours = Array.from({ length: 9 }, (_, i) => OPEN + i * 60);
  $('week').replaceChildren(
    el('span', { className: 'corner' }),
    ...days.map((d, i) => {
      const n = data.visits.filter(v => v.day === d).length;
      const tab = el('button', {
        type: 'button',
        className: `day-tab${d === picked ? ' on' : ''}${d === data.now.day ? ' now' : ''}`,
        ariaLabel: `${fullDay(d)}, ვიზიტები: ${n}`,
        onclick: () => { picked = d; draw(); },
      }, SHORT_DAYS[i], el('b', {}, String(dateNumber(d))));
      return tab;
    }),
    el('div', { className: 'hours', ariaHidden: 'true' }, ...hours.map(h => el('span', { style: { top: place(h, h).top } }, time(h)))),
    ...days.map(dayColumn),
  );
}

$('prev').addEventListener('click', () => go(addDays(week, -7)));
$('next').addEventListener('click', () => go(addDays(week, 7)));
$('today').addEventListener('click', () => go(data.now.day));
$('open-new').addEventListener('click', () => formDialog({ day: picked }));
$('open-off').addEventListener('click', offDialog);
$('open-settings').addEventListener('click', settingsDialog);
$('check-lengths').addEventListener('click', settingsDialog);

// Picks up new bookings when someone comes back to the page. There is no timer on purpose:
// the free database plan counts the hours it is awake, and polling would keep it awake all day.
const STALE = 5 * 60_000;
const freshen = () => { if (data && !document.hidden && !$('dialog').open && Date.now() - loadedAt > STALE) reload(); };
document.addEventListener('visibilitychange', freshen);
document.addEventListener('click', freshen);

/* ── Dialogs ────────────────────────────────────────────────── */

const shut = () => $('dialog').close();
const quiet = (text, onclick, cls = '') => el('button', { type: 'button', className: `quiet ${cls}`, onclick }, text);
const field = (label, input, cls = 'f all') => el('div', { className: cls }, el('label', { htmlFor: input.id }, label), input);
const message = () => el('p', { className: 'msg bad all', role: 'alert', hidden: true });

function open(title, ...content) {
  $('dialog').replaceChildren(el('h2', { id: 'dialog-t' }, title), ...content.filter(Boolean));
  if (!$('dialog').open) $('dialog').showModal();
  $('dialog').scrollTop = 0;
}

/** Runs a save, showing any problem in place. */
async function save(button, msg, work) {
  button.disabled = true;
  msg.hidden = true;
  try {
    await work();
    reload();
  } catch (err) {
    msg.textContent = problemText(err);
    msg.hidden = false;
  } finally {
    button.disabled = false;
  }
}

function visitDialog(v) {
  const msg = message();
  const actions = el('div', { className: 'row' });
  const normal = () => actions.replaceChildren(quiet('გადატანა', () => formDialog(v)), quiet('გაუქმება', confirm, 'danger'), quiet('დახურვა', shut));
  const confirm = () => {
    const yes = quiet('დიახ, გაუქმდეს', () => save(yes, msg, async () => { await api('DELETE', `staff/visits/${v.id}`); shut(); }), 'danger');
    actions.replaceChildren(yes, quiet('არა', normal));
    yes.focus();
  };
  normal();
  open(v.name,
    el('p', {}, `${fullDay(v.day)}, ${time(v.start)}–${time(v.end)}`),
    el('p', {}, `${serviceName(v.service)} (${DOCTORS[v.doctor]})`),
    el('p', {}, el('a', { className: 'phone', href: `tel:+995${v.phone}` }, v.phone.replace(/(\d{3})(\d\d)(\d\d)(\d\d)/, '$1 $2 $3 $4'))),
    v.email ? el('p', {}, el('a', { href: `mailto:${v.email}` }, v.email)) : null,
    v.notes ? el('p', {}, v.notes) : null,
    el('p', {}, v.source === 'site' ? 'ჩაეწერა საიტიდან.' : 'ჩაწერა კლინიკამ.'),
    msg, actions);
}

function serviceSelect(value) {
  const groups = Object.entries(DOCTORS).map(([id, label]) =>
    el('optgroup', { label }, ...data.services.filter(s => s.doctor === id).map(s => el('option', { value: s.id }, s.name))));
  const select = el('select', { id: 's-service' }, ...groups);
  select.value = value ?? data.services[0].id;
  return select;
}

function lengthSelect(id, value) {
  const options = new Set(Array.from({ length: 16 }, (_, i) => (i + 1) * 15)).add(value);
  const select = el('select', { id }, ...[...options].sort((a, b) => a - b).map(m => el('option', { value: m }, length(m))));
  select.value = value;
  return select;
}

// Adds a visit, or moves one that has an id.
function formDialog(v) {
  const moving = v.id !== undefined;
  const service = serviceSelect(v.service);
  const usual = () => data.services.find(s => s.id === service.value).minutes;
  const minutes = lengthSelect('s-minutes', moving ? v.end - v.start : usual());
  const day = el('input', { id: 's-day', type: 'date', required: true, min: data.now.day, value: v.day < data.now.day ? data.now.day : v.day });
  const start = el('select', { id: 's-time', required: true });
  const name = el('input', { id: 's-name', required: true, minLength: 2, maxLength: 80, autocomplete: 'off' });
  const phone = el('input', { id: 's-phone', type: 'tel', required: true, autocomplete: 'off', placeholder: '5XX XX XX XX' });
  const notes = el('textarea', { id: 's-notes', rows: 2, maxLength: 500 });
  const msg = message();
  const send = el('button', { type: 'submit', className: 'btn' }, moving ? 'გადატანა' : 'დამატება');

  let turn = 0;
  async function times() {
    const mine = ++turn, wanted = start.value || (v.start === undefined ? '' : time(v.start));
    send.disabled = true;
    msg.hidden = true;
    try {
      const free = await api('GET', `staff/times?${new URLSearchParams({ day: day.value, service: service.value, minutes: minutes.value, except: v.id ?? '' })}`);
      if (mine !== turn) return;
      start.replaceChildren(...free.map(t => el('option', { value: t }, t)));
      if (free.includes(wanted)) start.value = wanted;
      if (!free.length) start.append(el('option', { value: '' }, 'თავისუფალი დრო არ არის'));
      send.disabled = !free.length;
    } catch (err) {
      if (mine !== turn) return;
      msg.textContent = problemText(err);
      msg.hidden = false;
    }
  }
  service.addEventListener('change', () => {
    if (![...minutes.options].some(o => +o.value === usual())) minutes.append(el('option', { value: usual() }, length(usual())));
    minutes.value = usual();
    times();
  });
  day.addEventListener('change', times);
  minutes.addEventListener('change', times);

  const form = el('form', {
    onsubmit: e => {
      e.preventDefault();
      const visit = { service: service.value, day: day.value, time: start.value, minutes: +minutes.value };
      save(send, msg, async () => {
        if (moving) await api('PATCH', `staff/visits/${v.id}`, visit);
        else await api('POST', 'staff/visits', { ...visit, name: name.value, phone: phone.value, notes: notes.value });
        week = monday(day.value);
        picked = day.value;
        shut();
      });
    },
  },
  field('მომსახურება', service), field('დღე', day, 'f'), field('დრო', start, 'f'), field('ხანგრძლივობა', minutes),
  ...(moving ? [] : [field('სახელი და გვარი', name), field('ტელეფონი', phone), field('შენიშვნა', notes)]),
  msg, el('div', { className: 'row all', style: { margin: 0 } }, send, quiet('დახურვა', shut)));

  open(moving ? `გადატანა: ${v.name}` : 'ახალი ვიზიტი', form);
  times();
}

function offDialog() {
  const who = el('select', { id: 'o-who' }, el('option', { value: '' }, 'მთელი კლინიკა'), ...Object.entries(DOCTORS).map(([id, l]) => el('option', { value: id }, `მხოლოდ ექიმი: ${l}`)));
  const first = el('input', { id: 'o-first', type: 'date', required: true, min: data.now.day, value: picked < data.now.day ? data.now.day : picked });
  const last = el('input', { id: 'o-last', type: 'date', required: true, min: first.value, value: first.value });
  const steps = (from, to) => Array.from({ length: (to - from) / STEP + 1 }, (_, i) => el('option', {}, time(from + i * STEP)));
  const from = el('select', { id: 'o-from' }, ...steps(OPEN, CLOSE - STEP));
  const to = el('select', { id: 'o-to' }, ...steps(OPEN + STEP, CLOSE));
  to.value = time(CLOSE);
  const note = el('input', { id: 'o-note', maxLength: 120, autocomplete: 'off' });
  const msg = message();
  const send = el('button', { type: 'submit', className: 'btn' }, 'დამატება');
  first.addEventListener('change', () => { last.min = first.value; if (last.value < first.value) last.value = first.value; });

  const form = el('form', {
    onsubmit: e => {
      e.preventDefault();
      save(send, msg, async () => {
        const whole = from.value === time(OPEN) && to.value === time(CLOSE);
        const booked = await api('POST', 'staff/blocks', {
          firstDay: first.value, lastDay: last.value, doctor: who.value, note: note.value,
          ...(!whole && { from: from.value, to: to.value }),
        });
        if (booked.length) bookedDialog(booked);
        else shut();
      });
    },
  }, field('ვინ ისვენებს', who), field('პირველი დღე', first, 'f'), field('ბოლო დღე', last, 'f'), field('საათიდან', from, 'f'), field('საათამდე', to, 'f'),
  field('შენიშვნა', note), msg, el('div', { className: 'row all', style: { margin: 0 } }, send, quiet('დახურვა', shut)));

  const listed = data.upcomingBlocks.map(b => {
    const days = b.firstDay === b.lastDay ? dayMonth(b.firstDay) : `${dayMonth(b.firstDay)} – ${dayMonth(b.lastDay)}`;
    const hours = b.end - b.start === 1440 ? '' : `, ${time(b.start)}–${time(b.end)}`;
    const remove = quiet('წაშლა', () => save(remove, msg, async () => { await api('DELETE', `staff/blocks/${b.id}`); remove.closest('li').remove(); }), 'danger');
    return el('li', {}, el('span', {}, `${days}${hours}. ${b.doctor ? DOCTORS[b.doctor] : 'მთელი კლინიკა'}${b.note ? `. ${b.note}` : ''}`), remove);
  });
  open('დასვენება', form, ...(listed.length ? [el('h3', {}, 'უკვე დამატებული'), el('ul', { className: 'list' }, ...listed)] : []));
}

// The visits stay in the calendar until the clinic has phoned these people.
function bookedDialog(visits) {
  open('ამ დროს ვიზიტებია',
    el('p', {}, 'დასვენება დაემატა, მაგრამ ეს ვიზიტები არ გაუქმებულა. დაურეკეთ პაციენტებს და გადაიტანეთ ან გააუქმეთ.'),
    el('ul', { className: 'list' }, ...visits.map(v => el('li', {},
      el('span', {}, `${dayMonth(v.day)}, ${time(v.start)}. ${v.name}`), el('a', { href: `tel:+995${v.phone}` }, v.phone)))),
    el('div', { className: 'row' }, quiet('გასაგებია', shut)));
}

function settingsDialog() {
  const chair = (n, text) => el('label', { className: 'pick' }, el('input', { type: 'radio', name: 'chairs', value: n, checked: data.settings.chairs === n }), text);
  const lengths = data.services.map(s => [s, lengthSelect(`l-${s.id}`, s.minutes)]);
  const msg = message();
  const send = el('button', { type: 'submit', className: 'btn' }, 'შენახვა');
  const form = el('form', {
    onsubmit: e => {
      e.preventDefault();
      const chairs = +form.elements.chairs.value;
      save(send, msg, async () => {
        await api('PUT', 'staff/settings', { chairs, minutes: Object.fromEntries(lengths.map(([s, select]) => [s.id, +select.value])) });
        shut();
      });
    },
  },
  el('fieldset', { className: 'all' }, el('legend', {}, 'რამდენი პაციენტი შეიძლება იყოს ერთდროულად'), chair(1, 'ერთი'), chair(2, 'ორი, თუ სხვადასხვა ექიმთან არიან')),
  el('div', { className: 'all' },
    el('p', {}, 'რამდენ ხანს გრძელდება ვიზიტი. ცვლილება მხოლოდ ახალ ვიზიტებს შეეხება.'),
    ...Object.entries(DOCTORS).flatMap(([id, label]) => [
      el('h3', {}, label),
      el('ul', { className: 'list' }, ...lengths.filter(([s]) => s.doctor === id).map(([s, select]) => el('li', {}, el('label', { htmlFor: select.id }, s.name), select))),
    ])),
  msg, el('div', { className: 'row all', style: { margin: 0 } }, send, quiet('დახურვა', shut)));
  open('პარამეტრები', form);
}

load().catch(err => { if (err.code !== 'signed_out') showLogin(); });
