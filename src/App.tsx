import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_BREW_METHODS } from './domain/brewMethods';
import { getCoffeeBeanCommunityMissingFields, toCommunityCoffeeBeanPayload } from './domain/coffeeBean';
import type { BrewRecipe, CoffeeBean, Grinder } from './domain/types';
import { useAppData } from './app/useAppData';
import { useAuthSession } from './app/useAuthSession';
import { useCommunityCatalog } from './app/useCommunityCatalog';

import { BrewTimerView } from './features/brew-timer/BrewTimerView';
import { BeansView, GrindersView } from './features/catalog/CatalogView';
import { JournalView } from './features/journal/JournalView';
import { AdminReviewView } from './features/community/AdminReviewView';
import { CommunityCatalogView } from './features/community/CommunityCatalogView';
import { RecipesView } from './features/recipes/RecipesView';
import { toSharedBrewMethods, toSharedCoffeeBeans, toSharedGrinders } from './storage/communityCatalogRepository';
import { submitCommunityCatalogItem } from './storage/communityCatalogRepository';
import { toSharedRecipes } from './domain/communityCatalog';
import { createLocalRepositories } from './storage/indexedDbRepository';
import { supabase, isCloudConfigured, isRecoveryRedirect, initialRecoveryError } from './storage/supabaseClient';
import { AccountPanel } from './features/account/AccountPanel';
import { CloudSyncPanel } from './features/sync/CloudSyncPanel';
import { Layout, type AppTab } from './ui/Layout';
import { BackupCard } from './ui/BackupCard';
import { OfflineBanner } from './ui/OfflineBanner';
import { UpdateToast } from './ui/UpdateToast';

