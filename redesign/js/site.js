import { sendBooking } from './booking.js';
import { fullDay } from './dates.js';
import { refresh } from './picker.js';

const $ = id => document.getElementById(id);
const money = n => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
const range = (a, b) => (b > a ? `${money(a)}–${money(b)}` : money(a)) + ' ₾';

/* ── The mouth: 32 teeth drawn along two arches ─────────────── */

// Drawn as in a mirror: the visitor's right side is on the right.
// Widths are evened out a little so that every tooth is easy to tap.
const WIDTH = [9.4, 8.2, 8.7, 8.2, 8.4, 10.8, 10.2, 9.4];
const DEPTH = [28, 27, 31, 34, 35, 40, 39, 36];
const NAMES = ['წინა კბილი', 'გვერდითი კბილი', 'ეშვი', 'მცირე ძირითადი კბილი', 'მცირე ძირითადი კბილი', 'ძირითადი კბილი', 'ძირითადი კბილი', 'სიბრძნის კბილი'];

const GROOVE = {
  premolar: 'M-6 0Q0 3 6 0M-6 0l-2-3M-6 0l-2 3M6 0l2-3M6 0l2 3',
  molar: 'M-10 1Q-4-3 0 1T10 0M0 1V-9M-4-1V9M6 1V9',
};

const ARCH = { a: 153, b: 178 };
const JAWS = { upper: { cy: 222, dir: -1 }, lower: { cy: 258, dir: 1 } };
const point = (jaw, t) => [200 + ARCH.a * Math.sin(t), jaw.cy + jaw.dir * ARCH.b * Math.cos(t)];

// Arc length from the midline to each angle, so teeth sit side by side.
const STEPS = 400;
const table = [0];
for (let i = 1; i <= STEPS; i++) {
  const [x0, y0] = point(JAWS.lower, (i - 1) / STEPS * Math.PI / 2);
  const [x1, y1] = point(JAWS.lower, i / STEPS * Math.PI / 2);
  table.push(table[i - 1] + Math.hypot(x1 - x0, y1 - y0));
}
const angleAt = s => {
  const i = table.findIndex(v => v >= s);
  return (i < 0 ? STEPS : i) / STEPS * Math.PI / 2;
};

function crown(n, w, d) {
  const x = w / 2, y = d / 2;
  if (n <= 2) return `M${-x} ${-y + 7}Q${-x} ${-y} ${-x + 6} ${-y}H${x - 6}Q${x} ${-y} ${x} ${-y + 7}C${x} ${y - 4} ${x * .55} ${y} 0 ${y}S${-x} ${y - 4} ${-x} ${-y + 7}Z`;
  if (n === 3) return `M0 ${-y}C${x * .8} ${-y} ${x} ${-y * .4} ${x} 0C${x} ${y * .7} ${x * .5} ${y} 0 ${y}S${-x} ${y * .7} ${-x} 0C${-x} ${-y * .4} ${-x * .8} ${-y} 0 ${-y}Z`;
  const r = n < 6 ? 12 : 11;
  return `M${-x + r} ${-y}Q0 ${-y + (n < 6 ? -1 : 3)} ${x - r} ${-y}Q${x} ${-y} ${x} ${-y + r}Q${x - 1.5} 0 ${x} ${y - r}Q${x} ${y} ${x - r} ${y}Q0 ${y - (n < 6 ? -1 : 3)} ${-x + r} ${y}Q${-x} ${y} ${-x} ${y - r}Q${-x + 1.5} 0 ${-x} ${-y + r}Q${-x} ${-y} ${-x + r} ${-y}Z`;
}

const teeth = [];
const unit = table[STEPS] / WIDTH.reduce((a, b) => a + b);
for (const [jawName, jaw] of Object.entries(JAWS)) {
  for (const side of ['right', 'left']) {
    let s = 0;
    WIDTH.forEach((width, k) => {
      const w = width * unit;
      const t = angleAt(s + w / 2) * (side === 'right' ? 1 : -1);
      s += w;
      const [x, y] = point(jaw, t);
      // Outer face of the tooth points away from the middle of the mouth.
      const nx = Math.sin(t) / ARCH.a, ny = jaw.dir * Math.cos(t) / ARCH.b;
      const turn = Math.atan2(ny, nx) * 180 / Math.PI + 90;
      const quadrant = { upperright: 1, upperleft: 2, lowerleft: 3, lowerright: 4 }[jawName + side];
      const n = k + 1;
      teeth.push({
        n, x, y, turn, w: w - 2.5, d: DEPTH[k], fdi: quadrant * 10 + n,
        order: side === 'left' ? -n : n, jaw: jawName,
        name: `${jawName === 'upper' ? 'ზედა' : 'ქვედა'} ${side === 'right' ? 'მარჯვენა' : 'მარცხენა'} ${NAMES[k]}`,
      });
    });
  }
}
// Left to right along the top, then along the bottom: the arrow-key order.
teeth.sort((a, b) => (a.jaw === b.jaw ? a.order - b.order : a.jaw === 'upper' ? -1 : 1));

