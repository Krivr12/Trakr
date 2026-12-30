import { useState } from 'react';
import { formatPHPCompact } from '../lib/finance';
import { addQuickAction, logTransaction } from '../lib/repo';
import type { TrakrData } from '../types/trakr';
import Icon, { ICON_CHOICES } from './Icon';
import { BottomSheet, Segmented } from './ui';

export type EntryKind = 'deduct' | 'add';

export interface ManualDraft {
  kind: EntryKind;
  sourceId: string;
  amount: string;
  note: string;
}

export function QuickLogSheet({
  data,
  onClose,
  toast,
}: {
  data: TrakrData;
  onClose: () => void;
  toast: (msg: string) => void;
}) {
  const [kind, setKind] = useState<EntryKind>('deduct');
  const [sourceId, setSourceId] = useState(data.sources[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');

  const parsed = parseFloat(amount);
  const src = data.sources.find((s) => s.id === sourceId) ?? data.sources[0];
  const valid = Boolean(src) && Number.isFinite(parsed) && parsed > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !src) return;
    const delta = kind === 'deduct' ? -parsed : parsed;
    await logTransaction({
      sourceId: src.id,
      label: label.trim() || (kind === 'deduct' ? 'Manual Expense' : 'Manual Deposit'),
      amount: delta,
    });
    toast(`${formatPHPCompact(delta, true)} · ${src.name}`);
    onClose();
  }

  return (
    <BottomSheet title="Quick Log Transaction" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <Segmented<EntryKind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'deduct', label: 'Deduct (−)' },
            { value: 'add', label: 'Add (+)' },
          ]}
        />
        <div>
          <span className="form-label">Source</span>
          <div className="pills">
            {data.sources.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`pill${src?.id === s.id ? ' on' : ''}`}
                onClick={() => setSourceId(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="ql-amount">Amount (₱)</label>
          <div className="amount-wrap">
            <span className="amount-prefix">₱</span>
            <input
              id="ql-amount"
              autoFocus
              className="field amount-field num"
              type="number"
              step="0.01"
              min="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="ql-note">Note / Label</label>
          <input
            id="ql-note"
            className="field"
            placeholder="e.g., Grab ride or Groceries"
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <button type="submit" className="cta" disabled={!valid}>
          Log Transaction
        </button>
      </form>
    </BottomSheet>
  );
}

export function PresetSheet({
  data,
  onClose,
  toast,
}: {
  data: TrakrData;
  onClose: () => void;
  toast: (msg: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<EntryKind>('deduct');
  const [sourceId, setSourceId] = useState(data.sources[0]?.id ?? '');
  const [icon, setIcon] = useState('wallet');
  const value = parseFloat(amount);
  const valid = label.trim().length > 0 && Number.isFinite(value) && value > 0 && sourceId !== '';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    await addQuickAction({
      label,
      amount: kind === 'deduct' ? -value : value,
      sourceId,
      icon,
    });
    toast(`Preset "${label.trim()}" saved`);
    onClose();
  }

  return (
    <BottomSheet title="New Quick Action Preset" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <div>
          <label className="form-label" htmlFor="np-label">Label</label>
          <input
            id="np-label"
            autoFocus
            className="field"
            placeholder="e.g., Grab Ride"
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <Segmented<EntryKind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'deduct', label: 'Deduct (−)' },
            { value: 'add', label: 'Add (+)' },
          ]}
        />
        <div>
          <label className="form-label" htmlFor="np-amount">Amount (₱)</label>
          <input
            id="np-amount"
            className="field num"
            type="number"
            step="0.01"
            min="0.01"
            inputMode="decimal"
            placeholder="120"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <span className="form-label">Source</span>
          <div className="pills">
            {data.sources.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`pill${sourceId === s.id ? ' on' : ''}`}
                onClick={() => setSourceId(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="form-label">Icon</span>
          <div className="pills">
            {ICON_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                className={`pill${icon === n ? ' on' : ''}`}
                onClick={() => setIcon(n)}
                aria-label={n}
              >
                <Icon name={n} size={15} />
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="cta" disabled={!valid}>
          Save Preset
        </button>
      </form>
    </BottomSheet>
  );
}
