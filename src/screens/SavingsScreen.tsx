import { useRef, useState, type ReactNode } from 'react';
import BucketInspector from '../components/BucketInspector';
import Icon from '../components/Icon';
import { BottomSheet, StackedBar } from '../components/ui';
import { bucketAmount, formatPHP, formatPHPCompact } from '../lib/finance';
import { addBucket, saveSplits, setSourceTargetBalance } from '../lib/repo';
import type { Bucket, TrakrData } from '../types/trakr';

/** Formats a raw numeric string with live thousands commas (max 1 dot, 2 decimals). */
function formatMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const dotIdx = cleaned.indexOf('.');
  const intRaw = (dotIdx === -1 ? cleaned : cleaned.slice(0, dotIdx)).replace(/^0+(?=\d)/, '');
  const decRaw = dotIdx === -1 ? null : cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
  const intFormatted = intRaw ? intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : decRaw !== null ? '0' : '';
  return decRaw !== null ? `${intFormatted}.${decRaw}` : intFormatted;
}

function parseMoneyInput(formatted: string): number {
  return parseFloat(formatted.replace(/,/g, ''));
}

const ACCENTS = [
  { color: '#22c55e', soft: 'var(--teal-soft)', label: 'Green' },
  { color: '#2563eb', soft: 'var(--sky-soft)', label: 'Blue' },
  { color: '#4f46e5', soft: 'var(--indigo-soft)', label: 'Indigo' },
  { color: '#f97316', soft: 'var(--orange-soft)', label: 'Orange' },
  { color: '#dc2626', soft: 'var(--rose-soft)', label: 'Red' },
  { color: '#eab308', soft: 'var(--amber-soft)', label: 'Amber' },
] as const;

interface Props {
  data: TrakrData;
  isDesktop: boolean;
  controls: ReactNode;
  selectedBucketId: string | null;
  onSelectBucket: (id: string) => void;
  onOpenBucketMobile: (id: string) => void;
  toast: (message: string) => void;
}

