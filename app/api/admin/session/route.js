import {
  ADMIN_SESSION_COOKIE,
  adminCookieOptions,
  checkAdminCredentials,
  createAdminSessionToken,
  isAdminLoginConfigured,
  isValidAdminSessionToken,
} from "../../../../lib/admin-auth";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function GET() {
  if (!isAdminLoginConfigured()) {
    return Response.json({ error: "Admin login is not configured on the server." }, { status: 503 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!isValidAdminSessionToken(token)) {
    return Response.json({ authenticated: false }, { status: 401 });
  }

  return Response.json({ authenticated: true });
}

export async function POST(request) {
  if (!isAdminLoginConfigured()) {
    return Response.json({ error: "Admin login is not configured on the server." }, { status: 503 });
  }

  let credentials;
  try {
    credentials = await request.json();
  } catch {
    return Response.json({ error: "Invalid sign-in request." }, { status: 400 });
  }

  if (!checkAdminCredentials(credentials?.email, credentials?.password)) {
    return Response.json({ error: "Incorrect email or password." }, { status: 401 });
  }

  const token = createAdminSessionToken();
  if (!token) {
    return Response.json({ error: "Admin session is not configured on the server." }, { status: 503 });
  }

  const response = Response.json({ authenticated: true });
  response.headers.append(
    "Set-Cookie",
    `${ADMIN_SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=28800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
  );
  return response;
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE, "", { ...adminCookieOptions(), maxAge: 0 });
  return Response.json({ authenticated: false });
}
