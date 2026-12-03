import type { BrewRecipe, BrewStep } from '../domain/types';

interface RecipeDetailsProps {
  recipe: BrewRecipe;
  /** Resolve a brew method id to a display name. */
  methodName?: (methodId: string) => string;
}

function formatGrams(grams: number): string {
  return Number.isInteger(grams) ? String(grams) : grams.toFixed(1);
}

function totalDurationSec(steps: BrewStep[]): number {
  return steps.reduce((sum, step) => sum + step.durationSec, 0);
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const remaining = whole % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
}

function RecipeSteps({ steps }: { steps: BrewStep[] }) {
  if (steps.length === 0) {
    return <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)' }}>This recipe has no steps yet.</p>;
  }
  return (
    <ol style={{ margin: '0.25rem 0 0 1.25rem', padding: 0 }}>
      {steps.map((step) => (
        <li key={step.id} style={{ marginBottom: '0.35rem' }}>
          <strong>{step.phase ?? step.label}</strong>
          {' — '}
          {step.durationSec} s, {formatGrams(step.targetWaterGrams)} g water
          {step.pourDurationSec !== undefined ? `, pour ${step.pourDurationSec} s` : ''}
          {step.tip ? ` — ${step.tip}` : ''}
        </li>
      ))}
    </ol>
  );
}

/** Full read-only preview of a brew recipe: metadata + every step. */
export function RecipeDetails({ recipe, methodName }: RecipeDetailsProps) {
  const methodLabel = methodName ? methodName(recipe.method) : recipe.method;
  const ratio = recipe.baseCoffeeGrams > 0 ? recipe.baseWaterGrams / recipe.baseCoffeeGrams : 0;
  return (
    <div className="recipe-step" style={{ marginTop: '0.5rem', padding: '0.75rem' }}>
      <div><strong>Name:</strong> {recipe.name}</div>
      {recipe.author ? <div><strong>Author:</strong> {recipe.author}</div> : null}
      <div><strong>Method:</strong> {methodLabel}</div>
      <div>
        <strong>Coffee / Water:</strong> {formatGrams(recipe.baseCoffeeGrams)} g / {formatGrams(recipe.baseWaterGrams)} g
        {ratio > 0 ? ` (1:${formatGrams(Math.round(ratio * 10) / 10)})` : ''}
      </div>
      <div>
        <strong>Temperature:</strong>{' '}
        {recipe.waterTempC !== undefined && recipe.waterTempC !== null ? `${recipe.waterTempC} °C` : '—'}
        {recipe.waterTempRangeC
          ? ` (recommended ${recipe.waterTempRangeC.min}–${recipe.waterTempRangeC.max} °C)`
          : ''}
      </div>
      <div><strong>Total time:</strong> ≈ {formatClock(totalDurationSec(recipe.steps))}</div>
      <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>Steps</div>
      <RecipeSteps steps={recipe.steps} />
    </div>
  );
}
