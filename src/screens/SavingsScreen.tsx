import { useState, type ReactNode } from 'react';
import Icon from '../components/Icon';
import { BottomSheet, StackedBar } from '../components/ui';
import { bucketAmount, formatPHP, formatPHPCompact } from '../lib/finance';
import { saveSplits, setSourceTargetBalance } from '../lib/repo';
import type { Bucket, Source, TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  controls: ReactNode;
  toast: (message: string) => void;
  onOpenBucket: (id: string) => void;
}

export default function SavingsScreen({ data, controls, toast, onOpenBucket }: Props) {
  const [editing, setEditing] = useState(false);
  const [testingHub, setTestingHub] = useState(false);
  const hub = data.sources.find((s) => s.isHub);
  const buckets = hub ? data.buckets.filter((b) => b.backingSourceId === hub.id) : [];
  const totalPct = Math.round(buckets.reduce((s, b) => s + b.percent, 0) * 100) / 100;
  const balanced = Math.abs(totalPct - 100) < 0.005;

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Savings</h1>
        {controls}
      </header>

      {!hub ? (
        <p className="muted small">Mark a source as the savings hub to use buckets.</p>
      ) : (
        <>
          <section className="glass-hero">
            <div className="row between">
              <div className="small muted">
                Backed by <strong style={{ color: 'var(--text-primary)' }}>{hub.name}</strong>
              </div>
              <span className="badge nowrap" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                Virtual buckets
              </span>
            </div>

            <div className="row between" style={{ margin: '10px 0 14px' }}>
              <div className="num nowrap" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.2 }}>
                {formatPHP(hub.balance)}
              </div>
              <button
                className="icon-btn"
                style={{ borderRadius: 999 }}
                onClick={() => setTestingHub(true)}
                aria-label={`Adjust ${hub.name} balance`}
                title={`Set or test ${hub.name} balance`}
              >
                <Icon name="edit" size={13} />
              </button>
            </div>

            <StackedBar segments={buckets.map((b) => ({ id: b.id, pct: b.percent, color: b.color }))} />

            <div className="row between small" style={{ marginTop: 10 }}>
              <span className="num" style={{ fontWeight: 600, color: balanced ? 'var(--emerald)' : 'var(--amber)' }}>
                {totalPct}% allocated
              </span>
              <div className="row" style={{ gap: 12 }}>
                <button className="link-btn" onClick={() => setTestingHub(true)}>
                  Adjust {hub.name}
                </button>
                <button className="link-btn" onClick={() => setEditing(true)}>
                  <Icon name="sliders" size={13} /> Edit split
                </button>
              </div>
            </div>
          </section>

          <section>
            <h2 className="section-label">
              <span>Categories</span>
              <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Live from {hub.name}</span>
            </h2>
            <div className="list">
              {buckets.map((b) => {
                const subAllocs = b.hasDrilldown ? data.allocations.filter((a) => a.bucketId === b.id) : [];
                const body = (
                  <>
                    <div className="row between">
                      <div className="row" style={{ minWidth: 0, gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 99, background: b.color, flexShrink: 0 }} />
                        <span className="source-title nowrap">{b.name}</span>
                        <span
                          className="num nowrap"
                          style={{
                            fontSize: 10,
                            fontWeight: 600,
                            padding: '2px 6px',
                            borderRadius: 6,
                            background: b.soft,
                            color: b.color,
                          }}
                        >
                          {b.percent}%
                        </span>
                      </div>
                      <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                        <span className="num nowrap" style={{ fontWeight: 700, fontSize: 15 }}>
                          {formatPHP(bucketAmount(b, hub.balance))}
                        </span>
                        {b.hasDrilldown && <Icon name="chevronRight" size={16} style={{ color: 'var(--text-muted)' }} />}
                      </div>
                    </div>

                    <div style={{ margin: '10px 0 8px' }}>
                      <StackedBar height={6} segments={[{ id: b.id, pct: b.percent, color: b.color }]} />
                    </div>

                    {b.hasDrilldown && subAllocs.length > 0 ? (
                      <div className="pills">
                        {subAllocs.map((a) => (
                          <span
                            key={a.id}
                            className="badge num nowrap"
                            style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)', fontWeight: 500 }}
                          >
                            {a.name} {a.mode === 'percent' ? `${a.value}%` : formatPHPCompact(a.value)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="source-sub" style={{ textAlign: 'left' }}>{b.subtext}</div>
                    )}
                  </>
                );
                return b.hasDrilldown ? (
                  <button key={b.id} className="glass-card" style={{ width: '100%', textAlign: 'left' }} onClick={() => onOpenBucket(b.id)}>
                    {body}
                  </button>
                ) : (
                  <div key={b.id} className="glass-card">{body}</div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {editing && hub && (
        <SplitSheet
          buckets={buckets}
          hubBalance={hub.balance}
          onClose={() => setEditing(false)}
          onSave={async (splits) => {
            try {
              await saveSplits(splits);
              setEditing(false);
              toast(`${hub.name} split updated`);
            } catch (e) {
              toast(e instanceof Error ? e.message : 'Could not save split');
            }
          }}
        />
      )}

      {testingHub && hub && (
        <HubBalanceSheet
          hub={hub}
          onClose={() => setTestingHub(false)}
          onApply={async (target) => {
            await setSourceTargetBalance(hub.id, hub.balance, target);
            setTestingHub(false);
            toast(`${hub.name} set to ${formatPHPCompact(target)}`);
          }}
        />
      )}
    </div>
  );
}

function HubBalanceSheet({
  hub,
  onClose,
  onApply,
}: {
  hub: Source;
  onClose: () => void;
  onApply: (target: number) => Promise<void>;
}) {
  const [custom, setCustom] = useState(String(hub.balance));
  const parsed = parseFloat(custom);
  const valid = Number.isFinite(parsed) && parsed >= 0;

  return (
    <BottomSheet title={`Adjust ${hub.name} Balance`} onClose={onClose}>
      <div className="form">
        <p className="muted small" style={{ margin: 0 }}>
          Set or test {hub.name}&apos;s balance to see all 4 buckets and Travel Funds cascade live:
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[1000, 10000, 25000].map((preset) => (
            <button
              key={preset}
              className="pill num"
              style={{
                padding: '10px 8px',
                borderRadius: 12,
                fontWeight: 700,
                background: preset === 1000 ? 'var(--sky-soft)' : 'var(--pill-bg)',
                color: preset === 1000 ? 'var(--sky)' : 'var(--text-primary)',
              }}
              onClick={() => void onApply(preset)}
            >
              {formatPHPCompact(preset)}
            </button>
          ))}
        </div>
        <div className="row">
          <input
            className="field num"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="Custom ₱ amount"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <button
            className="cta"
            style={{ width: 'auto', padding: '0 20px', flexShrink: 0 }}
            disabled={!valid}
            onClick={() => void onApply(parsed)}
          >
            Set
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

function SplitSheet({
  buckets,
  hubBalance,
  onClose,
  onSave,
}: {
  buckets: Bucket[];
  hubBalance: number;
  onClose: () => void;
  onSave: (splits: { id: string; percent: number }[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, string>>(Object.fromEntries(buckets.map((b) => [b.id, String(b.percent)])));
  const values = buckets.map((b) => ({ id: b.id, percent: Number(draft[b.id]) || 0 }));
  const total = Math.round(values.reduce((s, v) => s + v.percent, 0) * 100) / 100;
  const ok = Math.abs(total - 100) < 0.005 && values.every((v) => v.percent >= 0 && v.percent <= 100);

  return (
    <BottomSheet title="Edit Split" onClose={onClose}>
      <div className="form">
        {buckets.map((b) => {
          const pct = Number(draft[b.id]) || 0;
          return (
            <div key={b.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="row between">
                <span className="row" style={{ gap: 8 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 99, background: b.color }} />
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>{b.name}</span>
                </span>
                <span className="row" style={{ gap: 6 }}>
                  <span className="muted small num">{formatPHP((Math.max(hubBalance, 0) * pct) / 100)}</span>
                  <input
                    className="field num"
                    style={{ width: 68, height: 34, padding: '0 8px', textAlign: 'right', fontSize: 13 }}
                    inputMode="decimal"
                    value={draft[b.id]}
                    onChange={(e) => setDraft({ ...draft, [b.id]: e.target.value })}
                  />
                  <span className="small">%</span>
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={100}
                step={5}
                value={Math.max(0, Math.min(100, pct))}
                onChange={(e) => setDraft({ ...draft, [b.id]: e.target.value })}
              />
            </div>
          );
        })}
        <div className="row between hair">
          <span className="muted small">Total allocation</span>
          <span className="num" style={{ fontWeight: 700, color: ok ? 'var(--emerald)' : 'var(--amber)' }}>
            {total}% / 100%
          </span>
        </div>
        <button className="cta" style={{ borderRadius: 999 }} disabled={!ok} onClick={() => void onSave(values)}>
          {ok ? 'Save Split' : 'Must total 100%'}
        </button>
      </div>
    </BottomSheet>
  );
}
