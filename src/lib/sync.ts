import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import initSql from '../../sql/init.sql?raw';
import { db, SYNC_TABLES, type CloudRow, type SyncRow, type SyncTableName } from './db';

export type SyncErrorCode =
  | 'NOT_CONFIGURED' // no Supabase URL / key provided
  | 'AUTH' // could not sign in (anonymous sign-ins disabled?)
  | 'SCHEMA_MISSING' // tables absent and could not be auto-created
  | 'NETWORK'
  | 'OTHER';

export class SyncError extends Error {
  constructor(
    public code: SyncErrorCode,
    message: string,
    /** SQL the user can paste into the Supabase SQL editor (SCHEMA_MISSING only). */
    public sql?: string,
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export interface CloudConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  bootstrapEndpoint?: string;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  createdSchema: boolean;
}

const PAGE = 1000;
// Postgres / PostgREST errors that mean "table or column does not exist yet"
const MISSING_CODES = new Set(['42P01', '42703', 'PGRST205', 'PGRST204']);

let cached: { key: string; client: SupabaseClient } | null = null;

function getClient(cfg: CloudConfig): SupabaseClient {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new SyncError(
      'NOT_CONFIGURED',
      'Cloud sync is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
    );
  }
  const key = `${cfg.supabaseUrl}|${cfg.supabaseAnonKey}`;
  if (cached?.key !== key) {
    cached = { key, client: createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) };
  }
  return cached.client;
}

async function ensureSession(client: SupabaseClient): Promise<string> {
  const { data } = await client.auth.getSession();
  if (data.session?.user?.id) return data.session.user.id;
  const { data: signedIn, error } = await client.auth.signInAnonymously();
  if (error || !signedIn.user?.id) {
    throw new SyncError(
      'AUTH',
      `Could not sign in to Supabase: ${error?.message ?? 'No user session'}. Enable "Anonymous sign-ins" in Authentication settings.`,
    );
  }
  return signedIn.user.id;
}

/** Returns true when every synced table (with sync columns) exists in the cloud. */
async function schemaReady(client: SupabaseClient): Promise<boolean> {
  for (const t of SYNC_TABLES) {
    const { error } = await client.from(t).select('id, user_id, updated_at, deleted_at').limit(1);
    if (error) {
      if (error.code && MISSING_CODES.has(error.code)) return false;
      throw new SyncError('OTHER', `Schema check failed on "${t}": ${error.message}`);
    }
  }
  return true;
}

/** Create the tables: server bootstrap endpoint if available, else ask the user to run SQL. */
async function ensureSchema(client: SupabaseClient, cfg: CloudConfig): Promise<boolean> {
  if (await schemaReady(client)) return false;

  if (cfg.bootstrapEndpoint) {
    try {
      const res = await fetch(cfg.bootstrapEndpoint, { method: 'POST' });
      if (res.ok) {
        // Give PostgREST a moment to reload its schema cache
        for (let i = 0; i < 5; i++) {
          await new Promise((r) => setTimeout(r, 800));
          if (await schemaReady(client)) return true;
        }
      }
    } catch {
      // fall through to manual SQL path
    }
  }

  throw new SyncError(
    'SCHEMA_MISSING',
    'Your Supabase project has no Trakr tables yet. Run the setup SQL in the Supabase SQL editor, then press Sync again.',
    initSql,
  );
}

/**
 * Normalizes a batch of dirty local rows for PostgREST bulk upsert:
 * 1. Explicitly stamps `user_id` from the active session so mixed batches
 *    (already-synced rows with `user_id` + newly created local rows without `user_id`)
 *    never send `user_id: null` and trip Row-Level Security (`WITH CHECK (user_id = auth.uid())`).
 * 2. Ensures every object in the batch shares identical keys (PostgREST requirement).
 */
function prepareBatchForCloud(rows: SyncRow[], userId: string): Record<string, unknown>[] {
  const keySet = new Set<string>(['user_id']);
  const stripped = rows.map((row) => {
    const { _dirty, ...rest } = row;
    void _dirty;
    const copy: Record<string, unknown> = { ...rest, user_id: userId };
    for (const k of Object.keys(copy)) {
      if (copy[k] !== undefined) keySet.add(k);
    }
    return copy;
  });

  const keys = Array.from(keySet);
  return stripped.map((item) => {
    const normalized: Record<string, unknown> = {};
    for (const k of keys) {
      normalized[k] = item[k] === undefined ? null : item[k];
    }
    return normalized;
  });
}

async function getCursor(table: SyncTableName): Promise<string> {
  return (await db.meta.get(`cursor:${table}`))?.value ?? '1970-01-01T00:00:00.000Z';
}

async function pull(client: SupabaseClient): Promise<number> {
  let pulled = 0;
  for (const t of SYNC_TABLES) {
    let cursor = await getCursor(t);
    for (;;) {
      const { data, error } = await client
        .from(t)
        .select('*')
        .gt('updated_at', cursor)
        .order('updated_at', { ascending: true })
        .limit(PAGE);
      if (error) throw new SyncError('OTHER', `Pull failed on "${t}": ${error.message}`);
      const rows = (data ?? []) as CloudRow[];
      if (rows.length === 0) break;

      for (const remote of rows) {
        const local = await db[t].get(remote.id);
        // Last-write-wins: keep an unsynced local edit that is newer than the cloud copy
        if (local?._dirty === 1 && local.updated_at > remote.updated_at) continue;
        await db[t].put({ ...remote, _dirty: 0 });
        pulled++;
      }
      cursor = rows[rows.length - 1].updated_at;
      await db.meta.put({ key: `cursor:${t}`, value: cursor });
      if (rows.length < PAGE) break;
    }
  }
  return pulled;
}

async function push(client: SupabaseClient, userId: string): Promise<number> {
  let pushed = 0;
  for (const t of SYNC_TABLES) {
    const dirty = await db[t].where('_dirty').equals(1).toArray();
    for (let i = 0; i < dirty.length; i += 200) {
      const batch = dirty.slice(i, i + 200);
      const payload = prepareBatchForCloud(batch, userId);
      const { data, error } = await client
        .from(t)
        .upsert(payload, { onConflict: 'id' })
        .select();
      if (error) throw new SyncError('OTHER', `Push failed on "${t}": ${error.message}`);
      // Store server-assigned values (updated_at, user_id) and clear the dirty flag,
      // unless the row was edited again while the request was in flight.
      for (const saved of (data ?? []) as CloudRow[]) {
        const current = await db[t].get(saved.id);
        const sent = batch.find((b) => b.id === saved.id);
        if (current && sent && current.updated_at === sent.updated_at) {
          await db[t].put({ ...saved, _dirty: 0 });
        }
      }
      pushed += batch.length;
    }
  }
  return pushed;
}

/** Full sync: sign in -> make sure tables exist -> pull (LWW) -> push. */
export async function syncNow(cfg: CloudConfig): Promise<SyncResult> {
  const client = getClient(cfg);
  try {
    const userId = await ensureSession(client);
    const createdSchema = await ensureSchema(client, cfg);
    const pulled = await pull(client);
    const pushed = await push(client, userId);
    await db.meta.put({ key: 'lastSyncAt', value: new Date().toISOString() });
    return { pushed, pulled, createdSchema };
  } catch (e) {
    if (e instanceof SyncError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    throw new SyncError(/fetch|network/i.test(msg) ? 'NETWORK' : 'OTHER', msg);
  }
}
