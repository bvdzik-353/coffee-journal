import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { Pencil, Send } from 'lucide-react';
import type {
  CommunityCatalogEntry,
  CommunityCatalogKind,
  CommunityCatalogSubmission,
  CommunityCoffeeRating,
} from '../../domain/communityCatalog';
import {
  COMMUNITY_RATING_MAX,
  COMMUNITY_RATING_MIN,
  getCatalogEntryLabel,
  toSharedRecipes,
} from '../../domain/communityCatalog';
import type { BrewRecipe, CoffeeBean } from '../../domain/types';
import { isCommunityBeanAdded, normalizeStringList, toLocalCoffeeBeanFromCommunity } from '../../domain/coffeeBean';
import {
  communityEntryIdOf,
  copyRecipeToMine,
  hasMatchingRecipeDetails,
  isRecipeCopyDuplicate,
  uniqueCopyName,
} from '../../domain/recipeCopies';
import { RecipeDetails } from '../../ui/RecipeDetails';
import { CollapsibleSection } from '../../ui/CollapsibleSection';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import { DEFAULT_RECIPES } from '../../domain/defaultRecipes';
import {
  getCommunityCatalog,
  getCommunityCoffeeRatings,
  getMyCatalogSubmissions,
  submitCommunityCatalogItem,
  submitCommunityCoffeeRating,
} from '../../storage/communityCatalogRepository';
import { supabase } from '../../storage/supabaseClient';
import { CommunityDiscussions } from './CommunityDiscussions';
import { Score10Picker } from '../../ui/Score10Picker';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface CommunityCatalogViewProps {
  user: User | null;
  recipes: BrewRecipe[];
  coffees: CoffeeBean[];
  canSubmitRecipes: boolean;
  onSubmitRecipeToCommunity: (recipe: BrewRecipe) => Promise<void>;
  onSaveCoffee: (bean: CoffeeBean) => Promise<void>;
  onSaveRecipe?: (recipe: BrewRecipe) => Promise<void>;
}

type CommunityCatalogTab = 'beans' | 'grinders' | 'recipes' | 'discussions';

const TABS: { id: CommunityCatalogTab; label: string }[] = [
  { id: 'beans', label: 'Beans' },
  { id: 'grinders', label: 'Grinders' },
  { id: 'recipes', label: 'Recipes' },
  { id: 'discussions', label: 'Discussions' },
];

const EMPTY_FIELDS = {
  name: '',
  brand: '',
  model: '',
  type: 'hand' as 'hand' | 'electric',
  roaster: '',
  country: '',
  variety: '',
  process: '',
  sourceUrl: '',
};

function kindForTab(tab: CommunityCatalogTab): CommunityCatalogKind | null {
  if (tab === 'beans') return 'coffee_bean';
  if (tab === 'grinders') return 'grinder';
  if (tab === 'recipes') return 'recipe';
  return null;
}

function tabForKind(kind: CommunityCatalogKind): CommunityCatalogTab | null {
  if (kind === 'coffee_bean') return 'beans';
  if (kind === 'grinder') return 'grinders';
  if (kind === 'recipe') return 'recipes';
  return null;
}

function entryPayloadToFields(entry: CommunityCatalogEntry) {
  return {
    ...EMPTY_FIELDS,
    name: typeof entry.payload.name === 'string' ? entry.payload.name : '',
    brand: typeof entry.payload.brand === 'string' ? entry.payload.brand : '',
    model: typeof entry.payload.model === 'string' ? entry.payload.model : '',
    type: entry.payload.type === 'electric' ? 'electric' as const : 'hand' as const,
    roaster: typeof entry.payload.roaster === 'string' ? entry.payload.roaster : '',
    country: typeof entry.payload.country === 'string' ? entry.payload.country : '',
    variety: normalizeStringList(entry.payload.variety).join(', '),
    process: typeof entry.payload.process === 'string' ? entry.payload.process : '',
    sourceUrl: typeof entry.payload.source_url === 'string' ? entry.payload.source_url : '',
  };
}

