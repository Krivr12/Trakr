import { db, deleteLocal, newId, saveLocal, SYNC_TABLES } from './db';
import { round2 } from './finance';

/** First-run starter data (local only). Upgrades bare test DBs lacking buckets/presets too. */
let seeding: Promise<void> | null = null;

export function ensureSeed(): Promise<void> {
  seeding ??= (async () => {
    const seededFlag = await db.meta.get('seeded');
    if (seededFlag) return;
    const [bucketCount, qaCount] = await Promise.all([
      db.savings_buckets.filter((r) => !r.deleted_at).count(),
      db.quick_actions.filter((r) => !r.deleted_at).count(),
    ]);
    if (bucketCount > 0 && qaCount > 0) {
      await db.meta.put({ key: 'seeded', value: '1' });
      return;
    }

    const existingSources = await db.sources.filter((r) => !r.deleted_at).toArray();
    const byName = (n: string) => existingSources.find((s) => String(s.name).toLowerCase() === n.toLowerCase());
    const hasExistingTxs = (await db.transactions.filter((r) => !r.deleted_at).count()) > 0;

    const ids = {
      cash: byName('Cash')?.id ?? newId(),
      maya: byName('Maya')?.id ?? newId(),
      maribank: byName('MariBank')?.id ?? newId(),
      gcash: byName('GCash')?.id ?? newId(),
    };

    // Opening balances chosen so starter transactions yield 1,845 / 10,000 / 12,450 / 800 (Total ₱25,095.00).
    const starterSources = [
      { id: ids.cash, name: 'Cash', role: 'On Hand', icon: 'wallet', accent: 'amber', opening: hasExistingTxs ? 1845 : 1915, hub: false, carousel: true },
      { id: ids.maya, name: 'Maya', role: 'Savings Hub', icon: 'vault', accent: 'teal', opening: hasExistingTxs ? 10000 : 7500, hub: true, carousel: true },
      { id: ids.maribank, name: 'MariBank', role: 'Main / Payroll', icon: 'bank', accent: 'orange', opening: hasExistingTxs ? 12450 : 14950, hub: false, carousel: true },
      { id: ids.gcash, name: 'GCash', role: 'Backup', icon: 'phone', accent: 'sky', opening: hasExistingTxs ? 800 : 899, hub: false, carousel: false },
    ];

    for (const [i, s] of starterSources.entries()) {
      await saveLocal('sources', {
        id: s.id,
        name: s.name,
        role: s.role,
        icon: s.icon,
        accent_token: `var(--${s.accent})`,
        accent_soft_token: `var(--${s.accent}-soft)`,
        balance: s.opening,
        is_savings_hub: s.hub,
        show_in_carousel: s.carousel,
        sort_order: i + 1,
      });
    }

    const qIds = { q1: newId(), q2: newId(), q3: newId(), q4: newId(), q5: newId(), q6: newId() };
    if (qaCount === 0) {
      const quick = [
        [qIds.q1, 'Commute Fare', -70, ids.cash, 'bus'],
        [qIds.q2, 'Jeep / MRT', -35, ids.cash, 'route'],
        [qIds.q3, 'Coffee / Drink', -120, ids.cash, 'coffee'],
        [qIds.q4, 'Post-Run Meal', -150, ids.gcash, 'utensils'],
        [qIds.q5, 'Transfer to Maya', 2500, ids.maya, 'vault'],
        [qIds.q6, 'Allowance / Pay', 5000, ids.maribank, 'arrowDownLeft'],
      ] as const;
      for (const [i, q] of quick.entries()) {
        await saveLocal('quick_actions', { id: q[0], label: q[1], amount: q[2], source_id: q[3], icon: q[4], sort_order: i + 1 });
      }
    }

    if (!hasExistingTxs) {
      const now = Date.now();
      const yesterday = new Date(now - 86400000).toISOString();
      const fewMinsAgo = new Date(now - 120000).toISOString();
      const starterTxs = [
        { source_id: ids.cash, quick_action_id: qIds.q1, label: 'Commute Fare', amount: -70, created_at: fewMinsAgo },
        { source_id: ids.maya, quick_action_id: qIds.q5, label: 'Transfer from MariBank', amount: 2500, created_at: fewMinsAgo },
        { source_id: ids.maribank, quick_action_id: null, label: 'Transfer to Maya', amount: -2500, created_at: fewMinsAgo },
        { source_id: ids.gcash, quick_action_id: null, label: 'Load / Data Promo', amount: -99, created_at: yesterday },
      ];
      for (const tx of starterTxs) {
        await saveLocal('transactions', { id: newId(), ...tx });
      }
    }

    if (bucketCount === 0) {
      const buckets = [
        ['Emergency Funds', 40, '#22c55e', 'var(--teal-soft)', 'Unallocated · Ready', true],
        ['Travel Funds', 40, '#2563eb', 'var(--sky-soft)', 'Drill-down enabled', true],
        ['Savings', 10, '#4f46e5', 'var(--indigo-soft)', 'Long-term reserve', true],
        ['Wants', 10, '#f97316', 'var(--orange-soft)', 'Guilt-free spend', true],
      ] as const;
      for (const [i, b] of buckets.entries()) {
        const id = newId();
        await saveLocal('savings_buckets', {
          id,
          backing_source_id: ids.maya,
          name: b[0],
          percent: b[1],
          color_hex: b[2],
          soft_token: b[3],
          subtext: b[4],
          has_drilldown: b[5],
          sort_order: i + 1,
        });
        if (b[0] === 'Travel Funds') {
          await saveLocal('bucket_allocations', { id: newId(), bucket_id: id, name: 'Vietnam', mode: 'percent', value: 20, color_hex: '#22c55e', sort_order: 1 });
          await saveLocal('bucket_allocations', { id: newId(), bucket_id: id, name: 'Japan', mode: 'percent', value: 80, color_hex: '#2563eb', sort_order: 2 });
        }
      }
    }

    await db.meta.put({ key: 'seeded', value: '1' });
  })();
  return seeding;
}