export default function SavingsScreen({
  data,
  isDesktop,
  controls,
  selectedBucketId,
  onSelectBucket,
  onOpenBucketMobile,
  toast,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceDraft, setBalanceDraft] = useState('');
  const balanceInputRef = useRef<HTMLInputElement>(null);

  const hub = data.sources.find((s) => s.isHub);

  function startEditBalance() {
    if (!hub) return;
    const isWhole = Math.abs(hub.balance - Math.round(hub.balance)) < 0.005;
    setBalanceDraft(
      formatMoneyInput(isWhole ? String(Math.round(hub.balance)) : hub.balance.toFixed(2)),
    );
    setEditingBalance(true);
    window.requestAnimationFrame(() => {
      balanceInputRef.current?.focus();
      balanceInputRef.current?.select();
    });
  }

  function cancelEditBalance() {
    setEditingBalance(false);
  }

  async function commitEditBalance() {
    if (!hub) return;
    const parsed = parseMoneyInput(balanceDraft);
    setEditingBalance(false);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    if (Math.abs(parsed - hub.balance) < 0.005) return;
    await setSourceTargetBalance(hub.id, hub.balance, parsed);
    toast(`${hub.name} set to ${formatPHP(parsed)}`);
  }
  const buckets = hub ? data.buckets.filter((b) => b.backingSourceId === hub.id) : [];
  const totalPct = Math.round(buckets.reduce((s, b) => s + b.percent, 0) * 100) / 100;
  const balanced = Math.abs(totalPct - 100) < 0.005;

  const defaultBucket =
    buckets.find((b) => b.name.toLowerCase().includes('travel')) ?? buckets[0];
  const activeBucket =
    (selectedBucketId ? buckets.find((b) => b.id === selectedBucketId) : undefined) ??
    defaultBucket;

  const modals = hub ? (
    <>
      {addingCategory && (
        <AddCategorySheet
          currentTotalPct={totalPct}
          onClose={() => setAddingCategory(false)}
          onSave={async (cat) => {
            const createdId = await addBucket({ backingSourceId: hub.id, ...cat });
            onSelectBucket(createdId);
            setAddingCategory(false);
            const nextTotal = Math.round((totalPct + cat.percent) * 100) / 100;
            if (Math.abs(nextTotal - 100) > 0.005) {
              setEditing(true);
              toast(`"${cat.name}" added · rebalance split to 100%`);
            } else {
              toast(`"${cat.name}" added`);
            }
          }}
        />
      )}

      {editing && (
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
    </>
  ) : null;

  const renderInlineBalance = (fontSize: number) =>
    editingBalance ? (
      <form
        className="row between"
        style={{ gap: 8, margin: '6px 0 12px', width: '100%' }}
        onSubmit={(e) => {
          e.preventDefault();
          void commitEditBalance();
        }}
      >
        <div className="row" style={{ gap: 4, flex: 1, minWidth: 0 }}>
          <span className="num" style={{ fontSize, fontWeight: 700, lineHeight: 1.15 }}>₱</span>
          <input
            ref={balanceInputRef}
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            aria-label={`${hub?.name ?? 'Savings'} balance`}
            className="field num"
            style={{
              height: fontSize + 14,
              fontSize,
              fontWeight: 700,
              padding: '0 10px',
              letterSpacing: '-0.025em',
            }}
            placeholder="0.00"
            value={balanceDraft}
            onChange={(e) => setBalanceDraft(formatMoneyInput(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Escape') cancelEditBalance();
            }}
          />
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          <button
            type="submit"
            className="icon-btn"
            style={{ borderRadius: 999, background: 'var(--emerald-soft)', borderColor: 'var(--emerald)', color: 'var(--emerald)' }}
            aria-label="Save balance"
          >
            <Icon name="check" size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ borderRadius: 999 }}
            onClick={cancelEditBalance}
            aria-label="Cancel edit"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </form>
    ) : (
      <div className="row between" style={{ margin: '8px 0 12px' }}>
        <button
          type="button"
          className="num nowrap"
          style={{ fontSize, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.03em', textAlign: 'left' }}
          onClick={startEditBalance}
          title="Click to edit balance"
        >
          {formatPHP(hub?.balance ?? 0)}
        </button>
        <button
          type="button"
          className="icon-btn"
          style={{ borderRadius: 999 }}
          onClick={startEditBalance}
          aria-label={`Edit ${hub?.name ?? 'Maya'} balance`}
          title={`Edit ${hub?.name ?? 'Maya'} balance`}
        >
          <Icon name="edit" size={13} />
        </button>
      </div>
    );

  if (isDesktop) {
    return (
      <div className="view-enter">
        <div className="view-header">
          <div>
            <h1 className="view-title">Savings</h1>
            <p className="view-subtitle">
              Virtual percentage categories backed by {hub?.name ?? 'Maya'} — select any category to manage sub-allocations live.
            </p>
          </div>
          {hub && (
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="secondary-btn" onClick={() => setAddingCategory(true)}>
                <Icon name="plus" size={14} /> Add Category
              </button>
              <button type="button" className="secondary-btn" onClick={startEditBalance}>
                <Icon name="edit" size={14} /> Edit {hub.name} Balance
              </button>
              <button type="button" className="secondary-btn" onClick={() => setEditing(true)}>
                <Icon name="sliders" size={14} /> Edit Split
              </button>
            </div>
          )}
        </div>

        {!hub ? (
          <div className="glass-card muted small">Mark a source as the savings hub to use categories.</div>
        ) : (
          <div className="savings-split">
            {/* Left Pane: Maya Hub + Selectable Categories */}
            <div className="savings-left">
              <div className="glass-card glass-hero" style={{ flexShrink: 0 }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small muted">
                    Backed by <strong style={{ color: 'var(--text-primary)' }}>{hub.name}</strong>
                  </span>
                  <span className="badge nowrap" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                    Virtual Hub · {buckets.length}
                  </span>
                </div>
                {renderInlineBalance(32)}
                <div style={{ marginBottom: 9 }}>
                  <StackedBar height={10} segments={buckets.map((b) => ({ id: b.id, pct: b.percent, color: b.color }))} />
                </div>
                <div className="row between small">
                  <span className="num" style={{ fontWeight: 600, color: balanced ? 'var(--emerald)' : 'var(--amber)' }}>
                    {totalPct}% allocated
                  </span>
                  <button type="button" className="link-btn" onClick={startEditBalance}>
                    Edit balance
                  </button>
                </div>
              </div>

              <div className="bucket-list soft-scroll">
                {buckets.map((b) => {
                  const isSelected = activeBucket?.id === b.id;
                  const subAllocs = data.allocations.filter((a) => a.bucketId === b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`glass-card bucket-item${isSelected ? ' selected' : ''}`}
                      style={{
                        ['--bucket-color' as string]: b.color,
                        ['--bucket-soft' as string]: b.soft,
                      }}
                      onClick={() => onSelectBucket(b.id)}
                    >
                      <div className="row between" style={{ gap: 8, marginBottom: 7 }}>
                        <div className="row" style={{ gap: 8, minWidth: 0 }}>
                          <span style={{ width: 9, height: 9, borderRadius: 999, background: b.color, flexShrink: 0 }} />
                          <span className="truncate" style={{ fontSize: 14, fontWeight: 600 }}>{b.name}</span>
                          <span
                            className="num nowrap"
                            style={{
                              padding: '2px 7px',
                              borderRadius: 6,
                              fontSize: 10.5,
                              fontWeight: 600,
                              background: b.soft,
                              color: b.color,
                            }}
                          >
                            {Math.round(b.percent)}%
                          </span>
                        </div>
                        <div className="row" style={{ gap: 5, flexShrink: 0 }}>
                          <span className="num nowrap" style={{ fontSize: 15.5, fontWeight: 700 }}>
                            {formatPHP(bucketAmount(b, hub.balance))}
                          </span>
                          <Icon name="chevronRight" size={15} style={{ color: 'var(--text-muted)' }} />
                        </div>
                      </div>

                      <div style={{ marginBottom: 7 }}>
                        <StackedBar height={6} segments={[{ id: b.id, pct: Math.min(100, b.percent), color: b.color }]} />
                      </div>

                      {subAllocs.length > 0 ? (
                        <div className="pills">
                          {subAllocs.map((a) => (
                            <span
                              key={a.id}
                              className="badge num nowrap"
                              style={{ padding: '2px 8px', background: 'var(--pill-bg)', color: 'var(--text-secondary)', fontWeight: 500 }}
                            >
                              {a.name} {a.mode === 'percent' ? `${a.value}%` : formatPHPCompact(a.value)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="muted" style={{ margin: 0, fontSize: 11 }}>{b.subtext || 'Select to add sub-goals'}</p>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  className="glass-dashed"
                  style={{ padding: 11, flexShrink: 0 }}
                  onClick={() => setAddingCategory(true)}
                >
                  <Icon name="plus" size={14} /> Add Category
                </button>
              </div>
            </div>

            {/* Right Pane: Live Category Inspector */}
            {activeBucket && (
              <BucketInspector
                bucket={activeBucket}
                hub={hub}
                allocations={data.allocations.filter((a) => a.bucketId === activeBucket.id)}
                canDeleteBucket={buckets.length > 1}
                variant="desktop"
                toast={toast}
                onDeleted={() => {
                  const fallback = buckets.find((x) => x.id !== activeBucket.id);
                  if (fallback) onSelectBucket(fallback.id);
                }}
              />
            )}
          </div>
        )}

        {modals}
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Savings</h1>
        {controls}
      </header>

      {!hub ? (
        <p className="muted small">Mark a source as the savings hub to use categories.</p>
      ) : (
        <>
          <section className="glass-hero">
            <div className="row between">
              <div className="small muted">
                Backed by <strong style={{ color: 'var(--text-primary)' }}>{hub.name}</strong>
              </div>
              <span className="badge nowrap" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                {buckets.length} {buckets.length === 1 ? 'category' : 'categories'}
              </span>
            </div>

            {renderInlineBalance(28)}

            <StackedBar segments={buckets.map((b) => ({ id: b.id, pct: b.percent, color: b.color }))} />

            <div className="row between small" style={{ marginTop: 10 }}>
              <span className="num" style={{ fontWeight: 600, color: balanced ? 'var(--emerald)' : 'var(--amber)' }}>
                {totalPct}% allocated
              </span>
              <button type="button" className="link-btn" onClick={() => setEditing(true)}>
                <Icon name="sliders" size={13} /> Edit split
              </button>
            </div>
          </section>

          <section>
            <h2 className="section-label">
              <span>Categories</span>
              <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Tap any category to divide</span>
            </h2>
            <div className="list">
              {buckets.map((b) => {
                const subAllocs = data.allocations.filter((a) => a.bucketId === b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    className="glass-card"
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={() => onOpenBucketMobile(b.id)}
                  >
                    <div className="row between">
                      <div className="row" style={{ minWidth: 0, gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 99, background: b.color, flexShrink: 0 }} />
                        <span className="source-title truncate">{b.name}</span>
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
                        <Icon name="chevronRight" size={16} style={{ color: 'var(--text-muted)' }} />
                      </div>
                    </div>

                    <div style={{ margin: '10px 0 8px' }}>
                      <StackedBar height={6} segments={[{ id: b.id, pct: b.percent, color: b.color }]} />
                    </div>

                    {subAllocs.length > 0 ? (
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
                      <div className="source-sub" style={{ textAlign: 'left' }}>
                        {b.subtext || 'Tap to add sub-allocations'}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="glass-dashed"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setAddingCategory(true)}
            >
              <Icon name="plus" size={14} /> Add Category
            </button>
          </section>
        </>
      )}

      {modals}
    </div>
  );
}

function AddCategorySheet({
  currentTotalPct,
  onClose,
  onSave,
}: {
  currentTotalPct: number;
  onClose: () => void;
  onSave: (cat: { name: string; subtext: string; percent: number; color: string; soft: string }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [subtext, setSubtext] = useState('');
  const [pctRaw, setPctRaw] = useState(currentTotalPct < 100 ? String(Math.max(0, 100 - currentTotalPct)) : '0');
  const [accentIdx, setAccentIdx] = useState(0);

  const pct = pctRaw.trim() === '' ? 0 : parseFloat(pctRaw);
  const valid = name.trim().length > 0 && Number.isFinite(pct) && pct >= 0 && pct <= 100;
  const nextTotal = Math.round((currentTotalPct + (Number.isFinite(pct) ? pct : 0)) * 100) / 100;
  const needsRebalance = Math.abs(nextTotal - 100) > 0.005;

  return (
    <BottomSheet title="New Savings Category" onClose={onClose}>
      <div className="form">
        <div>
          <label className="form-label" htmlFor="cat-name">Category Name</label>
          <input
            id="cat-name"
            autoFocus
            className="field"
            placeholder="e.g., Gadgets, Health"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="cat-sub">Subtitle (optional)</label>
          <input
            id="cat-sub"
            className="field"
            placeholder="e.g., Upgrade fund"
            maxLength={60}
            value={subtext}
            onChange={(e) => setSubtext(e.target.value)}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="cat-pct">Initial Share of Maya (%)</label>
          <input
            id="cat-pct"
            className="field num"
            type="number"
            step="1"
            min="0"
            max="100"
            inputMode="decimal"
            placeholder="0"
            value={pctRaw}
            onChange={(e) => setPctRaw(e.target.value)}
          />
        </div>
        <div>
          <span className="form-label">Accent Color</span>
          <div className="pills">
            {ACCENTS.map((a, idx) => (
              <button
                key={a.color}
                type="button"
                aria-label={a.label}
                onClick={() => setAccentIdx(idx)}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 99,
                  background: a.color,
                  outline: accentIdx === idx ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
        </div>
        {needsRebalance && valid && (
          <div className="small muted">
            Total will be <strong className="num" style={{ color: 'var(--amber)' }}>{nextTotal}%</strong> — Edit Split will open next so you can rebalance to 100%.
          </div>
        )}
        <button
          type="button"
          className="cta"
          disabled={!valid}
          onClick={() => {
            const chosen = ACCENTS[accentIdx];
            void onSave({ name, subtext, percent: pct, color: chosen.color, soft: chosen.soft });
          }}
        >
          {needsRebalance ? 'Add & Rebalance Split' : 'Add Category'}
        </button>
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
  const [draft, setDraft] = useState<Record<string, string>>({});
  const readDraft = (b: Bucket) => draft[b.id] ?? String(b.percent);
  const values = buckets.map((b) => ({ id: b.id, percent: Number(readDraft(b)) || 0 }));
  const total = Math.round(values.reduce((s, v) => s + v.percent, 0) * 100) / 100;
  const ok = Math.abs(total - 100) < 0.005 && values.every((v) => v.percent >= 0 && v.percent <= 100);

  return (
    <BottomSheet title="Edit Split" onClose={onClose}>
      <div className="form">
        {buckets.map((b) => {
          const raw = readDraft(b);
          const pct = Number(raw) || 0;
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
                    value={raw}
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
        <button type="button" className="cta" disabled={!ok} onClick={() => void onSave(values)}>
          {ok ? 'Save Split' : 'Must total 100%'}
        </button>
      </div>
    </BottomSheet>
  );
}
