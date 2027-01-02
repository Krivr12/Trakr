import { useEffect, useRef, useState } from 'react';
import type { ManualDraft } from '../components/ActionModals';
import Icon from '../components/Icon';
import SourceIcon from '../components/SourceIcon';
import type { RouteView } from '../hooks/useRoute';
import { formatPHP, formatPHPCompact, relativeTime, sourceTintClass, todayNet, totalBalance } from '../lib/finance';
import { logTransaction, removeQuickAction } from '../lib/repo';
import type { TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  selectedSourceId: string | null;
  onSelectSource: (id: string | null) => void;
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  manualDraft: ManualDraft;
  onManualChange: (patch: Partial<ManualDraft>) => void;
  focusManualSignal?: boolean;
  onOpenNewPreset: () => void;
  onNavigate: (view: RouteView) => void;
  toast: (msg: string) => void;
}

export default function DesktopOverviewScreen({
  data,
  selectedSourceId,
  onSelectSource,
  hideBalances,
  onToggleHideBalances,
  manualDraft,
  onManualChange,
  focusManualSignal,
  onOpenNewPreset,
  onNavigate,
  toast,
}: Props) {
  const [armedQaId, setArmedQaId] = useState<string | null>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusManualSignal) manualInputRef.current?.focus();
  }, [focusManualSignal]);

  useEffect(() => {
    if (!armedQaId) return;
    const t = window.setTimeout(() => setArmedQaId(null), 2600);
    return () => window.clearTimeout(t);
  }, [armedQaId]);

  const total = totalBalance(data.sources);
  const net = todayNet(data.transactions);
  const hub = data.sources.find((s) => s.isHub);
  const hubBucketCount = hub ? data.buckets.filter((b) => b.backingSourceId === hub.id).length : 0;
  const travel = data.buckets.find((b) => b.name.toLowerCase().includes('travel')) ?? data.buckets[1];

  const activeFilterSource = selectedSourceId
    ? data.sources.find((s) => s.id === selectedSourceId) ?? null
    : null;

  const recentRows = data.transactions
    .filter((t) => (!activeFilterSource ? true : t.sourceId === activeFilterSource.id))
    .slice(0, 10);

  const effectiveManualSource =
    data.sources.find((s) => s.id === manualDraft.sourceId) ?? data.sources[0];
  const parsedAmt = parseFloat(manualDraft.amount);
  const amtPreview = Number.isFinite(parsedAmt) && parsedAmt > 0 ? formatPHPCompact(parsedAmt) : '₱0';

  const sourceById = new Map(data.sources.map((s) => [s.id, s]));

  async function runQuick(id: string) {
    const q = data.quickActions.find((x) => x.id === id);
    if (!q) return;
    try {
      await logTransaction({ sourceId: q.sourceId, label: q.label, amount: q.amount, quickActionId: q.id });
      toast(`${q.label} (${formatPHPCompact(q.amount, true)}) · ${sourceById.get(q.sourceId)?.name ?? 'Source'}`);
    } catch {
      toast('Could not run quick action');
    }
  }

  async function handleQaDelete(e: React.MouseEvent, id: string, label: string) {
    e.stopPropagation();
    if (armedQaId === id) {
      await removeQuickAction(id);
      setArmedQaId(null);
      toast(`Removed "${label}"`);
    } else {
      setArmedQaId(id);
    }
  }

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveManualSource || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      toast('Enter a valid ₱ amount');
      return;
    }
    const delta = manualDraft.kind === 'deduct' ? -parsedAmt : parsedAmt;
    await logTransaction({
      sourceId: effectiveManualSource.id,
      label: manualDraft.note.trim() || (manualDraft.kind === 'deduct' ? 'Manual Expense' : 'Manual Deposit'),
      amount: delta,
    });
    onManualChange({ amount: '', note: '' });
    toast(`${formatPHPCompact(delta, true)} · ${effectiveManualSource.name}`);
  }

  return (
    <div className="overview-grid view-enter">
      {/* Left Main Canvas (~68%) */}
      <div className="overview-main">
        {/* Hero Balance Card */}
        <section className="glass-card glass-hero" style={{ flexShrink: 0 }}>
          <div className="hero-top-row">
            <div>
              <div className="row" style={{ gap: 8 }}>
                <p className="hero-eyebrow">Total Balance · All Sources</p>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 26, height: 26, borderRadius: 8, color: 'var(--text-secondary)' }}
                  onClick={onToggleHideBalances}
                  aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
                  title={hideBalances ? 'Show balances' : 'Hide balances'}
                >
                  <Icon name={hideBalances ? 'eyeOff' : 'eye'} size={14} />
                </button>
              </div>
              <div className="hero-balance num nowrap">{hideBalances ? '₱••••••' : formatPHP(total)}</div>
            </div>
            <div className="pills" style={{ marginTop: 4 }}>
              <span className="badge nowrap" style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)' }}>
                {data.sources.length} sources
              </span>
              <span
                className="badge num nowrap"
                style={{
                  background: net >= 0 ? 'var(--emerald-soft)' : 'var(--rose-soft)',
                  color: net >= 0 ? 'var(--emerald)' : 'var(--rose)',
                }}
              >
                Today {formatPHPCompact(net, true)}
              </span>
              {travel && (
                <button
                  type="button"
                  className="badge num nowrap"
                  style={{ background: 'var(--sky-soft)', color: 'var(--sky)', cursor: 'pointer' }}
                  onClick={() => onNavigate('savings')}
                >
                  {travel.name.split(' ')[0]} {Math.round(travel.percent)}% →
                </button>
              )}
            </div>
          </div>

          <div className="bar h9">
            {data.sources.map((s) => {
              const pct = total > 0 ? Math.max(2, (Math.max(0, s.balance) / total) * 100) : 25;
              return (
                <span
                  key={s.id}
                  style={{ width: `${pct.toFixed(2)}%`, background: s.accent }}
                  title={`${s.name}: ${formatPHP(s.balance)}`}
                />
              );
            })}
          </div>

          <div className="hero-legend">
            {data.sources.map((s) => {
              const pct = total > 0 ? Math.round((Math.max(0, s.balance) / total) * 100) : 0;
              return (
                <span key={s.id} className="legend-item">
                  <span className="legend-dot" style={{ background: s.accent }} />
                  {s.name}{' '}
                  <strong className="num" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {pct}%
                  </strong>
                </span>
              );
            })}
          </div>
        </section>

        {/* 2x2 Sources Bento Grid */}
        <section style={{ flexShrink: 0 }}>
          <h2 className="section-label">
            <span>Sources</span>
            <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>
              {activeFilterSource
                ? `Filtering activity by ${activeFilterSource.name}`
                : 'Click any source card to filter activity'}
            </span>
          </h2>
          <div className="sources-bento">
            {data.sources.map((src) => {
              const pct = total > 0 ? Math.round((Math.max(0, src.balance) / total) * 100) : 0;
              const tx = src.latestTx;
              const isPos = tx ? tx.amount >= 0 : true;
              const isHighlighted = activeFilterSource?.id === src.id;
              const isDimmed = Boolean(activeFilterSource && !isHighlighted);
              return (
                <article
                  key={src.id}
                  className={`glass-card source-bento-card ${sourceTintClass(src.accent, src.name)}${isDimmed ? ' dimmed' : ''}`}
                  onClick={() => onSelectSource(isHighlighted ? null : src.id)}
                >
                  <div className="row between">
                    <div className="row" style={{ gap: 10, minWidth: 0 }}>
                      <span
                        className="icon-badge"
                        style={{ width: 36, height: 36, borderRadius: 12, background: src.accentSoft, color: src.accent, overflow: 'hidden' }}
                      >
                        <SourceIcon source={src} size={17} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="source-title nowrap" style={{ fontSize: 14 }}>{src.name}</div>
                        <div className="source-sub">
                          {src.role}
                          {src.isHub ? (
                            <>
                              {' · '}
                              <span style={{ color: 'var(--teal)', fontWeight: 600 }}>
                                {hubBucketCount} {hubBucketCount === 1 ? 'category' : 'categories'}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <span
                      className="badge num nowrap"
                      style={{ background: src.accentSoft, color: src.accent }}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="source-bento-amount num nowrap">{hideBalances ? '₱••••••' : formatPHP(src.balance)}</div>

                  <div className="source-bento-tx">
                    {tx ? (
                      <>
                        <div className="row" style={{ gap: 7, minWidth: 0 }}>
                          <span className={`tx-badge ${isPos ? 'in' : 'out'}`}>
                            <Icon name={isPos ? 'arrowDownLeft' : 'arrowUpRight'} size={12} />
                          </span>
                          <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                            {tx.label}
                          </span>
                        </div>
                        <div className="row" style={{ gap: 8, flexShrink: 0 }}>
                          <span className="muted nowrap" style={{ fontSize: 10.5 }}>{relativeTime(tx.at)}</span>
                          <span className={`num nowrap ${isPos ? 'in-text' : 'out-text'}`} style={{ fontWeight: 600 }}>
                            {formatPHP(tx.amount, true)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <span className="muted">No transactions yet</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Flush Bottom-Aligned Recent Activity Panel */}
        <section className="activity-section">
          <div className="section-label">
            <div className="row" style={{ gap: 8 }}>
              <span>Recent Activity</span>
              {activeFilterSource && (
                <button
                  type="button"
                  className="badge"
                  style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  onClick={() => onSelectSource(null)}
                >
                  {activeFilterSource.name} ×
                </button>
              )}
            </div>
            <button type="button" className="link-btn" onClick={() => onNavigate('ledger')}>
              View all <Icon name="chevronRight" size={13} />
            </button>
          </div>

          <div className="glass-card activity-card">
            <div className="activity-list soft-scroll">
              {recentRows.length === 0 ? (
                <p className="muted small" style={{ padding: '32px 8px', margin: 0, textAlign: 'center' }}>
                  {activeFilterSource
                    ? `No recent entries for ${activeFilterSource.name}.`
                    : 'No transactions logged yet.'}
                </p>
              ) : (
                recentRows.map((tx) => {
                  const src = sourceById.get(tx.sourceId);
                  const isPos = tx.amount >= 0;
                  return (
                    <div key={tx.id} className="activity-row">
                      <div className="row" style={{ gap: 9, minWidth: 0 }}>
                        <span className={`tx-badge ${isPos ? 'in' : 'out'}`}>
                          <Icon name={isPos ? 'arrowDownLeft' : 'arrowUpRight'} size={12} />
                        </span>
                        <span className="truncate" style={{ fontSize: 12.5, fontWeight: 500 }}>
                          {tx.label}
                        </span>
                      </div>
                      <span>
                        {src && (
                          <span
                            className="badge nowrap"
                            style={{ background: src.accentSoft, color: src.accent }}
                          >
                            {src.name}
                          </span>
                        )}
                      </span>
                      <span className="muted nowrap" style={{ fontSize: 11, textAlign: 'right' }}>
                        {relativeTime(tx.at)}
                      </span>
                      <span
                        className={`num nowrap ${isPos ? 'in-text' : 'out-text'}`}
                        style={{ fontSize: 12.5, fontWeight: 600, textAlign: 'right' }}
                      >
                        {formatPHP(tx.amount, true)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Sticky Right Action Rail */}
      <aside className="overview-rail">
        <section className="glass-card rail-card">
          <h2 className="section-label" style={{ marginBottom: 10 }}>
            <span>Quick Actions</span>
            <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>One-tap log</span>
          </h2>
          <div className="qa-grid">
            {data.quickActions.map((qa) => {
              const src = sourceById.get(qa.sourceId);
              const isPos = qa.amount >= 0;
              const armed = armedQaId === qa.id;
              return (
                <div
                  key={qa.id}
                  className="qa-tile"
                  role="button"
                  tabIndex={0}
                  onClick={() => void runQuick(qa.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void runQuick(qa.id);
                    }
                  }}
                >
                  <button
                    type="button"
                    className={`qa-delete-btn${armed ? ' armed' : ''}`}
                    onClick={(e) => void handleQaDelete(e, qa.id, qa.label)}
                    title={armed ? 'Click again to remove' : 'Remove preset'}
                  >
                    {armed ? 'Remove?' : '×'}
                  </button>
                  <span
                    className="qa-icon"
                    style={{
                      background: isPos ? 'var(--emerald-soft)' : 'var(--pill-bg)',
                      color: isPos ? 'var(--emerald)' : 'var(--text-primary)',
                    }}
                  >
                    <Icon name={qa.icon} size={15} />
                  </span>
                  <div className="qa-body">
                    <div className="truncate" style={{ fontSize: 11.5, fontWeight: 600 }}>
                      {qa.label}
                    </div>
                    <div className="row between" style={{ gap: 4, marginTop: 2 }}>
                      <span className="muted nowrap" style={{ fontSize: 10 }}>
                        {src?.name ?? 'Source'}
                      </span>
                      <span className={`num nowrap ${isPos ? 'in-text' : 'out-text'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
                        {formatPHPCompact(qa.amount, true)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              className="glass-dashed"
              style={{ minHeight: 56, padding: 8 }}
              onClick={onOpenNewPreset}
            >
              <span
                className="icon-badge"
                style={{ width: 24, height: 24, borderRadius: 99, background: 'var(--pill-bg)' }}
              >
                <Icon name="plus" size={13} />
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600 }}>New Preset</span>
            </button>
          </div>
        </section>

        <section className="glass-card rail-card rail-card-grow">
          <form onSubmit={(e) => void submitManual(e)} style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="section-label" style={{ marginBottom: 0 }}>
                <span>Manual Entry</span>
                <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Live update</span>
              </h2>

              <div className="seg" role="tablist">
                <button
                  type="button"
                  className={manualDraft.kind === 'deduct' ? 'on' : ''}
                  style={manualDraft.kind === 'deduct' ? { color: 'var(--rose)' } : undefined}
                  onClick={() => onManualChange({ kind: 'deduct' })}
                  role="tab"
                  aria-selected={manualDraft.kind === 'deduct'}
                >
                  Deduct (−)
                </button>
                <button
                  type="button"
                  className={manualDraft.kind === 'add' ? 'on' : ''}
                  style={manualDraft.kind === 'add' ? { color: 'var(--emerald)' } : undefined}
                  onClick={() => onManualChange({ kind: 'add' })}
                  role="tab"
                  aria-selected={manualDraft.kind === 'add'}
                >
                  Add (+)
                </button>
              </div>

              <div className="pills">
                {data.sources.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`pill${effectiveManualSource?.id === s.id ? ' on' : ''}`}
                    onClick={() => onManualChange({ sourceId: s.id })}
                  >
                    {s.name}
                  </button>
                ))}
              </div>

              <div className="amount-wrap">
                <span className="amount-prefix">₱</span>
                <input
                  ref={manualInputRef}
                  className="field amount-field num"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={manualDraft.amount}
                  onChange={(e) => onManualChange({ amount: e.target.value })}
                />
              </div>

              <input
                className="field"
                type="text"
                placeholder="Note (e.g., Grab ride or Groceries)"
                maxLength={60}
                value={manualDraft.note}
                onChange={(e) => onManualChange({ note: e.target.value })}
              />
            </div>

            <button type="submit" className="cta">
              {manualDraft.kind === 'deduct' ? 'Deduct' : 'Add'} {amtPreview}{' '}
              {manualDraft.kind === 'deduct' ? 'from' : 'to'} {effectiveManualSource?.name ?? 'source'}
            </button>
          </form>
        </section>
      </aside>
    </div>
  );
}
