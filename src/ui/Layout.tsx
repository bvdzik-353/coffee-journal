import type { ReactNode } from 'react';
import { BarChart3, Bean, BookOpen, PlusCircle } from 'lucide-react';

export type AppTab = 'journal' | 'beans' | 'brew' | 'stats';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof BookOpen }[] = [
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'beans', label: 'Beans', icon: Bean },
  { id: 'brew', label: 'Brew', icon: PlusCircle },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
];

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar-nav" aria-label="Main navigation">
        <div className="sidebar-title">Coffee Journal</div>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-btn ${activeTab === id ? 'active' : ''}`}
            onClick={() => onSelectTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </aside>

      <main className="main-content">{children}</main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-btn ${activeTab === id ? 'active' : ''}`}
            onClick={() => onSelectTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}