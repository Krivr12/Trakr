import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import initSql from '../../sql/init.sql?raw';
import { db, SYNC_TABLES, type CloudRow, type SyncRow, type SyncTableName } from './db';

export type SyncErrorCode =
  | 'NOT_CONFIGURED' // no Supabase URL / key provided
  | 'AUTH' // not signed in or invalid credentials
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

export interface CloudUser {
  id: string;
  email: string | null;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  createdSchema: boolean;
}

const PAGE = 1000;
const MISSING_CODES = new Set(['42P01', '42703', 'PGRST205', 'PGRST204']);

let cached: { key: string; client: SupabaseClient } | null = null;

export function isCloudConfigured(cfg: CloudConfig): boolean {
  return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
}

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

export async function getCloudUser(cfg: CloudConfig): Promise<CloudUser | null> {
  if (!isCloudConfigured(cfg)) return null;
  const client = getClient(cfg);
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  if (!user?.id) return null;
  return { id: user.id, email: user.email ?? null };
}

export async function signInWithEmail(cfg: CloudConfig, email: string, password: string): Promise<CloudUser> {
  const client = getClient(cfg);
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user?.id) {
    throw new SyncError('AUTH', error?.message ?? 'Sign in failed.');
  }
  return { id: data.user.id, email: data.user.email ?? null };
}

export async function signUpWithEmail(cfg: CloudConfig, email: string, password: string): Promise<{ user: CloudUser | null; needsConfirm: boolean }> {
  const client = getClient(cfg);
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw new SyncError('AUTH', error.message);
  if (data.session?.user?.id) {
    return { user: { id: data.session.user.id, email: data.session.user.email ?? null }, needsConfirm: false };
  }
  return { user: null, needsConfirm: true };
}

export async function signOutCloud(cfg: CloudConfig): Promise<void> {
  if (!isCloudConfigured(cfg)) return;
  const client = getClient(cfg);
  await client.auth.signOut();
}

async function requireSession(client: SupabaseClient): Promise<string> {
  const { data } = await client.auth.getSession();
  if (!data.session?.user?.id) {
    throw new SyncError('AUTH', 'Sign in with your email to sync across devices.');
  }
  return data.session.user.id;
}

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

async function ensureSchema(client: SupabaseClient, cfg: CloudConfig): Promise<boolean> {
  if (await schemaReady(client)) return false;

  if (cfg.bootstrapEndpoint) {
    try {
      const res = await fetch(cfg.bootstrapEndpoint, { method: 'POST' });
      if (res.ok) {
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

async function pullInternal(client: SupabaseClient): Promise<number> {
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

async function pushInternal(client: SupabaseClient, userId: string): Promise<number> {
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

function wrapError(e: unknown): never {
  if (e instanceof SyncError) throw e;
  const msg = e instanceof Error ? e.message : String(e);
  throw new SyncError(/fetch|network/i.test(msg) ? 'NETWORK' : 'OTHER', msg);
}

/** Git-style Pull: fetch latest changes from Supabase into local IndexedDB. */
export async function pullFromCloud(cfg: CloudConfig): Promise<SyncResult> {
  const client = getClient(cfg);
  try {
    await requireSession(client);
    const createdSchema = await ensureSchema(client, cfg);
    const pulled = await pullInternal(client);
    await db.meta.put({ key: 'lastSyncAt', value: new Date().toISOString() });
    return { pushed: 0, pulled, createdSchema };
  } catch (e) {
    wrapError(e);
  }
}

/** Git-style Push: upload local dirty changes to Supabase. */
export async function pushToCloud(cfg: CloudConfig): Promise<SyncResult> {
  const client = getClient(cfg);
  try {
    const userId = await requireSession(client);
    const createdSchema = await ensureSchema(client, cfg);
    const pushed = await pushInternal(client, userId);
    await db.meta.put({ key: 'lastSyncAt', value: new Date().toISOString() });
    return { pushed, pulled: 0, createdSchema };
  } catch (e) {
    wrapError(e);
  }
}

/** Two-way Sync: pull latest from cloud (LWW), then push local edits. */
export async function syncNow(cfg: CloudConfig): Promise<SyncResult> {
  const client = getClient(cfg);
  try {
    const userId = await requireSession(client);
    const createdSchema = await ensureSchema(client, cfg);
    const pulled = await pullInternal(client);
    const pushed = await pushInternal(client, userId);
    await db.meta.put({ key: 'lastSyncAt', value: new Date().toISOString() });
    return { pushed, pulled, createdSchema };
  } catch (e) {
    wrapError(e);
  }
}

/**
 * Git-style `reset --hard`: wipes local IndexedDB and cursors, then pulls
 * an exact fresh copy from Supabase. Ideal when setting up a second device.
 */
export async function forcePullFromCloud(cfg: CloudConfig): Promise<SyncResult> {
  const client = getClient(cfg);
  try {
    await requireSession(client);
    const createdSchema = await ensureSchema(client, cfg);
    for (const t of SYNC_TABLES) {
      await db[t].clear();
      await db.meta.delete(`cursor:${t}`);
    }
    const pulled = await pullInternal(client);
    await db.meta.put({ key: 'seeded', value: '1' });
    await db.meta.put({ key: 'lastSyncAt', value: new Date().toISOString() });
    return { pushed: 0, pulled, createdSchema };
  } catch (e) {
    wrapError(e);
  }
}
