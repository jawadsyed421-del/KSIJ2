import { mutateDb, readDb } from '../../../../lib/db';
import { handle, json, requireUser } from '../../../../lib/api';

export const runtime = 'nodejs';

const mine = (userId) => (note) => note.audience === 'user' && note.userId === userId;

export const GET = handle(async () => {
  const { userId } = await requireUser();
  const db = await readDb();
  return json({ notifications: db.notifications.filter(mine(userId)).slice(0, 100) });
});

// Marks all of the signed-in user's notifications as read.
export const PATCH = handle(async () => {
  const { userId } = await requireUser();
  await mutateDb((db) => {
    db.notifications.filter(mine(userId)).forEach((note) => { note.read = true; });
  });
  return json({ ok: true });
});
