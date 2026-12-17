import { HttpError, mutateDb, readDb } from '../../../../lib/db';
import { adminCanSeeVenue } from '../../../../lib/auth';
import { decideBooking, editBooking, recordPayment } from '../../../../lib/bookings';
import { handle, json, readJson, requireAdmin } from '../../../../lib/api';

export const runtime = 'nodejs';

export const GET = handle(async () => {
  const admin = await requireAdmin();
  const db = await readDb();
  const bookings = db.bookings.filter((booking) => adminCanSeeVenue(admin, booking.venue));
  const transactions = db.transactions.filter((tx) => adminCanSeeVenue(admin, tx.venue));
  return json({ bookings, transactions });
});

// body: { id, action: 'approve' | 'reject' | 'payment' | 'edit', note?, payment?, changes? }
export const PATCH = handle(async (request) => {
  const admin = await requireAdmin();
  const body = await readJson(request);

  const booking = await mutateDb((db) => {
    const target = db.bookings.find((item) => item.id === body.id);
    if (!target || !adminCanSeeVenue(admin, target.venue)) throw new HttpError(404, 'Booking not found.');

    switch (body.action) {
      case 'approve':
        decideBooking(db, admin, target, 'Approved', body.note);
        break;
      case 'reject':
        decideBooking(db, admin, target, 'Rejected', body.note);
        break;
      case 'payment':
        recordPayment(db, admin, target, body.payment || {});
        break;
      case 'edit':
        if (admin.role !== 'super') throw new HttpError(403, 'Only the main KSIJ admin can edit booking details.');
        editBooking(db, admin, target, body.changes || {});
        break;
      default:
        throw new HttpError(400, 'Unknown action.');
    }
    return target;
  });

  return json({ booking });
});
