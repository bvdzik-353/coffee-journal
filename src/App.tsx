import { useCallback, useEffect, useMemo, useState } from 'react';
import { GRINDER_PRESETS } from './domain/grinders';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from './domain/types';
import { BrewTimerView } from './features/brew-timer/BrewTimerView';
import { CatalogView } from './features/catalog/CatalogView';
import { createLocalRepositories } from './storage/indexedDbRepository';
import { BackupCard } from './ui/BackupCard';
import { Layout, type AppTab } from './ui/Layout';

export function App() {
  const repos = useMemo(() => createLocalRepositories(), []);
  const [activeTab, setActiveTab] = useState<AppTab>('brew');
  const [recipes, setRecipes] = useState<BrewRecipe[]>([]);
  const [brews, setBrews] = useState<BrewLogEntry[]>([]);
  const [coffees, setCoffees] = useState<CoffeeBean[]>([]);
  const [grinders, setGrinders] = useState<Grinder[]>([]);

  const loadAll = useCallback(() => Promise.all([
      repos.recipes.getAll(),
      repos.brews.getAll(),
      repos.coffees.getAll(),
      repos.grinders.getAll(),
    ]), [repos]);

  const refreshAll = useCallback(async () => {
    const [loadedRecipes, loadedBrews, loadedCoffees, loadedGrinders] = await loadAll();
    setRecipes(loadedRecipes);
    setBrews(loadedBrews);
    setCoffees(loadedCoffees);
    setGrinders(loadedGrinders);
  }, [loadAll]);

  useEffect(() => {
    void loadAll().then(([loadedRecipes, loadedBrews, loadedCoffees, loadedGrinders]) => {
      setRecipes(loadedRecipes);
      setBrews(loadedBrews);
      setCoffees(loadedCoffees);
      setGrinders(loadedGrinders);
    });
  }, [loadAll]);

  const handleSaveBrew = async (entry: BrewLogEntry) => {
    await repos.brews.save(entry);
    setBrews(await repos.brews.getAll());
  };

  const handleSaveCoffee = async (bean: CoffeeBean) => {
    await repos.coffees.save(bean);
    setCoffees(await repos.coffees.getAll());
  };

  const handleDeleteCoffee = async (id: string) => {
    await repos.coffees.delete(id);
    setCoffees(await repos.coffees.getAll());
  };

  const handleSaveGrinder = async (grinder: Grinder) => {
    await repos.grinders.save(grinder);
    setGrinders(await repos.grinders.getAll());
  };

  const handleDeleteGrinder = async (id: string) => {
    await repos.grinders.delete(id);
    setGrinders(await repos.grinders.getAll());
  };

  return (
    <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'brew' && (
        <BrewTimerView
          recipes={recipes}
          coffees={coffees}
          grinders={grinders}
          onSaveBrew={handleSaveBrew}
        />
      )}

      {activeTab === 'journal' && (
        <div>
          <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew Journal</h1>
          {brews.length === 0 ? (
            <div className="card">
              No brews logged yet. Switch to <strong>Brew</strong> to start your first cup.
            </div>
          ) : (
            brews.map((brew) => {
              const recipe = recipes.find((r) => r.id === brew.recipeId);
              const bean = coffees.find((c) => c.id === brew.coffeeId);
              const grinder = grinders.find((g) => g.id === brew.grinderId);
              const grinderPreset = GRINDER_PRESETS.find((preset) => preset.id === brew.grinderPresetId);
              return (
                <div key={brew.id} className="card">
                  <div style={{ fontWeight: 700 }}>
                    {bean?.name ?? recipe?.name ?? 'Custom Brew'} — {brew.coffeeGrams} g / {brew.waterGrams} g
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    {new Date(brew.createdAt).toLocaleString('en-US')}
                    {recipe ? ` • ${recipe.name}` : ''}
                    {grinder || grinderPreset ? ` • ${grinder?.name ?? grinderPreset?.name}` : ''}
                    {brew.grindSetting ? ` (${brew.grindSetting})` : ''}
                    {brew.totalTimeSec ? ` • ${brew.totalTimeSec}s` : ''}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'beans' && (
        <CatalogView
          coffees={coffees}
          grinders={grinders}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
        />
      )}

      {activeTab === 'stats' && (
        <div>
          <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Stats</h1>
          <div className="card">
            Total local brews: <strong>{brews.length}</strong> • Beans: <strong>{coffees.length}</strong> • Grinders:{' '}
            <strong>{grinders.length}</strong>
          </div>
          <BackupCard repos={repos} onAfterImport={refreshAll} />
        </div>
      )}
    </Layout>
  );
}

export default App;