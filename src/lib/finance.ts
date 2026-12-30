import type { Allocation, Bucket, Source, Tx } from '../types/trakr';

const nf = (min: number, max: number) => ({ minimumFractionDigits: min, maximumFractionDigits: max });

/** Full format: always 2 decimals (₱25,095.00, -₱70.00, +₱2,500.00). */
export function formatPHP(amount: number, showSign = false): string {
  const abs = Math.abs(amount).toLocaleString('en-PH', nf(2, 2));
  if (amount < 0) return `-₱${abs}`;
  return showSign && amount > 0 ? `+₱${abs}` : `₱${abs}`;
}

/** Compact format: omits .00 for whole numbers. */
export function formatPHPCompact(amount: number, showSign = false): string {
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  const abs = Math.abs(amount).toLocaleString('en-PH', whole ? nf(0, 0) : nf(2, 2));
  if (amount < 0) return `-₱${abs}`;
  return showSign && amount > 0 ? `+₱${abs}` : `₱${abs}`;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function relativeTime(iso: string): string {
  const then = new Date(iso);
  const now = new Date();
  const mins = Math.floor((now.getTime() - then.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const sameDay = then.toDateString() === now.toDateString();
  if (sameDay) return 'Today';
  const yesterday = new Date(now.getTime() - 86400000);
  if (then.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return then.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

export function formatTxDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatAxisTick(val: number): string {
  if (val <= 0) return '₱0';
  if (val >= 1000) {
    const k = val / 1000;
    return `₱${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₱${Math.round(val)}`;
}

export function isTransferLabel(label: string): boolean {
  return /\btransfer\b/i.test(label);
}

export function sourceTintClass(accent: string): string {
  if (accent.includes('amber')) return 'tint-cash';
  if (accent.includes('teal')) return 'tint-maya';
  if (accent.includes('orange')) return 'tint-maribank';
  if (accent.includes('sky') || accent.includes('indigo')) return 'tint-gcash';
  return 'tint-gcash';
}

export function totalBalance(sources: Source[]): number {
  return round2(sources.reduce((sum, s) => sum + s.balance, 0));
}

export function todayNet(txs: Tx[]): number {
  const today = new Date().toDateString();
  return round2(txs.filter((t) => new Date(t.at).toDateString() === today).reduce((s, t) => s + t.amount, 0));
}

/** Bucket peso amount is derived from the backing hub balance; never stored. */
export function bucketAmount(bucket: Bucket, hubBalance: number): number {
  return round2((Math.max(hubBalance, 0) * bucket.percent) / 100);
}

export function allocationBreakdown(allocs: Allocation[], bucketTotal: number) {
  const items = allocs.map((a) => {
    const peso = a.mode === 'percent' ? (bucketTotal * a.value) / 100 : a.value;
    return { ...a, peso: round2(peso) };
  });
  const allocated = round2(items.reduce((s, i) => s + i.peso, 0));
  return { items, allocated, remaining: round2(bucketTotal - allocated) };
}
