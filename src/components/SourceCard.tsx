import { formatPHP, relativeTime, sourceTintClass } from '../lib/finance';
import type { Source } from '../types/trakr';
import Icon from './Icon';
import SourceIcon from './SourceIcon';

interface Props {
  source: Source;
  bucketCount?: number;
  highlighted?: boolean;
  hideBalance?: boolean;
  onClick?: () => void;
}

export default function SourceCard({ source, bucketCount, highlighted, hideBalance, onClick }: Props) {
  const tx = source.latestTx;
  return (
    <article
      className={`glass-card source-card ${sourceTintClass(source.accent, source.name)}${highlighted ? ' highlight' : ''}`}
      style={{ ['--hl' as string]: source.accent, cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
    >
      <div className="source-main">
        <div className="icon-badge" style={{ background: source.accentSoft, color: source.accent, overflow: 'hidden' }}>
          <SourceIcon source={source} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="source-title nowrap">{source.name}</div>
          <div className="source-sub">
            {source.role}
            {bucketCount ? (
              <>
                {' · '}
                <span style={{ color: 'var(--teal)', fontWeight: 600 }}>{bucketCount} buckets</span>
              </>
            ) : null}
          </div>
        </div>
        <div className="source-balance num nowrap">{hideBalance ? '₱••••••' : formatPHP(source.balance)}</div>
      </div>
      <div className="source-tx">
        {tx ? (
          <>
            <span className={`tx-badge ${tx.amount < 0 ? 'out' : 'in'}`}>
              <Icon name={tx.amount < 0 ? 'arrowUpRight' : 'arrowDownLeft'} size={13} />
            </span>
            <span className="tx-label">{tx.label}</span>
            <span className="muted nowrap" style={{ fontSize: 10.5 }}>{relativeTime(tx.at)}</span>
            <span className={`num nowrap ${tx.amount < 0 ? 'out-text' : 'in-text'}`} style={{ fontWeight: 600, fontSize: 11.5 }}>
              {formatPHP(tx.amount, true)}
            </span>
          </>
        ) : (
          <span className="muted small">No transactions yet</span>
        )}
      </div>
    </article>
  );
}
