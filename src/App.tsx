import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import './styles/tokens.css';
import FloatingDock, { type Tab } from './components/FloatingDock';
import Icon from './components/Icon';
import { BottomSheet, Toast } from './components/ui';
import { useTrakrData } from './hooks/useTrakrData';
import { countDirty, db } from './lib/db';
import { ensureSeed } from './lib/repo';
import { syncNow, SyncError, type CloudConfig } from './lib/sync';
import ActionScreen from './screens/ActionScreen';
import BucketDetailScreen from './screens/BucketDetailScreen';
import HomeScreen from './screens/HomeScreen';
import SavingsScreen from './screens/SavingsScreen';

/** Catches render errors so a bad component never blanks the whole app. */
export class TrakrErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return <pre style={{ padding: 16, whiteSpace: 'pre-wrap' }}>Trakr crashed: {this.state.error.message}</pre>;
    }
    return this.props.children;
  }
}

type Theme = 'light' | 'dark';
type SyncState = { kind: 'idle' | 'busy' | 'ok' | 'error'; message: string };

export default function App(cloud: CloudConfig) {
  const { data, loading } = useTrakrData();
  const [tab, setTab] = useState<Tab>('home');
  const [bucketId, setBucketId] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('trakr-theme') === 'dark' ? 'dark' : 'light'));
  const [sync, setSync] = useState<SyncState>({ kind: 'idle', message: 'Local' });
  const [setupSql, setSetupSql] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);

  const dirty = useLiveQuery(countDirty, [data], 0) ?? 0;
  const lastSync = useLiveQuery(() => db.meta.get('lastSyncAt'), []);

  useEffect(() => {
    void ensureSeed();
  }, []);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('trakr-theme', theme);
  }, [theme]);

  const toast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current);
    setToastMsg(message);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 2200);
  }, []);

  async function onSync() {
    setSync({ kind: 'busy', message: 'Syncing…' });
    try {
      const r = await syncNow(cloud);
      setSync({ kind: 'ok', message: 'Synced' });
      toast(`Synced · ${r.pushed} sent, ${r.pulled} received${r.createdSchema ? ' · tables created' : ''}`);
    } catch (e) {
      const err = e instanceof SyncError ? e : null;
      setSync({ kind: 'error', message: err?.code === 'NOT_CONFIGURED' ? 'Local only' : 'Sync failed' });
      if (err?.sql) setSetupSql(err.sql);
      toast(err?.message ?? 'Sync failed');
    }
  }

  const dotClass = sync.kind === 'busy' ? 'busy' : dirty > 0 || sync.kind === 'error' ? 'warn' : lastSync ? 'ok' : '';
  const label = sync.kind === 'busy' ? 'Syncing…' : dirty > 0 ? `${dirty} to sync` : lastSync ? 'Synced' : 'Local';

  const controls = (
    <div className="head-actions">
      <button className="sync-pill" onClick={() => void onSync()} disabled={sync.kind === 'busy'} aria-label="Sync with cloud">
        <span className={`sync-dot ${dotClass}`} />
        {label}
      </button>
      <button className="icon-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label="Toggle theme">
        <Icon name={theme === 'light' ? 'moon' : 'sun'} size={14} />
      </button>
    </div>
  );

  function changeTab(t: Tab) {
    setTab(t);
    setBucketId(null);
  }

  return (
    <div className="app-shell">
      <div className="phone">
        <div className="mesh-blob mesh-1" />
        <div className="mesh-blob mesh-2" />
        <div className="mesh-blob mesh-3" />

        {loading || data.sources.length === 0 ? (
          <div className="screen"><p className="muted">Loading…</p></div>
        ) : tab === 'home' ? (
          <HomeScreen
            data={data}
            controls={controls}
            activeSlide={slide}
            onSlideChange={setSlide}
            onOpenSavings={() => changeTab('savings')}
          />
        ) : tab === 'action' ? (
          <ActionScreen data={data} controls={controls} toast={toast} />
        ) : bucketId ? (
          <BucketDetailScreen data={data} bucketId={bucketId} controls={controls} toast={toast} onBack={() => setBucketId(null)} />
        ) : (
          <SavingsScreen data={data} controls={controls} toast={toast} onOpenBucket={setBucketId} />
        )}

        <FloatingDock active={tab} onChange={changeTab} />
        <Toast message={toastMsg} />

        {setupSql && (
          <BottomSheet title="Set up your cloud database" onClose={() => setSetupSql(null)}>
            <div className="form">
              <p className="muted small" style={{ margin: 0 }}>
                Your Supabase project has no Trakr tables yet. Copy this SQL, run it in the Supabase SQL editor, then press Sync again.
              </p>
              <textarea className="sql-box" readOnly value={setupSql} />
              <button className="cta" onClick={() => void navigator.clipboard.writeText(setupSql).then(() => toast('SQL copied'))}>
                Copy SQL
              </button>
            </div>
          </BottomSheet>
        )}
      </div>
    </div>
  );
}
