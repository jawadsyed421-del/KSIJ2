import { readDb } from '../../../../lib/db';
import { publicUser } from '../../../../lib/auth';
import { todayIso } from '../../../../lib/bookings';
import { VENUE_NAMES } from '../../../../lib/venues';
import { handle, json, requireAdmin } from '../../../../lib/api';

export const runtime = 'nodejs';

// Main admin only: totals across every venue, collections and members.
export const GET = handle(async () => {
  await requireAdmin('super');
  const db = await readDb();
  const today = todayIso();

  const venues = VENUE_NAMES.map((venue) => {
    const bookings = db.bookings.filter((b) => b.venue === venue);
    const approved = bookings.filter((b) => b.status === 'Approved');
    const collected = db.transactions.filter((t) => t.venue === venue).reduce((sum, t) => sum + t.amount, 0);
    const billed = approved.reduce((sum, b) => sum + b.estimatedAmount, 0);
    return {
      venue,
      total: bookings.length,
      pending: bookings.filter((b) => b.status === 'Pending').length,
      approved: approved.length,
      rejected: bookings.filter((b) => b.status === 'Rejected').length,
      upcoming: approved.filter((b) => b.date >= today).length,
      billed,
      collected,
      outstanding: Math.max(0, billed - approved.reduce((sum, b) => sum + (b.amountPaid || 0), 0)),
    };
  });

  const users = db.users.map((user) => ({
    ...publicUser(user),
    bookings: db.bookings.filter((b) => b.userId === user.id).length,
  }));

  return json({ venues, users });
});
