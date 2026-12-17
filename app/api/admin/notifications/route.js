import { mutateDb, readDb } from '../../../../lib/db';
import { handle, json, requireAdmin } from '../../../../lib/api';

export const runtime = 'nodejs';

const visibleTo = (admin) => (note) =>
  admin.role === 'super' ? note.audience === 'super' : note.audience === 'venue' && note.venue === admin.venue;

export const GET = handle(async () => {
  const admin = await requireAdmin();
  const db = await readDb();
  return json({ notifications: db.notifications.filter(visibleTo(admin)).slice(0, 100) });
});

export const PATCH = handle(async () => {
  const admin = await requireAdmin();
  await mutateDb((db) => {
    db.notifications.filter(visibleTo(admin)).forEach((note) => { note.read = true; });
  });
  return json({ ok: true });
});
