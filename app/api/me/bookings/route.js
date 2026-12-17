import { readDb } from '../../../../lib/db';
import { handle, json, requireUser } from '../../../../lib/api';

export const runtime = 'nodejs';

export const GET = handle(async () => {
  const { userId } = await requireUser();
  const db = await readDb();
  const bookings = db.bookings.filter((booking) => booking.userId === userId);
  const transactions = db.transactions.filter((tx) => bookings.some((b) => b.id === tx.bookingId));
  return json({ bookings, transactions });
});
