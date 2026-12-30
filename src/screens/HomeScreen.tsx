import type { ReactNode } from 'react';
import BalanceCarousel from '../components/BalanceCarousel';
import Icon from '../components/Icon';
import SourceCard from '../components/SourceCard';
import SourceIcon from '../components/SourceIcon';
import TransactionCard from '../components/TransactionCard';
import { getCarouselSources } from '../lib/finance';
import { removeTransaction } from '../lib/repo';
import type { Source, TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  controls: ReactNode;
  selectedSourceId: string | null;
  onSelectSource: (id: string | null) => void;
  onOpenSavings: () => void;
  onOpenLedger: () => void;
}

export default function HomeScreen({
  data,
  controls,
  selectedSourceId,
  onSelectSource,
  onOpenSavings,
  onOpenLedger,
}: Props) {
  const carouselSources = getCarouselSources(data.sources);
  const carouselIdx = selectedSourceId
    ? carouselSources.findIndex((s) => s.id === selectedSourceId)
    : -1;
  const activeSlide = carouselIdx !== -1 ? carouselIdx + 1 : 0;

  const selectedSource: Source | undefined = selectedSourceId
    ? data.sources.find((s) => s.id === selectedSourceId)
    : undefined;

  function handleSlideChange(idx: number) {
    if (idx <= 0) {
      onSelectSource(null);
    } else {
      const target = carouselSources[idx - 1];
      onSelectSource(target ? target.id : null);
    }
  }

  const sourceNameById = new Map(data.sources.map((s) => [s.id, s.name]));
  const recentTxs = data.transactions.slice(0, 60);
  const selectedHasTxs = selectedSource
    ? recentTxs.some((t) => t.sourceId === selectedSource.id)
    : false;

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Balance</h1>
        {controls}
      </header>

      <BalanceCarousel
        sources={data.sources}
        buckets={data.buckets}
        transactions={data.transactions}
        active={activeSlide}
        onActiveChange={handleSlideChange}
        onOpenSavings={onOpenSavings}
      />

      <section>
        <h2 className="section-label">
          {!selectedSource ? (
            <>
              <span>Sources</span>
              <button type="button" className="link-btn" onClick={onOpenLedger}>
                History <Icon name="chevronRight" size={13} />
              </button>
            </>
          ) : (
            <>
              <span className="row" style={{ gap: 6 }}>
                <span
                  className="icon-badge"
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    background: selectedSource.accentSoft,
                    color: selectedSource.accent,
                    overflow: 'hidden',
                  }}
                >
                  <SourceIcon source={selectedSource} size={12} />
                </span>
                <span>{selectedSource.name} Transactions</span>
              </span>
              <button type="button" className="link-btn" onClick={() => onSelectSource(null)}>
                All sources
              </button>
            </>
          )}
        </h2>

        <div className="collapse-list">
          {/* Source summary cards: expanded on Total Balance, smoothly collapsed when viewing a source */}
          {data.sources.map((s) => {
            const open = !selectedSource;
            return (
              <div key={`src-${s.id}`} className={`collapse-item${open ? ' open' : ''}`} aria-hidden={!open}>
                <div className="collapse-inner">
                  <div className="collapse-pad">
                    <SourceCard
                      source={s}
                      bucketCount={s.isHub ? data.buckets.filter((b) => b.backingSourceId === s.id).length : undefined}
                      onClick={() => onSelectSource(s.id)}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Individual per-transaction glass cards: smoothly expand/collapse as carousel slides change */}
          {recentTxs.map((t) => {
            const open = Boolean(selectedSource && t.sourceId === selectedSource.id);
            return (
              <div key={`tx-${t.id}`} className={`collapse-item${open ? ' open' : ''}`} aria-hidden={!open}>
                <div className="collapse-inner">
                  <div className="collapse-pad">
                    <TransactionCard
                      tx={t}
                      sourceName={sourceNameById.get(t.sourceId) ?? 'Unknown'}
                      onDelete={(id) => void removeTransaction(id)}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Empty state card when a selected source has zero transactions */}
          <div
            className={`collapse-item${selectedSource && !selectedHasTxs ? ' open' : ''}`}
            aria-hidden={!(selectedSource && !selectedHasTxs)}
          >
            <div className="collapse-inner">
              <div className="collapse-pad">
                <div className="glass-card muted small" style={{ textAlign: 'center', padding: '20px 14px' }}>
                  No transactions for {selectedSource?.name ?? 'this source'} yet.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
