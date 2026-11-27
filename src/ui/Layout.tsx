import { useEffect, type ComponentType, type ReactNode } from 'react';
import { ArrowLeft, BarChart3, BookOpen, Cog, House, NotebookTabs, PlusCircle } from 'lucide-react';
import { CoffeeBeanIcon } from './CoffeeBeanIcon';

export type AppTab = 'home' | 'beans' | 'grinders' | 'brew' | 'recipes' | 'journal' | 'stats';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: ReactNode;
}

const HOME_TILES: {
  id: Exclude<AppTab, 'home'>;
  label: string;
  description: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}[] = [
  { id: 'brew', label: 'Brew', description: 'Start a guided brew', icon: PlusCircle },
  { id: 'recipes', label: 'Recipes', description: 'Browse and manage recipes', icon: NotebookTabs },
  { id: 'beans', label: 'Beans', description: 'Manage your coffee beans', icon: CoffeeBeanIcon },
  { id: 'grinders', label: 'Grinders', description: 'Manage your grinders', icon: Cog },
  { id: 'journal', label: 'Journal', description: 'Review your past brews', icon: BookOpen },
  { id: 'stats', label: 'Stats', description: 'View totals and backups', icon: BarChart3 },
];

export function Layout({ activeTab, onSelectTab, children }: LayoutProps) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  return (
    <div className="app-shell">
      <main className={`main-content${activeTab === 'home' ? ' main-content-home' : ''}`}>
        {activeTab === 'home' ? (
          <>
            {children}
            <section className="home-dashboard">
              <div className="home-heading">
                <h1>Coffee Journal</h1>
                <p>What would you like to do?</p>
              </div>
              <div className="home-tiles">
                {HOME_TILES.map(({ id, label, description, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className="home-tile"
                    onClick={() => onSelectTab(id)}
                  >
                    <Icon size={26} aria-hidden="true" />
                    <span className="home-tile-title">{label}</span>
                    <span className="home-tile-description">{description}</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <header className="section-header">
              <button
                type="button"
                className="btn-secondary home-back"
                onClick={() => onSelectTab('home')}
                aria-label="Back to Home"
              >
                <ArrowLeft size={18} />
                <House size={18} />
                <span>Home</span>
              </button>
            </header>
            {children}
          </>
        )}
      </main>
    </div>
  );
}
