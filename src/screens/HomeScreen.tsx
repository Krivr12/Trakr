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
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  onOpenSavings: () => void;
  onOpenLedger: () => void;
}

export default function HomeScreen({
  data,
  controls,
  selectedSourceId,
  onSelectSource,
  hideBalances,
  onToggleHideBalances,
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

  const filteredTxs = selectedSource
    ? data.transactions.filter((t) => t.sourceId === selectedSource.id).slice(0, 60)
    : [];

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
        hideBalances={hideBalances}
        onToggleHideBalances={onToggleHideBalances}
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

        {/* GPU-only opacity + translateY transition on slide switch (zero layout thrash) */}
        <div key={selectedSource?.id ?? 'all'} className="list home-list-enter">
          {!selectedSource ? (
            data.sources.length === 0 ? (
              <div className="glass-card muted small" style={{ textAlign: 'center', padding: '20px 14px' }}>
                No sources yet.
              </div>
            ) : (
              data.sources.map((s) => (
                <SourceCard
                  key={s.id}
                  source={s}
                  hideBalance={hideBalances}
                  bucketCount={s.isHub ? data.buckets.filter((b) => b.backingSourceId === s.id).length : undefined}
                  onClick={() => onSelectSource(s.id)}
                />
              ))
            )
          ) : filteredTxs.length === 0 ? (
            <div className="glass-card muted small" style={{ textAlign: 'center', padding: '20px 14px' }}>
              No transactions for {selectedSource.name} yet.
            </div>
          ) : (
            filteredTxs.map((t) => (
              <TransactionCard
                key={t.id}
                tx={t}
                sourceName={selectedSource.name}
                onDelete={(id) => void removeTransaction(id)}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