const KNOWN_TABS: ReadonlySet<AppTab> = new Set<AppTab>([
  'home',
  'beans',
  'grinders',
  'brew',
  'recipes',
  'journal',
  'account',
  'community',
  'admin',
]);

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>(
    isRecoveryRedirect || initialRecoveryError ? 'account' : 'home'
  );
  const auth = useAuthSession();
  const authUser = auth.authUser;
  const isAuthReady = auth.isAuthReady;
  const isPasswordRecovery = auth.isPasswordRecovery;
  const recoveryError = auth.recoveryError;
  const isAdmin = auth.isAdmin;
  const onRecoveryComplete = auth.onRecoveryComplete;
  const clearRecoveryError = auth.clearRecoveryError;

  const guestRepos = useMemo(() => createLocalRepositories(), []);
  const repos = useMemo(() => createLocalRepositories(authUser?.id), [authUser?.id]);

  const catalog = useCommunityCatalog(supabase);
  const communityEntries = catalog.entries;
  const communityError = catalog.error;

  const brewMethods = useMemo(() => {
    const methods = new Map(DEFAULT_BREW_METHODS.map((method) => [method.id, method]));
    for (const method of toSharedBrewMethods(communityEntries)) methods.set(method.id, method);
    return Array.from(methods.values()).sort((left, right) => left.name.localeCompare(right.name));
  }, [communityEntries]);
  const sharedGrinders = useMemo(() => toSharedGrinders(communityEntries), [communityEntries]);
  const sharedBeans = useMemo(() => toSharedCoffeeBeans(communityEntries), [communityEntries]);
  const sharedRecipes = useMemo(() => toSharedRecipes(communityEntries), [communityEntries]);

  const data = useAppData({ authUser, isAuthReady, repos });
  const {
    recipes,
    brews,
    coffees,
    grinders,
    isLoading,
    hasCurrentUserData,
    currentUserLoadFailed,
    appError,
    setAppError,
    refreshAll,
    handleSaveBrew,
    handleSaveCoffee,
    handleDeleteCoffee,
    handleSaveGrinder,
    handleSaveRecipe,
    handleDeleteRecipe,
    handleDeleteGrinder,
    handleAfterImport,
  } = data;

  const refreshAllRef = useRef(refreshAll);
  useEffect(() => { refreshAllRef.current = refreshAll; }, [refreshAll]);

  // Keep an in-app tab history so the browser/PWA back button returns to the
  // previous tab instead of closing the app.
  useEffect(() => {
    window.history.replaceState({ tab: activeTab }, '');
    window.history.pushState({ tab: activeTab }, '');

    const handlePopState = (event: PopStateEvent) => {
      const tab = (event.state as { tab?: AppTab } | null)?.tab;
      setActiveTab(tab && KNOWN_TABS.has(tab) ? tab : 'home');
      void refreshAllRef.current().catch(() => {});
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isPasswordRecovery) {
      // eslint-disable-next-line react/set-state-in-effect
      setActiveTab('account');
    }
  }, [isPasswordRecovery]);

  const selectTab = (tab: AppTab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    window.history.pushState({ tab }, '');
    void refreshAll().catch(() => {});
  };

  const handleSubmitRecipeToCommunity = async (recipe: BrewRecipe) => {
    if (!supabase || !authUser) {
      throw new Error('Sign in to submit recipes to the community.');
    }
    await submitCommunityCatalogItem(supabase, 'recipe', recipe as unknown as Record<string, unknown>);
  };

  const handleSubmitGrinderToCommunity = async (grinder: Grinder) => {
    if (!supabase || !authUser) {
      throw new Error('Sign in to submit grinders to the community.');
    }
    const brand = grinder.brand?.trim() ?? '';
    const model = grinder.model?.trim() ?? '';
    if (!brand || !model) {
      throw new Error('This grinder needs a brand and model before it can be submitted.');
    }
    await submitCommunityCatalogItem(supabase, 'grinder', {
      brand,
      model,
      type: grinder.type,
    });
  };

  const handleSubmitCoffeeToCommunity = async (bean: CoffeeBean) => {
    if (!supabase || !authUser) {
      throw new Error('Sign in to submit coffee beans to the community.');
    }
    const missingFields = getCoffeeBeanCommunityMissingFields(bean);
    if (missingFields.length > 0) {
      throw new Error(
        `This coffee needs the following before it can be submitted: ${missingFields.join(', ')}.`
      );
    }
    await submitCommunityCatalogItem(supabase, 'coffee_bean', toCommunityCoffeeBeanPayload(bean));
  };


  return (
    <>
      <OfflineBanner />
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
        <div className="card skeleton skeleton-card" role="status" aria-label="Loading local data">
          <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          <div className="skeleton skeleton-line" style={{ width: '40%' }} />
          <div className="skeleton skeleton-line" style={{ width: '80%' }} />
        </div>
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
          onSaveBrew={handleSaveBrew}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
          onSubmitGrinderToCommunity={handleSubmitGrinderToCommunity}
        />
      ) : activeTab === 'journal' ? (
        <JournalView
          brews={brews}
          recipes={recipes}
          coffees={coffees}
          sharedBeans={sharedBeans}
          grinders={grinders}
          sharedRecipes={sharedRecipes}
        />
      ) : activeTab === 'beans' ? (
        <BeansView
          coffees={coffees}
          grinders={grinders}
          sharedBeans={sharedBeans}
          isCloudConfigured={isCloudConfigured}
          isSignedIn={!!authUser}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
          onSubmitCoffeeToCommunity={handleSubmitCoffeeToCommunity}
          onRequestSignIn={() => selectTab('account')}
        />
      ) : activeTab === 'grinders' ? (
        <GrindersView
          coffees={coffees}
          grinders={grinders}
          sharedGrinders={sharedGrinders}
          isCloudConfigured={isCloudConfigured}
          isSignedIn={!!authUser}
          onSaveCoffee={handleSaveCoffee}
          onDeleteCoffee={handleDeleteCoffee}
          onSaveGrinder={handleSaveGrinder}
          onDeleteGrinder={handleDeleteGrinder}
          onSubmitGrinderToCommunity={handleSubmitGrinderToCommunity}
          onRequestSignIn={() => selectTab('account')}
        />
      ) : activeTab === 'recipes' ? (
        <RecipesView
          recipes={recipes}
          brewMethods={brewMethods}
          onSaveRecipe={handleSaveRecipe}
          onDeleteRecipe={handleDeleteRecipe}
          communityRecipes={sharedRecipes}
          canSubmitToCommunity={isCloudConfigured && !!authUser}
          onSubmitToCommunity={handleSubmitRecipeToCommunity}
        />
      ) : activeTab === 'account' ? (
        <div>
          <section className="card" aria-label="Your library totals" style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
            <span><strong>{grinders.length}</strong> Grinders</span>
            <span><strong>{recipes.filter((recipe) => !recipe.isBuiltIn).length}</strong> Added Recipes</span>
            <span><strong>{coffees.length}</strong> Coffees</span>
            <span><strong>{brews.length}</strong> Brews</span>
          </section>
          <BackupCard repos={repos} onAfterImport={handleAfterImport} />
          <AccountPanel
            user={authUser}
            isPasswordRecovery={isPasswordRecovery}
            recoveryError={recoveryError}
            onRecoveryComplete={onRecoveryComplete}
            onClearRecoveryError={clearRecoveryError}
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
        <CommunityCatalogView
          user={authUser}
          recipes={recipes}
          coffees={coffees}
          canSubmitRecipes={isCloudConfigured && !!authUser}
          onSubmitRecipeToCommunity={handleSubmitRecipeToCommunity}
          onSaveCoffee={handleSaveCoffee}
          onSaveRecipe={handleSaveRecipe}
        />
      ) : activeTab === 'admin' && isAdmin ? (
        <AdminReviewView />
      ) : null}
    </Layout>
    <UpdateToast />
    </>
  );
}

export default App;