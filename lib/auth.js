// Accounts and sessions.
// - Community members register with email + password (stored as scrypt hashes).
// - Admins are fixed accounts configured through server-only environment
//   variables: one main (super) admin, plus one admin per venue.
// Sessions are HMAC-signed, HTTP-only cookies.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const USER_COOKIE = 'ksij_user_session';
export const ADMIN_COOKIE = 'ksij_admin_session';
const USER_SESSION_SECONDS = 60 * 60 * 24 * 14;
const ADMIN_SESSION_SECONDS = 60 * 60 * 8;

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function isAuthConfigured() {
  return Boolean(getSecret());
}

/* ---------- passwords ---------- */

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64).toString('hex');
  return safeEqual(candidate, hash);
}

/* ---------- admin accounts ---------- */

const normaliseUsername = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, '');

export function getAdminAccounts() {
  const accounts = [];
  if (process.env.SUPER_ADMIN_USERNAME && process.env.SUPER_ADMIN_PASSWORD) {
    accounts.push({
      username: process.env.SUPER_ADMIN_USERNAME,
      password: process.env.SUPER_ADMIN_PASSWORD,
      role: 'super',
      venue: null,
      displayName: 'KSIJ Main Admin',
    });
  }
  if (process.env.AARAM_BAUG_ADMIN_USERNAME && process.env.AARAM_BAUG_ADMIN_PASSWORD) {
    accounts.push({
      username: process.env.AARAM_BAUG_ADMIN_USERNAME,
      password: process.env.AARAM_BAUG_ADMIN_PASSWORD,
      role: 'venue',
      venue: 'Aaram Baug',
      displayName: 'Aaram Baug Venue Manager',
    });
  }
  return accounts;
}

export function findAdmin(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const wanted = normaliseUsername(username);
  const account = getAdminAccounts().find((item) => normaliseUsername(item.username) === wanted);
  if (!account || !safeEqual(password, account.password)) return null;
  return { username: account.username, role: account.role, venue: account.venue, displayName: account.displayName };
}

/* ---------- signed session tokens ---------- */

function sign(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function createToken(data, seconds) {
  const secret = getSecret();
  if (!secret) return null;
  const payload = Buffer.from(
    JSON.stringify({ ...data, expiresAt: Math.floor(Date.now() / 1000) + seconds })
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function readToken(token) {
  const secret = getSecret();
  if (!secret || typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    if (!safeEqual(signature, sign(payload, secret))) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!Number.isInteger(data.expiresAt) || data.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  };
}

export async function startUserSession(userId) {
  const token = createToken({ kind: 'user', userId }, USER_SESSION_SECONDS);
  if (!token) return false;
  (await cookies()).set(USER_COOKIE, token, cookieOptions(USER_SESSION_SECONDS));
  return true;
}

export async function startAdminSession(admin) {
  const token = createToken(
    { kind: 'admin', username: admin.username, role: admin.role, venue: admin.venue },
    ADMIN_SESSION_SECONDS
  );
  if (!token) return false;
  (await cookies()).set(ADMIN_COOKIE, token, cookieOptions(ADMIN_SESSION_SECONDS));
  return true;
}

export async function endSession(cookieName) {
  (await cookies()).set(cookieName, '', cookieOptions(0));
}

export async function getUserSession() {
  const data = readToken((await cookies()).get(USER_COOKIE)?.value);
  return data?.kind === 'user' ? { userId: data.userId } : null;
}

// Re-checks the account still exists so a removed admin loses access.
export async function getAdminSession() {
  const data = readToken((await cookies()).get(ADMIN_COOKIE)?.value);
  if (data?.kind !== 'admin') return null;
  const account = getAdminAccounts().find(
    (item) => normaliseUsername(item.username) === normaliseUsername(data.username)
  );
  if (!account || account.role !== data.role) return null;
  return { username: account.username, role: account.role, venue: account.venue, displayName: account.displayName };
}

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

// Which bookings / notifications an admin may see.
export function adminCanSeeVenue(admin, venue) {
  return admin.role === 'super' || admin.venue === venue;
}