function submissionStatusLabel(submission: CommunityCatalogSubmission): string {
  if (submission.status === 'pending') return 'Waiting for review';
  if (submission.status === 'approved') return 'Approved';
  return submission.review_note ? `Rejected: ${submission.review_note}` : 'Rejected';
}

function methodName(methodId: string): string {
  return DEFAULT_BREW_METHODS.find((method) => method.id === methodId)?.name ?? methodId;
}

function recipeSubtitle(recipe: BrewRecipe): string {
  return [methodName(recipe.method), recipe.author, `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`]
    .filter(Boolean)
    .join(' · ');
}

export function CommunityCatalogView({ user, recipes, coffees, canSubmitRecipes, onSubmitRecipeToCommunity, onSaveCoffee, onSaveRecipe }: CommunityCatalogViewProps) {
  const [entries, setEntries] = useState<CommunityCatalogEntry[]>([]);
  const [submissions, setSubmissions] = useState<CommunityCatalogSubmission[]>([]);
  const [tab, setTab] = useState<CommunityCatalogTab>('beans');
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [targetEntryId, setTargetEntryId] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [expandedBuiltInId, setExpandedBuiltInId] = useState<string | null>(null);
  const [submittingRecipeId, setSubmittingRecipeId] = useState<string | null>(null);
  const [addingRecipeId, setAddingRecipeId] = useState<string | null>(null);
  const [coffeeAverages, setCoffeeAverages] = useState<Record<string, number>>({});
  const [ratingCounts, setRatingCounts] = useState<Record<string, number>>({});
  const [myRatings, setMyRatings] = useState<Record<string, CommunityCoffeeRating>>({});
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, { rating: number | null; note: string }>>({});

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    try {
      const [catalog, mySubmissions] = await Promise.all([
        getCommunityCatalog(client),
        user ? getMyCatalogSubmissions(client) : Promise.resolve([]),
      ]);
      setEntries(catalog);
      setSubmissions(mySubmissions);
      setErrorMessage('');
      const averages: Record<string, number> = {};
      const counts: Record<string, number> = {};
      const mine: Record<string, CommunityCoffeeRating> = {};
      await Promise.all(
        catalog.filter((entry) => entry.kind === 'coffee_bean').map(async (entry) => {
          const ratings = await getCommunityCoffeeRatings(client, entry.id);
          counts[entry.id] = ratings.length;
          averages[entry.id] = ratings.length > 0
            ? ratings.reduce((sum, rating) => sum + rating.rating, 0) / ratings.length
            : 0;
          const myRating = user ? ratings.find((rating) => rating.user_id === user.id) : undefined;
          if (myRating) mine[entry.id] = myRating;
        })
      );
      setCoffeeAverages(averages);
      setRatingCounts(counts);
      setMyRatings(mine);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load the community catalog.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const activeKind = kindForTab(tab);
  const visibleEntries = activeKind ? entries.filter((entry) => entry.kind === activeKind) : [];
  const communityRecipes = toSharedRecipes(entries.filter((entry) => entry.kind === 'recipe'));
  const localCustomRecipes = recipes.filter((recipe) => !recipe.isBuiltIn);

  const [query, setQuery] = useState('');
  const hasQuery = query.trim().length > 0;

  const matchesCommunityEntry = (entry: CommunityCatalogEntry): boolean => {
    if (!hasQuery) return true;
    const payloadStrings = Object.values(entry.payload)
      .flatMap((value) =>
        typeof value === 'string' ? value : Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
      )
      .join(' ');
    return matchesQuery(query, getCatalogEntryLabel(entry), entry.kind.replace('_', ' '), payloadStrings);
  };

  const matchesCommunityRecipe = (recipe: BrewRecipe): boolean => {
    if (!hasQuery) return true;
    return matchesQuery(
      query,
      recipe.name,
      recipe.author,
      recipe.method,
      `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`,
      recipe.steps.map((step) => [step.phase, step.label, step.tip].filter(Boolean).join(' ')).join(' ')
    );
  };

  const filteredVisibleEntries = visibleEntries.filter(matchesCommunityEntry);
  const filteredCommunityRecipes = communityRecipes.filter(matchesCommunityRecipe);
  const filteredBuiltInRecipes = DEFAULT_RECIPES.filter(matchesCommunityRecipe);
  const filteredLocalCustomRecipes = localCustomRecipes.filter(matchesCommunityRecipe);
  const filteredSubmissions = submissions.filter((submission) => {
    if (!hasQuery) return true;
    return matchesQuery(
      query,
      getCatalogEntryLabel({ id: submission.id, kind: submission.kind, payload: submission.payload, created_at: submission.created_at, updated_at: submission.created_at }),
      submission.kind.replace('_', ' '),
      submissionStatusLabel(submission)
    );
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user || !activeKind || activeKind === 'recipe') return;

    let payload: Record<string, unknown>;
    if (activeKind === 'grinder') {
      payload = { brand: fields.brand.trim(), model: fields.model.trim(), type: fields.type };
    } else {
      const existingPayload = targetEntryId
        ? entries.find((entry) => entry.id === targetEntryId)?.payload
        : undefined;
      payload = {
        ...existingPayload,
        name: fields.name.trim(),
        roaster: fields.roaster.trim() || undefined,
        country: fields.country.trim() || undefined,
        variety: normalizeStringList(fields.variety.split(/\r?\n|,/)),
        process: fields.process.trim() || undefined,
        source_url: fields.sourceUrl.trim() || undefined,
      };
    }

    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await submitCommunityCatalogItem(supabase, activeKind, payload, targetEntryId);
      setStatusMessage('Submitted for review. It will become public after approval.');
      setFields(EMPTY_FIELDS);
      setTargetEntryId(undefined);
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit this catalog entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (entry: CommunityCatalogEntry) => {
    if (!user) return;
    const targetTab = tabForKind(entry.kind);
    if (!targetTab || entry.kind === 'recipe') return;
    setTab(targetTab);
    setFields(entryPayloadToFields(entry));
    setTargetEntryId(entry.id);
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleSubmitRecipe = async (recipe: BrewRecipe) => {
    if (hasMatchingRecipeDetails(recipe, [...DEFAULT_RECIPES, ...communityRecipes])) return;
    setSubmittingRecipeId(recipe.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await onSubmitRecipeToCommunity(recipe);
      setStatusMessage(`${recipe.name} submitted for community review.`);
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit recipe.');
    } finally {
      setSubmittingRecipeId(null);
    }
  };

  /** Add a community recipe to "Your recipes" (custom copy, provenance + duplicate blocking). */
  const handleAddRecipeToMine = async (recipe: BrewRecipe) => {
    if (!onSaveRecipe) return;
    const communityEntryId = communityEntryIdOf(recipe, true);
    const name = uniqueCopyName(recipe.name, [...recipes, ...communityRecipes]);
    if (isRecipeCopyDuplicate({ source: recipe, name, recipes, communityEntryId })) {
      setErrorMessage(`“${name}” is already in your recipes.`);
      setStatusMessage('');
      return;
    }
    setAddingRecipeId(recipe.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await onSaveRecipe(copyRecipeToMine(recipe, { id: crypto.randomUUID(), name, communityEntryId }));
      setStatusMessage(`${name} added to your recipes.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add recipe.');
    } finally {
      setAddingRecipeId(null);
    }
  };

  const isRecipeAdded = (recipe: BrewRecipe): boolean => {
    const communityEntryId = communityEntryIdOf(recipe, true);
    return !!communityEntryId && recipes.some((r) => !r.isBuiltIn && r.communityEntryId === communityEntryId);
  };

  const handleRateCoffee = async (entry: CommunityCatalogEntry) => {
    if (!supabase) return;
    if (!user || !isCommunityBeanAdded(entry, coffees)) {
      setErrorMessage('Add this coffee to your beans before rating it.');
      return;
    }
    const draft = ratingDrafts[entry.id];
    const myRating = myRatings[entry.id];
    const rating = draft?.rating ?? myRating?.rating ?? null;
    if (
      rating === null ||
      !Number.isFinite(rating) ||
      !Number.isInteger(rating) ||
      rating < COMMUNITY_RATING_MIN ||
      rating > COMMUNITY_RATING_MAX
    ) {
      setErrorMessage(`Choose a rating between ${COMMUNITY_RATING_MIN} and ${COMMUNITY_RATING_MAX}.`);
      return;
    }
    const note = (draft?.note ?? myRating?.note ?? '').trim() || undefined;
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await submitCommunityCoffeeRating(supabase, entry.id, rating, note);
      setStatusMessage('Your rating was submitted.');
      setRatingDrafts((current) => ({ ...current, [entry.id]: { rating: null, note: '' } }));
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit the rating.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCommunityBean = async (entry: CommunityCatalogEntry) => {
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (isCommunityBeanAdded(entry, coffees)) {
        setStatusMessage(`${getCatalogEntryLabel(entry)} is already in your beans.`);
        return;
      }
      const bean = toLocalCoffeeBeanFromCommunity(entry, crypto.randomUUID(), new Date().toISOString());
      await onSaveCoffee(bean);
      setStatusMessage(`${bean.name} added to your beans.`);
      window.dispatchEvent(new Event('coffee-journal-local-change'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add this coffee to your beans.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!supabase) {
    return <div className="card">Community catalogs require cloud configuration.</div>;
  }

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Community Catalog</h1>

      <nav className="card" aria-label="Community catalog categories" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', padding: '0.6rem' }}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={id === tab ? 'btn-primary' : 'btn-secondary'}
            aria-current={id === tab ? 'page' : undefined}
            onClick={() => {
              setTab(id);
              setFields(EMPTY_FIELDS);
              setTargetEntryId(undefined);
              setErrorMessage('');
              setStatusMessage('');
              setQuery('');
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab !== 'discussions' && activeKind && activeKind !== 'recipe' && (
        user ? (
          <CollapsibleSection
            title={targetEntryId ? 'Suggest an edit' : `Submit a ${activeKind === 'grinder' ? 'grinder' : 'coffee / bean'}`}
          >
          <form onSubmit={(event) => void handleSubmit(event)}>
            {activeKind === 'grinder' ? (
              <div className="recipe-form-grid">
                <label>
                  Brand *
                  <input className="input-field" required maxLength={100} value={fields.brand}
                    onChange={(event) => setFields((current) => ({ ...current, brand: event.target.value }))} />
                </label>
                <label>
                  Model *
                  <input className="input-field" required maxLength={100} value={fields.model}
                    onChange={(event) => setFields((current) => ({ ...current, model: event.target.value }))} />
                </label>
                <label>
                  Type *
                  <select className="input-field" value={fields.type}
                    onChange={(event) => setFields((current) => ({ ...current, type: event.target.value as 'hand' | 'electric' }))}>
                    <option value="hand">Hand</option>
                    <option value="electric">Electric</option>
                  </select>
                </label>
              </div>
            ) : (
              <div className="recipe-form-grid">
                <label>
                  Coffee / product name *
                  <input className="input-field" required maxLength={120} value={fields.name}
                    onChange={(event) => setFields((current) => ({ ...current, name: event.target.value }))} />
                </label>
                <label>
                  Roaster
                  <input className="input-field" maxLength={120} value={fields.roaster}
                    onChange={(event) => setFields((current) => ({ ...current, roaster: event.target.value }))} />
                </label>
                <label>
                  Country
                  <input className="input-field" maxLength={100} value={fields.country}
                    onChange={(event) => setFields((current) => ({ ...current, country: event.target.value }))} />
                </label>
                <label>
                  Variety
                  <input className="input-field" maxLength={120} value={fields.variety}
                    onChange={(event) => setFields((current) => ({ ...current, variety: event.target.value }))} />
                </label>
                <label>
                  Process
                  <input className="input-field" maxLength={120} value={fields.process}
                    onChange={(event) => setFields((current) => ({ ...current, process: event.target.value }))} />
                </label>
                <label>
                  Public source URL
                  <input className="input-field" type="url" maxLength={500} value={fields.sourceUrl}
                    onChange={(event) => setFields((current) => ({ ...current, sourceUrl: event.target.value }))} />
                </label>
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
              <button type="submit" className="btn-primary" disabled={isSaving}>
                {isSaving ? 'Submitting…' : 'Submit for review'}
              </button>
              {targetEntryId && (
                <button type="button" className="btn-secondary" onClick={() => {
                  setFields(EMPTY_FIELDS);
                  setTargetEntryId(undefined);
                }}>
                  Cancel edit
                </button>
              )}
            </div>
            <p style={{ marginBottom: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              Submissions and edits are reviewed before appearing publicly. Do not include personal notes or inventory details.
            </p>
          </form>
          </CollapsibleSection>
        ) : (
          <CollapsibleSection title={`Community ${activeKind === 'grinder' ? 'grinders' : 'beans'}`}>
            <p>Browse the catalog below. Sign in from Home to submit entries or suggest edits.</p>
          </CollapsibleSection>
        )
      )}

      {tab === 'discussions' ? (
        <CommunityDiscussions user={user} />
      ) : tab === 'recipes' ? (
        <div>
          <SearchFilter
            label="Search community recipes"
            placeholder="Search recipes..."
            value={query}
            onChange={setQuery}
          />
          <CollapsibleSection title={`Built-In recipes (${filteredBuiltInRecipes.length}${hasQuery ? ` / ${DEFAULT_RECIPES.length}` : ''})`}>
            {filteredBuiltInRecipes.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
            ) : filteredBuiltInRecipes.map((recipe) => (
              <article className="recipe-list-item" key={recipe.id}>
                <div>
                  <strong>{recipe.name}</strong>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>{recipeSubtitle(recipe)} · built-in</div>
                  {expandedBuiltInId === recipe.id ? <RecipeDetails recipe={recipe} methodName={methodName} /> : null}
                </div>
                <button type="button" className="btn-secondary" onClick={() => setExpandedBuiltInId((current) => (current === recipe.id ? null : recipe.id))} aria-expanded={expandedBuiltInId === recipe.id}>
                  {expandedBuiltInId === recipe.id ? 'Hide recipe details' : 'Recipe details'}
                </button>
              </article>
            ))}
          </CollapsibleSection>

          {user && canSubmitRecipes && (
            <CollapsibleSection title={`Submit your recipes (${filteredLocalCustomRecipes.length}${hasQuery ? ` / ${localCustomRecipes.length}` : ''})`}>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: 0 }}>
                Your own recipes appear in community recipes after admin approval.
              </p>
              {localCustomRecipes.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>You have not added any recipes yet. Add one in the Recipes tab first.</p>
              ) : filteredLocalCustomRecipes.length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
              ) : filteredLocalCustomRecipes.map((recipe) => (
                <article className="recipe-list-item" key={recipe.id}>
                  <div>
                    <strong>{recipe.name}</strong>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>{recipeSubtitle(recipe)}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={submittingRecipeId === recipe.id || hasMatchingRecipeDetails(recipe, [...DEFAULT_RECIPES, ...communityRecipes])}
                    title={hasMatchingRecipeDetails(recipe, [...DEFAULT_RECIPES, ...communityRecipes]) ? 'A recipe with these brewing details already exists in built-in or community recipes.' : undefined}
                    onClick={() => void handleSubmitRecipe(recipe)}
                    aria-label={`Submit ${recipe.name} to community`}
                  >
                    <Send size={16} />
                    <span>{submittingRecipeId === recipe.id ? 'Submitting…' : 'Submit to Community'}</span>
                  </button>
                </article>
              ))}
            </CollapsibleSection>
          )}

          <CollapsibleSection title={`Community recipes (${filteredCommunityRecipes.length}${hasQuery ? ` / ${communityRecipes.length}` : ''})`}>
            {isLoading ? <p role="status">Loading catalog…</p> : communityRecipes.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No community recipes have been approved yet.</p>
            ) : filteredCommunityRecipes.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
            ) : filteredCommunityRecipes.map((recipe) => (
              <article className="recipe-list-item" key={recipe.id}>
                <div>
                  <strong>{recipe.name}</strong>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>{recipeSubtitle(recipe)} · community</div>
                  {expandedEntryId === recipe.id ? <RecipeDetails recipe={recipe} methodName={methodName} /> : null}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn-secondary" onClick={() => setExpandedEntryId((current) => (current === recipe.id ? null : recipe.id))} aria-expanded={expandedEntryId === recipe.id}>
                    {expandedEntryId === recipe.id ? 'Hide recipe details' : 'Recipe details'}
                  </button>
                  {onSaveRecipe && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={addingRecipeId === recipe.id || isRecipeAdded(recipe)}
                      onClick={() => void handleAddRecipeToMine(recipe)}
                      aria-label={`Add ${recipe.name} to my recipes`}
                    >
                      {addingRecipeId === recipe.id ? 'Adding…' : isRecipeAdded(recipe) ? 'Already in your recipes' : 'Add to my recipes'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </CollapsibleSection>
        </div>
      ) : (
        <CollapsibleSection title={`${tab === 'beans' ? 'Community beans' : 'Community grinders'} (${filteredVisibleEntries.length}${hasQuery ? ` / ${visibleEntries.length}` : ''})`}>
          <SearchFilter
            label={tab === 'beans' ? 'Search community beans' : 'Search community grinders'}
            placeholder={tab === 'beans' ? 'Search beans...' : 'Search grinders...'}
            value={query}
            onChange={setQuery}
            resultCount={filteredVisibleEntries.length}
            totalCount={visibleEntries.length}
          />
          {isLoading ? <p role="status">Loading catalog…</p> : visibleEntries.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No community entries have been approved yet.</p>
          ) : filteredVisibleEntries.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No matching entries.</p>
          ) : filteredVisibleEntries.map((entry) => (
            <article
              className="recipe-list-item"
              key={entry.id}
              style={entry.kind === 'coffee_bean' ? { flexDirection: 'column', alignItems: 'stretch' } : undefined}
            >
              <div
                className={entry.kind === 'coffee_bean' ? 'community-bean-header' : undefined}
                style={entry.kind === 'coffee_bean'
                  ? { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }
                  : undefined}
              >
                <div style={entry.kind === 'coffee_bean' ? { flex: '1 1 15rem', minWidth: 0 } : undefined}>
                  <strong>{getCatalogEntryLabel(entry)}</strong>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    {entry.kind.replace('_', ' ')}
                    {entry.kind === 'grinder' && typeof entry.payload.type === 'string' ? ` · ${entry.payload.type}` : ''}
                    {entry.kind === 'coffee_bean' && typeof entry.payload.roaster === 'string' ? ` · ${entry.payload.roaster}` : ''}
                  </div>
                  {entry.kind === 'coffee_bean' && (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {[
                        typeof entry.payload.roast_level === 'string' ? `Roast: ${entry.payload.roast_level}` : undefined,
                        typeof entry.payload.country === 'string' ? entry.payload.country : undefined,
                        normalizeStringList(entry.payload.region).join(', '),
                        typeof entry.payload.process === 'string' ? entry.payload.process : undefined,
                        normalizeStringList(entry.payload.variety).join(', '),
                      ].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  {entry.kind === 'coffee_bean' && Array.isArray(entry.payload.tasting_notes) && (
                    <div style={{ marginTop: '0.3rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {entry.payload.tasting_notes
                        .filter((note): note is string => typeof note === 'string')
                        .map((note, index) => (
                          <span className="badge" key={`${note}-${index}`}>{note}</span>
                        ))}
                    </div>
                  )}
                </div>
                {entry.kind === 'coffee_bean' && (
                  <div
                    role="group"
                    aria-label={ratingCounts[entry.id] > 0
                      ? `Average rating ${coffeeAverages[entry.id].toFixed(1)} out of ${COMMUNITY_RATING_MAX}, ${ratingCounts[entry.id]} ratings`
                      : 'No ratings yet'}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flex: '0 1 12rem', textAlign: 'right' }}
                  >
                    <strong style={{ fontSize: '1.2rem', fontWeight: 700, lineHeight: 1.2 }}>
                      {ratingCounts[entry.id] > 0
                        ? `${coffeeAverages[entry.id].toFixed(1)}/${COMMUNITY_RATING_MAX}`
                        : 'No ratings yet'}
                    </strong>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {ratingCounts[entry.id] > 0
                        ? `Average · ${ratingCounts[entry.id]} ratings`
                        : `Be the first to rate · ${COMMUNITY_RATING_MIN}–${COMMUNITY_RATING_MAX}`}
                    </span>
                  </div>
                )}
                {user && entry.kind === 'coffee_bean' && (
                  <button type="button" className="btn-secondary" onClick={() => handleEdit(entry)}
                    aria-label={`Suggest an edit to ${getCatalogEntryLabel(entry)}`}>
                    <Pencil size={16} />
                  </button>
                )}
              </div>
              {user && entry.kind !== 'coffee_bean' && (
                <button type="button" className="btn-secondary" onClick={() => handleEdit(entry)}
                  aria-label={`Suggest an edit to ${getCatalogEntryLabel(entry)}`}>
                  <Pencil size={16} />
                </button>
              )}
              {entry.kind === 'coffee_bean' && (() => {
                const canRate = !!user && isCommunityBeanAdded(entry, coffees);
                const draft = ratingDrafts[entry.id];
                const myRating = myRatings[entry.id];
                const selectedRating = draft?.rating ?? myRating?.rating ?? null;
                const noteValue = draft?.note ?? myRating?.note ?? '';
                const setDraft = (next: { rating?: number | null; note?: string }) =>
                  setRatingDrafts((current) => ({
                    ...current,
                    [entry.id]: {
                      rating: next.rating !== undefined ? next.rating : (current[entry.id]?.rating ?? myRating?.rating ?? null),
                      note: next.note !== undefined ? next.note : (current[entry.id]?.note ?? myRating?.note ?? ''),
                    },
                  }));
                const alreadyAdded = isCommunityBeanAdded(entry, coffees);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.45rem' }}>
                    {!alreadyAdded ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={isSaving}
                        onClick={() => void handleAddCommunityBean(entry)}
                        aria-label={`Add ${getCatalogEntryLabel(entry)} to my beans`}
                        style={{ alignSelf: 'flex-start' }}
                      >
                        Add to my beans
                      </button>
                    ) : (
                      <span className="badge" style={{ alignSelf: 'flex-start' }}>In your beans</span>
                    )}
                    {!user ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                        Sign in and add this coffee to your beans to rate it.
                      </div>
                    ) : !canRate ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                        Add this coffee to your beans to rate it.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.15rem' }}>
                        <Score10Picker
                          label={`Rating for ${getCatalogEntryLabel(entry)} (${COMMUNITY_RATING_MIN}–${COMMUNITY_RATING_MAX})`}
                          value={selectedRating}
                          onChange={(value) => setDraft({ rating: value })}
                          disabled={isSaving}
                        />
                        <input
                          className="input-field"
                          style={{ width: '100%' }}
                          value={noteValue}
                          onChange={(event) => setDraft({ note: event.target.value })}
                          placeholder="Note (optional)"
                          aria-label={`Rating note for ${getCatalogEntryLabel(entry)}`}
                        />
                        <div>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={isSaving || selectedRating === null}
                            onClick={() => void handleRateCoffee(entry)}
                          >
                            {myRating ? 'Update rating' : 'Submit rating'}
                          </button>
                        </div>
                        {myRating && (
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                            Your rating: {myRating.rating}/{COMMUNITY_RATING_MAX}
                            {draft && (draft.rating !== null || draft.note !== '') ? ' · unsaved changes' : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </article>
          ))}
        </CollapsibleSection>
      )}

      {user && tab !== 'discussions' && (
        <CollapsibleSection title={`My submissions (${filteredSubmissions.length}${hasQuery ? ` / ${submissions.length}` : ''})`}>
          {submissions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>You have not submitted any entries.</p>
          ) : filteredSubmissions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No matching submissions.</p>
          ) : filteredSubmissions.map((submission) => (
            <article className="recipe-list-item" key={submission.id}>
              <div>
                <strong>{getCatalogEntryLabel({
                  id: submission.id,
                  kind: submission.kind,
                  payload: submission.payload,
                  created_at: submission.created_at,
                  updated_at: submission.created_at,
                })}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  {submission.kind.replace('_', ' ')} · {submissionStatusLabel(submission)}
                </div>
              </div>
            </article>
          ))}
        </CollapsibleSection>
      )}

      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </div>
  );
}
