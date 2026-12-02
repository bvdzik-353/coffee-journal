import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Save, Send, X } from 'lucide-react';
import type { BrewMethodId, BrewRecipe, BrewStep } from '../../domain/types';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import type { SharedBrewMethod } from '../../domain/communityCatalog';
import {
  communityEntryIdOf,
  copyRecipeToMine,
  isRecipeCopyDuplicate,
  uniqueCopyName,
} from '../../domain/recipeCopies';
import { SearchFilter } from '../../ui/SearchFilter';
import { RecipeDetails } from '../../ui/RecipeDetails';
import { matchesQuery } from '../../domain/textSearch';

interface RecipesViewProps {
  recipes: BrewRecipe[];
  brewMethods?: SharedBrewMethod[];
  onSaveRecipe: (recipe: BrewRecipe) => Promise<void>;
  communityRecipes?: BrewRecipe[];
  canSubmitToCommunity?: boolean;
  onSubmitToCommunity?: (recipe: BrewRecipe) => Promise<void>;
}

interface RecipeStepForm {
  id: string;
  label: string;
  durationSec: string;
  pourDurationSec: string;
  targetWaterGrams: string;
  tip: string;
}

function createStep(targetWaterGrams = '250'): RecipeStepForm {
  return {
    id: crypto.randomUUID(),
    label: '',
    durationSec: '30',
    pourDurationSec: '',
    targetWaterGrams,
    tip: '',
  };
}

function toStepForm(step: BrewStep): RecipeStepForm {
  return {
    id: step.id,
    label: step.label,
    durationSec: String(step.durationSec),
    pourDurationSec: step.pourDurationSec === undefined ? '' : String(step.pourDurationSec),
    targetWaterGrams: String(step.targetWaterGrams),
    tip: step.tip ?? '',
  };
}

