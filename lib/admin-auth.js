import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_SESSION_COOKIE = "ksij_admin_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 8;

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function getSessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function isAdminLoginConfigured() {
  return Boolean(
    process.env.ADMIN_EMAIL &&
    process.env.ADMIN_PASSWORD &&
    getSessionSecret()
  );
}

export function checkAdminCredentials(email, password) {
  const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const expectedPassword = process.env.ADMIN_PASSWORD;

  if (!expectedEmail || !expectedPassword || typeof email !== "string" || typeof password !== "string") {
    return false;
  }

  return safeEqual(email.trim().toLowerCase(), expectedEmail) &&
    safeEqual(password, expectedPassword);
}

function sign(payload, secret) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createAdminSessionToken() {
  const secret = getSessionSecret();
  if (!secret) return null;

  const payload = Buffer.from(JSON.stringify({
    role: "admin",
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  })).toString("base64url");

  return `${payload}.${sign(payload, secret)}`;
}

export function isValidAdminSessionToken(token) {
  const secret = getSessionSecret();
  if (!secret || typeof token !== "string") return false;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return false;

  let session;
  try {
    const expectedSignature = sign(payload, secret);
    if (!safeEqual(signature, expectedSignature)) return false;
    session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return false;
  }

  return session.role === "admin" &&
    Number.isInteger(session.expiresAt) &&
    session.expiresAt > Math.floor(Date.now() / 1000);
}

export async function hasAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return isValidAdminSessionToken(token);
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/admin",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
