import { HttpError, readDb } from '../../../../lib/db';
import { publicUser, startUserSession, verifyPassword } from '../../../../lib/auth';
import { handle, json, readJson } from '../../../../lib/api';

export const runtime = 'nodejs';

export const POST = handle(async (request) => {
  const body = await readJson(request);
  const email = String(body.email ?? '').trim().toLowerCase();
  const db = await readDb();
  const user = db.users.find((item) => item.email === email);
  if (!user || !verifyPassword(body.password, user.passwordHash)) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  await startUserSession(user.id);
  return json({ user: publicUser(user) });
});
