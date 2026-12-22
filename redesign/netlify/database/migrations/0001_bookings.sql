-- Days are clinic-local dates and times are minutes after midnight in Tbilisi,
-- so nothing here depends on a server's time zone.

CREATE TABLE services (
  id       text PRIMARY KEY,
  doctor   text NOT NULL CHECK (doctor IN ('therapy', 'surgery', 'prosthetics', 'orthodontics', 'implant')),
  name     text NOT NULL,
  minutes  int  NOT NULL CHECK (minutes BETWEEN 15 AND 480),
  checked  boolean NOT NULL DEFAULT false,  -- false until the clinic confirms the length
  position int  NOT NULL
);

CREATE TABLE settings (
  id           boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- 1: one patient in the clinic at a time. 2: two doctors may each see a patient.
  chairs       int NOT NULL DEFAULT 1 CHECK (chairs IN (1, 2)),
  lead_minutes int NOT NULL DEFAULT 60,
  horizon_days int NOT NULL DEFAULT 42
);

CREATE TABLE visits (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day          date NOT NULL,
  start_min    int  NOT NULL,
  end_min      int  NOT NULL,
  service      text NOT NULL REFERENCES services (id),
  doctor       text NOT NULL,
  name         text NOT NULL,
  phone        text NOT NULL,
  email        text NOT NULL DEFAULT '',
  notes        text NOT NULL DEFAULT '',
  source       text NOT NULL CHECK (source IN ('site', 'staff')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  CHECK (start_min >= 0 AND start_min < end_min AND end_min <= 1440)
);
CREATE INDEX visits_day ON visits (day) WHERE cancelled_at IS NULL;

-- Days off and breaks. doctor NULL means the whole clinic.
CREATE TABLE blocks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_day date NOT NULL,
  last_day  date NOT NULL,
  start_min int  NOT NULL DEFAULT 0,
  end_min   int  NOT NULL DEFAULT 1440,
  doctor    text,
  note      text NOT NULL DEFAULT '',
  CHECK (first_day <= last_day AND start_min >= 0 AND start_min < end_min AND end_min <= 1440)
);

INSERT INTO settings DEFAULT VALUES;

-- STARTING VALUES: the minutes are guesses for the clinic to correct on the staff page.
INSERT INTO services (position, id, doctor, name, minutes) VALUES
  (1,  'consultation',  'therapy',      'უფასო კონსულტაცია', 30),
  (2,  'caries',        'therapy',      'კარიესი', 60),
  (3,  'treatment',     'therapy',      'მკურნალობა', 90),
  (4,  'cleaning',      'therapy',      'კბილების სამეტაპიანი წმენდა', 60),
  (5,  'whitening',     'therapy',      'კბილების გათეთრება ზუმის აპარატით', 90),
  (6,  'fissure',       'therapy',      'ფისურების ჰერმეტიზაცია', 30),
  (7,  'extraction',    'surgery',      'კბილის ამოღება', 30),
  (8,  'wisdom',        'surgery',      'ამოსული მე-8 კბილის ამოღება', 60),
  (9,  'wisdom_ret',    'surgery',      'რეტენცირებული მე-8 კბილის ამოღება', 90),
  (10, 'resection',     'surgery',      'ფესვის მწვერვალის რეზექცია', 90),
  (11, 'pericoronitis', 'surgery',      'პერიკორონიტის მკურნალობა', 30),
  (12, 'crown_mc',      'prosthetics',  'მეტალოკერამიკის გვირგვინი', 60),
  (13, 'crown_zr',      'prosthetics',  'ცირკონოკერამიკის გვირგვინი', 60),
  (14, 'denture',       'prosthetics',  'მოსახსნელი ფირფიტოვანი პროთეზი (ერთი ყბა)', 60),
  (15, 'valplast',      'prosthetics',  'ვალპლასტის რბილი პროთეზი', 60),
  (16, 'crown_tmp',     'prosthetics',  'დროებითი გვირგვინი', 30),
  (17, 'braces_metal',  'orthodontics', 'მეტალის ბრეკეტი (ორი ყბა)', 90),
  (18, 'braces_cer',    'orthodontics', 'კერამიკის ბრეკეტი', 90),
  (19, 'braces_fix',    'orthodontics', 'ბრეკეტის კორექცია', 30),
  (20, 'braces_lost',   'orthodontics', 'დაკარგული ბრეკეტის აღდგენა (1 ცალი)', 30),
  (21, 'implant_sgs',   'implant',      'იმპლანტი SGS', 90),
  (22, 'implant_mis',   'implant',      'იმპლანტი MIS', 90);
