import type { RouteView } from '../hooks/useRoute';
import Icon from './Icon';

interface Props {
  activeView: RouteView;
  onNavigate: (view: RouteView) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  syncLabel: string;
  syncDotClass: string;
  syncBusy: boolean;
  onSync: () => void;
  onOpenQuickLog: () => void;
}

const NAV_ITEMS: { key: RouteView; label: string; icon: string }[] = [
  { key: 'overview', label: 'Overview', icon: 'overview' },
  { key: 'savings', label: 'Savings', icon: 'savings' },
  { key: 'ledger', label: 'Ledger', icon: 'ledger' },
  { key: 'insights', label: 'Insights', icon: 'insights' },
];

export default function DesktopTopBar({
  activeView,
  onNavigate,
  theme,
  onToggleTheme,
  syncLabel,
  syncDotClass,
  syncBusy,
  onSync,
  onOpenQuickLog,
}: Props) {
  const normalizedActive: RouteView =
    activeView === 'action' ? 'overview' : activeView === 'detail' ? 'savings' : activeView;

  return (
    <header className="topbar">
      <button
        type="button"
        className="brand-pill"
        onClick={() => onNavigate('overview')}
        title="Trakr Overview"
      >
        <span className="brand-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 64 64" fill="none">
            <path d="M32 14L14 23L32 32L50 23L32 14Z" stroke="#F9FAFB" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 41L32 50L50 41" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 32L32 41L50 32" stroke="#34D399" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="brand-wordmark">Trakr</span>
        <span className="brand-badge">PHP</span>
      </button>

      <nav className="nav-pill" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = normalizedActive === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={`nav-tab${isActive ? ' active' : ''}`}
              onClick={() => onNavigate(item.key)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon name={item.icon} size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="topbar-right">
        <button
          type="button"
          className="top-pill-btn top-icon-btn theme-btn"
          onClick={onToggleTheme}
          title="Toggle Day / Night (T)"
          aria-label="Toggle theme"
        >
          <Icon name={theme === 'light' ? 'moon' : 'sun'} size={15} />
        </button>

        <button
          type="button"
          className="top-pill-btn"
          onClick={onSync}
          disabled={syncBusy}
          title="Sync local data with Supabase"
          aria-label="Sync with cloud"
        >
          <span className={`sync-dot ${syncDotClass}`} />
          <span>{syncLabel}</span>
        </button>

        <button
          type="button"
          className="top-pill-btn top-log-btn"
          onClick={onOpenQuickLog}
          title="Quick Log (K)"
        >
          <Icon name="plus" size={14} />
          <span>Log</span>
        </button>
      </div>
    </header>
  );
}
