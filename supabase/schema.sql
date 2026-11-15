CREATE TABLE public.venue_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  applicant_name text NOT NULL CHECK (char_length(applicant_name) BETWEEN 2 AND 120),
  applicant_email text NOT NULL CHECK (
    char_length(applicant_email) BETWEEN 3 AND 254
    AND applicant_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  applicant_phone text NOT NULL CHECK (
    char_length(applicant_phone) BETWEEN 7 AND 20
    AND applicant_phone ~ '^[0-9+() .-]{7,20}$'
  ),
  venue text NOT NULL CHECK (venue IN ('Aaram Baug', 'Jannatul Hussain')),
  facility text NOT NULL,
  arrangement text NOT NULL CHECK (arrangement IN ('Food Packet', 'Niyaz Serving')),
  air_conditioning boolean NOT NULL DEFAULT false,
  additional_ac_hours smallint NOT NULL DEFAULT 0 CHECK (additional_ac_hours IN (0, 1)),
  booking_date date NOT NULL,
  preferred_time text NOT NULL,
  estimated_amount integer NOT NULL DEFAULT 0 CHECK (estimated_amount >= 0),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  CHECK (
    (venue = 'Aaram Baug' AND facility IN ('Gents - Masjid & Shahen', 'Gents & Ladies Hall'))
    OR (venue = 'Jannatul Hussain' AND facility IN ('Gents Hall', 'Gents & Ladies Hall'))
  ),
  CHECK (
    venue <> 'Jannatul Hussain'
    OR facility <> 'Gents & Ladies Hall'
    OR air_conditioning = false
  ),
  CHECK (
    additional_ac_hours = 0
    OR (venue = 'Aaram Baug' AND air_conditioning = true)
  )
);

CREATE OR REPLACE FUNCTION public.set_venue_booking_estimate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  base_amount integer;
  cleaning_amount integer := 0;
BEGIN
  IF NEW.venue = 'Aaram Baug' THEN
    IF NEW.facility = 'Gents - Masjid & Shahen' AND NEW.arrangement = 'Food Packet' THEN
      base_amount := CASE WHEN NEW.air_conditioning THEN 2000 ELSE 1000 END;
    ELSIF NEW.facility = 'Gents - Masjid & Shahen' AND NEW.arrangement = 'Niyaz Serving' THEN
      base_amount := CASE WHEN NEW.air_conditioning THEN 4000 ELSE 3000 END;
    ELSIF NEW.facility = 'Gents & Ladies Hall' AND NEW.arrangement = 'Food Packet' THEN
      base_amount := CASE WHEN NEW.air_conditioning THEN 6000 ELSE 5500 END;
    ELSE
      base_amount := CASE WHEN NEW.air_conditioning THEN 7500 ELSE 6500 END;
      cleaning_amount := 500;
    END IF;
  ELSIF NEW.facility = 'Gents Hall' AND NEW.arrangement = 'Food Packet' THEN
    base_amount := CASE WHEN NEW.air_conditioning THEN 2000 ELSE 750 END;
  ELSIF NEW.facility = 'Gents Hall' AND NEW.arrangement = 'Niyaz Serving' THEN
    base_amount := CASE WHEN NEW.air_conditioning THEN 3000 ELSE 1500 END;
  ELSIF NEW.arrangement = 'Food Packet' THEN
    base_amount := CASE WHEN NEW.air_conditioning THEN 4000 ELSE 1500 END;
  ELSE
    base_amount := CASE WHEN NEW.air_conditioning THEN 5000 ELSE 3000 END;
  END IF;

  NEW.estimated_amount := base_amount + cleaning_amount + (NEW.additional_ac_hours * 500);
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_venue_booking_estimate
BEFORE INSERT OR UPDATE OF venue, facility, arrangement, air_conditioning, additional_ac_hours
ON public.venue_bookings
FOR EACH ROW
EXECUTE FUNCTION public.set_venue_booking_estimate();

CREATE INDEX venue_bookings_created_at_idx
ON public.venue_bookings (created_at DESC);

ALTER TABLE public.venue_bookings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.venue_bookings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.venue_bookings TO authenticated;
GRANT INSERT (
  applicant_name,
  applicant_email,
  applicant_phone,
  venue,
  facility,
  arrangement,
  air_conditioning,
  additional_ac_hours,
  booking_date,
  preferred_time
) ON public.venue_bookings TO anon, authenticated;

CREATE POLICY "Anyone can submit a pending venue request"
ON public.venue_bookings
FOR INSERT
TO anon, authenticated
WITH CHECK (status = 'Pending');

CREATE POLICY "Administrators can view venue requests"
ON public.venue_bookings
FOR SELECT
TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'is_admin') = 'true');

CREATE POLICY "Administrators can update venue requests"
ON public.venue_bookings
FOR UPDATE
TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'is_admin') = 'true')
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'is_admin') = 'true');