/** Local equivalent of the cloud log_transaction RPC: an immutable ledger insert. */
export async function logTransaction(input: {
  sourceId: string;
  label: string;
  amount: number;
  quickActionId?: string;
}): Promise<void> {
  const amount = round2(input.amount);
  if (!Number.isFinite(amount) || amount === 0) throw new Error('Amount must be a non-zero number');
  await saveLocal('transactions', {
    id: newId(),
    source_id: input.sourceId,
    quick_action_id: input.quickActionId ?? null,
    label: input.label.trim() || (amount < 0 ? 'Expense' : 'Deposit'),
    amount,
  });
}

/** Adjusts a source to an exact target balance via a ledger adjustment entry so sync stays conflict-free. */
export async function setSourceTargetBalance(sourceId: string, currentBalance: number, targetBalance: number): Promise<void> {
  const delta = round2(targetBalance - currentBalance);
  if (Math.abs(delta) < 0.005) return;
  await logTransaction({ sourceId, label: 'Balance Adjustment', amount: delta });
}

export async function addQuickAction(input: { label: string; amount: number; sourceId: string; icon: string }): Promise<void> {
  const sortOrder = (await db.quick_actions.count()) + 1;
  await saveLocal('quick_actions', {
    id: newId(),
    label: input.label.trim(),
    amount: round2(input.amount),
    source_id: input.sourceId,
    icon: input.icon,
    sort_order: sortOrder,
  });
}

export const removeQuickAction = (id: string) => deleteLocal('quick_actions', id);
export const removeTransaction = (id: string) => deleteLocal('transactions', id);
export const removeAllocation = (id: string) => deleteLocal('bucket_allocations', id);

export async function addBucket(input: {
  backingSourceId: string;
  name: string;
  percent: number;
  color: string;
  soft: string;
  subtext: string;
}): Promise<string> {
  const id = newId();
  const sortOrder = (await db.savings_buckets.count()) + 1;
  await saveLocal('savings_buckets', {
    id,
    backing_source_id: input.backingSourceId,
    name: input.name.trim(),
    percent: round2(Math.max(0, Math.min(100, input.percent))),
    color_hex: input.color,
    soft_token: input.soft,
    subtext: input.subtext.trim() || 'Tap to divide',
    has_drilldown: true,
    sort_order: sortOrder,
  });
  return id;
}

