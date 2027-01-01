import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

export type SheetMode = 'page' | 'modal';

/**
 * Portaled overlay so it always renders above the sticky bottom navbar:
 * - mode="page"  -> Full-screen form page on mobile (< 768px, never blocked by keyboard);
 *                   centered 448px modal dialog on tablet/desktop (>= 768px).
 * - mode="modal" -> Centered modal dialog on all viewports (mobile, tablet, desktop).
 */
export function BottomSheet({
  title,
  onClose,
  mode = 'page',
  children,
}: {
  title: string;
  onClose: () => void;
  mode?: SheetMode;
  children: ReactNode;
}) {
  const isPage = mode === 'page';
  const node = (
    <div
      className={`sheet-backdrop${isPage ? ' is-page' : ' is-modal'}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`sheet-panel${isPage ? ' is-page' : ' is-modal'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          {isPage && (
            <button type="button" className="link-btn form-page-back" onClick={onClose}>
              <Icon name="chevronLeft" size={16} /> Back
            </button>
          )}
          <h2>{title}</h2>
          <button type="button" className="icon-btn sheet-close-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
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
        <button
          key={o.value}
          type="button"
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
          role="tab"
          aria-selected={value === o.value}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StackedBar({
  segments,
  height = 12,
}: {
  segments: { id: string; pct: number; color: string }[];
  height?: 6 | 10 | 12;
}) {
  return (
    <div className={`bar h${height}`}>
      {segments.map((s) => (
        <span key={s.id} style={{ width: `${Math.max(0, s.pct)}%`, background: s.color }} />
      ))}
    </div>
  );
}
