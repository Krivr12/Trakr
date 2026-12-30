import Icon from './Icon';

export type Tab = 'home' | 'action' | 'savings';

const TABS: { key: Tab; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'action', label: 'Action' },
  { key: 'savings', label: 'Savings' },
];

export default function FloatingDock({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="floating-dock" aria-label="Primary">
      {TABS.map((t) => (
        <button key={t.key} className={`dock-tab${active === t.key ? ' on' : ''}`} onClick={() => onChange(t.key)} aria-current={active === t.key ? 'page' : undefined}>
          <Icon name={t.key} size={19} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
