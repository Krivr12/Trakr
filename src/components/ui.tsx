import type { ReactNode } from 'react';
import Icon from './Icon';

export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ message, isError = false }: { message: string; isError?: boolean }) {
  return (
    <div className={`toast${message ? ' show' : ''}`} role="status">
      <Icon
        name={isError ? 'close' : 'check'}
        size={13}
        style={{ color: isError ? 'var(--toast-err)' : 'var(--toast-ok)' }}
      />
      <span>{message}</span>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)} role="tab" aria-selected={value === o.value}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StackedBar({ segments, height = 12 }: { segments: { id: string; pct: number; color: string }[]; height?: 6 | 10 | 12 }) {
  return (
    <div className={`bar h${height}`}>
      {segments.map((s) => (
        <span key={s.id} style={{ width: `${Math.max(0, s.pct)}%`, background: s.color }} />
      ))}
    </div>
  );
}
