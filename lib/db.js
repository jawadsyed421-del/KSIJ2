// Pilot data store: a single JSON file on the server (data/ksij-db.json).
// All reads and writes go through `readDb` / `mutateDb`, which serialise
// access inside this Node process and write atomically (temp file + rename).
// Swap this module for a database (e.g. Supabase) before multi-server hosting.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DATA_DIR = process.env.KSIJ_DATA_DIR || path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'ksij-db.json');

const EMPTY_DB = {
  users: [],
  bookings: [],
  transactions: [],
  notifications: [],
};

let queue = Promise.resolve();

function runExclusive(task) {
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

async function load() {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    return { ...structuredClone(EMPTY_DB), ...JSON.parse(raw) };
  } catch (error) {
    if (error.code === 'ENOENT') return structuredClone(EMPTY_DB);
    throw error;
  }
}

async function save(db) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmp, DB_FILE);
}

export function readDb() {
  return runExclusive(load);
}

// `mutator` receives the db object, may change it, and returns a value.
// The db is saved only if the mutator does not throw.
export function mutateDb(mutator) {
  return runExclusive(async () => {
    const db = await load();
    const result = await mutator(db);
    await save(db);
    return result;
  });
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

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
