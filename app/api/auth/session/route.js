import { readDb } from '../../../../lib/db';
import { USER_COOKIE, endSession, getUserSession, publicUser } from '../../../../lib/auth';
import { handle, json } from '../../../../lib/api';

export const runtime = 'nodejs';

export const GET = handle(async () => {
  const session = await getUserSession();
  if (!session) return json({ user: null });
  const db = await readDb();
  const user = db.users.find((item) => item.id === session.userId);
  if (!user) return json({ user: null });
  const unread = db.notifications.filter(
    (note) => note.audience === 'user' && note.userId === user.id && !note.read
  ).length;
  return json({ user: publicUser(user), unread });
});

export const DELETE = handle(async () => {
  await endSession(USER_COOKIE);
  return json({ user: null });
});
