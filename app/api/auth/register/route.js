import { HttpError, mutateDb, newId, nowIso } from '../../../../lib/db';
import { hashPassword, publicUser, startUserSession } from '../../../../lib/auth';
import { handle, json, readJson } from '../../../../lib/api';
import { isPhoneNumber } from '../../../../lib/validation';

export const runtime = 'nodejs';

export const POST = handle(async (request) => {
  const body = await readJson(request);
  const name = String(body.name ?? '').trim().slice(0, 120);
  const email = String(body.email ?? '').trim().toLowerCase().slice(0, 254);
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2) throw new HttpError(400, 'Please enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  if (!isPhoneNumber(phone)) throw new HttpError(400, 'Please enter a valid phone number with at least 7 digits.');
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');

  const user = await mutateDb((db) => {
    if (db.users.some((item) => item.email === email)) {
      throw new HttpError(409, 'An account with this email already exists. Please sign in.');
    }
    const created = { id: newId(), name, email, phone, passwordHash: hashPassword(password), createdAt: nowIso() };
    db.users.push(created);
    return created;
  });

  await startUserSession(user.id);
  return json({ user: publicUser(user) }, 201);
});
