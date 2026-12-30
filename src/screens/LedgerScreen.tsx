import { useEffect, useState, type ReactNode } from 'react';
import Icon from '../components/Icon';
import TransactionCard from '../components/TransactionCard';
import { formatPHP, formatTxDateTime, round2 } from '../lib/finance';
import { removeTransaction } from '../lib/repo';
import type { TrakrData, Tx } from '../types/trakr';

export type LedgerDir = 'all' | 'inflow' | 'expense';

export interface LedgerFilter {
  search: string;
  sourceId: string; // 'all' or source.id
  dir: LedgerDir;
}

interface Props {
  data: TrakrData;
  isDesktop: boolean;
  controls: ReactNode;
  filter: LedgerFilter;
  onFilterChange: (patch: Partial<LedgerFilter>) => void;
  onOpenQuickLog: () => void;
  onBackMobile: () => void;
  toast: (msg: string) => void;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function LedgerScreen({
  data,
  isDesktop,
  controls,
  filter,
  onFilterChange,
  onOpenQuickLog,
  onBackMobile,
  toast,
}: Props) {
  const [armedUndoId, setArmedUndoId] = useState<string | null>(null);

  useEffect(() => {
    if (!armedUndoId) return;
    const t = window.setTimeout(() => setArmedUndoId(null), 2600);
    return () => window.clearTimeout(t);
  }, [armedUndoId]);

  const sourceById = new Map(data.sources.map((s) => [s.id, s]));
  const q = filter.search.trim().toLowerCase();

  const rows: Tx[] = data.transactions.filter((tx) => {
    if (filter.sourceId !== 'all' && tx.sourceId !== filter.sourceId) return false;
    if (filter.dir === 'inflow' && tx.amount < 0) return false;
    if (filter.dir === 'expense' && tx.amount >= 0) return false;
    if (q) {
      const srcName = sourceById.get(tx.sourceId)?.name ?? '';
      const hay = `${tx.label} ${srcName} ${formatTxDateTime(tx.at)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const inflow = round2(rows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0));
  const outflow = round2(rows.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0));
  const net = round2(inflow + outflow);

  function exportCsv() {
    if (rows.length === 0) {
      toast('No rows to export');
      return;
    }
    const header = ['Date', 'Label', 'Source', 'Direction', 'Amount_PHP'];
    const lines = [
      header.join(','),
      ...rows.map((tx) =>
        [
          tx.at,
          tx.label,
          sourceById.get(tx.sourceId)?.name ?? 'Unknown',
          tx.amount >= 0 ? 'Inflow' : 'Expense',
          tx.amount.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const now = new Date();
    const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.href = url;
    a.download = `trakr-ledger-${ymd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${rows.length} ${rows.length === 1 ? 'entry' : 'entries'} to CSV`);
  }

  async function handleUndo(tx: Tx) {
    if (armedUndoId !== tx.id) {
      setArmedUndoId(tx.id);
      return;
    }
    await removeTransaction(tx.id);
    setArmedUndoId(null);
    toast(`Undid "${tx.label}"`);
  }

  const filterBar = (
    <>
      <div className="search-wrap">
        <span className="search-icon">
          <Icon name="search" size={14} />
        </span>
        <input
          type="text"
          className="field"
          style={{ height: 36, paddingLeft: 34, fontSize: 12.5 }}
          placeholder="Search notes or sources..."
          value={filter.search}
          onChange={(e) => onFilterChange({ search: e.target.value })}
        />
      </div>

      <div className="pills">
        <button
          type="button"
          className={`pill${filter.sourceId === 'all' ? ' on' : ''}`}
          onClick={() => onFilterChange({ sourceId: 'all' })}
        >
          All Sources
        </button>
        {data.sources.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`pill${filter.sourceId === s.id ? ' on' : ''}`}
            onClick={() => onFilterChange({ sourceId: s.id })}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="pills">
        {(
          [
            { k: 'all', l: 'All' },
            { k: 'inflow', l: 'Inflow' },
            { k: 'expense', l: 'Expense' },
          ] as const
        ).map((d) => {
          const active = filter.dir === d.k;
          return (
            <button
              key={d.k}
              type="button"
              className="pill"
              style={
                active
                  ? { background: 'var(--sky-soft)', color: 'var(--sky)', fontWeight: 600 }
                  : undefined
              }
              onClick={() => onFilterChange({ dir: d.k })}
            >
              {d.l}
            </button>
          );
        })}
      </div>
    </>
  );

  if (isDesktop) {
    return (
      <div className="view-enter">
        <div className="view-header">
          <div>
            <h1 className="view-title">Ledger</h1>
            <p className="view-subtitle">
              Full searchable local-first transaction history — exportable to CSV and synced with Supabase on demand.
            </p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="secondary-btn" onClick={exportCsv}>
              <Icon name="download" size={14} /> Export CSV
            </button>
            <button
              type="button"
              className="cta"
              style={{ width: 'auto', height: 36, padding: '0 16px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={onOpenQuickLog}
            >
              <Icon name="plus" size={14} /> Log Entry
            </button>
          </div>
        </div>

        <div className="glass-card ledger-controls">{filterBar}</div>

        <div className="glass-card ledger-card">
          <div className="ledger-table-wrap soft-scroll">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th style={{ width: 185 }}>Date &amp; Time</th>
                  <th>Label</th>
                  <th style={{ width: 140 }}>Source</th>
                  <th style={{ width: 120 }}>Direction</th>
                  <th style={{ textAlign: 'right', width: 150 }}>Amount</th>
                  <th style={{ textAlign: 'right', width: 96 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: '48px 16px' }}>
                      No matching transactions found.
                    </td>
                  </tr>
                ) : (
                  rows.map((tx) => {
                    const src = sourceById.get(tx.sourceId);
                    const isPos = tx.amount >= 0;
                    const armed = armedUndoId === tx.id;
                    return (
                      <tr key={tx.id}>
                        <td className="num nowrap muted" style={{ fontSize: 12 }}>
                          {formatTxDateTime(tx.at)}
                        </td>
                        <td style={{ fontWeight: 500 }}>{tx.label}</td>
                        <td>
                          {src ? (
                            <span
                              className="badge nowrap"
                              style={{ background: src.accentSoft, color: src.accent }}
                            >
                              {src.name}
                            </span>
                          ) : (
                            <span className="muted small">Unknown</span>
                          )}
                        </td>
                        <td>
                          <span
                            className="badge nowrap"
                            style={{
                              background: isPos ? 'var(--emerald-soft)' : 'var(--rose-soft)',
                              color: isPos ? 'var(--emerald)' : 'var(--rose)',
                            }}
                          >
                            {isPos ? 'Inflow' : 'Expense'}
                          </span>
                        </td>
                        <td
                          className={`num nowrap ${isPos ? 'in-text' : 'out-text'}`}
                          style={{ textAlign: 'right', fontWeight: 600 }}
                        >
                          {formatPHP(tx.amount, true)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="badge"
                            style={{
                              cursor: 'pointer',
                              padding: '4px 9px',
                              background: armed ? 'var(--rose-soft)' : 'var(--pill-bg)',
                              color: armed ? 'var(--rose)' : 'var(--text-muted)',
                            }}
                            title="Reverse entry and restore source balance"
                            onClick={() => void handleUndo(tx)}
                          >
                            {armed ? 'Undo?' : <Icon name="undo" size={13} />}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="ledger-footer num">
            <span>
              Showing <strong style={{ color: 'var(--text-primary)' }}>{rows.length}</strong>{' '}
              {rows.length === 1 ? 'transaction' : 'transactions'}
            </span>
            <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
              <span>
                Inflow: <strong className="in-text">{formatPHP(inflow, true)}</strong>
              </span>
              <span>
                Outflow: <strong className="out-text">{formatPHP(outflow)}</strong>
              </span>
              <span>
                Net flow:{' '}
                <strong className={net >= 0 ? 'in-text' : 'out-text'}>{formatPHP(net, true)}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Mobile / Tablet card ledger view
  return (
    <div className="screen">
      <div className="row between">
        <button type="button" className="link-btn" style={{ fontSize: 13 }} onClick={onBackMobile}>
          <Icon name="chevronLeft" size={15} /> Balance
        </button>
        {controls}
      </div>

      <header className="screen-head">
        <h1>Ledger</h1>
        <button type="button" className="secondary-btn" onClick={exportCsv}>
          <Icon name="download" size={13} /> CSV
        </button>
      </header>

      <section className="glass-card form" style={{ gap: 10 }}>
        {filterBar}
      </section>

      <section className="glass-card row between small num" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="muted">{rows.length} shown</span>
        <span className="in-text" style={{ fontWeight: 600 }}>{formatPHP(inflow, true)}</span>
        <span className="out-text" style={{ fontWeight: 600 }}>{formatPHP(outflow)}</span>
        <span style={{ fontWeight: 700, color: net >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
          Net {formatPHP(net, true)}
        </span>
      </section>

      <section className="list">
        {rows.map((tx) => (
          <TransactionCard
            key={tx.id}
            tx={tx}
            sourceName={sourceById.get(tx.sourceId)?.name ?? 'Unknown'}
            twoTapConfirm
            onDelete={(id) => {
              void removeTransaction(id).then(() => toast(`Undid "${tx.label}"`));
            }}
          />
        ))}
        {rows.length === 0 && (
          <div className="glass-card muted small" style={{ textAlign: 'center', padding: '24px 14px' }}>
            No matching transactions found.
          </div>
        )}
      </section>
    </div>
  );
}
