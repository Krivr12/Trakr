import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import './styles/tokens.css';
import { PresetSheet, QuickLogSheet, type ManualDraft } from './components/ActionModals';
import DesktopTopBar from './components/DesktopTopBar';
import FloatingDock, { type Tab } from './components/FloatingDock';
import Icon from './components/Icon';
import SyncSheet from './components/SyncSheet';
import { BottomSheet, Toast } from './components/ui';
import { useIsDesktop } from './hooks/useMediaQuery';
import { useRoute, type RouteView } from './hooks/useRoute';
import { useTrakrData } from './hooks/useTrakrData';
import { countDirty, db } from './lib/db';
import { clearAllPersonalData, ensureSeed, resetStarterData } from './lib/repo';
import { type CloudConfig } from './lib/sync';
import ActionScreen from './screens/ActionScreen';
import BucketDetailScreen from './screens/BucketDetailScreen';
import DesktopOverviewScreen from './screens/DesktopOverviewScreen';
import HomeScreen from './screens/HomeScreen';
import InsightsScreen from './screens/InsightsScreen';
import LedgerScreen, { type LedgerFilter } from './screens/LedgerScreen';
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
type ActiveModal = 'quickLog' | 'newPreset' | 'sync' | null;

export default function App(cloud: CloudConfig) {
  const { data, loading } = useTrakrData();
  const isDesktop = useIsDesktop();
  const { route, navigate } = useRoute();

  // Shared state across Mobile / Tablet / Desktop so live window resizing never drops drafts or filters
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(route.bucketId);
  const [manualDraft, setManualDraft] = useState<ManualDraft>({
    kind: 'deduct',
    sourceId: '',
    amount: '',
    note: '',
  });
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>({
    search: '',
    sourceId: 'all',
    dir: 'all',
  });
  const [excludeTransfers, setExcludeTransfers] = useState(false);

  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('trakr-theme') === 'dark' ? 'dark' : 'light'));
  const [hideBalances, setHideBalances] = useState<boolean>(() => localStorage.getItem('trakr-hide-balances') === '1');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [setupSql, setSetupSql] = useState<string | null>(null);
  const [armedReset, setArmedReset] = useState(false);
  const [armedClear, setArmedClear] = useState(false);
  const [toastState, setToastState] = useState<{ msg: string; isError: boolean }>({ msg: '', isError: false });
  const toastTimer = useRef<number | undefined>(undefined);

  const dirty = useLiveQuery(countDirty, [data], 0) ?? 0;
  const lastSync = useLiveQuery(() => db.meta.get('lastSyncAt'), []);

  useEffect(() => {
    void ensureSeed();
  }, []);

  useEffect(() => {
    if (route.bucketId) setSelectedBucketId(route.bucketId);
  }, [route.bucketId]);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('trakr-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('trakr-hide-balances', hideBalances ? '1' : '0');
  }, [hideBalances]);

  useEffect(() => {
    if (!armedReset) return;
    const t = window.setTimeout(() => setArmedReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [armedReset]);

  useEffect(() => {
    if (!armedClear) return;
    const t = window.setTimeout(() => setArmedClear(false), 3000);
    return () => window.clearTimeout(t);
  }, [armedClear]);

  const toast = useCallback((message: string, isError = false) => {
    window.clearTimeout(toastTimer.current);
    setToastState({ msg: message, isError });
    toastTimer.current = window.setTimeout(() => setToastState((prev) => ({ ...prev, msg: '' })), 2600);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Global desktop keyboard shortcuts (1-4 views, K/Cmd+K quick log, T theme, Esc close modal)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (activeModal) setActiveModal(null);
        else if (setupSql) setSetupSql(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal('quickLog');
        return;
      }
      const el = document.activeElement as HTMLElement | null;
      const tag = (el?.tagName ?? '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || el?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') navigate('overview');
      else if (e.key === '2') navigate('savings');
      else if (e.key === '3') navigate('ledger');
      else if (e.key === '4') navigate('insights');
      else if (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveModal('quickLog');
      } else if (e.key.toLowerCase() === 't') {
        toggleTheme();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, setupSql, navigate, toggleTheme]);

  function openSyncPanel() {
    setActiveModal('sync');
  }

  async function handleResetStarter() {
    if (!armedReset) {
      setArmedReset(true);
      return;
    }
    setArmedReset(false);
    setSelectedSourceId(null);
    setSelectedBucketId(null);
    await resetStarterData();
    toast('Starter data restored (₱25,095.00)');
  }

  async function handleClearAll() {
    if (!armedClear) {
      setArmedClear(true);
      return;
    }
    setArmedClear(false);
    setSelectedSourceId(null);
    setSelectedBucketId(null);
    await clearAllPersonalData();
    toast('All transactions, categories & quick actions cleared — press Sync to update cloud');
  }

  const updateManualDraft = useCallback((patch: Partial<ManualDraft>) => {
    setManualDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateLedgerFilter = useCallback((patch: Partial<LedgerFilter>) => {
    setLedgerFilter((prev) => ({ ...prev, ...patch }));
  }, []);

  const dotClass = dirty > 0 ? 'warn' : lastSync ? 'ok' : '';
  const syncLabel = dirty > 0 ? `${dirty} to sync` : lastSync ? 'Synced' : 'Cloud Sync';

  // Mobile / Tablet compact header controls
  const mobileControls = (
    <div className="head-actions">
      <button
        type="button"
        className="sync-pill"
        onClick={openSyncPanel}
        aria-label="Open Cloud Sync"
      >
        <span className={`sync-dot ${dotClass}`} />
        {syncLabel}
      </button>
      {route.view !== 'insights' && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => navigate('insights')}
          aria-label="Open Insights"
          title="Monthly Insights"
        >
          <Icon name="insights" size={14} />
        </button>
      )}
      <button
        type="button"
        className="icon-btn theme-btn"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        title="Toggle Day / Night"
      >
        <Icon name={theme === 'light' ? 'moon' : 'sun'} size={14} />
      </button>
    </div>
  );

  const activeDockTab: Tab =
    route.view === 'action'
      ? 'action'
      : route.view === 'savings' || route.view === 'detail'
        ? 'savings'
        : 'home';

  function handleDockChange(tab: Tab) {
    const viewMap: Record<Tab, RouteView> = {
      home: 'overview',
      action: 'action',
      savings: 'savings',
    };
    navigate(viewMap[tab]);
  }

  const isBooting = loading || data.sources.length === 0;
  const effectiveDetailBucketId =
    route.bucketId ??
    selectedBucketId ??
    data.buckets.find((b) => b.name.toLowerCase().includes('travel'))?.id ??
    data.buckets[0]?.id ??
    '';

  return (
    <div className="app-shell">
      <div className="phone">
        {isDesktop ? (
          <>
            <DesktopTopBar
              activeView={route.view}
              onNavigate={(v) => navigate(v)}
              theme={theme}
              onToggleTheme={toggleTheme}
              syncLabel={syncLabel}
              syncDotClass={dotClass}
              syncBusy={false}
              onSync={openSyncPanel}
              onOpenQuickLog={() => setActiveModal('quickLog')}
            />

            <main className="desktop-main">
              {isBooting ? (
                <div className="glass-card muted">Loading…</div>
              ) : route.view === 'savings' || route.view === 'detail' ? (
                <SavingsScreen
                  data={data}
                  isDesktop
                  controls={null}
                  selectedBucketId={selectedBucketId}
                  onSelectBucket={(id) => {
                    setSelectedBucketId(id);
                    if (route.view === 'detail') navigate('detail', id);
                  }}
                  onOpenBucketMobile={(id) => {
                    setSelectedBucketId(id);
                    navigate('detail', id);
                  }}
                  toast={toast}
                />
              ) : route.view === 'ledger' ? (
                <LedgerScreen
                  data={data}
                  isDesktop
                  controls={null}
                  filter={ledgerFilter}
                  onFilterChange={updateLedgerFilter}
                  onOpenQuickLog={() => setActiveModal('quickLog')}
                  onBackMobile={() => navigate('overview')}
                  toast={toast}
                />
              ) : route.view === 'insights' ? (
                <InsightsScreen
                  data={data}
                  isDesktop
                  controls={null}
                  excludeTransfers={excludeTransfers}
                  onToggleExcludeTransfers={() => setExcludeTransfers((v) => !v)}
                  onBackMobile={() => navigate('overview')}
                />
              ) : (
                <DesktopOverviewScreen
                  data={data}
                  selectedSourceId={selectedSourceId}
                  onSelectSource={setSelectedSourceId}
                  hideBalances={hideBalances}
                  onToggleHideBalances={() => setHideBalances((v) => !v)}
                  manualDraft={manualDraft}
                  onManualChange={updateManualDraft}
                  focusManualSignal={route.view === 'action'}
                  onOpenNewPreset={() => setActiveModal('newPreset')}
                  onNavigate={(v) => navigate(v)}
                  toast={toast}
                />
              )}
            </main>

            <footer className="shortcut-footer">
              <div className="row" style={{ gap: 14 }}>
                <span><kbd>1</kbd>–<kbd>4</kbd> Switch views</span>
                <span><kbd>K</kbd> Quick Log</span>
                <span><kbd>T</kbd> Day / Night</span>
                <span><kbd>Esc</kbd> Close modal</span>
              </div>
              <div className="row" style={{ gap: 14 }}>
                <button
                  type="button"
                  className="link-btn"
                  style={{
                    color: armedClear ? 'var(--rose)' : 'var(--text-muted)',
                    fontWeight: armedClear ? 600 : 500,
                  }}
                  onClick={() => void handleClearAll()}
                >
                  {armedClear ? 'Click again to clear all data' : 'Start fresh (clear all)'}
                </button>
                <button
                  type="button"
                  className="link-btn"
                  style={{
                    color: armedReset ? 'var(--rose)' : 'var(--text-muted)',
                    fontWeight: armedReset ? 600 : 500,
                  }}
                  onClick={() => void handleResetStarter()}
                >
                  {armedReset ? 'Click again to reset starter data' : 'Reset starter data (₱25,095.00)'}
                </button>
              </div>
            </footer>
          </>
        ) : (
          <>
            {isBooting ? (
              <div className="screen"><p className="muted">Loading…</p></div>
            ) : route.view === 'action' ? (
              <ActionScreen
                data={data}
                controls={mobileControls}
                manualDraft={manualDraft}
                onManualChange={updateManualDraft}
                onOpenNewPreset={() => setActiveModal('newPreset')}
                toast={toast}
              />
            ) : route.view === 'savings' ? (
              <SavingsScreen
                data={data}
                isDesktop={false}
                controls={mobileControls}
                selectedBucketId={selectedBucketId}
                onSelectBucket={setSelectedBucketId}
                onOpenBucketMobile={(id) => {
                  setSelectedBucketId(id);
                  navigate('detail', id);
                }}
                toast={toast}
              />
            ) : route.view === 'detail' ? (
              <BucketDetailScreen
                data={data}
                bucketId={effectiveDetailBucketId}
                controls={mobileControls}
                toast={toast}
                onBack={() => navigate('savings')}
              />
            ) : route.view === 'ledger' ? (
              <LedgerScreen
                data={data}
                isDesktop={false}
                controls={mobileControls}
                filter={ledgerFilter}
                onFilterChange={updateLedgerFilter}
                onOpenQuickLog={() => setActiveModal('quickLog')}
                onBackMobile={() => navigate('overview')}
                toast={toast}
              />
            ) : route.view === 'insights' ? (
              <InsightsScreen
                data={data}
                isDesktop={false}
                controls={mobileControls}
                excludeTransfers={excludeTransfers}
                onToggleExcludeTransfers={() => setExcludeTransfers((v) => !v)}
                onBackMobile={() => navigate('overview')}
              />
            ) : (
              <HomeScreen
                data={data}
                controls={mobileControls}
                selectedSourceId={selectedSourceId}
                onSelectSource={setSelectedSourceId}
                hideBalances={hideBalances}
                onToggleHideBalances={() => setHideBalances((v) => !v)}
                onOpenSavings={() => navigate('savings')}
                onOpenLedger={() => navigate('ledger')}
              />
            )}

            <FloatingDock active={activeDockTab} onChange={handleDockChange} />
          </>
        )}

        <Toast message={toastState.msg} isError={toastState.isError} />

        {activeModal === 'quickLog' && !isBooting && (
          <QuickLogSheet data={data} onClose={() => setActiveModal(null)} toast={toast} />
        )}

        {activeModal === 'newPreset' && !isBooting && (
          <PresetSheet data={data} onClose={() => setActiveModal(null)} toast={toast} />
        )}

        {activeModal === 'sync' && (
          <SyncSheet
            cloud={cloud}
            dirtyCount={dirty}
            lastSyncAt={lastSync?.value}
            onClose={() => setActiveModal(null)}
            onSchemaMissing={(sql) => {
              setActiveModal(null);
              setSetupSql(sql);
            }}
            toast={toast}
          />
        )}

        {setupSql && (
          <BottomSheet title="Set up your cloud database" mode="modal" onClose={() => setSetupSql(null)}>
            <div className="form">
              <p className="muted small" style={{ margin: 0 }}>
                Your Supabase project has no Trakr tables yet. Copy this SQL, run it in the Supabase SQL editor, then press Sync again.
              </p>
              <textarea className="sql-box" readOnly value={setupSql} />
              <button
                type="button"
                className="cta"
                onClick={() => void navigator.clipboard.writeText(setupSql).then(() => toast('SQL copied'))}
              >
                Copy SQL
              </button>
            </div>
          </BottomSheet>
        )}
      </div>
    </div>
  );
}
