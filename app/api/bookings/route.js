import { HttpError, mutateDb } from '../../../lib/db';
import { createBooking } from '../../../lib/bookings';
import { handle, json, readJson, requireUser } from '../../../lib/api';

export const runtime = 'nodejs';

export const POST = handle(async (request) => {
  const { userId } = await requireUser();
  const body = await readJson(request);
  const booking = await mutateDb((db) => {
    const user = db.users.find((item) => item.id === userId);
    if (!user) throw new HttpError(401, 'Please sign in again.');
    return createBooking(db, user, body);
  });
  return json({ booking }, 201);
});
