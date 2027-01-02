import { useEffect, useRef } from 'react';
import {
  bucketAmount,
  formatPHP,
  formatPHPCompact,
  getCarouselSources,
  sourceTintClass,
  todayNet,
  totalBalance,
} from '../lib/finance';
import type { Bucket, Source, Tx } from '../types/trakr';
import Icon from './Icon';
import SourceIcon from './SourceIcon';

const MASKED = '₱••••••';

interface Props {
  sources: Source[];
  buckets: Bucket[];
  transactions: Tx[];
  active: number;
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  onActiveChange: (i: number) => void;
  onOpenSavings: () => void;
}

/** Slide 0 = Total, then Cash -> MariBank -> GCash -> Maya. */
export default function BalanceCarousel({
  sources,
  buckets,
  transactions,
  active,
  hideBalances,
  onToggleHideBalances,
  onActiveChange,
  onOpenSavings,
}: Props) {
  const track = useRef<HTMLDivElement>(null);
  const didMount = useRef(false);
  // Tracks slides emitted by the user's own swipe so useEffect never calls scrollTo() during a swipe
  const fromSwipe = useRef<number | null>(null);
  // Tracks programmatic scrollTo (dot click / source card tap) so mid-flight scroll events don't override it
  const programmaticTarget = useRef<number | null>(null);
  const progTimer = useRef<number | undefined>(undefined);
  const drag = useRef<{ down: boolean; startX: number; scrollLeft: number }>({
    down: false,
    startX: 0,
    scrollLeft: 0,
  });

  const slides = getCarouselSources(sources);
  const count = slides.length + 1;
  const total = totalBalance(sources);
  const net = todayNet(transactions);
  const hub = sources.find((s) => s.isHub);
  const travel = buckets.find((b) => b.name.toLowerCase().includes('travel')) ?? buckets[1];
  const travelAmt = hub && travel ? bucketAmount(travel, hub.balance) : 0;

  function nearestIndex(el: HTMLDivElement): number {
    const first = el.children[0] as HTMLElement | undefined;
    if (!first) return 0;
    const step = first.offsetWidth + 10;
    return Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / step)));
  }

  // Only scroll programmatically when `active` changed externally (dot click, source tap, resize)
  useEffect(() => {
    if (fromSwipe.current === active) {
      fromSwipe.current = null;
      return;
    }
    const el = track.current;
    if (!el || drag.current.down) return;
    const initial = !didMount.current;
    didMount.current = true;

    const syncPos = () => {
      const child = el.children[active] as HTMLElement | undefined;
      if (!child) return;
      const targetLeft = child.offsetLeft - 16;
      if (Math.abs(el.scrollLeft - targetLeft) <= 4) return;

      programmaticTarget.current = targetLeft;
      window.clearTimeout(progTimer.current);
      el.scrollTo({ left: targetLeft, behavior: initial ? 'auto' : 'smooth' });
      progTimer.current = window.setTimeout(() => {
        programmaticTarget.current = null;
      }, initial ? 50 : 380);
    };

    if (initial) {
      const id = window.requestAnimationFrame(syncPos);
      return () => window.cancelAnimationFrame(id);
    }
    syncPos();
  }, [active]);

  useEffect(() => () => window.clearTimeout(progTimer.current), []);

  // Immediate 0ms update as soon as the swipe crosses the halfway point into the next card
  function onScroll() {
    const el = track.current;
    if (!el || drag.current.down) return;
    if (programmaticTarget.current !== null) {
      if (Math.abs(el.scrollLeft - programmaticTarget.current) <= 3) {
        programmaticTarget.current = null;
        window.clearTimeout(progTimer.current);
      }
      return;
    }
    const i = nearestIndex(el);
    if (i !== active) {
      fromSwipe.current = i;
      onActiveChange(i);
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'touch' || (e.target as HTMLElement).closest('button')) return;
    const el = track.current;
    if (!el) return;
    programmaticTarget.current = null;
    drag.current = { down: true, startX: e.clientX, scrollLeft: el.scrollLeft };
    el.classList.add('dragging');
    el.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = track.current;
    if (!el || !drag.current.down) return;
    el.scrollLeft = drag.current.scrollLeft - (e.clientX - drag.current.startX) * 1.1;
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const el = track.current;
    if (!el || !drag.current.down) return;
    drag.current.down = false;
    el.classList.remove('dragging');
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    const i = nearestIndex(el);
    const child = el.children[i] as HTMLElement | undefined;
    if (child) {
      const targetLeft = child.offsetLeft - 16;
      programmaticTarget.current = targetLeft;
      window.clearTimeout(progTimer.current);
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      progTimer.current = window.setTimeout(() => {
        programmaticTarget.current = null;
      }, 360);
    }
    if (i !== active) {
      fromSwipe.current = i;
      onActiveChange(i);
    }
  }

  return (
    <section aria-label="Balances">
      <div className="carousel-shell">
        <div
          className="carousel-track"
          ref={track}
          onScroll={onScroll}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {/* Slide 0: Total Balance */}
          <div className="glass-hero slide">
            <div className="row between">
              <div className="label">Total Balance · All Sources</div>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28, borderRadius: 9, color: 'var(--text-secondary)' }}
                onClick={onToggleHideBalances}
                aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
                title={hideBalances ? 'Show balances' : 'Hide balances'}
              >
                <Icon name={hideBalances ? 'eyeOff' : 'eye'} size={15} />
              </button>
            </div>
            <div className="total num nowrap">{hideBalances ? MASKED : formatPHP(total)}</div>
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
              <div key={s.id} className={`glass-hero slide ${sourceTintClass(s.accent, s.name)}`}>
                <div className="row between">
                  <div className="label nowrap">
                    {s.name} · {s.role}
                  </div>
                  <span
                    className="icon-badge"
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 9,
                      background: s.accentSoft,
                      color: s.accent,
                      overflow: 'hidden',
                    }}
                  >
                    <SourceIcon source={s} size={14} />
                  </span>
                </div>
                <div className="total num nowrap">{hideBalances ? MASKED : formatPHP(s.balance)}</div>
                <div className="pills" style={{ marginTop: 12 }}>
                  {s.isHub ? (
                    <>
                      <span className="badge nowrap" style={{ background: s.accentSoft, color: s.accent }}>
                        {hubBuckets} {hubBuckets === 1 ? 'bucket' : 'buckets'}
                      </span>
                      {travel && (
                        <span className="badge num nowrap" style={{ background: 'var(--pill-bg)', color: 'var(--text-secondary)' }}>
                          {travel.name.split(' ')[0]} {hideBalances ? '••••' : formatPHPCompact(travelAmt)}
                        </span>
                      )}
                      <button
                        type="button"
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
      </div>

      <div className="dots" role="tablist" aria-label="Balance cards">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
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
