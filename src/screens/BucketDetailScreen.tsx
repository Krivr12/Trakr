import { useState, type ReactNode } from 'react';
import Icon from '../components/Icon';
import { BottomSheet, Segmented, StackedBar } from '../components/ui';
import { allocationBreakdown, bucketAmount, formatPHP, round2 } from '../lib/finance';
import { addAllocation, removeAllocation, updateAllocation } from '../lib/repo';
import type { Allocation, TrakrData } from '../types/trakr';

const COLORS = ['#0d9488', '#0284c7', '#4f46e5', '#d97706', '#e11d48', '#059669'];

interface Props {
  data: TrakrData;
  bucketId: string;
  controls: ReactNode;
  toast: (message: string) => void;
  onBack: () => void;
}

export default function BucketDetailScreen({ data, bucketId, controls, toast, onBack }: Props) {
  const [adding, setAdding] = useState(false);
  const bucket = data.buckets.find((b) => b.id === bucketId);
  const hub = data.sources.find((s) => s.id === bucket?.backingSourceId);

  if (!bucket || !hub) {
    return (
      <div className="screen">
        <button className="link-btn" onClick={onBack}><Icon name="chevronLeft" size={14} /> Savings</button>
        <p className="muted">Bucket not found.</p>
      </div>
    );
  }

  const total = bucketAmount(bucket, hub.balance);
  const { items, allocated, remaining } = allocationBreakdown(
    data.allocations.filter((a) => a.bucketId === bucket.id),
    total,
  );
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

  return (
    <div className="screen">
      <div className="row between">
        <button className="link-btn" style={{ fontSize: 13 }} onClick={onBack}>
          <Icon name="chevronLeft" size={15} /> Savings
        </button>
        <div className="row" style={{ gap: 8 }}>
          <span className="badge num nowrap" style={{ background: 'var(--sky-soft)', color: 'var(--sky)' }}>
            {bucket.percent}% of {hub.name}
          </span>
          {controls}
        </div>
      </div>

      <header className="screen-head sub-head">
        <h1>{bucket.name}</h1>
      </header>

      <section className="glass-hero">
        <div className="row between small muted">
          <span>Virtual Bucket Balance</span>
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
          {items.map((i) => {
            const effPct = total > 0 ? Math.round((i.peso / total) * 100) : 0;
            return (
              <div key={i.id} className="glass-card">
                <div className="row between" style={{ marginBottom: 10 }}>
                  <div className="row" style={{ gap: 8, minWidth: 0 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 99, background: i.color, flexShrink: 0 }} />
                    <span className="source-title nowrap">{i.name}</span>
                  </div>
                  <span className="num nowrap" style={{ fontWeight: 700, fontSize: 15.5 }}>
                    {formatPHP(i.peso)}
                  </span>
                </div>

                <div className="row between hair">
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      className="pill"
                      style={{ fontWeight: 700, padding: '5px 10px' }}
                      title="Switch between % and ₱"
                      onClick={() => void toggleMode(i)}
                    >
                      {i.mode === 'percent' ? '%' : '₱'}
                    </button>
                    <input
                      key={`${i.id}-${i.mode}-${i.value}`}
                      className="field num"
                      style={{ width: 88, height: 32, padding: '0 10px', fontSize: 12.5, fontWeight: 600 }}
                      type="number"
                      step="0.01"
                      min="0"
                      defaultValue={i.value}
                      onBlur={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v) && v >= 0 && v !== i.value) {
                          void updateAllocation(i.id, { value: v });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                    />
                    <span className="muted small num">
                      {i.mode === 'percent' ? 'of bucket' : `(${effPct}%)`}
                    </span>
                  </div>
                  <button className="muted" aria-label={`Remove ${i.name}`} onClick={() => void removeAllocation(i.id)}>
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="muted small">No allocations yet.</p>}
        </div>

        <button
          className="glass-dashed"
          style={{ width: '100%', marginTop: 12, cursor: 'pointer' }}
          onClick={() => setAdding(true)}
        >
          <Icon name="plus" size={14} /> Add Allocation
        </button>
      </section>

      {adding && (
        <AllocationSheet
          onClose={() => setAdding(false)}
          onSave={async (a) => {
            await addAllocation({ bucketId: bucket.id, ...a });
            setAdding(false);
            toast(`${a.name} added`);
          }}
        />
      )}
    </div>
  );
}

function AllocationSheet({
  onClose,
  onSave,
}: {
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
    <BottomSheet title="Add Travel Goal" onClose={onClose}>
      <div className="form">
        <input className="field" placeholder="Destination / Goal (e.g., Siargao)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'percent', label: 'Percent %' },
            { value: 'fixed', label: 'Fixed ₱' },
          ]}
        />
        <input className="field num" type="number" step="0.01" min="0" inputMode="decimal" placeholder={mode === 'percent' ? 'Percent (1–100)' : '₱ Amount'} value={value} onChange={(e) => setValue(e.target.value)} />
        <div className="pills">
          {COLORS.map((c) => (
            <button
              key={c}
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
        <button className="cta" style={{ borderRadius: 999 }} disabled={!valid} onClick={() => void onSave({ name, mode, value: n, color })}>
          Add Allocation
        </button>
      </div>
    </BottomSheet>
  );
}
