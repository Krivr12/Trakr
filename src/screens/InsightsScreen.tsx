import { useMemo, useState, type ReactNode } from 'react';
import Icon from '../components/Icon';
import {
  formatAxisTick,
  formatPHP,
  formatPHPCompact,
  isTransferLabel,
  round2,
} from '../lib/finance';
import type { TrakrData } from '../types/trakr';

const RANK_COLORS = ['#0284c7', '#0d9488', '#4f46e5', '#d97706', '#e11d48', '#64748b'];

function localYearMonth(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' });
}

interface Props {
  data: TrakrData;
  isDesktop: boolean;
  controls: ReactNode;
  excludeTransfers: boolean;
  onToggleExcludeTransfers: () => void;
  onBackMobile: () => void;
}

export default function InsightsScreen({
  data,
  isDesktop,
  controls,
  excludeTransfers,
  onToggleExcludeTransfers,
  onBackMobile,
}: Props) {
  const currentYm = localYearMonth(new Date());
  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYm]);
    for (const tx of data.transactions) {
      const d = new Date(tx.at);
      if (!Number.isNaN(d.getTime())) set.add(localYearMonth(d));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.transactions, currentYm]);

  const [selectedYm, setSelectedYm] = useState(currentYm);
  const activeYm = availableMonths.includes(selectedYm) ? selectedYm : currentYm;

  const monthRows = useMemo(() => {
    return data.transactions.filter((t) => {
      const d = new Date(t.at);
      if (Number.isNaN(d.getTime()) || localYearMonth(d) !== activeYm) return false;
      if (excludeTransfers && isTransferLabel(t.label)) return false;
      return true;
    });
  }, [data.transactions, activeYm, excludeTransfers]);

  const totalInflow = round2(monthRows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0));
  const totalOutflow = round2(
    monthRows.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0),
  );
  const netFlow = round2(totalInflow - totalOutflow);

  // Trailing 10-day window ending today (for current month) or end of selected month
  const days = useMemo(() => {
    const [y, m] = activeYm.split('-').map(Number);
    const now = new Date();
    const endDay =
      activeYm === currentYm
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
        : new Date(y, m, 0); // last day of selected month

    const list: { key: string; dayLabel: string; shortLabel: string; inflow: number; outflow: number }[] = [];
    for (let offset = 9; offset >= 0; offset--) {
      const d = new Date(endDay);
      d.setDate(endDay.getDate() - offset);
      const key = localDateKey(d);
      const dayTxs = data.transactions.filter((t) => {
        const td = new Date(t.at);
        if (Number.isNaN(td.getTime()) || localDateKey(td) !== key) return false;
        if (excludeTransfers && isTransferLabel(t.label)) return false;
        return true;
      });
      list.push({
        key,
        dayLabel: d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }),
        shortLabel: String(d.getDate()),
        inflow: round2(dayTxs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)),
        outflow: round2(dayTxs.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0)),
      });
    }
    return list;
  }, [activeYm, currentYm, data.transactions, excludeTransfers]);

  const rawMax = Math.max(100, ...days.map((d) => Math.max(d.inflow, d.outflow)));
  const step = rawMax <= 500 ? 100 : 500;
  const maxBarVal = Math.ceil(rawMax / step) * step;

  const rankedLabels = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of monthRows) {
      if (t.amount < 0) {
        totals.set(t.label, round2((totals.get(t.label) ?? 0) + Math.abs(t.amount)));
      }
    }
    return Array.from(totals.entries())
      .map(([label, amount]) => ({
        label,
        amount,
        pct: totalOutflow > 0 ? Math.round((amount / totalOutflow) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [monthRows, totalOutflow]);

  const rangeLabel =
    days.length > 0 ? `${days[0].dayLabel} – ${days[days.length - 1].dayLabel}` : formatMonthLabel(activeYm);

  const toolbar = (
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <button
        type="button"
        className="secondary-btn"
        style={
          excludeTransfers
            ? { background: 'var(--sky-soft)', color: 'var(--sky)', borderColor: 'transparent' }
            : undefined
        }
        onClick={onToggleExcludeTransfers}
      >
        {excludeTransfers ? '✓ ' : ''}Exclude Transfers
      </button>

      {availableMonths.length > 1 ? (
        <select
          className="secondary-btn"
          style={{ paddingRight: 10, cursor: 'pointer' }}
          value={activeYm}
          onChange={(e) => setSelectedYm(e.target.value)}
          aria-label="Select month"
        >
          {availableMonths.map((ym) => (
            <option key={ym} value={ym}>
              {formatMonthLabel(ym)}
            </option>
          ))}
        </select>
      ) : (
        <span className="secondary-btn" style={{ cursor: 'default' }}>
          {formatMonthLabel(activeYm)}
        </span>
      )}
    </div>
  );

  const body = (
    <>
      <div className="kpi-row">
        <div className="glass-card kpi-card">
          <div>
            <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>Monthly Inflow</span>
            <div className="kpi-value num in-text">{formatPHP(totalInflow, true)}</div>
          </div>
          <span
            className="icon-badge"
            style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--emerald-soft)', color: 'var(--emerald)' }}
          >
            <Icon name="arrowDownLeft" size={18} />
          </span>
        </div>

        <div className="glass-card kpi-card">
          <div>
            <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>Monthly Outflow</span>
            <div className="kpi-value num out-text">
              {totalOutflow > 0 ? `-${formatPHP(totalOutflow)}` : formatPHP(0)}
            </div>
          </div>
          <span
            className="icon-badge"
            style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--rose-soft)', color: 'var(--rose)' }}
          >
            <Icon name="arrowUpRight" size={18} />
          </span>
        </div>

        <div className="glass-card kpi-card">
          <div>
            <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>Net Cashflow</span>
            <div className={`kpi-value num ${netFlow >= 0 ? 'in-text' : 'out-text'}`}>
              {formatPHP(netFlow, true)}
            </div>
          </div>
          <span
            className="icon-badge"
            style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--sky-soft)', color: 'var(--sky)' }}
          >
            <Icon name="insights" size={18} />
          </span>
        </div>
      </div>

      <div className="charts-grid">
        <section className="glass-card chart-card">
          <div className="section-label" style={{ marginBottom: 4 }}>
            <span>Cashflow by Day ({rangeLabel})</span>
            <div className="row muted" style={{ gap: 12, fontSize: 11, fontWeight: 400 }}>
              <span className="row" style={{ gap: 5 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--emerald)' }} />
                Inflow
              </span>
              <span className="row" style={{ gap: 5 }}>
                <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--rose)' }} />
                Outflow
              </span>
            </div>
          </div>

          <div className="bars-wrapper">
            <div className="chart-gridlines">
              <div className="chart-gridline">
                <span className="chart-gridline-label num">{formatAxisTick(maxBarVal)}</span>
              </div>
              <div className="chart-gridline">
                <span className="chart-gridline-label num">{formatAxisTick(maxBarVal / 2)}</span>
              </div>
              <div className="chart-gridline">
                <span className="chart-gridline-label num">₱0</span>
              </div>
            </div>

            <div className="bars-stage">
              {days.map((d) => {
                const inH = d.inflow > 0 ? Math.max(5, (d.inflow / maxBarVal) * 100) : 0;
                const outH = d.outflow > 0 ? Math.max(5, (d.outflow / maxBarVal) * 100) : 0;
                return (
                  <div key={d.key} className="bar-col">
                    <div className="bar-tooltip num">
                      {d.dayLabel}:{' '}
                      <span style={{ color: '#34d399' }}>+{formatPHPCompact(d.inflow)}</span> /{' '}
                      <span style={{ color: '#fb7185' }}>-{formatPHPCompact(d.outflow)}</span>
                    </div>
                    <div className="bar-pair">
                      <div
                        className="pill-bar inflow"
                        style={{ height: `${inH.toFixed(1)}%`, opacity: d.inflow > 0 ? 1 : 0.14 }}
                      />
                      <div
                        className="pill-bar outflow"
                        style={{ height: `${outH.toFixed(1)}%`, opacity: d.outflow > 0 ? 1 : 0.14 }}
                      />
                    </div>
                    <span className="bar-date num">{d.shortLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="glass-card chart-card">
          <div className="section-label" style={{ marginBottom: 10 }}>
            <span>Spending by Label</span>
            <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>
              {rankedLabels.length} {rankedLabels.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="rank-list soft-scroll">
            {rankedLabels.length === 0 ? (
              <p className="muted small" style={{ margin: 'auto', textAlign: 'center', padding: '24px 8px' }}>
                No outflows recorded for this filter.
              </p>
            ) : (
              rankedLabels.map((item, idx) => (
                <div key={item.label} className="label-rank-row">
                  <div className="row between" style={{ gap: 8, fontSize: 13 }}>
                    <span className="truncate" style={{ fontWeight: 600 }}>{item.label}</span>
                    <span className="num nowrap" style={{ color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        -{formatPHPCompact(item.amount)}
                      </strong>
                      <span className="muted" style={{ marginLeft: 8, fontSize: 11 }}>
                        {item.pct}%
                      </span>
                    </span>
                  </div>
                  <div className="bar h8">
                    <span
                      style={{
                        width: `${Math.max(4, item.pct)}%`,
                        background: RANK_COLORS[idx % RANK_COLORS.length],
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );

  if (isDesktop) {
    return (
      <div className="view-enter">
        <div className="view-header">
          <div>
            <h1 className="view-title">Insights</h1>
            <p className="view-subtitle">
              Calm monthly snapshot for {formatMonthLabel(activeYm)} — derived live from your local ledger.
            </p>
          </div>
          {toolbar}
        </div>
        {body}
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="row between">
        <button type="button" className="link-btn" style={{ fontSize: 13 }} onClick={onBackMobile}>
          <Icon name="chevronLeft" size={15} /> Balance
        </button>
        {controls}
      </div>

      <header className="screen-head" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h1>Insights</h1>
        {toolbar}
      </header>

      {body}
    </div>
  );
}
