import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Save, Send, Trash2, X } from 'lucide-react';
import { BREW_PHASES, isBrewPhase, type BrewMethodId, type BrewPhase, type BrewRecipe, type BrewStep } from '../../domain/types';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import type { SharedBrewMethod } from '../../domain/communityCatalog';
import {
  communityEntryIdOf,
  copyRecipeToMine,
  isRecipeCopyDuplicate,
  uniqueCopyName,
  hasMatchingRecipeDetails,
  hasRecipeWithName,
} from '../../domain/recipeCopies';
import { SearchFilter } from '../../ui/SearchFilter';
import { RecipeDetails } from '../../ui/RecipeDetails';
import { CollapsibleSection } from '../../ui/CollapsibleSection';
import { matchesQuery } from '../../domain/textSearch';

interface RecipesViewProps {
  recipes: BrewRecipe[];
  brewMethods?: SharedBrewMethod[];
  onSaveRecipe: (recipe: BrewRecipe) => Promise<void>;
  onDeleteRecipe: (id: string) => Promise<void>;
  communityRecipes?: BrewRecipe[];
  canSubmitToCommunity?: boolean;
  onSubmitToCommunity?: (recipe: BrewRecipe) => Promise<void>;
}

interface RecipeStepForm {
  id: string;
  phase: BrewPhase;
  durationSec: string;
  targetWaterGrams: string;
  tip: string;
  originalStep?: BrewStep;
}

type WaterTemperatureMode = 'single' | 'range';

function isRestPhase(phase: BrewPhase): boolean {
  return phase === 'Wait' || phase === 'Drawdown';
}

function phaseFromLabel(label: string): BrewPhase | undefined {
  return BREW_PHASES.find((phase) => phase.toLowerCase() === label.trim().toLowerCase());
}

function createStep(targetWaterGrams = '250', phase: BrewPhase = 'Bloom'): RecipeStepForm {
  return {
    id: crypto.randomUUID(),
    phase,
    durationSec: '30',
    targetWaterGrams,
    tip: '',
  };
}

function toStepForm(step: BrewStep): RecipeStepForm {
  return {
    id: step.id,
    phase: isBrewPhase(step.phase) ? step.phase : phaseFromLabel(step.label) ?? 'Pour',
    durationSec: String(step.durationSec),
    targetWaterGrams: String(step.targetWaterGrams),
    tip: step.tip ?? '',
    originalStep: step,
  };
}

