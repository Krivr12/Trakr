import { useLiveQuery } from 'dexie-react-hooks';
import { db, type SyncRow } from '../lib/db';
import { round2, sortSources } from '../lib/finance';
import type { Allocation, Bucket, QuickAction, Source, TrakrData, Tx } from '../types/trakr';

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const live = (r: SyncRow) => !r.deleted_at;
const byOrder = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder;

const EMPTY: TrakrData = { sources: [], quickActions: [], transactions: [], buckets: [], allocations: [] };

/** Reactive, derived view of the local database (re-renders on any local change). */
export function useTrakrData(): { data: TrakrData; loading: boolean } {
  const data = useLiveQuery(async (): Promise<TrakrData> => {
    const [s, q, t, b, a] = await Promise.all([
      db.sources.toArray(),
      db.quick_actions.toArray(),
      db.transactions.toArray(),
      db.savings_buckets.toArray(),
      db.bucket_allocations.toArray(),
    ]);

    const transactions: Tx[] = t
      .filter(live)
      .map((r) => ({ id: r.id, sourceId: str(r.source_id), label: str(r.label), amount: num(r.amount), at: str(r.created_at, r.updated_at) }))
      .sort((x, y) => y.at.localeCompare(x.at));

    const sources: Source[] = sortSources(
      s
        .filter(live)
        .map((r) => {
          const own = transactions.filter((x) => x.sourceId === r.id);
          const latest = own[0];
          const opening = num(r.balance);
          const name = str(r.name);
          const lower = name.trim().toLowerCase();
          const defaultAccent =
            lower === 'maribank'
              ? { a: 'var(--orange)', s: 'var(--orange-soft)' }
              : lower === 'gcash'
                ? { a: 'var(--sky)', s: 'var(--sky-soft)' }
                : null;
          return {
            id: r.id,
            name,
            role: str(r.role),
            icon: str(r.icon, 'wallet'),
            accent: defaultAccent ? defaultAccent.a : str(r.accent_token, 'var(--sky)'),
            accentSoft: defaultAccent ? defaultAccent.s : str(r.accent_soft_token, 'var(--sky-soft)'),
            opening,
            balance: round2(opening + own.reduce((sum, x) => sum + x.amount, 0)),
            isHub: r.is_savings_hub === true,
            showInCarousel: true,
            sortOrder: num(r.sort_order),
            latestTx: latest ? { label: latest.label, amount: latest.amount, at: latest.at } : null,
          };
        }),
    );

    const quickActions: QuickAction[] = q
      .filter(live)
      .map((r) => ({ id: r.id, label: str(r.label), amount: num(r.amount), sourceId: str(r.source_id), icon: str(r.icon, 'wallet'), sortOrder: num(r.sort_order) }))
      .sort(byOrder);

    const buckets: Bucket[] = b
      .filter(live)
      .map((r) => ({
        id: r.id,
        backingSourceId: str(r.backing_source_id),
        name: str(r.name),
        percent: num(r.percent),
        color: str(r.color_hex, '#0284c7'),
        soft: str(r.soft_token, 'var(--sky-soft)'),
        subtext: str(r.subtext),
        hasDrilldown: r.has_drilldown === true,
        sortOrder: num(r.sort_order),
      }))
      .sort(byOrder);

    const allocations: Allocation[] = a
      .filter(live)
      .map((r) => ({
        id: r.id,
        bucketId: str(r.bucket_id),
        name: str(r.name),
        mode: r.mode === 'fixed' ? ('fixed' as const) : ('percent' as const),
        value: num(r.value),
        color: str(r.color_hex, '#0d9488'),
        sortOrder: num(r.sort_order),
      }))
      .sort(byOrder);

    return { sources, quickActions, transactions, buckets, allocations };
  }, []);

  return { data: data ?? EMPTY, loading: data === undefined };
}
