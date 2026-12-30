import { useEffect, useRef } from 'react';
import { bucketAmount, formatPHP, formatPHPCompact, todayNet, totalBalance } from '../lib/finance';
import type { Bucket, Source, Tx } from '../types/trakr';
import Icon from './Icon';

interface Props {
  sources: Source[];
  buckets: Bucket[];
  transactions: Tx[];
  active: number;
  onActiveChange: (i: number) => void;
  onOpenSavings: () => void;
}

/** Slide 0 = Total, then one slide per source shown in the carousel (Cash, Maya, MariBank). */
export default function BalanceCarousel({ sources, buckets, transactions, active, onActiveChange, onOpenSavings }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const slides = sources.filter((s) => s.showInCarousel);
  const count = slides.length + 1;
  const total = totalBalance(sources);
  const net = todayNet(transactions);
  const hub = sources.find((s) => s.isHub);
  const travel = buckets.find((b) => b.hasDrilldown) ?? buckets[1];
  const travelAmt = hub && travel ? bucketAmount(travel, hub.balance) : 0;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const child = el.children[active] as HTMLElement | undefined;
    if (child && Math.abs(el.scrollLeft - (child.offsetLeft - 16)) > 4) {
      el.scrollTo({ left: child.offsetLeft - 16, behavior: 'smooth' });
    }
  }, [active]);

  function onScroll() {
    const el = track.current;
    if (!el) return;
    const first = el.children[0] as HTMLElement | undefined;
    if (!first) return;
    const step = first.offsetWidth + 10;
    const i = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / step)));
    if (i !== active) onActiveChange(i);
  }

  return (
    <section aria-label="Balances">
      <div className="carousel-shell">
        <div className="carousel-track" ref={track} onScroll={onScroll}>
          {/* Slide 0: Total Balance */}
          <div className="glass-hero slide">
            <div className="label">Total Balance · All Sources</div>
            <div className="total num nowrap">{formatPHP(total)}</div>
            <div className="pills" style={{ marginTop: 12 }}>
              <span className="badge nowrap" style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)' }}>
                {sources.length} sources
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
                <span className="badge num nowrap" style={{ background: 'var(--sky-soft)', color: 'var(--sky)' }}>
                  {travel.name.split(' ')[0]} {travel.percent}%
                </span>
              )}
            </div>
          </div>

          {/* Per-source slides */}
          {slides.map((s) => {
            const share = total > 0 ? Math.round((s.balance / total) * 100) : 0;
            const hubBuckets = s.isHub ? buckets.filter((b) => b.backingSourceId === s.id).length : 0;
            return (
              <div
                key={s.id}
                className="glass-hero slide"
                style={{
                  background: `linear-gradient(135deg, color-mix(in srgb, ${s.accent} 18%, transparent), var(--glass-bg-strong) 72%)`,
                }}
              >
                <div className="row between">
                  <div className="label nowrap">
                    {s.name} · {s.role}
                  </div>
                  <span
                    className="icon-badge"
                    style={{ width: 26, height: 26, borderRadius: 9, background: s.accentSoft, color: s.accent }}
                  >
                    <Icon name={s.icon} size={14} />
                  </span>
                </div>
                <div className="total num nowrap">{formatPHP(s.balance)}</div>
                <div className="pills" style={{ marginTop: 12 }}>
                  {s.isHub ? (
                    <>
                      <span className="badge nowrap" style={{ background: s.accentSoft, color: s.accent }}>
                        {hubBuckets} buckets
                      </span>
                      {travel && (
                        <span className="badge num nowrap" style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)' }}>
                          {travel.name.split(' ')[0]} {formatPHPCompact(travelAmt)}
                        </span>
                      )}
                      <button
                        className="badge nowrap"
                        style={{ background: 'var(--cta-bg)', color: 'var(--cta-text)' }}
                        onClick={onOpenSavings}
                      >
                        Open Savings →
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="badge num nowrap" style={{ background: s.accentSoft, color: s.accent }}>
                        {share}% of total
                      </span>
                      {s.latestTx && (
                        <span className="badge num nowrap" style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)' }}>
                          {s.latestTx.label.split(' ')[0]} {formatPHPCompact(s.latestTx.amount, true)}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          className="carousel-arrow left"
          onClick={() => onActiveChange((active - 1 + count) % count)}
          aria-label="Previous card"
        >
          <Icon name="chevronLeft" size={14} />
        </button>
        <button
          className="carousel-arrow right"
          onClick={() => onActiveChange((active + 1) % count)}
          aria-label="Next card"
        >
          <Icon name="chevronRight" size={14} />
        </button>
      </div>

      <div className="dots" role="tablist" aria-label="Balance cards">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            className={`dot${i === active ? ' active' : ''}`}
            onClick={() => onActiveChange(i)}
            aria-label={i === 0 ? 'Show Total Balance card' : `Show ${slides[i - 1]?.name ?? 'source'} card`}
            aria-selected={i === active}
            role="tab"
          />
        ))}
      </div>
    </section>
  );
}
