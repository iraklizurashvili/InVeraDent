# In Vera Dent: site and bookings

The public page, the clinic's private page (`/staff`) and the booking server.

| Where | What |
| --- | --- |
| `index.html`, `css/`, `js/` | Public page. `js/picker.js` shows the free days and times. |
| `staff.html`, `js/staff.js`, `css/staff.css` | Private page: week calendar, phone bookings, moves, cancellations, days off, settings. |
| `netlify/lib/schedule.mjs` | The booking rules, with no database or network. |
| `netlify/lib/clinic.mjs` | What patients and staff can do, and every check on their input. |
| `netlify/functions/` | The web addresses: `/api/slots`, `/api/bookings`, `/api/login`, `/api/staff/*`. |
| `netlify/database/migrations/` | Database tables and starting values. Netlify applies them on deploy. |

## Rules
- Monday to Saturday, 10:00–18:00, Tbilisi time. Visits start on the hour or half hour.
- A doctor has one patient at a time. The clinic has one patient at a time, or two with different doctors if `/staff` settings say so.
- From the site: at least 1 hour ahead, at most 42 days ahead, and at most 2 upcoming visits per phone number.
- Bookings are handled one after the other, so a time can't be given out twice.
- **Visit lengths are starting guesses.** The staff page says so until the clinic saves its own.

## Setting it up on Netlify
1. Create a separate site with base directory `redesign`. Don't connect it to inveradent.ge.
2. Add two environment variables, marked secret: `STAFF_PASSWORD` (12+ characters) and `SESSION_SECRET` (32+ random characters). Never write them in this repository, which is public.
3. Deploy. The database is created and filled with the starting values.

The free plan lists 48 database compute units a month, which looks like about 48 hours awake; the database sleeps after 5 idle minutes. The pages therefore don't poll. Check usage before going live.

Emails (Web3Forms, EmailJS) are sent only from inveradent.ge.

## Running and testing
    npm install
    npm run build
    npx netlify-cli dev --dir dist
    npx netlify-cli database migrations apply

    TEST_DATABASE_URL=postgres://postgres@localhost:5432/ivd_test npm test

The API tests erase the database they are given, run only on localhost, and are skipped if the variable is missing.
