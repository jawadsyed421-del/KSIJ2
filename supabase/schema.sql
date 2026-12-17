-- KSIJ Mumbai: member accounts, venue bookings, payments and notifications.
-- Run this whole file once in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- It is safe to run again: tables and indexes are only created if missing.
--
-- Only the Next.js server talks to these tables, using the service-role key.
-- Row-level security is enabled with no policies, so the public anon key
-- cannot read or write anything (password hashes and contact details stay private).

-- ---------------------------------------------------------------- members
CREATE TABLE IF NOT EXISTS public.members (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  phone text NOT NULL CHECK (char_length(phone) BETWEEN 7 AND 20),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS members_email_key ON public.members (lower(email));

-- ---------------------------------------------------------------- bookings
CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.members (id) ON DELETE RESTRICT,
  applicant_name text NOT NULL,
  applicant_email text NOT NULL,
  venue text NOT NULL CHECK (venue IN ('Aaram Baug', 'Jannatul Hussain')),
  facility text NOT NULL,
  arrangement text NOT NULL CHECK (arrangement IN ('Food Packet', 'Niyaz Serving')),
  event_type text NOT NULL,
  event_title text NOT NULL CHECK (char_length(event_title) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '',
  host_name text NOT NULL,
  contact_phone text NOT NULL,
  expected_guests integer CHECK (expected_guests IS NULL OR expected_guests BETWEEN 1 AND 5000),
  date date NOT NULL,
  slot_id text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  slot_label text NOT NULL,
  air_conditioning boolean NOT NULL DEFAULT false,
  extra_hours smallint NOT NULL DEFAULT 0 CHECK (extra_hours IN (0, 1)),
  estimated_amount integer NOT NULL CHECK (estimated_amount >= 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  admin_note text NOT NULL DEFAULT '',
  decided_by text,
  decided_at timestamptz,
  payment_status text NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'Partially paid', 'Paid')),
  amount_paid integer NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A venue can have only one approved event per date and time slot.
-- This holds even if two admins approve clashing requests at the same moment.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_approved_per_slot
  ON public.bookings (venue, date, slot_id)
  WHERE status = 'Approved';

CREATE INDEX IF NOT EXISTS bookings_user_idx ON public.bookings (user_id);
CREATE INDEX IF NOT EXISTS bookings_venue_date_idx ON public.bookings (venue, date);

-- ---------------------------------------------------------------- transactions (Hadiya payments)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES public.bookings (id) ON DELETE RESTRICT,
  booking_reference text NOT NULL,
  venue text NOT NULL,
  event_title text NOT NULL,
  payer_name text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('Cash', 'UPI', 'Bank transfer', 'Cheque')),
  reference text NOT NULL DEFAULT '',
  received_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactions_booking_idx ON public.transactions (booking_id);

-- ---------------------------------------------------------------- notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY,
  audience text NOT NULL CHECK (audience IN ('user', 'venue', 'super')),
  user_id uuid REFERENCES public.members (id) ON DELETE CASCADE,
  venue text,
  booking_id uuid REFERENCES public.bookings (id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_created_idx ON public.notifications (created_at DESC);

-- ---------------------------------------------------------------- lock down
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.members, public.bookings, public.transactions, public.notifications FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.members, public.bookings, public.transactions, public.notifications TO service_role;

-- The old public booking table from the first version of the site is no longer used.
-- Once you no longer need its rows, you can remove it with:
--   DROP TABLE IF EXISTS public.venue_bookings;