export function RecipesView({
  recipes,
  brewMethods = DEFAULT_BREW_METHODS,
  onSaveRecipe,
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
  const [waterTempRangeMinC, setWaterTempRangeMinC] = useState('');
  const [waterTempRangeMaxC, setWaterTempRangeMaxC] = useState('');
  const [steps, setSteps] = useState<RecipeStepForm[]>(() => [createStep()]);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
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
    setName('');
    setAuthor('');
    setMethod('v60');
    setCoffeeGrams('15');
    setWaterGrams('250');
    setWaterTempC('');
    setWaterTempRangeMinC('');
    setWaterTempRangeMaxC('');
    setSteps([createStep()]);
    setFormError('');
  };

  const handleEdit = (recipe: BrewRecipe) => {
    if (recipe.isBuiltIn) return;
    setEditingRecipeId(recipe.id);
    setName(recipe.name);
    setAuthor(recipe.author ?? '');
    setMethod(recipe.method);
    setCoffeeGrams(String(recipe.baseCoffeeGrams));
    setWaterGrams(String(recipe.baseWaterGrams));
    setWaterTempC(recipe.waterTempC === undefined ? '' : String(recipe.waterTempC));
    setWaterTempRangeMinC(recipe.waterTempRangeC === undefined ? '' : String(recipe.waterTempRangeC.min));
    setWaterTempRangeMaxC(recipe.waterTempRangeC === undefined ? '' : String(recipe.waterTempRangeC.max));
    setSteps(recipe.steps.map(toStepForm));
    setFormError('');
  };

  const updateStep = (id: string, patch: Partial<RecipeStepForm>) => {
    setSteps((current) => current.map((step) => (step.id === id ? { ...step, ...patch } : step)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const baseCoffeeGrams = Number(coffeeGrams);
    const baseWaterGrams = Number(waterGrams);
    const parsedTemp = waterTempC.trim() ? Number(waterTempC) : undefined;
    const hasTempRangeMin = waterTempRangeMinC.trim() !== '';
    const hasTempRangeMax = waterTempRangeMaxC.trim() !== '';
    const parsedTempRange = hasTempRangeMin && hasTempRangeMax
      ? { min: Number(waterTempRangeMinC), max: Number(waterTempRangeMaxC) }
      : undefined;

    if (!name.trim() || !Number.isFinite(baseCoffeeGrams) || baseCoffeeGrams <= 0 ||
      !Number.isFinite(baseWaterGrams) || baseWaterGrams <= 0 ||
      (parsedTemp !== undefined && (!Number.isFinite(parsedTemp) || parsedTemp < 0 || parsedTemp > 100))) {
      setFormError('Enter a recipe name, positive coffee and water amounts, and a valid temperature (0–100°C).');
      return;
    }
    if (
      hasTempRangeMin !== hasTempRangeMax ||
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
      parsedTemp !== undefined &&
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
      const pourDurationSec = step.pourDurationSec.trim() ? Number(step.pourDurationSec) : undefined;
      if (
        !step.label.trim() ||
        !Number.isFinite(durationSec) ||
        durationSec <= 0 ||
        !Number.isFinite(targetWaterGrams) ||
        targetWaterGrams < previousTarget ||
        targetWaterGrams > baseWaterGrams ||
        (pourDurationSec !== undefined &&
          (!Number.isFinite(pourDurationSec) || pourDurationSec < 0 || pourDurationSec > durationSec))
      ) {
        setFormError('Check each step: labels, duration, pour time, and rising water targets must be valid.');
        return;
      }

      parsedSteps.push({
        id: step.id,
        label: step.label.trim(),
        durationSec,
        pourDurationSec,
        targetWaterGrams,
        tip: step.tip.trim() || undefined,
      });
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
      recipe.steps.map((step) => [step.label, step.tip].filter(Boolean).join(' ')).join(' ')
    );

  const filteredCustomRecipes = customRecipes.filter(matchesRecipe);
  const filteredCommunityRecipes = communityRecipes.filter(matchesRecipe);
  const filteredBuiltInRecipes = builtInRecipes.filter(matchesRecipe);

  const handleSubmitToCommunity = async (recipe: BrewRecipe) => {
    if (!onSubmitToCommunity) return;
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

  /** Add a recipe (community or built-in) to "Your recipes" as a custom copy. */
  const handleAddToMine = async (recipe: BrewRecipe, opts: { community?: boolean; name?: string }) => {
    const communityEntryId = opts.community ? communityEntryIdOf(recipe, true) : communityEntryIdOf(recipe);
    const copyName = (opts.name ?? recipe.name).trim();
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

      <section className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Community Recipes ({filteredCommunityRecipes.length}{recipeQuery.trim() ? ` / ${communityRecipes.length}` : ''})</h2>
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
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Built-in Recipes ({filteredBuiltInRecipes.length}{recipeQuery.trim() ? ` / ${builtInRecipes.length}` : ''})</h2>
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
                onClick={() => void handleAddToMine(recipe, { name: uniqueCopyName(recipe.name, recipes) })}
                aria-label={`Copy ${recipe.name} to my recipes`}
                title="Copy to your recipes under a different name"
              >
                <span>{copyingRecipeId === recipe.id ? 'Copying…' : 'Add to my recipes'}</span>
              </button>
              <span className="badge">Built-in</span>
            </div>
          </article>
        ))}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Your Recipes ({filteredCustomRecipes.length}{recipeQuery.trim() ? ` / ${customRecipes.length}` : ''})</h2>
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
                  disabled={submittingRecipeId === recipe.id}
                  onClick={() => void handleSubmitToCommunity(recipe)}
                  aria-label={`Submit ${recipe.name} to community`}
                >
                  <Send size={16} />
                  <span>{submittingRecipeId === recipe.id ? 'Submitting…' : 'Submit to Community'}</span>
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      <form className="card" onSubmit={(event) => void handleSubmit(event)}>
        <div style={{ fontWeight: 700, marginBottom: '0.75rem' }}>
          {editingRecipeId ? 'Edit Recipe' : 'Add Recipe'}
        </div>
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
            Water Temperature [°C]
            <input className="input-field" type="number" min="0" max="100" step="0.5" value={waterTempC} onChange={(event) => setWaterTempC(event.target.value)} />
          </label>
          <label>
            Recommended Min Temperature [°C]
            <input className="input-field" type="number" min="0" max="100" step="0.5" value={waterTempRangeMinC} onChange={(event) => setWaterTempRangeMinC(event.target.value)} />
          </label>
          <label>
            Recommended Max Temperature [°C]
            <input className="input-field" type="number" min="0" max="100" step="0.5" value={waterTempRangeMaxC} onChange={(event) => setWaterTempRangeMaxC(event.target.value)} />
          </label>
        </div>

        <div style={{ fontWeight: 700, margin: '1rem 0 0.6rem' }}>Steps</div>
        {steps.map((step, index) => (
          <fieldset className="recipe-step" key={step.id}>
            <legend>Step {index + 1}</legend>
            <div className="recipe-form-grid">
              <label>
                Name *
                <input className="input-field" required value={step.label} onChange={(event) => updateStep(step.id, { label: event.target.value })} />
              </label>
              <label>
                Duration [s] *
                <input className="input-field" type="number" min="0.1" step="0.1" required value={step.durationSec} onChange={(event) => updateStep(step.id, { durationSec: event.target.value })} />
              </label>
              <label>
                Pour Duration [s]
                <input className="input-field" type="number" min="0" step="0.1" value={step.pourDurationSec} onChange={(event) => updateStep(step.id, { pourDurationSec: event.target.value })} />
              </label>
              <label>
                Target Water [g] *
                <input className="input-field" type="number" min="0" step="0.1" required value={step.targetWaterGrams} onChange={(event) => updateStep(step.id, { targetWaterGrams: event.target.value })} />
              </label>
              <label className="recipe-step-tip">
                Tip
                <input className="input-field" value={step.tip} onChange={(event) => updateStep(step.id, { tip: event.target.value })} />
              </label>
            </div>
            <button type="button" className="btn-secondary" disabled={steps.length === 1} onClick={() => setSteps((current) => current.filter((item) => item.id !== step.id))}>
              Remove step
            </button>
          </fieldset>
        ))}

        <div className="recipe-form-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setSteps((current) => [...current, createStep(current[current.length - 1]?.targetWaterGrams ?? waterGrams)])}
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
    </div>
  );
}
