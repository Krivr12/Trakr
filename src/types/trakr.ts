export interface LatestTx {
  label: string;
  amount: number;
  at: string;
}

export interface Source {
  id: string;
  name: string;
  role: string;
  icon: string;
  accent: string;
  accentSoft: string;
  /** Opening balance (stored). */
  opening: number;
  /** Live balance = opening + non-deleted transactions. */
  balance: number;
  isHub: boolean;
  showInCarousel: boolean;
  sortOrder: number;
  latestTx: LatestTx | null;
}

export interface QuickAction {
  id: string;
  label: string;
  amount: number;
  sourceId: string;
  icon: string;
  sortOrder: number;
}

export interface Tx {
  id: string;
  sourceId: string;
  label: string;
  amount: number;
  at: string;
}

export interface Bucket {
  id: string;
  backingSourceId: string;
  name: string;
  percent: number;
  color: string;
  soft: string;
  subtext: string;
  hasDrilldown: boolean;
  sortOrder: number;
}

export interface Allocation {
  id: string;
  bucketId: string;
  name: string;
  mode: 'percent' | 'fixed';
  value: number;
  color: string;
  sortOrder: number;
}

export interface TrakrData {
  sources: Source[];
  quickActions: QuickAction[];
  transactions: Tx[];
  buckets: Bucket[];
  allocations: Allocation[];
}