export async function removeBucket(bucketId: string): Promise<void> {
  const children = await db.bucket_allocations.where('bucket_id').equals(bucketId).toArray();
  for (const child of children) {
    if (!child.deleted_at) await deleteLocal('bucket_allocations', child.id);
  }
  await deleteLocal('savings_buckets', bucketId);
}

/** Atomic, validated split update (must total exactly 100%). */
export async function saveSplits(splits: { id: string; percent: number }[]): Promise<void> {
  const total = round2(splits.reduce((s, x) => s + x.percent, 0));
  if (Math.abs(total - 100) > 0.005) throw new Error(`Splits must total 100% (got ${total}%)`);
  if (splits.some((s) => s.percent < 0 || s.percent > 100)) throw new Error('Each percent must be 0-100');
  await db.transaction('rw', db.savings_buckets, async () => {
    for (const s of splits) await saveLocal('savings_buckets', { id: s.id, percent: round2(s.percent) });
  });
}

export async function addAllocation(input: {
  bucketId: string;
  name: string;
  mode: 'percent' | 'fixed';
  value: number;
  color: string;
}): Promise<void> {
  const sortOrder = (await db.bucket_allocations.where('bucket_id').equals(input.bucketId).count()) + 1;
  await saveLocal('bucket_allocations', {
    id: newId(),
    bucket_id: input.bucketId,
    name: input.name.trim(),
    mode: input.mode,
    value: round2(input.value),
    color_hex: input.color,
    sort_order: sortOrder,
  });
}

export async function updateAllocation(id: string, patch: { mode?: 'percent' | 'fixed'; value?: number }): Promise<void> {
  const next: { id: string; mode?: string; value?: number } = { id };
  if (patch.mode) next.mode = patch.mode;
  if (patch.value !== undefined && Number.isFinite(patch.value) && patch.value >= 0) {
    next.value = round2(patch.value);
  }
  await saveLocal('bucket_allocations', next);
}

/** Resets local state to the ₱25,095.00 starter dataset (tombstoning existing rows if ever synced). */
export async function resetStarterData(): Promise<void> {
  const hadSync = Boolean(await db.meta.get('lastSyncAt'));
  if (hadSync) {
    for (const table of SYNC_TABLES) {
      const liveRows = await db[table].filter((r) => !r.deleted_at).toArray();
      for (const row of liveRows) await deleteLocal(table, row.id);
    }
  } else {
    for (const table of SYNC_TABLES) await db[table].clear();
  }
  await db.meta.delete('seeded');
  seeding = null;
  await ensureSeed();
}

/**
 * Deletes all transactions, categories, sub-allocations, and quick actions,
 * and zeroes out the 4 sources (with updated solid theme colors) so the user
 * can start fresh with personal data. Tombstones are preserved for Supabase sync.
 */
export async function clearAllPersonalData(): Promise<void> {
  const tablesToClear = ['transactions', 'quick_actions', 'bucket_allocations', 'savings_buckets'] as const;
  for (const table of tablesToClear) {
    const liveRows = await db[table].filter((r) => !r.deleted_at).toArray();
    for (const row of liveRows) await deleteLocal(table, row.id);
  }

  const liveSources = await db.sources.filter((r) => !r.deleted_at).toArray();
  const colorMap: Record<string, { accent: string; soft: string }> = {
    cash: { accent: 'var(--amber)', soft: 'var(--amber-soft)' },
    maya: { accent: 'var(--teal)', soft: 'var(--teal-soft)' },
    maribank: { accent: 'var(--orange)', soft: 'var(--orange-soft)' },
    gcash: { accent: 'var(--sky)', soft: 'var(--sky-soft)' },
  };
  for (const s of liveSources) {
    const key = String(s.name ?? '').trim().toLowerCase();
    const mapped = colorMap[key];
    await saveLocal('sources', {
      id: s.id,
      balance: 0,
      ...(mapped ? { accent_token: mapped.accent, accent_soft_token: mapped.soft } : {}),
    });
  }
  await db.meta.put({ key: 'seeded', value: '1' });
}

export { SYNC_TABLES };
