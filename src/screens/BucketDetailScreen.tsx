import type { ReactNode } from 'react';
import BucketInspector from '../components/BucketInspector';
import Icon from '../components/Icon';
import type { TrakrData } from '../types/trakr';

interface Props {
  data: TrakrData;
  bucketId: string;
  controls: ReactNode;
  toast: (message: string) => void;
  onBack: () => void;
}

export default function BucketDetailScreen({ data, bucketId, controls, toast, onBack }: Props) {
  const bucket = data.buckets.find((b) => b.id === bucketId);
  const hub = data.sources.find((s) => s.id === bucket?.backingSourceId);

  if (!bucket || !hub) {
    return (
      <div className="screen">
        <button type="button" className="link-btn" onClick={onBack}>
          <Icon name="chevronLeft" size={14} /> Savings
        </button>
        <p className="muted">Category not found.</p>
      </div>
    );
  }

  const hubBuckets = data.buckets.filter((b) => b.backingSourceId === hub.id);

  return (
    <div className="screen">
      <div className="row between">
        <button type="button" className="link-btn" style={{ fontSize: 13 }} onClick={onBack}>
          <Icon name="chevronLeft" size={15} /> Savings
        </button>
        <div className="row" style={{ gap: 8 }}>
          <span className="badge num nowrap" style={{ background: bucket.soft, color: bucket.color }}>
            {bucket.percent}% of {hub.name}
          </span>
          {controls}
        </div>
      </div>

      <BucketInspector
        bucket={bucket}
        hub={hub}
        allocations={data.allocations.filter((a) => a.bucketId === bucket.id)}
        canDeleteBucket={hubBuckets.length > 1}
        variant="mobile"
        toast={toast}
        onDeleted={onBack}
      />
    </div>
  );
}
