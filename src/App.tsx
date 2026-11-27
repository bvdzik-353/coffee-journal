import { useCallback, useEffect, useMemo, useState } from 'react';
import { getGrinderDisplayName, GRINDER_PRESETS } from './domain/grinders';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from './domain/types';
import { BrewTimerView } from './features/brew-timer/BrewTimerView';
import { BeansView, GrindersView } from './features/catalog/CatalogView';
import { RecipesView } from './features/recipes/RecipesView';
import { createLocalRepositories } from './storage/indexedDbRepository';
import { BackupCard } from './ui/BackupCard';
import { Layout, type AppTab } from './ui/Layout';

export function App() {
  const repos = useMemo(() => createLocalRepositories(), []);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [recipes, setRecipes] = useState<BrewRecipe[]>([]);
  const [brews, setBrews] = useState<BrewLogEntry[]>([]);
  const [coffees, setCoffees] = useState<CoffeeBean[]>([]);
  const [grinders, setGrinders] = useState<Grinder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [appError, setAppError] = useState('');

  const loadAll = useCallback(
    () => Promise.all([
      repos.recipes.getAll(),
      repos.brews.getAll(),
      repos.coffees.getAll(),
      repos.grinders.getAll(),
    ]),
    [repos]
  );

  const refreshAll = useCallback(async () => {
    const [loadedRecipes, loadedBrews, loadedCoffees, loadedGrinders] = await loadAll();
    setRecipes(loadedRecipes);
    setBrews(loadedBrews);
    setCoffees(loadedCoffees);
    setGrinders(loadedGrinders);
    setHasLoaded(true);
    setAppError('');
  }, [loadAll]);

  useEffect(() => {
    let cancelled = false;
    void loadAll()
      .then(([loadedRecipes, loadedBrews, loadedCoffees, loadedGrinders]) => {
        if (cancelled) return;
        setRecipes(loadedRecipes);
        setBrews(loadedBrews);
        setCoffees(loadedCoffees);
        setGrinders(loadedGrinders);
        setHasLoaded(true);
        setAppError('');
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setAppError(error instanceof Error ? error.message : 'Could not load local data.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const handleSaveBrew = async (entry: BrewLogEntry) => {
    await repos.brews.save(entry);
    setBrews(await repos.brews.getAll());
    setAppError('');
  };

  const handleSaveCoffee = async (bean: CoffeeBean) => {
    await repos.coffees.save(bean);
    setCoffees(await repos.coffees.getAll());
    setAppError('');
  };

  const handleDeleteCoffee = async (id: string) => {
    try {
      await repos.coffees.delete(id);
      setCoffees(await repos.coffees.getAll());
      setAppError('');
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Could not delete coffee bean.');
    }
  };

  const handleSaveGrinder = async (grinder: Grinder) => {
    await repos.grinders.save(grinder);
    setGrinders(await repos.grinders.getAll());
    setAppError('');
  };

  const handleSaveRecipe = async (recipe: BrewRecipe) => {
    await repos.recipes.save(recipe);
    setRecipes(await repos.recipes.getAll());
    setAppError('');
  };

  const handleDeleteGrinder = async (id: string) => {
    try {
      await repos.grinders.delete(id);
      setGrinders(await repos.grinders.getAll());
      setAppError('');
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Could not delete grinder.');
    }
  };

  return (
    <Layout activeTab={activeTab} onSelectTab={setActiveTab}>
      {appError && !isLoading && hasLoaded && (
        <p role="alert" style={{ color: 'var(--primary)' }}>{appError}</p>
      )}
      {isLoading ? (
        <div className="card" role="status">Loading local data...</div>
      ) : !hasLoaded ? (
        <div className="card">
          <p role="alert">
            {appError || 'Could not load local data. Check browser storage permissions and try again.'}
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void refreshAll().catch((error: unknown) => {
              setAppError(error instanceof Error ? error.message : 'Could not load local data.');
            })}
          >
            Retry
          </button>
        </div>
      ) : activeTab === 'home' ? null : activeTab === 'brew' ? (
        <BrewTimerView
          recipes={recipes}
          coffees={coffees}
          grinders={grinders}
          onSaveBrew={handleSaveBrew}
        />
      ) : activeTab === 'journal' ? (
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
              const grinderName =
                (grinder && getGrinderDisplayName(grinder)) ??
                (grinderPreset && getGrinderDisplayName(grinderPreset)) ??
                brew.grinderName;
              return (
                <div key={brew.id} className="card">
                  <div style={{ fontWeight: 700 }}>
                    {bean?.name ?? recipe?.name ?? 'Custom Brew'} — {brew.coffeeGrams} g / {brew.waterGrams} g
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    {new Date(brew.createdAt).toLocaleString('en-US')}
                    {recipe ? ` • ${recipe.name}` : ''}
                    {grinderName ? ` • ${grinderName}` : ''}
                    {brew.grindSetting !== undefined
                      ? ` (${brew.grindSetting})`
                      : brew.grindSettingNote
                        ? ` (${brew.grindSettingNote})`
                        : ''}
                    {brew.totalTimeSec ? ` • ${brew.totalTimeSec}s` : ''}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeTab === 'beans' ? (
        <BeansView
          coffees={coffees}
          grinders={grinders}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
        />
      ) : activeTab === 'grinders' ? (
        <GrindersView
          coffees={coffees}
          grinders={grinders}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
        />
      ) : activeTab === 'recipes' ? (
        <RecipesView recipes={recipes} onSaveRecipe={handleSaveRecipe} />
      ) : (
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