const arc = jaw => {
  const pts = [];
  for (let i = -20; i <= 20; i++) pts.push(point(jaw, i / 20 * Math.PI / 2 * .95).map(v => v.toFixed(1)).join(' '));
  return `<path class="gums" stroke-width="58" d="M${pts.join('L')}"/>`;
};

const svg = $('teeth');
svg.innerHTML = arc(JAWS.upper) + arc(JAWS.lower)
  + teeth.map((t, i) => {
    const d = crown(t.n, t.w, t.d);
    const groove = t.n > 5 ? GROOVE.molar : t.n > 3 ? GROOVE.premolar : `M${-t.w * .26} ${t.d * .12}Q0 ${t.d * .26} ${t.w * .26} ${t.d * .12}`;
    return `<g class="tooth" role="radio" aria-checked="false" aria-label="${t.name}, ${t.fdi}" tabindex="${i ? -1 : 0}" data-i="${i}" transform="translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) rotate(${t.turn.toFixed(1)})">
      <rect class="hit" x="${-t.w / 2 - 1}" y="-29" width="${t.w + 2}" height="58"/>
      <g class="in" style="--i:${i % 16}"><path class="shade" d="${d}" transform="translate(0 2.5)"/><path class="crown" d="${d}"/><path class="groove" d="${groove}"/></g></g>`;
  }).join('');

/* ── What the mouth says ────────────────────────────────────── */

// Suggestions only point to the price list. The dentist decides after an examination.
const ONE = [
  { say: 'მტკივა', what: 'კარიესი ან მკურნალობა', min: 80, max: 170, service: 'caries' },
  { say: 'მოტყდა', what: 'გვირგვინი', min: 180, max: 300, service: 'crown_mc' },
  { say: 'აღარ მაქვს', what: 'იმპლანტი', min: 700, max: 1100, service: 'implant_sgs', gone: true },
  { say: 'ამოსაღებია', what: 'კბილის ამოღება', min: 80, max: 80, service: 'extraction' },
];
const WISDOM = { say: 'ამოსაღებია', what: 'მე-8 კბილის ამოღება', min: 100, max: 300, service: 'wisdom' };
const ALL = [
  { say: 'გასაწმენდია', what: 'სამეტაპიანი წმენდა', min: 120, max: 120, service: 'cleaning' },
  { say: 'გათეთრება მინდა', what: 'გათეთრება ზუმით', min: 250, max: 250, service: 'whitening' },
  { say: 'გასასწორებელია', what: 'ბრეკეტები', min: 1000, max: 2500, service: 'braces_metal' },
];

