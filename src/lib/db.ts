import Dexie, { type Table } from 'dexie';

/** Tables that are mirrored between the local DB and Supabase (FK-safe order). */
export const SYNC_TABLES = [
  'sources',
  'quick_actions',
  'transactions',
  'savings_buckets',
  'bucket_allocations',
  'app_settings',
] as const;

export type SyncTableName = (typeof SYNC_TABLES)[number];

/**
 * Every synced row carries the same bookkeeping fields. The rest of the
 * columns mirror the Postgres schema in sql/init.sql.
 *  - _dirty: 1 = changed locally and not yet pushed to the cloud
 *  - deleted_at: soft-delete tombstone (so deletes can sync)
 */
export interface CloudRow {
  id: string;
  updated_at: string;
  deleted_at: string | null;
  [column: string]: unknown;
}

export interface SyncRow extends CloudRow {
  _dirty: 0 | 1;
}

export interface MetaRow {
  key: string;
  value: string;
}

class TrakrDB extends Dexie {
  sources!: Table<SyncRow, string>;
  quick_actions!: Table<SyncRow, string>;
  transactions!: Table<SyncRow, string>;
  savings_buckets!: Table<SyncRow, string>;
  bucket_allocations!: Table<SyncRow, string>;
  app_settings!: Table<SyncRow, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('trakr');
    const idx = 'id, updated_at, _dirty, deleted_at';
    this.version(1).stores({
      sources: idx,
      quick_actions: `${idx}, source_id`,
      transactions: `${idx}, source_id, created_at`,
      savings_buckets: idx,
      bucket_allocations: `${idx}, bucket_id`,
      app_settings: `${idx}, key`,
      meta: 'key',
    });
  }
}

export const db = new TrakrDB();

export function newId(): string {
  return crypto.randomUUID();
}

/** Insert or update a row locally and flag it for the next sync. */
export async function saveLocal(
  table: SyncTableName,
  row: { id: string; deleted_at?: string | null; [column: string]: unknown },
): Promise<SyncRow> {
  const existing = await db[table].get(row.id);
  const next: SyncRow = {
    created_at: new Date().toISOString(),
    ...existing,
    ...row,
    deleted_at: row.deleted_at ?? existing?.deleted_at ?? null,
    updated_at: new Date().toISOString(),
    _dirty: 1,
  };
  await db[table].put(next);
  return next;
}

/** Soft delete: keeps a tombstone so the deletion syncs to other devices. */
export async function deleteLocal(table: SyncTableName, id: string): Promise<void> {
  const existing = await db[table].get(id);
  if (!existing) return;
  await db[table].put({
    ...existing,
    deleted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    _dirty: 1,
  });
}

export async function countDirty(): Promise<number> {
  let total = 0;
  for (const t of SYNC_TABLES) total += await db[t].where('_dirty').equals(1).count();
  return total;
}
