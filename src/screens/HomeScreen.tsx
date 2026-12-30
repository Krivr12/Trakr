import type { ReactNode } from 'react';
import BalanceCarousel from '../components/BalanceCarousel';
import SourceCard from '../components/SourceCard';
import type { Source, TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  controls: ReactNode;
  activeSlide: number;
  onSlideChange: (i: number) => void;
  onOpenSavings: () => void;
}

export default function HomeScreen({ data, controls, activeSlide, onSlideChange, onOpenSavings }: Props) {
  const carouselSources = data.sources.filter((s) => s.showInCarousel);
  const highlightedId = activeSlide > 0 ? carouselSources[activeSlide - 1]?.id : undefined;

  function handleCardClick(source: Source) {
    const idx = carouselSources.findIndex((c) => c.id === source.id);
    if (idx !== -1) {
      if (activeSlide === idx + 1 && source.isHub) {
        onOpenSavings();
      } else {
        onSlideChange(idx + 1);
      }
    } else if (source.isHub) {
      onOpenSavings();
    }
  }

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
        onActiveChange={onSlideChange}
        onOpenSavings={onOpenSavings}
      />

      <section>
        <h2 className="section-label">
          <span>Sources</span>
          <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>Latest activity</span>
        </h2>
        <div className="list">
          {data.sources.map((s) => (
            <SourceCard
              key={s.id}
              source={s}
              highlighted={s.id === highlightedId}
              bucketCount={s.isHub ? data.buckets.filter((b) => b.backingSourceId === s.id).length : undefined}
              onClick={() => handleCardClick(s)}
            />
          ))}
          {data.sources.length === 0 && <p className="muted small">No sources yet.</p>}
        </div>
      </section>
    </div>
  );
}
