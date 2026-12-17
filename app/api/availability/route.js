import { HttpError, readDb } from '../../../lib/db';
import { ISO_DATE, availabilityFor } from '../../../lib/bookings';
import { RATES, TIME_SLOTS } from '../../../lib/venues';
import { handle, json } from '../../../lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public: which 2-hour slots at a venue are booked on a date. No personal data.
export const GET = handle(async (request) => {
  const { searchParams } = new URL(request.url);
  const venue = searchParams.get('venue');
  const date = searchParams.get('date');
  if (!RATES[venue] || !ISO_DATE.test(date || '')) throw new HttpError(400, 'Choose a venue and date.');

  const db = await readDb();
  const taken = availabilityFor(db, venue, date);
  const slots = TIME_SLOTS.map((slot) => ({ ...slot, status: taken[slot.id] || 'free' }));
  return json({ venue, date, slots });
});
