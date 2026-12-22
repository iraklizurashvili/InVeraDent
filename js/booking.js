// Sends a booking to the clinic's inbox (Web3Forms) and, if the patient gave
// an address, a confirmation to them (EmailJS). Both keys are public client keys.
const CLINIC = { url: 'https://api.web3forms.com/submit', key: '1c5e31d7-fb70-41fc-b224-904100777e48' };
const PATIENT = { url: 'https://api.emailjs.com/api/v1.0/email/send', service: 'service_5gslj4l', template: 'template_0k1082j', user: 'cpYrvuM0aWVePP2wz' };
const TIMES = { morning: '10:00–14:00', afternoon: '14:00–18:00' };

// Only the real site sends. Previews and local copies must not reach the clinic.
const LIVE = ['inveradent.ge', 'www.inveradent.ge'].includes(location.hostname);

async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/** Resolves to true once the clinic's email is accepted, or false on a preview. */
export async function sendBooking(b) {
  if (!LIVE) return false;
  const time = TIMES[b.time];

  await post(CLINIC.url, {
    access_key: CLINIC.key,
    subject: `ახალი ჩაწერა: ${b.name}`,
    from_name: 'In Vera Dent ვებსაიტი',
    სახელი: b.name,
    ტელეფონი: b.phone,
    ელფოსტა: b.email || 'არ მიუთითებია',
    სერვისი: b.service,
    თარიღი: b.date,
    დრო: time,
    შენიშვნა: b.notes || '—',
  });

  if (b.email) {
    // Best effort: the booking already reached the clinic.
    post(PATIENT.url, {
      service_id: PATIENT.service,
      template_id: PATIENT.template,
      user_id: PATIENT.user,
      template_params: { to_email: b.email, name: b.name, service: b.service, date: b.date, time, phone: b.phone, notes: b.notes || '—' },
    }).catch(err => console.warn('patient confirmation failed:', err.message));
  }
  return true;
}
