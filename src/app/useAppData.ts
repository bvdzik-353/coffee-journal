import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../domain/types';
import type { AppRepositories } from '../storage/repositories';
import { hasLoadFailedForUser } from '../domain/loadState';

export interface UseAppDataResult {
  recipes: BrewRecipe[];
  brews: BrewLogEntry[];
  coffees: CoffeeBean[];
  grinders: Grinder[];
  isLoading: boolean;
  hasLoaded: boolean;
  hasCurrentUserData: boolean;
  currentUserLoadFailed: boolean;
  appError: string;
  setAppError: (message: string) => void;
  refreshAll: () => Promise<void>;
  handleSaveBrew: (entry: BrewLogEntry) => Promise<void>;
  handleSaveCoffee: (bean: CoffeeBean) => Promise<void>;
  handleDeleteCoffee: (id: string) => Promise<void>;
  handleSaveGrinder: (grinder: Grinder) => Promise<void>;
  handleSaveRecipe: (recipe: BrewRecipe) => Promise<void>;
  handleDeleteRecipe: (id: string) => Promise<void>;
  handleDeleteGrinder: (id: string) => Promise<void>;
  handleAfterImport: () => Promise<void>;
}

export function useAppData({
  authUser,
  isAuthReady,
  repos,
}: {
  authUser: User | null;
  isAuthReady: boolean;
  repos: AppRepositories;
}): UseAppDataResult {
  const currentUserId = authUser?.id ?? null;
  const [recipes, setRecipes] = useState<BrewRecipe[]>([]);
  const [brews, setBrews] = useState<BrewLogEntry[]>([]);
  const [coffees, setCoffees] = useState<CoffeeBean[]>([]);
  const [grinders, setGrinders] = useState<Grinder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [failedLoadUserId, setFailedLoadUserId] = useState<string | null | undefined>(undefined);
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
    setLoadedUserId(authUser?.id ?? null);
    setFailedLoadUserId(undefined);
    setAppError('');
  }, [authUser?.id, loadAll]);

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
  const handleDeleteRecipe = async (id: string) => {
    try {
      await repos.recipes.delete(id);
      setRecipes(await repos.recipes.getAll());
      setAppError('');
      notifyLocalChange();
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Could not delete recipe.');
      throw error;
    }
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

  const hasCurrentUserData = hasLoaded && loadedUserId === currentUserId;
  const currentUserLoadFailed = hasLoadFailedForUser(failedLoadUserId, currentUserId);

  return {
    recipes,
    brews,
    coffees,
    grinders,
    isLoading,
    hasLoaded,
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
  };
}
