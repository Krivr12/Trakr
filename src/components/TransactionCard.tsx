import { useEffect, useState } from 'react';
import { formatPHP, relativeTime } from '../lib/finance';
import type { Tx } from '../types/trakr';
import Icon from './Icon';

interface Props {
  tx: Tx;
  sourceName: string;
  onDelete?: (id: string) => void;
  twoTapConfirm?: boolean;
}

/** Individual floating glass card for a transaction, matching SourceCard proportions. */
export default function TransactionCard({ tx, sourceName, onDelete, twoTapConfirm = false }: Props) {
  const [armed, setArmed] = useState(false);
  const isOut = tx.amount < 0;

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 2500);
    return () => window.clearTimeout(t);
  }, [armed]);

  function handleClickDelete() {
    if (!onDelete) return;
    if (twoTapConfirm && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    onDelete(tx.id);
  }

  return (
    <article className="glass-card source-card">
      <div className="source-main">
        <div
          className="icon-badge"
          style={{
            background: isOut ? 'var(--rose-soft)' : 'var(--emerald-soft)',
            color: isOut ? 'var(--rose)' : 'var(--emerald)',
          }}
        >
          <Icon name={isOut ? 'arrowUpRight' : 'arrowDownLeft'} size={17} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="source-title truncate">{tx.label}</div>
          <div className="source-sub">
            {sourceName} · {relativeTime(tx.at)}
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          <div className={`source-balance num ${isOut ? 'out-text' : 'in-text'}`}>
            {formatPHP(tx.amount, true)}
          </div>
          {onDelete && (
            <button
              type="button"
              className={`tx-card-del${armed ? ' armed' : ''}`}
              aria-label={`Delete ${tx.label}`}
              onClick={handleClickDelete}
            >
              {armed ? 'Undo?' : <Icon name={twoTapConfirm ? 'undo' : 'trash'} size={14} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
