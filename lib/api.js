import { HttpError } from './db';
import { getAdminSession, getUserSession, isAuthConfigured } from './auth';

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function readJson(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, 'Invalid request body.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Invalid request body.');
  }
  return body;
}

export function handle(fn) {
  return async (request, context) => {
    try {
      if (!isAuthConfigured()) {
        throw new HttpError(503, 'Accounts are not configured on the server (ADMIN_SESSION_SECRET is missing).');
      }
      return await fn(request, context);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

export async function requireUser() {
  const session = await getUserSession();
  if (!session) throw new HttpError(401, 'Please sign in to continue.');
  return session;
}

export async function requireAdmin(role) {
  const admin = await getAdminSession();
  if (!admin) throw new HttpError(401, 'Admin sign-in required.');
  if (role && admin.role !== role) throw new HttpError(403, 'Only the main KSIJ admin can do this.');
  return admin;
}
