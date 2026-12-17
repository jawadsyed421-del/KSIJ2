import { HttpError } from '../../../../lib/db';
import { ADMIN_COOKIE, endSession, findAdmin, getAdminSession, startAdminSession } from '../../../../lib/auth';
import { handle, json, readJson } from '../../../../lib/api';

export const runtime = 'nodejs';

export const GET = handle(async () => {
  return json({ admin: await getAdminSession() });
});

export const POST = handle(async (request) => {
  const body = await readJson(request);
  const admin = findAdmin(body.username, body.password);
  if (!admin) throw new HttpError(401, 'Incorrect username or password.');
  await startAdminSession(admin);
  return json({ admin });
});

export const DELETE = handle(async () => {
  await endSession(ADMIN_COOKIE);
  return json({ admin: null });
});
