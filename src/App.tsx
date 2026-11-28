import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { DEFAULT_BREW_METHODS } from './domain/brewMethods';
import { hasLoadFailedForUser } from './domain/loadState';
import type { CommunityCatalogEntry } from './domain/communityCatalog';
import { getGrinderDisplayName, GRINDER_PRESETS } from './domain/grinders';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from './domain/types';
import { BrewTimerView } from './features/brew-timer/BrewTimerView';
import { BeansView, GrindersView } from './features/catalog/CatalogView';
import { AdminReviewView } from './features/community/AdminReviewView';
import { CommunityCatalogView } from './features/community/CommunityCatalogView';
import { RecipesView } from './features/recipes/RecipesView';
import { toSharedBrewMethods, toSharedCoffeeBeans, toSharedGrinders } from './storage/communityCatalogRepository';
import { createLocalRepositories } from './storage/indexedDbRepository';
import { supabase, isCloudConfigured, isRecoveryRedirect, initialRecoveryError } from './storage/supabaseClient';
import { BackupCard } from './ui/BackupCard';
import { AccountPanel } from './ui/AccountPanel';
import { CloudSyncPanel } from './ui/CloudSyncPanel';
import { Layout, type AppTab } from './ui/Layout';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(
    isRecoveryRedirect || initialRecoveryError ? 'account' : 'home'
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const currentUserId = authUser?.id ?? null;
  const [isAuthReady, setIsAuthReady] = useState(!isCloudConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(isRecoveryRedirect);
  const [recoveryError, setRecoveryError] = useState<string | null>(initialRecoveryError);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [failedLoadUserId, setFailedLoadUserId] = useState<string | null | undefined>(undefined);
  const guestRepos = useMemo(() => createLocalRepositories(), []);
  const repos = useMemo(() => createLocalRepositories(authUser?.id), [authUser?.id]);
  const [recipes, setRecipes] = useState<BrewRecipe[]>([]);
  const [brews, setBrews] = useState<BrewLogEntry[]>([]);
  const [coffees, setCoffees] = useState<CoffeeBean[]>([]);
  const [grinders, setGrinders] = useState<Grinder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [appError, setAppError] = useState('');
  const [communityEntries, setCommunityEntries] = useState<CommunityCatalogEntry[]>([]);
  const [communityError, setCommunityError] = useState('');
  const isAdmin = adminUserId !== null && adminUserId === authUser?.id;
  const brewMethods = useMemo(() => {
    const methods = new Map(DEFAULT_BREW_METHODS.map((method) => [method.id, method]));
    for (const method of toSharedBrewMethods(communityEntries)) methods.set(method.id, method);
    return Array.from(methods.values()).sort((left, right) => left.name.localeCompare(right.name));
  }, [communityEntries]);
  const sharedGrinders = useMemo(() => toSharedGrinders(communityEntries), [communityEntries]);
  const sharedBeans = useMemo(() => toSharedCoffeeBeans(communityEntries), [communityEntries]);
  const hasCurrentUserData = hasLoaded && loadedUserId === currentUserId;
  const currentUserLoadFailed = hasLoadFailedForUser(failedLoadUserId, currentUserId);

  useEffect(() => {
    if (!supabase) return;

    let cancelled = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setRecoveryError(null);
        setActiveTab('account');
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setRecoveryError(null);
      }
      setAuthUser(session?.user ?? null);
      setIsAuthReady(true);
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setAppError(error.message);
        setAuthUser(data.session?.user ?? null);
        setIsAuthReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setAppError(error instanceof Error ? error.message : 'Could not restore the account session.');
        setIsAuthReady(true);
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let cancelled = false;
    const refreshCatalog = () => {
      void client.from('community_catalog_entries')
        .select('id,kind,payload,created_at,updated_at')
        .order('kind')
        .order('created_at')
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error) {
            setCommunityError(error.message);
            return;
          }
          setCommunityEntries((data ?? []) as CommunityCatalogEntry[]);
          setCommunityError('');
        });
    };
    const handleCatalogUpdate = () => refreshCatalog();
    refreshCatalog();
    window.addEventListener('coffee-journal-community-updated', handleCatalogUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('coffee-journal-community-updated', handleCatalogUpdate);
    };
  }, []);

  useEffect(() => {
    const client = supabase;
    const userId = currentUserId;
    if (!client || !userId) return;

    let cancelled = false;
    void client.rpc('is_app_admin').then(({ data, error }) => {
      if (cancelled) return;
      setAdminUserId(!error && data === true ? userId : null);
      if (error) setCommunityError(`Could not verify administrator access: ${error.message}`);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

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
    setLoadedUserId(authUser?.id ?? null);
    setFailedLoadUserId(undefined);
    setAppError('');
  }, [authUser?.id, loadAll]);

  const refreshAllRef = useRef(refreshAll);
  useEffect(() => {
    refreshAllRef.current = refreshAll;
  }, [refreshAll]);

  // Keep an in-app tab history so the browser/PWA back button returns to the
  // previous tab instead of closing the app.
  useEffect(() => {
    window.history.replaceState({ tab: activeTab }, '');
    window.history.pushState({ tab: activeTab }, '');

    const handlePopState = (event: PopStateEvent) => {
      const tab = (event.state as { tab?: AppTab } | null)?.tab;
      setActiveTab(tab ?? 'home');
      void refreshAllRef.current().catch(() => {});
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
    // The initial tab is captured on purpose; later changes push their own entries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectTab = (tab: AppTab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    window.history.pushState({ tab }, '');
    void refreshAll().catch(() => {});
  };

  useEffect(() => {
    if (!isAuthReady) return;
    let cancelled = false;
    void loadAll()
      .then(([loadedRecipes, loadedBrews, loadedCoffees, loadedGrinders]) => {
        if (cancelled) return;
        setRecipes(loadedRecipes);
        setBrews(loadedBrews);
        setCoffees(loadedCoffees);
        setGrinders(loadedGrinders);
        setHasLoaded(true);
        setLoadedUserId(authUser?.id ?? null);
        setFailedLoadUserId(undefined);
        setAppError('');
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFailedLoadUserId(authUser?.id ?? null);
          setAppError(error instanceof Error ? error.message : 'Could not load local data.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, isAuthReady, loadAll]);

  const notifyLocalChange = () => {
    window.dispatchEvent(new Event('coffee-journal-local-change'));
  };

  const handleSaveBrew = async (entry: BrewLogEntry) => {
    await repos.brews.save(entry);
    setBrews(await repos.brews.getAll());
    setAppError('');
    notifyLocalChange();
  };

  const handleSaveCoffee = async (bean: CoffeeBean) => {
    await repos.coffees.save(bean);
    setCoffees(await repos.coffees.getAll());
    setAppError('');
    notifyLocalChange();
  };

  const handleDeleteCoffee = async (id: string) => {
    try {
      await repos.coffees.delete(id);
      setCoffees(await repos.coffees.getAll());
      setAppError('');
      notifyLocalChange();
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Could not delete coffee bean.');
    }
  };

  const handleSaveGrinder = async (grinder: Grinder) => {
    await repos.grinders.save(grinder);
    setGrinders(await repos.grinders.getAll());
    setAppError('');
    notifyLocalChange();
  };

  const handleSaveRecipe = async (recipe: BrewRecipe) => {
    await repos.recipes.save(recipe);
    setRecipes(await repos.recipes.getAll());
    setAppError('');
    notifyLocalChange();
  };

  const handleDeleteGrinder = async (id: string) => {
    try {
      await repos.grinders.delete(id);
      setGrinders(await repos.grinders.getAll());
      setAppError('');
      notifyLocalChange();
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Could not delete grinder.');
    }
  };

  const handleAfterImport = async () => {
    await refreshAll();
    notifyLocalChange();
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={selectTab}
      cloudConfigured={isCloudConfigured}
      isAdmin={isAdmin}
    >
      {appError && !isLoading && hasCurrentUserData && (
        <p role="alert" style={{ color: 'var(--primary)' }}>{appError}</p>
      )}
      {!isAuthReady || (isLoading && !hasCurrentUserData) || (!hasCurrentUserData && !currentUserLoadFailed) ? (
        <div className="card" role="status">Loading local data...</div>
      ) : currentUserLoadFailed ? (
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
          sharedGrinders={sharedGrinders}
          sharedBeans={sharedBeans}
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
              const sharedBean = sharedBeans.find((item) => item.id === brew.communityBeanId);
              const grinder = grinders.find((g) => g.id === brew.grinderId);
              const grinderPreset = GRINDER_PRESETS.find((preset) => preset.id === brew.grinderPresetId);
              const grinderName =
                (grinder && getGrinderDisplayName(grinder)) ??
                (grinderPreset && getGrinderDisplayName(grinderPreset)) ??
                brew.grinderName;
              return (
                <div key={brew.id} className="card">
                  <div style={{ fontWeight: 700 }}>
                    {bean?.name ?? sharedBean?.name ?? recipe?.name ?? 'Custom Brew'} — {brew.coffeeGrams} g / {brew.waterGrams} g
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
          brewMethods={brewMethods}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
        />
      ) : activeTab === 'grinders' ? (
        <GrindersView
          coffees={coffees}
          grinders={grinders}
          brewMethods={brewMethods}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
        />
      ) : activeTab === 'recipes' ? (
        <RecipesView recipes={recipes} brewMethods={brewMethods} onSaveRecipe={handleSaveRecipe} />
      ) : activeTab === 'account' ? (
        <div>
          <AccountPanel
            user={authUser}
            isPasswordRecovery={isPasswordRecovery}
            recoveryError={recoveryError}
            onRecoveryComplete={() => {
              setIsPasswordRecovery(false);
              setRecoveryError(null);
            }}
            onClearRecoveryError={() => setRecoveryError(null)}
          />
          {communityError && <p role="alert" style={{ color: 'var(--primary)' }}>{communityError}</p>}
          {authUser && (
            <CloudSyncPanel
              user={authUser}
              guestRepositories={guestRepos}
              accountRepositories={repos}
              onAfterSync={refreshAll}
            />
          )}
        </div>
      ) : activeTab === 'community' ? (
        <CommunityCatalogView user={authUser} />
      ) : activeTab === 'admin' && isAdmin ? (
        <AdminReviewView />
      ) : (
        <div>
          <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Stats</h1>
          <div className="card">
            Total local brews: <strong>{brews.length}</strong> • Beans: <strong>{coffees.length}</strong> • Grinders:{' '}
            <strong>{grinders.length}</strong>
          </div>
          <BackupCard repos={repos} onAfterImport={handleAfterImport} />
        </div>
      )}
    </Layout>
  );
}

export default App;