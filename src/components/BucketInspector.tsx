import { useEffect, useState } from 'react';
import { allocationBreakdown, bucketAmount, formatPHP, round2 } from '../lib/finance';
import { addAllocation, removeAllocation, removeBucket, updateAllocation } from '../lib/repo';
import type { Allocation, Bucket, Source } from '../types/trakr';
import Icon from './Icon';
import { BottomSheet, Segmented, StackedBar } from './ui';

const COLORS = ['#0d9488', '#0284c7', '#4f46e5', '#d97706', '#e11d48', '#059669'];

interface Props {
  bucket: Bucket;
  hub: Source;
  allocations: Allocation[];
  canDeleteBucket: boolean;
  variant: 'desktop' | 'mobile';
  toast: (msg: string) => void;
  onDeleted?: () => void;
}

export default function BucketInspector({
  bucket,
  hub,
  allocations,
  canDeleteBucket,
  variant,
  toast,
  onDeleted,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [armedDeleteBucket, setArmedDeleteBucket] = useState(false);

  useEffect(() => {
    setArmedDeleteBucket(false);
  }, [bucket.id]);

  useEffect(() => {
    if (!armedDeleteBucket) return;
    const t = window.setTimeout(() => setArmedDeleteBucket(false), 2600);
    return () => window.clearTimeout(t);
  }, [armedDeleteBucket]);

  const total = bucketAmount(bucket, hub.balance);
  const { items, allocated, remaining } = allocationBreakdown(allocations, total);
  const over = remaining < -0.005;
  const assignedPct = total > 0 ? Math.round((allocated / total) * 100) : 0;

  async function toggleMode(item: Allocation & { peso: number }) {
    if (item.mode === 'percent') {
      await updateAllocation(item.id, { mode: 'fixed', value: item.peso });
    } else {
      const pct = total > 0 ? round2((item.value / total) * 100) : 0;
      await updateAllocation(item.id, { mode: 'percent', value: pct });
    }
  }

  async function handleDeleteBucket() {
    if (!armedDeleteBucket) {
      setArmedDeleteBucket(true);
      return;
    }
    await removeBucket(bucket.id);
    setArmedDeleteBucket(false);
    toast(`"${bucket.name}" removed`);
    onDeleted?.();
  }

  const isDesktop = variant === 'desktop';

  return (
    <>
      {isDesktop ? (
        <section className="glass-card inspector-card">
          <div style={{ flexShrink: 0 }}>
            <div className="row between" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 9, minWidth: 0 }}>
                <span style={{ width: 12, height: 12, borderRadius: 999, background: bucket.color, flexShrink: 0 }} />
                <h2 className="truncate" style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {bucket.name}
                </h2>
              </div>
              <div className="row" style={{ gap: 8, flexShrink: 0 }}>
                <span className="badge num nowrap" style={{ background: bucket.soft, color: bucket.color }}>
                  {Math.round(bucket.percent)}% of {hub.name}
                </span>
                {canDeleteBucket && (
                  <button
                    type="button"
                    className={`tx-card-del${armedDeleteBucket ? ' armed' : ''}`}
                    onClick={() => void handleDeleteBucket()}
                    title={armedDeleteBucket ? 'Click again to delete category' : `Delete ${bucket.name}`}
                  >
                    {armedDeleteBucket ? 'Delete?' : <Icon name="trash" size={14} />}
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, margin: '8px 0 12px' }}>
              <div className="num nowrap" style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.03em' }}>
                {formatPHP(total)}
              </div>
              <span className="muted small">Derived live from {hub.name}</span>
            </div>

            <StackedBar
              height={10}
              segments={items.map((i) => ({
                id: i.id,
                pct: total > 0 ? Math.min(100, (i.peso / total) * 100) : 0,
                color: i.color,
              }))}
            />

            <div className="row between small" style={{ margin: '9px 0 18px' }}>
              <span className="num" style={{ fontWeight: 500, color: over ? 'var(--amber)' : 'var(--text-secondary)' }}>
                {over ? `Over-allocated by ${formatPHP(-remaining)}` : `${formatPHP(Math.max(0, remaining))} unallocated`}
              </span>
              <span className="num" style={{ fontWeight: 600, color: over ? 'var(--amber)' : 'var(--emerald)' }}>
                {assignedPct}% assigned
              </span>
            </div>

            <h3 className="section-label" style={{ marginBottom: 10 }}>
              <span>Sub-Allocations</span>
              <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Toggle % or fixed ₱</span>
            </h3>
          </div>

          <div className="alloc-list soft-scroll">
            {items.length === 0 ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 28,
                  textAlign: 'center',
                  borderRadius: 16,
                  border: '1px dashed var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                }}
              >
                <p style={{ margin: '0 0 4px', fontSize: 13.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  No sub-goals inside {bucket.name}
                </p>
                <p className="muted small" style={{ margin: 0 }}>
                  Divide this category by percentage (%) or fixed peso (₱) targets anytime.
                </p>
              </div>
            ) : (
              items.map((i) => (
                <AllocationItem
                  key={i.id}
                  item={i}
                  total={total}
                  containerClass="alloc-row"
                  onToggleMode={() => void toggleMode(i)}
                />
              ))
            )}
          </div>

          <button
            type="button"
            className="glass-dashed"
            style={{ flexShrink: 0, width: '100%', padding: 12, fontSize: 12.5 }}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" size={15} /> Add Allocation to {bucket.name}
          </button>
        </section>
      ) : (
        <>
          <header className="screen-head sub-head">
            <h1>{bucket.name}</h1>
            {canDeleteBucket && (
              <button
                type="button"
                className={`tx-card-del${armedDeleteBucket ? ' armed' : ''}`}
                style={{ height: 34, minWidth: 34, borderRadius: 12, background: armedDeleteBucket ? 'var(--rose-soft)' : 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}
                onClick={() => void handleDeleteBucket()}
                aria-label={`Delete ${bucket.name}`}
              >
                {armedDeleteBucket ? 'Delete?' : <Icon name="trash" size={14} />}
              </button>
            )}
          </header>

          <section className="glass-hero">
            <div className="row between small muted">
              <span>Virtual Category Balance</span>
              <span>Derived live</span>
            </div>
            <div className="num nowrap" style={{ fontSize: 30, fontWeight: 700, margin: '6px 0 14px' }}>
              {formatPHP(total)}
            </div>
            <StackedBar
              height={10}
              segments={items.map((i) => ({
                id: i.id,
                pct: total > 0 ? Math.min(100, (i.peso / total) * 100) : 0,
                color: i.color,
              }))}
            />
            <div className="row between small" style={{ marginTop: 10 }}>
              <span className="num" style={{ fontWeight: 500, color: over ? 'var(--amber)' : 'var(--text-secondary)' }}>
                {over ? `Over-allocated by ${formatPHP(-remaining)}` : `${formatPHP(Math.max(0, remaining))} unallocated`}
              </span>
              <span className="num" style={{ fontWeight: 600, color: over ? 'var(--amber)' : 'var(--emerald)' }}>
                {assignedPct}% assigned
              </span>
            </div>
          </section>

          <section>
            <h2 className="section-label">
              <span>Allocations</span>
              <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>% or fixed ₱</span>
            </h2>
            <div className="list">
              {items.map((i) => (
                <AllocationItem
                  key={i.id}
                  item={i}
                  total={total}
                  containerClass="glass-card"
                  onToggleMode={() => void toggleMode(i)}
                />
              ))}
              {items.length === 0 && (
                <div className="glass-card muted small" style={{ textAlign: 'center', padding: '20px 14px' }}>
                  No sub-allocations in {bucket.name} yet. Tap below to divide it by % or fixed ₱.
                </div>
              )}
            </div>

            <button
              type="button"
              className="glass-dashed"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" size={14} /> Add Allocation
            </button>
          </section>
        </>
      )}

      {adding && (
        <AllocationSheet
          bucketName={bucket.name}
          onClose={() => setAdding(false)}
          onSave={async (a) => {
            await addAllocation({ bucketId: bucket.id, ...a });
            setAdding(false);
            toast(`${a.name} added to ${bucket.name}`);
          }}
        />
      )}
    </>
  );
}

function AllocationItem({
  item,
  total,
  containerClass,
  onToggleMode,
}: {
  item: Allocation & { peso: number };
  total: number;
  containerClass: string;
  onToggleMode: () => void;
}) {
  const effPct = total > 0 ? Math.round((item.peso / total) * 100) : 0;
  return (
    <div className={containerClass}>
      <div className="row between" style={{ marginBottom: 10 }}>
        <div className="row" style={{ gap: 8, minWidth: 0 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: item.color, flexShrink: 0 }} />
          <span className="source-title truncate" style={{ fontSize: 14.5 }}>{item.name}</span>
        </div>
        <span className="num nowrap" style={{ fontWeight: 700, fontSize: 16 }}>
          {formatPHP(item.peso)}
        </span>
      </div>

      <div className="row between hair">
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="pill"
            style={{ fontWeight: 700, padding: '5px 11px' }}
            title="Switch between % and ₱"
            onClick={onToggleMode}
          >
            {item.mode === 'percent' ? '%' : '₱'}
          </button>
          <input
            key={`${item.id}-${item.mode}-${item.value}`}
            className="field num"
            style={{ width: 94, height: 32, padding: '0 10px', fontSize: 12.5, fontWeight: 600 }}
            type="number"
            step="0.01"
            min="0"
            defaultValue={item.value}
            onBlur={(e) => {
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= 0 && v !== item.value) {
                void updateAllocation(item.id, { value: v });
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
          <span className="muted small num nowrap">
            {item.mode === 'percent' ? 'of category' : `(${effPct}%)`}
          </span>
        </div>
        <button
          type="button"
          className="tx-card-del"
          aria-label={`Remove ${item.name}`}
          onClick={() => void removeAllocation(item.id)}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
    </div>
  );
}

function AllocationSheet({
  bucketName,
  onClose,
  onSave,
}: {
  bucketName: string;
  onClose: () => void;
  onSave: (a: { name: string; mode: 'percent' | 'fixed'; value: number; color: string }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const n = parseFloat(value);
  const valid = name.trim() !== '' && Number.isFinite(n) && n > 0 && (mode === 'fixed' || n <= 100);

  return (
    <BottomSheet title={`Add Goal to ${bucketName}`} onClose={onClose}>
      <div className="form">
        <div>
          <label className="form-label" htmlFor="alloc-name">Destination / Sub-Goal</label>
          <input
            id="alloc-name"
            autoFocus
            className="field"
            placeholder="e.g., Japan, Laptop, Clinic"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'percent', label: 'Percent %' },
            { value: 'fixed', label: 'Fixed ₱' },
          ]}
        />
        <div>
          <label className="form-label" htmlFor="alloc-val">
            {mode === 'percent' ? 'Percentage of Category (1–100)' : 'Fixed Amount (₱)'}
          </label>
          <input
            id="alloc-val"
            className="field num"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder={mode === 'percent' ? '25' : '500'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <div>
          <span className="form-label">Accent Color</span>
          <div className="pills">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setColor(c)}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 99,
                  background: c,
                  outline: color === c ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
        <button
          type="button"
          className="cta"
          disabled={!valid}
          onClick={() => void onSave({ name, mode, value: n, color })}
        >
          Add Allocation
        </button>
      </div>
    </BottomSheet>
  );
}
