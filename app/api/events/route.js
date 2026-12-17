import { readDb } from '../../../lib/db';
import { publicEvent, todayIso } from '../../../lib/bookings';
import { handle, json } from '../../../lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public list of approved, upcoming events. Contact details are never included.
export const GET = handle(async () => {
  const db = await readDb();
  const today = todayIso();
  const events = db.bookings
    .filter((booking) => booking.status === 'Approved' && booking.date >= today)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
    .map(publicEvent);
  return json({ events });
});
