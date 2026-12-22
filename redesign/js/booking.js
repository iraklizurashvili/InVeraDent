// Books a time on the clinic's own server, then emails the clinic (Web3Forms) and,
// if the patient gave an address, the patient (EmailJS). The keys are public client keys.
const CLINIC = { url: 'https://api.web3forms.com/submit', key: '1c5e31d7-fb70-41fc-b224-904100777e48' };
const PATIENT = { url: 'https://api.emailjs.com/api/v1.0/email/send', service: 'service_5gslj4l', template: 'template_0k1082j', user: 'cpYrvuM0aWVePP2wz' };

// Only the real site sends email. Test versions and local copies must not reach the clinic.
const LIVE = ['inveradent.ge', 'www.inveradent.ge'].includes(location.hostname);

async function request(url, body) {
  const res = await fetch(url, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: res.status === 429 ? 'too_many' : data.error });
  return data;
}

export const loadSlots = service => request(`/api/slots?service=${encodeURIComponent(service)}`);

/** Resolves once the time is booked. Rejects with `code` 'taken' or 'too_many' when it can't be. */
export async function sendBooking({ serviceName, ...b }) {
  await request('/api/bookings', b);
  if (LIVE) email(b, serviceName);
}

// Best effort: the visit is already in the clinic's calendar.
function email(b, service) {
  const failed = who => err => console.warn(`${who} email failed:`, err.message);
  request(CLINIC.url, {
    access_key: CLINIC.key,
    subject: `ახალი ჩაწერა: ${b.day}, ${b.time}`,
    from_name: 'In Vera Dent ვებსაიტი',
    სახელი: b.name,
    ტელეფონი: b.phone,
    ელფოსტა: b.email || 'არ მიუთითებია',
    სერვისი: service,
    თარიღი: b.day,
    დრო: b.time,
    შენიშვნა: b.notes || '—',
  }).catch(failed('clinic'));
  if (!b.email) return;
  fetch(PATIENT.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: PATIENT.service,
      template_id: PATIENT.template,
      user_id: PATIENT.user,
      template_params: { to_email: b.email, name: b.name, service, date: b.day, time: b.time, phone: b.phone, notes: b.notes || '—' },
    }),
  }).then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); }).catch(failed('patient'));
}
