// Data store for members, bookings, payments (transactions) and notifications.
//
// Two backends share one interface (`readDb` / `mutateDb`):
//   - Supabase (default when NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set):
//     every registration, booking, decision, payment and notification is stored in the
//     Supabase tables created by supabase/schema.sql.
//   - Local JSON file (data/ksij-db.json): used when Supabase is not configured, or when
//     KSIJ_DATA_STORE=file. This fallback is disabled on Vercel.
//
// `mutateDb` loads the current rows, lets the caller change them in memory, then writes
// back only the rows that were added or changed. Database constraints (unique email,
// one approved booking per venue/date/slot) still protect against concurrent writes.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const newId = () => randomUUID();
export const nowIso = () => new Date().toISOString();

export function notify(db, { audience, userId = null, venue = null, bookingId = null, title, message }) {
  db.notifications.unshift({
    id: newId(),
    audience, // 'user' | 'venue' | 'super'
    userId,
    venue,
    bookingId,
    title,
    message,
    read: false,
    createdAt: nowIso(),
  });
}

// In-memory collection name -> Supabase table. Order matters when saving
// (members before bookings before transactions/notifications, for foreign keys).
const TABLES = [
  ['users', 'members'],
  ['bookings', 'bookings'],
  ['transactions', 'transactions'],
  ['notifications', 'notifications'],
];

const emptyDb = () => ({ users: [], bookings: [], transactions: [], notifications: [] });

/* ------------------------------------------------------------------ serialise access */

let queue = Promise.resolve();

function runExclusive(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

/* ------------------------------------------------------------------ backend choice */

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

export function storeName() {
  if (process.env.VERCEL === '1') {
    if (!supabaseConfig()) throw new HttpError(503, 'Supabase is not configured on the server.');
    return 'supabase';
  }
  if (process.env.KSIJ_DATA_STORE === 'file') return 'file';
  return supabaseConfig() ? 'supabase' : 'file';
}

/* ------------------------------------------------------------------ file backend */

const DATA_DIR = process.env.KSIJ_DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'ksij-db.json');

const fileStore = {
  async load() {
    try {
      return { ...emptyDb(), ...JSON.parse(await fs.readFile(DB_FILE, 'utf8')) };
    } catch (error) {
      if (error.code === 'ENOENT') return emptyDb();
      throw error;
    }
  },
  async save(db) {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmp, DB_FILE);
  },
};

/* ------------------------------------------------------------------ supabase backend */

const toSnake = (key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (key) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const mapKeys = (row, fn) => Object.fromEntries(Object.entries(row).map(([k, v]) => [fn(k), v]));

export const rowToDb = (row) => mapKeys(row, toSnake);
export const rowFromDb = (row) => mapKeys(row, toCamel);

let client;
function getClient() {
  const config = supabaseConfig();
  if (!config) throw new HttpError(503, 'Supabase is not configured on the server.');
  if (!client) {
    client = createClient(config.url, config.key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return client;
}

// Turns Supabase / network errors into messages people can act on.
export function translateDbError(error, table) {
  const text = `${error?.message || ''} ${error?.details || ''}`;
  if (error?.code === '23505') {
    if (text.includes('members_email_key')) {
      return new HttpError(409, 'An account with this email already exists. Please sign in.');
    }
    if (text.includes('bookings_one_approved_per_slot')) {
      return new HttpError(409, 'This time slot has just been booked for another event. Please choose another slot.');
    }
    return new HttpError(409, 'This record already exists.');
  }
  if (error?.code === '42P01' || error?.code === 'PGRST205') {
    return new HttpError(503, `The Supabase table "${table}" is missing. Run supabase/schema.sql in the Supabase SQL Editor.`);
  }
  console.error(`[db] ${table}:`, error);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(text)) {
    return new HttpError(503, 'Could not reach the Supabase database. Check that the project is running and the URL in .env.local is correct.');
  }
  return new HttpError(502, 'The database could not complete the request. Please try again.');
}

const PAGE = 1000;

async function loadTable(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let result;
    try {
      result = await getClient()
        .from(table)
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + PAGE - 1);
    } catch (error) {
      throw translateDbError(error, table);
    }
    if (result.error) throw translateDbError(result.error, table);
    rows.push(...result.data.map(rowFromDb));
    if (result.data.length < PAGE) return rows;
  }
}

// Snapshot of every row as loaded, so `save` writes only what changed.
const snapshots = new WeakMap();

function snapshot(db) {
  const seen = {};
  for (const [key] of TABLES) {
    seen[key] = new Map(db[key].map((row) => [row.id, JSON.stringify(row)]));
  }
  snapshots.set(db, seen);
}

const supabaseStore = {
  async load() {
    const db = emptyDb();
    const loaded = await Promise.all(TABLES.map(([, table]) => loadTable(table)));
    TABLES.forEach(([key], index) => { db[key] = loaded[index]; });
    snapshot(db);
    return db;
  },
  async save(db) {
    const seen = snapshots.get(db) || {};
    for (const [key, table] of TABLES) {
      const before = seen[key] || new Map();
      const changed = db[key].filter((row) => before.get(row.id) !== JSON.stringify(row));
      if (changed.length === 0) continue;
      let result;
      try {
        result = await getClient().from(table).upsert(changed.map(rowToDb), { onConflict: 'id' });
      } catch (error) {
        throw translateDbError(error, table);
      }
      if (result.error) throw translateDbError(result.error, table);
    }
    snapshot(db);
  },
};

/* ------------------------------------------------------------------ public interface */

const store = () => (storeName() === 'supabase' ? supabaseStore : fileStore);

export function readDb() {
  return runExclusive(() => store().load());
}

// `mutator` receives the data, may change it, and returns a value.
// Changes are saved only if the mutator does not throw.
export function mutateDb(mutator) {
  return runExclusive(async () => {
    const backend = store();
    const db = await backend.load();
    const result = await mutator(db);
    await backend.save(db);
    return result;
  });
}
