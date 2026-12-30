import { useState, type ReactNode } from 'react';
import Icon, { ICON_CHOICES } from '../components/Icon';
import { BottomSheet, Segmented } from '../components/ui';
import { formatPHP, formatPHPCompact, relativeTime } from '../lib/finance';
import { addQuickAction, logTransaction, removeQuickAction, removeTransaction } from '../lib/repo';
import type { TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  controls: ReactNode;
  toast: (message: string) => void;
}

type Kind = 'deduct' | 'add';

export default function ActionScreen({ data, controls, toast }: Props) {
  const [kind, setKind] = useState<Kind>('deduct');
  const [sourceId, setSourceId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [sheet, setSheet] = useState(false);

  const effectiveSource = data.sources.find((s) => s.id === sourceId) ?? data.sources[0];
  const sourceName = (id: string) => data.sources.find((s) => s.id === id)?.name ?? 'Unknown';
  const parsedAmt = parseFloat(amount);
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

  async function submitManual() {
    if (!effectiveSource || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      toast('Enter a valid ₱ amount');
      return;
    }
    const delta = kind === 'deduct' ? -parsedAmt : parsedAmt;
    await logTransaction({
      sourceId: effectiveSource.id,
      label: note || (kind === 'deduct' ? 'Manual Expense' : 'Manual Deposit'),
      amount: delta,
    });
    setAmount('');
    setNote('');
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
                  <div className="tile-label" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {q.label}
                  </div>
                  <div className={`tile-amount num ${isPos ? 'in-text' : 'out-text'}`}>
                    {formatPHPCompact(q.amount, true)}
                  </div>
                </button>
                <button
                  className="muted"
                  style={{ position: 'absolute', top: 10, right: 8, padding: 4, lineHeight: 0 }}
                  aria-label={`Remove ${q.label}`}
                  onClick={() => void removeQuickAction(q.id)}
                >
                  <Icon name="trash" size={12} />
                </button>
              </div>
            );
          })}
          <button
            className="glass-dashed"
            style={{ minHeight: 92, flexDirection: 'column', cursor: 'pointer' }}
            onClick={() => setSheet(true)}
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
                className={kind === 'deduct' ? 'on' : ''}
                style={kind === 'deduct' ? { color: 'var(--rose)' } : undefined}
                onClick={() => setKind('deduct')}
                role="tab"
                aria-selected={kind === 'deduct'}
              >
                Deduct (−)
              </button>
              <button
                className={kind === 'add' ? 'on' : ''}
                style={kind === 'add' ? { color: 'var(--emerald)' } : undefined}
                onClick={() => setKind('add')}
                role="tab"
                aria-selected={kind === 'add'}
              >
                Add (+)
              </button>
            </div>

            <div className="pills">
              {data.sources.map((s) => (
                <button
                  key={s.id}
                  className={`pill${effectiveSource?.id === s.id ? ' on' : ''}`}
                  onClick={() => setSourceId(s.id)}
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
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <input
              className="field"
              placeholder="Note (e.g., Grab ride)"
              maxLength={60}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <button className="cta" style={{ borderRadius: 999 }} onClick={() => void submitManual()}>
              {kind === 'deduct' ? 'Deduct' : 'Add'} {amtPreview} {kind === 'deduct' ? 'from' : 'to'}{' '}
              {effectiveSource?.name ?? 'source'}
            </button>
          </div>
        </div>
      </section>

      <section>
        <h2 className="section-label">Recent activity</h2>
        <div className="glass-card list" style={{ gap: 0, padding: '4px 14px' }}>
          {data.transactions.slice(0, 8).map((t, i) => (
            <div key={t.id} className="row" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--divider)' : 'none' }}>
              <span className={`tx-badge ${t.amount < 0 ? 'out' : 'in'}`}>
                <Icon name={t.amount < 0 ? 'arrowUpRight' : 'arrowDownLeft'} size={12} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tx-label" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{t.label}</div>
                <div className="muted small">{sourceName(t.sourceId)} · {relativeTime(t.at)}</div>
              </div>
              <span className={`num nowrap ${t.amount < 0 ? 'out-text' : 'in-text'}`} style={{ fontWeight: 600, fontSize: 13 }}>
                {formatPHP(t.amount, true)}
              </span>
              <button aria-label="Delete transaction" className="muted" onClick={() => void removeTransaction(t.id)}>
                <Icon name="trash" size={14} />
              </button>
            </div>
          ))}
          {data.transactions.length === 0 && <p className="muted small" style={{ padding: '8px 0' }}>Nothing logged yet.</p>}
        </div>
      </section>

      {sheet && (
        <PresetSheet
          data={data}
          onClose={() => setSheet(false)}
          onSave={async (p) => {
            await addQuickAction(p);
            setSheet(false);
            toast(`Preset "${p.label}" saved`);
          }}
        />
      )}
    </div>
  );
}

function PresetSheet({
  data,
  onClose,
  onSave,
}: {
  data: TrakrData;
  onClose: () => void;
  onSave: (p: { label: string; amount: number; sourceId: string; icon: string }) => Promise<void>;
}) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<Kind>('deduct');
  const [sourceId, setSourceId] = useState(data.sources[0]?.id ?? '');
  const [icon, setIcon] = useState('wallet');
  const value = parseFloat(amount);
  const valid = label.trim().length > 0 && Number.isFinite(value) && value > 0 && sourceId !== '';

  return (
    <BottomSheet title="New Quick Action" onClose={onClose}>
      <div className="form">
        <input className="field" placeholder="Label (e.g., Grab Ride)" maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} />
        <Segmented<Kind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'deduct', label: 'Deduct (−)' },
            { value: 'add', label: 'Add (+)' },
          ]}
        />
        <input className="field num" type="number" step="0.01" min="0" inputMode="decimal" placeholder="₱ Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <div className="pills">
          {data.sources.map((s) => (
            <button key={s.id} className={`pill${sourceId === s.id ? ' on' : ''}`} onClick={() => setSourceId(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
        <div className="pills">
          {ICON_CHOICES.map((n) => (
            <button key={n} className={`pill${icon === n ? ' on' : ''}`} onClick={() => setIcon(n)} aria-label={n}>
              <Icon name={n} size={15} />
            </button>
          ))}
        </div>
        <button
          className="cta"
          style={{ borderRadius: 999 }}
          disabled={!valid}
          onClick={() => void onSave({ label, amount: kind === 'deduct' ? -value : value, sourceId, icon })}
        >
          Save Preset
        </button>
      </div>
    </BottomSheet>
  );
}