export function RecipesView({
  recipes,
  brewMethods = DEFAULT_BREW_METHODS,
  onSaveRecipe,
  onDeleteRecipe,
  communityRecipes = [],
  canSubmitToCommunity = false,
  onSubmitToCommunity,
}: RecipesViewProps) {
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [author, setAuthor] = useState('');
  const [method, setMethod] = useState<BrewMethodId>('v60');
  const [coffeeGrams, setCoffeeGrams] = useState('15');
  const [waterGrams, setWaterGrams] = useState('250');
  const [waterTempC, setWaterTempC] = useState('');
  const [waterTemperatureMode, setWaterTemperatureMode] = useState<WaterTemperatureMode>('single');
  const [waterTempRangeMinC, setWaterTempRangeMinC] = useState('');
  const [waterTempRangeMaxC, setWaterTempRangeMaxC] = useState('');
  const [steps, setSteps] = useState<RecipeStepForm[]>(() => [createStep()]);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeletingRecipe, setIsDeletingRecipe] = useState<string | null>(null);
  const [isAddRecipeExpanded, setIsAddRecipeExpanded] = useState(false);
  const [submittingRecipeId, setSubmittingRecipeId] = useState<string | null>(null);
  const [copyingRecipeId, setCopyingRecipeId] = useState<string | null>(null);
  const [expandedCommunityId, setExpandedCommunityId] = useState<string | null>(null);
  const [expandedCustomId, setExpandedCustomId] = useState<string | null>(null);
  const [expandedBuiltInId, setExpandedBuiltInId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [recipeQuery, setRecipeQuery] = useState('');

  const resetForm = () => {
    setEditingRecipeId(null);
    setIsAddRecipeExpanded(false);
    setName('');
    setAuthor('');
    setMethod('v60');
    setCoffeeGrams('15');
    setWaterGrams('250');
    setWaterTempC('');
    setWaterTemperatureMode('single');
    setWaterTempRangeMinC('');
    setWaterTempRangeMaxC('');
    setSteps([createStep()]);
    setFormError('');
  };

  const handleEdit = (recipe: BrewRecipe) => {
    if (recipe.isBuiltIn) return;
    setEditingRecipeId(recipe.id);
    setIsAddRecipeExpanded(true);
    setName(recipe.name);
    setAuthor(recipe.author ?? '');
    setMethod(recipe.method);
    setCoffeeGrams(String(recipe.baseCoffeeGrams));
    setWaterGrams(String(recipe.baseWaterGrams));
    setWaterTempC(recipe.waterTempC === undefined ? '' : String(recipe.waterTempC));
    setWaterTemperatureMode(recipe.waterTempRangeC ? 'range' : 'single');
    setWaterTempRangeMinC(recipe.waterTempRangeC === undefined ? '' : String(recipe.waterTempRangeC.min));
    setWaterTempRangeMaxC(recipe.waterTempRangeC === undefined ? '' : String(recipe.waterTempRangeC.max));
    setSteps(recipe.steps.map(toStepForm));
    setFormError('');
  };

  const updateStep = (id: string, patch: Partial<RecipeStepForm>) => {
    setSteps((current) => {
      const next = current.map((step) => (step.id === id ? { ...step, ...patch } : step));
      const changedIndex = next.findIndex((step) => step.id === id);
      if (changedIndex >= 0 && patch.phase && isRestPhase(patch.phase)) {
        next[changedIndex] = {
          ...next[changedIndex],
          targetWaterGrams: next[changedIndex - 1]?.targetWaterGrams ?? '0',
        };
      }
      if (changedIndex >= 0 && (patch.phase !== undefined || patch.targetWaterGrams !== undefined)) {
        for (let index = changedIndex + 1; index < next.length && isRestPhase(next[index].phase); index++) {
          next[index] = { ...next[index], targetWaterGrams: next[index - 1].targetWaterGrams };
        }
      }
      return next;
    });
  };

  const removeStep = (id: string) => {
    setSteps((current) => {
      const next = current.filter((step) => step.id !== id);
      for (let index = 0; index < next.length; index++) {
        if (isRestPhase(next[index].phase)) {
          next[index] = {
            ...next[index],
            targetWaterGrams: next[index - 1]?.targetWaterGrams ?? '0',
          };
        }
      }
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const baseCoffeeGrams = Number(coffeeGrams);
    const baseWaterGrams = Number(waterGrams);
    const parsedTemp = waterTempC.trim() ? Number(waterTempC) : undefined;
    const hasTempRangeMin = waterTempRangeMinC.trim() !== '';
    const hasTempRangeMax = waterTempRangeMaxC.trim() !== '';
    const parsedTempRange = waterTemperatureMode === 'range' && hasTempRangeMin && hasTempRangeMax
      ? { min: Number(waterTempRangeMinC), max: Number(waterTempRangeMaxC) }
      : undefined;

    if (!name.trim() || !Number.isFinite(baseCoffeeGrams) || baseCoffeeGrams <= 0 ||
      !Number.isFinite(baseWaterGrams) || baseWaterGrams <= 0 ||
      (parsedTemp === undefined || !Number.isFinite(parsedTemp) || parsedTemp < 0 || parsedTemp > 100)) {
      setFormError('Enter a recipe name, positive coffee and water amounts, and a default temperature (0–100°C).');
      return;
    }
    if (
      hasRecipeWithName(
        name,
        [...recipes, ...communityRecipes].filter((recipe) => recipe.id !== editingRecipeId)
      )
    ) {
      setFormError('A recipe with this name already exists.');
      return;
    }
    if (
      (waterTemperatureMode === 'range' && (!hasTempRangeMin || !hasTempRangeMax)) ||
      (parsedTempRange !== undefined &&
        (!Number.isFinite(parsedTempRange.min) ||
          !Number.isFinite(parsedTempRange.max) ||
          parsedTempRange.min < 0 ||
          parsedTempRange.min > parsedTempRange.max ||
          parsedTempRange.max > 100))
    ) {
      setFormError('Enter both recommended temperature bounds between 0 and 100°C, with the minimum no greater than the maximum.');
      return;
    }
    if (
      parsedTempRange !== undefined &&
      (parsedTemp < parsedTempRange.min || parsedTemp > parsedTempRange.max)
    ) {
      setFormError('The recipe temperature must be within the recommended temperature range.');
      return;
    }
    if (steps.length === 0) {
      setFormError('Add at least one recipe step.');
      return;
    }

    const parsedSteps: BrewStep[] = [];
    let previousTarget = 0;
    for (const step of steps) {
      const durationSec = Number(step.durationSec);
      const targetWaterGrams = Number(step.targetWaterGrams);
      const originalStep = step.originalStep;
      const unchangedLegacyStep = originalStep !== undefined &&
        originalStep.phase === undefined &&
        step.phase === (phaseFromLabel(originalStep.label) ?? 'Pour') &&
        durationSec === originalStep.durationSec &&
        targetWaterGrams === originalStep.targetWaterGrams &&
        (step.tip.trim() || undefined) === originalStep.tip;
      if (
        !Number.isFinite(durationSec) ||
        durationSec <= 0 ||
        !Number.isFinite(targetWaterGrams) ||
        targetWaterGrams < previousTarget ||
        targetWaterGrams > baseWaterGrams ||
        (!unchangedLegacyStep &&
          (isRestPhase(step.phase)
            ? targetWaterGrams !== previousTarget
            : targetWaterGrams <= previousTarget))
      ) {
        setFormError('Bloom and Pour phases must add water; Wait and Drawdown must keep the previous water target.');
        return;
      }

      if (unchangedLegacyStep && originalStep) {
        parsedSteps.push(originalStep);
      } else {
        parsedSteps.push({
          id: step.id,
          label: step.phase,
          phase: step.phase,
          durationSec,
          targetWaterGrams,
          tip: step.tip.trim() || undefined,
        });
      }
      previousTarget = targetWaterGrams;
    }

    if (parsedSteps[parsedSteps.length - 1].targetWaterGrams !== baseWaterGrams) {
      setFormError('The final step water target must match the recipe water amount.');
      return;
    }

    const editingOriginal = editingRecipeId ? recipes.find((r) => r.id === editingRecipeId) : undefined;
    const recipe: BrewRecipe = {
      id: editingRecipeId ?? crypto.randomUUID(),
      name: name.trim(),
      author: author.trim() || undefined,
      method,
      isBuiltIn: false,
      baseCoffeeGrams,
      baseWaterGrams,
      waterTempC: parsedTemp,
      waterTempRangeC: parsedTempRange,
      steps: parsedSteps,
      communityEntryId: editingOriginal?.communityEntryId,
      copiedFromRecipeId: editingOriginal?.copiedFromRecipeId,
    };

    setIsSaving(true);
    setFormError('');
    try {
      await onSaveRecipe(recipe);
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save recipe.');
    } finally {
      setIsSaving(false);
    }
  };

  const builtInRecipes = recipes.filter((recipe) => recipe.isBuiltIn);
  const customRecipes = recipes.filter((recipe) => !recipe.isBuiltIn);

  const methodName = (id: string): string => brewMethods.find((item) => item.id === id)?.name ?? id;
  const matchesRecipe = (recipe: BrewRecipe): boolean =>
    matchesQuery(
      recipeQuery,
      recipe.name,
      recipe.author,
      recipe.method,
      methodName(recipe.method),
      `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`,
      recipe.waterTempC,
      recipe.steps.map((step) => [step.phase, step.label, step.tip].filter(Boolean).join(' ')).join(' ')
    );

  const filteredCustomRecipes = customRecipes.filter(matchesRecipe);
  const filteredCommunityRecipes = communityRecipes.filter(matchesRecipe);
  const filteredBuiltInRecipes = builtInRecipes.filter(matchesRecipe);

  const isDuplicateCommunityRecipe = (recipe: BrewRecipe): boolean =>
    hasMatchingRecipeDetails(recipe, [...builtInRecipes, ...communityRecipes]);

  const handleSubmitToCommunity = async (recipe: BrewRecipe) => {
    if (!onSubmitToCommunity) return;
    if (isDuplicateCommunityRecipe(recipe)) {
      setActionError('A recipe with these brewing details already exists in built-in or community recipes.');
      setActionMessage('');
      return;
    }
    setSubmittingRecipeId(recipe.id);
    setActionError('');
    setActionMessage('');
    try {
      await onSubmitToCommunity(recipe);
      setActionMessage(`${recipe.name} submitted for community review.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not submit recipe.');
    } finally {
      setSubmittingRecipeId(null);
    }
  };

  const handleDeleteRecipe = async (recipe: BrewRecipe) => {
    if (!window.confirm(`Delete "${recipe.name}"? This cannot be undone.`)) return;
    setIsDeletingRecipe(recipe.id);
    setActionError('');
    setActionMessage('');
    try {
      await onDeleteRecipe(recipe.id);
      if (editingRecipeId === recipe.id) resetForm();
      setActionMessage(`${recipe.name} deleted.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not delete recipe.');
    } finally {
      setIsDeletingRecipe(null);
    }
  };

  /** Add a recipe (community or built-in) to "Your recipes" as a custom copy. */
  const handleAddToMine = async (recipe: BrewRecipe, opts: { community?: boolean; name?: string }) => {
    const communityEntryId = opts.community ? communityEntryIdOf(recipe, true) : communityEntryIdOf(recipe);
    const copyName = (opts.name ?? uniqueCopyName(recipe.name, [...recipes, ...communityRecipes])).trim();
    if (
      isRecipeCopyDuplicate({
        source: recipe,
        name: copyName,
        recipes,
        communityEntryId,
      })
    ) {
      setActionError(`“${copyName}” is already in your recipes.`);
      setActionMessage('');
      return;
    }

    setCopyingRecipeId(recipe.id);
    setActionError('');
    setActionMessage('');
    try {
      await onSaveRecipe(copyRecipeToMine(recipe, { id: crypto.randomUUID(), name: copyName, communityEntryId }));
      setActionMessage(`${copyName} added to your recipes.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not add recipe.');
    } finally {
      setCopyingRecipeId(null);
    }
  };

  const isCommunityAdded = (recipe: BrewRecipe): boolean => {
    const communityEntryId = communityEntryIdOf(recipe, true);
    return !!communityEntryId && recipes.some((r) => !r.isBuiltIn && r.communityEntryId === communityEntryId);
  };

  return (
    <div className="recipes-view">
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Recipes</h1>
      {actionMessage && <p role="status" style={{ color: 'var(--accent)' }}>{actionMessage}</p>}
      {actionError && <p role="alert" style={{ color: 'var(--primary)' }}>{actionError}</p>}

      <SearchFilter
        label="Search recipes"
        placeholder="Search recipes..."
        value={recipeQuery}
        onChange={setRecipeQuery}
      />

      <CollapsibleSection title={`Community Recipes (${filteredCommunityRecipes.length}${recipeQuery.trim() ? ` / ${communityRecipes.length}` : ''})`}>
        {communityRecipes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No community recipes yet.</p>
        ) : filteredCommunityRecipes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
        ) : filteredCommunityRecipes.map((recipe) => {
          const added = isCommunityAdded(recipe);
          return (
            <article className="recipe-list-item" key={recipe.id}>
              <div className="recipe-list-content">
                <strong>{recipe.name}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  {[brewMethods.find((item) => item.id === recipe.method)?.name ?? recipe.method, recipe.author, `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`].filter(Boolean).join(' • ')}
                </div>
                {expandedCommunityId === recipe.id && <RecipeDetails recipe={recipe} methodName={methodName} />}
              </div>
              <div className="recipe-list-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setExpandedCommunityId((current) => (current === recipe.id ? null : recipe.id))}
                  aria-expanded={expandedCommunityId === recipe.id}
                >
                  {expandedCommunityId === recipe.id ? 'Hide details' : 'Recipe details'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={copyingRecipeId === recipe.id || added}
                  onClick={() => void handleAddToMine(recipe, { community: true })}
                  aria-label={`Add ${recipe.name} to my recipes`}
                >
                  <span>{copyingRecipeId === recipe.id ? 'Adding…' : added ? 'Already in your recipes' : 'Add to my recipes'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </CollapsibleSection>

      <CollapsibleSection title={`Built-in Recipes (${filteredBuiltInRecipes.length}${recipeQuery.trim() ? ` / ${builtInRecipes.length}` : ''})`}>
        {filteredBuiltInRecipes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
        ) : filteredBuiltInRecipes.map((recipe) => (
          <article className="recipe-list-item" key={recipe.id}>
            <div className="recipe-list-content">
              <strong>{recipe.name}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {[brewMethods.find((item) => item.id === recipe.method)?.name ?? recipe.method, recipe.author, `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`].filter(Boolean).join(' • ')}
              </div>
              {expandedBuiltInId === recipe.id && <RecipeDetails recipe={recipe} methodName={methodName} />}
            </div>
            <div
              className="recipe-list-actions recipe-list-actions-centered"
              style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}
            >
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setExpandedBuiltInId((current) => (current === recipe.id ? null : recipe.id))}
                aria-expanded={expandedBuiltInId === recipe.id}
                aria-label={`Recipe details for ${recipe.name}`}
              >
                {expandedBuiltInId === recipe.id ? 'Hide details' : 'Recipe details'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={copyingRecipeId === recipe.id}
                onClick={() => void handleAddToMine(recipe, { name: uniqueCopyName(recipe.name, [...recipes, ...communityRecipes]) })}
                aria-label={`Copy ${recipe.name} to my recipes`}
                title="Copy to your recipes under a different name"
              >
                <span>{copyingRecipeId === recipe.id ? 'Copying…' : 'Add to my recipes'}</span>
              </button>
              <span className="badge">Built-in</span>
            </div>
          </article>
        ))}
      </CollapsibleSection>

      <CollapsibleSection title={`Your Recipes (${filteredCustomRecipes.length}${recipeQuery.trim() ? ` / ${customRecipes.length}` : ''})`}>
        {customRecipes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No custom recipes yet.</p>
        ) : filteredCustomRecipes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No matching recipes.</p>
        ) : filteredCustomRecipes.map((recipe) => (
          <article className="recipe-list-item" key={recipe.id}>
            <div className="recipe-list-content">
              <strong>{recipe.name}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {[brewMethods.find((item) => item.id === recipe.method)?.name ?? recipe.method, recipe.author, `${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`].filter(Boolean).join(' • ')}
              </div>
              {expandedCustomId === recipe.id && <RecipeDetails recipe={recipe} methodName={methodName} />}
            </div>
            <div className="recipe-list-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setExpandedCustomId((current) => (current === recipe.id ? null : recipe.id))}
                aria-expanded={expandedCustomId === recipe.id}
                aria-label={`Recipe details for ${recipe.name}`}
              >
                {expandedCustomId === recipe.id ? 'Hide details' : 'Recipe details'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => handleEdit(recipe)} aria-label={`Edit ${recipe.name}`}>
                <Pencil size={16} />
              </button>
              {canSubmitToCommunity && onSubmitToCommunity && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={submittingRecipeId === recipe.id || isDuplicateCommunityRecipe(recipe)}
                  title={isDuplicateCommunityRecipe(recipe) ? 'A recipe with these brewing details already exists in built-in or community recipes.' : undefined}
                  onClick={() => void handleSubmitToCommunity(recipe)}
                  aria-label={`Submit ${recipe.name} to community`}
                >
                  <Send size={16} />
                  <span>{submittingRecipeId === recipe.id ? 'Submitting…' : 'Submit to Community'}</span>
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                disabled={isDeletingRecipe === recipe.id}
                onClick={() => void handleDeleteRecipe(recipe)}
                aria-label={`Delete ${recipe.name}`}
                title="Delete recipe"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </CollapsibleSection>

      <CollapsibleSection
        title={editingRecipeId ? 'Edit Recipe' : 'Add Recipe'}
        expanded={isAddRecipeExpanded}
        onExpandedChange={setIsAddRecipeExpanded}
      >
      <form onSubmit={(event) => void handleSubmit(event)}>
        <div className="recipe-form-grid">
          <label>
            Recipe Name *
            <input className="input-field" required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Author
            <input className="input-field" value={author} onChange={(event) => setAuthor(event.target.value)} />
          </label>
          <label>
            Method
            <select className="input-field" value={method} onChange={(event) => setMethod(event.target.value as BrewMethodId)}>
              {brewMethods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>
            Coffee [g] *
            <input className="input-field" type="number" min="0.1" step="0.1" required value={coffeeGrams} onChange={(event) => setCoffeeGrams(event.target.value)} />
          </label>
          <label>
            Water [g] *
            <input className="input-field" type="number" min="0.1" step="0.1" required value={waterGrams} onChange={(event) => setWaterGrams(event.target.value)} />
          </label>
          <label>
            Water Temperature Type *
            <select
              className="input-field"
              value={waterTemperatureMode}
              onChange={(event) => setWaterTemperatureMode(event.target.value === 'range' ? 'range' : 'single')}
            >
              <option value="single">One temperature</option>
              <option value="range">Temperature range</option>
            </select>
          </label>
          <label>
            Default Water Temperature [°C] *
            <input className="input-field" type="number" min="0" max="100" step="0.5" required value={waterTempC} onChange={(event) => setWaterTempC(event.target.value)} />
          </label>
          {waterTemperatureMode === 'range' && (
            <>
              <label>
                Recommended Min Temperature [°C] *
                <input className="input-field" type="number" min="0" max="100" step="0.5" required value={waterTempRangeMinC} onChange={(event) => setWaterTempRangeMinC(event.target.value)} />
              </label>
              <label>
                Recommended Max Temperature [°C] *
                <input className="input-field" type="number" min="0" max="100" step="0.5" required value={waterTempRangeMaxC} onChange={(event) => setWaterTempRangeMaxC(event.target.value)} />
              </label>
            </>
          )}
        </div>

        <div style={{ fontWeight: 700, margin: '1rem 0 0.6rem' }}>Steps</div>
        {steps.map((step, index) => (
          <fieldset className="recipe-step" key={step.id}>
            <legend>Step {index + 1}</legend>
            <div className="recipe-form-grid">
              <label>
                Phase *
                <select
                  className="input-field"
                  required
                  value={step.phase}
                  onChange={(event) => {
                    if (isBrewPhase(event.target.value)) updateStep(step.id, { phase: event.target.value });
                  }}
                >
                  {BREW_PHASES.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                </select>
              </label>
              <label>
                Duration [s] *
                <input className="input-field" type="number" min="0.1" step="0.1" required value={step.durationSec} onChange={(event) => updateStep(step.id, { durationSec: event.target.value })} />
              </label>
              <label>
                Target Water [g] *
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="0.1"
                  required
                  disabled={isRestPhase(step.phase)}
                  value={step.targetWaterGrams}
                  onChange={(event) => updateStep(step.id, { targetWaterGrams: event.target.value })}
                />
              </label>
              <label className="recipe-step-tip">
                Tip
                <input className="input-field" value={step.tip} onChange={(event) => updateStep(step.id, { tip: event.target.value })} />
              </label>
            </div>
            <button type="button" className="btn-secondary" disabled={steps.length === 1} onClick={() => removeStep(step.id)}>
              Remove step
            </button>
          </fieldset>
        ))}

        <div className="recipe-form-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setSteps((current) => [...current, createStep(current[current.length - 1]?.targetWaterGrams ?? waterGrams, 'Pour')])}
          >
            <Plus size={18} />
            <span>Add Step</span>
          </button>
          <button type="submit" className="btn-primary" disabled={isSaving}>
            <Save size={18} />
            <span>{isSaving ? 'Saving…' : editingRecipeId ? 'Save Recipe' : 'Create Recipe'}</span>
          </button>
          {editingRecipeId && (
            <button type="button" className="btn-secondary" onClick={resetForm}>
              <X size={18} />
              <span>Cancel</span>
            </button>
          )}
        </div>
        {formError && <p role="alert" style={{ color: 'var(--primary)' }}>{formError}</p>}
      </form>
      </CollapsibleSection>
    </div>
  );
}