const talk = $('talk');
const groups = [...svg.querySelectorAll('.tooth')];
const node = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const button = (cls, text, fn) => { const b = node('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };

function mark(test, gone = false) {
  groups.forEach((g, i) => {
    const on = test(i);
    g.classList.toggle('on', on && !gone);
    g.classList.toggle('gone', on && gone);
    g.setAttribute('aria-checked', String(on));
  });
}

function start() {
  mark(() => false);
  talk.replaceChildren(node('p', 'ask', 'შეეხეთ კბილს'), button('', 'ყველა კბილი', () => { mark(() => true); choices(null); talk.querySelector('button').focus(); }));
}

function choices(tooth) {
  const list = !tooth ? ALL : tooth.n === 8 ? [ONE[0], ONE[1], WISDOM] : ONE;
  const options = node('div', list.length > 3 ? 'grid' : 'stack', '');
  options.append(...list.map(c => button('', c.say, () => answer(tooth, c))));
  talk.replaceChildren(
    node('p', 'who', tooth ? tooth.name : 'ყველა კბილი'),
    options,
    button('back', 'უკან', start),
  );
}

function answer(tooth, c) {
  if (tooth) mark(i => teeth[i] === tooth, c.gone);
  const go = node('a', '', 'ჩაწერა');
  go.href = '#contact';
  go.onclick = () => fill(c.service, `${tooth ? `${tooth.name} (${tooth.fdi})` : 'ყველა კბილი'}: ${c.say}`);
  talk.replaceChildren(
    node('p', 'what', 'შეიძლება დაგჭირდეთ'),
    node('p', 'who', c.what),
    node('p', 'cost', range(c.min, c.max)),
    go,
    button('back', 'უკან', () => { if (tooth) mark(i => teeth[i] === tooth); choices(tooth); }),
  );
  go.focus({ preventScroll: true });
}

function pick(i) {
  mark(j => j === i);
  groups.forEach((g, j) => { g.tabIndex = j === i ? 0 : -1; });
  choices(teeth[i]);
}

svg.addEventListener('click', e => {
  const g = e.target.closest('.tooth');
  if (g) pick(+g.dataset.i);
});
svg.addEventListener('keydown', e => {
  const g = e.target.closest('.tooth');
  if (!g) return;
  const i = +g.dataset.i;
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 16, ArrowUp: -16 }[e.key];
  if (step) {
    e.preventDefault();
    const to = groups[(i + step + 32) % 32];
    groups.forEach(x => { x.tabIndex = x === to ? 0 : -1; });
    to.focus();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    pick(i);
    talk.querySelector('button').focus();
  }
});
start();

/* ── Price list: tick rows, see the total ───────────────────── */

const boxes = [...document.querySelectorAll('.group input')];
const chosen = () => boxes.filter(b => b.checked);

function total() {
  const list = chosen();
  $('sum').hidden = !list.length;
  $('sum-n').textContent = `არჩეულია ${list.length}`;
  $('sum-v').textContent = range(...['min', 'max'].map(k => list.reduce((n, b) => n + +b.dataset[k], 0)));
}
boxes.forEach(b => b.addEventListener('change', total));
$('sum-x').onclick = () => { boxes.forEach(b => { b.checked = false; }); total(); };
$('sum-go').onclick = () => {
  const list = chosen();
  fill(list[0].id.slice(2), `მაინტერესებს: ${list.map(b => b.dataset.name).join(', ')}`);
};
total();

/* ── Booking form ───────────────────────────────────────────── */

const form = $('book');
let auto = '';

// Carries a choice into the form, but never over the visitor's own words.
function fill(service, note) {
  if ($('service').value !== service) { $('service').value = service; refresh(); }
  if (!$('notes').value.trim() || $('notes').value === auto) $('notes').value = auto = note;
}

const CHECKS = {
  day: v => !!v || 'აირჩიეთ დღე',
  time: v => !!v || !$('day').value || 'აირჩიეთ დრო',
  name: v => v.trim().length >= 2 || 'ჩაწერეთ სახელი და გვარი',
  phone: v => /^(995)?\d{9}$/.test(v.replace(/\D/g, '')) || 'ნომერი 9 ციფრისგან უნდა შედგებოდეს',
  email: v => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'შეამოწმეთ ელფოსტის მისამართი',
  consent: (_, el) => el.checked || 'ჩასაწერად თქვენი თანხმობა გვჭირდება',
};

function check(id) {
  const el = $(id);
  const result = CHECKS[id](el.value, el);
  $(`${id}-err`)?.remove();
  el.removeAttribute('aria-invalid');
  el.removeAttribute('aria-describedby');
  if (result === true) return true;
  const p = node('p', 'err', result);
  p.id = `${id}-err`;
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', p.id);
  el.parentElement.append(p);
  return false;
}
for (const id in CHECKS) $(id).addEventListener('change', () => check(id));

function say(text, bad = false) {
  $('msg').hidden = false;
  $('msg').textContent = text;
  $('msg').classList.toggle('bad', bad);
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const wrong = Object.keys(CHECKS).filter(id => !check(id));
  if (wrong.length) {
    const el = $(wrong[0]);
    (el.type === 'hidden' ? el.parentElement.querySelector('input:enabled:not([type=hidden])') : el)?.focus();
    return;
  }

  const send = form.querySelector('[type=submit]');
  send.disabled = true;
  send.textContent = 'ვწერთ…';
  const day = $('day').value, time = $('time').value;
  try {
    await sendBooking({
      service: $('service').value,
      serviceName: $('service').selectedOptions[0].textContent,
      day,
      time,
      name: $('name').value.trim(),
      phone: $('phone').value.trim(),
      email: $('email').value.trim(),
      notes: $('notes').value.trim(),
      consent: $('consent').checked,
      website: $('website').value,
    });
    form.reset();
    $('day').value = $('time').value = auto = '';
    say(`ჩაწერილი ხართ: ${fullDay(day)}, ${time}. თუ მოსვლას ვერ შეძლებთ, დარეკეთ: 599\u00a093\u00a026\u00a016.`);
    refresh();
  } catch (err) {
    if (err.code === 'taken') {
      say('ეს დრო ახლახან დაიკავეს. აირჩიეთ სხვა.', true);
      refresh();
    } else if (err.code === 'too_many') {
      say('საიტიდან მეტ ვიზიტს ვერ ჩაწერთ. დარეკეთ: 599\u00a093\u00a026\u00a016.', true);
    } else {
      say('ვერ ჩაიწერეთ. სცადეთ თავიდან ან დარეკეთ: 599\u00a093\u00a026\u00a016.', true);
    }
  } finally {
    send.disabled = false;
    send.textContent = 'ჩაწერა';
  }
});
