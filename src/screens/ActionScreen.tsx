import { useState, type ReactNode } from 'react';
import type { ManualDraft } from '../components/ActionModals';
import Icon from '../components/Icon';
import TransactionCard from '../components/TransactionCard';
import { formatPHPCompact } from '../lib/finance';
import { logTransaction, removeQuickAction, removeTransaction } from '../lib/repo';
import type { TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  controls: ReactNode;
  manualDraft: ManualDraft;
  onManualChange: (patch: Partial<ManualDraft>) => void;
  onOpenNewPreset: () => void;
  toast: (message: string) => void;
}

export default function ActionScreen({
  data,
  controls,
  manualDraft,
  onManualChange,
  onOpenNewPreset,
  toast,
}: Props) {
  const [armedQaId, setArmedQaId] = useState<string | null>(null);

  const effectiveSource = data.sources.find((s) => s.id === manualDraft.sourceId) ?? data.sources[0];
  const sourceName = (id: string) => data.sources.find((s) => s.id === id)?.name ?? 'Unknown';
  const parsedAmt = parseFloat(manualDraft.amount);
  const amtPreview = Number.isFinite(parsedAmt) && parsedAmt > 0 ? formatPHPCompact(parsedAmt) : '₱0';

  async function runQuick(id: string) {
    const q = data.quickActions.find((x) => x.id === id);
    if (!q) return;
    try {
      await logTransaction({ sourceId: q.sourceId, label: q.label, amount: q.amount, quickActionId: q.id });
      toast(`${q.label} (${formatPHPCompact(q.amount, true)}) · ${sourceName(q.sourceId)}`);
    } catch {
      toast('Could not run quick action');
    }
  }

  async function handleQaDelete(id: string, label: string) {
    if (armedQaId === id) {
      await removeQuickAction(id);
      setArmedQaId(null);
      toast(`Removed "${label}"`);
    } else {
      setArmedQaId(id);
      window.setTimeout(() => setArmedQaId((cur) => (cur === id ? null : cur)), 2500);
    }
  }

  async function submitManual() {
    if (!effectiveSource || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      toast('Enter a valid ₱ amount');
      return;
    }
    const delta = manualDraft.kind === 'deduct' ? -parsedAmt : parsedAmt;
    await logTransaction({
      sourceId: effectiveSource.id,
      label: manualDraft.note.trim() || (manualDraft.kind === 'deduct' ? 'Manual Expense' : 'Manual Deposit'),
      amount: delta,
    });
    onManualChange({ amount: '', note: '' });
    toast(`${formatPHPCompact(delta, true)} · ${effectiveSource.name}`);
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h1>Action</h1>
          <div className="muted" style={{ fontSize: 12 }}>Log or repeat</div>
        </div>
        {controls}
      </header>

      <section>
        <h2 className="section-label">
          <span>Quick Actions</span>
          <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Tap to execute</span>
        </h2>
        <div className="grid-2">
          {data.quickActions.map((q) => {
            const isPos = q.amount >= 0;
            const armed = armedQaId === q.id;
            return (
              <div key={q.id} style={{ position: 'relative' }}>
                <button className="glass-tile" style={{ width: '100%' }} onClick={() => void runQuick(q.id)}>
                  <div className="tile-top" style={{ paddingRight: 24 }}>
                    <span
                      className="icon-badge"
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 11,
                        background: isPos ? 'var(--emerald-soft)' : 'var(--pill-bg)',
                        color: isPos ? 'var(--emerald)' : 'var(--text-primary)',
                      }}
                    >
                      <Icon name={q.icon} size={16} />
                    </span>
                    <span
                      className="nowrap"
                      style={{
                        fontSize: 10,
                        fontWeight: 500,
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: 'var(--pill-bg)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {sourceName(q.sourceId)}
                    </span>
                  </div>
                  <div className="tile-label truncate">{q.label}</div>
                  <div className={`tile-amount num ${isPos ? 'in-text' : 'out-text'}`}>
                    {formatPHPCompact(q.amount, true)}
                  </div>
                </button>
                <button
                  className="muted"
                  style={{
                    position: 'absolute',
                    top: 9,
                    right: 7,
                    padding: armed ? '2px 6px' : 4,
                    borderRadius: 99,
                    fontSize: 9.5,
                    fontWeight: 600,
                    background: armed ? 'var(--rose-soft)' : 'transparent',
                    color: armed ? 'var(--rose)' : undefined,
                    lineHeight: 1.2,
                  }}
                  aria-label={`Remove ${q.label}`}
                  onClick={() => void handleQaDelete(q.id, q.label)}
                >
                  {armed ? 'Remove?' : <Icon name="trash" size={12} />}
                </button>
              </div>
            );
          })}
          <button
            className="glass-dashed"
            style={{ minHeight: 92, flexDirection: 'column', cursor: 'pointer' }}
            onClick={onOpenNewPreset}
          >
            <span className="icon-badge" style={{ width: 32, height: 32, borderRadius: 99, background: 'var(--pill-bg)' }}>
              <Icon name="plus" size={15} />
            </span>
            <span>New Preset</span>
          </button>
        </div>
      </section>

      <section>
        <h2 className="section-label">Manual Entry</h2>
        <div className="glass-hero" style={{ padding: 16 }}>
          <div className="form">
            <div className="seg" role="tablist">
              <button
                className={manualDraft.kind === 'deduct' ? 'on' : ''}
                style={manualDraft.kind === 'deduct' ? { color: 'var(--rose)' } : undefined}
                onClick={() => onManualChange({ kind: 'deduct' })}
                role="tab"
                aria-selected={manualDraft.kind === 'deduct'}
              >
                Deduct (−)
              </button>
              <button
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
                  className={`pill${effectiveSource?.id === s.id ? ' on' : ''}`}
                  onClick={() => onManualChange({ sourceId: s.id })}
                >
                  {s.name}
                </button>
              ))}
            </div>

            <div className="amount-wrap">
              <span className="amount-prefix">₱</span>
              <input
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
              placeholder="Note (e.g., Grab ride)"
              maxLength={60}
              value={manualDraft.note}
              onChange={(e) => onManualChange({ note: e.target.value })}
            />

            <button className="cta" onClick={() => void submitManual()}>
              {manualDraft.kind === 'deduct' ? 'Deduct' : 'Add'} {amtPreview}{' '}
              {manualDraft.kind === 'deduct' ? 'from' : 'to'} {effectiveSource?.name ?? 'source'}
            </button>
          </div>
        </div>
      </section>

      <section>
        <h2 className="section-label">Recent activity</h2>
        <div className="list">
          {data.transactions.slice(0, 8).map((t) => (
            <TransactionCard
              key={t.id}
              tx={t}
              sourceName={sourceName(t.sourceId)}
              onDelete={(id) => void removeTransaction(id)}
            />
          ))}
          {data.transactions.length === 0 && (
            <div className="glass-card muted small" style={{ textAlign: 'center', padding: '18px 14px' }}>
              Nothing logged yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
