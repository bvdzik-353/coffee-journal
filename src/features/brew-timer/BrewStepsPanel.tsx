import { computeBrewSchedule } from '../../domain/brewCalculator';
import type { BrewRecipe } from '../../domain/types';

interface BrewStepsPanelProps {
  recipe: BrewRecipe;
  coffeeGrams: number;
  activeStepIndex?: number;
  /** Per-brew water temperature [°C] override; falls back to recipe.waterTempC. */
  waterTempC?: number;
}

function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const remaining = whole % 60;
  return `${minutes}:${remaining.toString().padStart(2, '0')}`;
}

function formatGrams(grams: number): string {
  return Number.isInteger(grams) ? String(grams) : grams.toFixed(1);
}

export function BrewStepsPanel({ recipe, coffeeGrams, activeStepIndex, waterTempC }: BrewStepsPanelProps) {
  const schedule = computeBrewSchedule(recipe, coffeeGrams);
  const isScaled = Math.abs(coffeeGrams - recipe.baseCoffeeGrams) > 1e-8;

  return (
    <section className="card" aria-label="Recipe steps">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '0.5rem',
        }}
      >
        <div style={{ fontWeight: 700 }}>Recipe Steps</div>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {formatGrams(coffeeGrams)} g / {formatGrams(schedule.totalWaterGrams)} g
          {schedule.ratio > 0 ? ` (1:${formatGrams(schedule.ratio)})` : ''}
          {(waterTempC ?? recipe.waterTempC) !== undefined ? ` · ${waterTempC ?? recipe.waterTempC} °C` : ''}
          {` · ≈ ${formatClock(schedule.totalSec)}`}
        </div>
      </div>

      {isScaled && (
        <p style={{ margin: '0 0 0.5rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Water amounts scaled for a {formatGrams(coffeeGrams)} g dose.
        </p>
      )}

      {schedule.steps.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>This recipe has no steps yet.</p>
      ) : (
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {schedule.steps.map((item) => {
            const isActive = item.index === activeStepIndex;
            return (
              <li
                key={item.step.id}
                aria-current={isActive ? 'step' : undefined}
                style={{
                  padding: '0.6rem 0.55rem',
                  borderTop: '1px solid var(--border)',
                  borderRadius: '0.6rem',
                  background: isActive ? 'var(--surface-muted)' : undefined,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <strong>
                    {item.index + 1}. {item.step.phase ?? item.step.label}
                  </strong>
                  <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>
                    {formatClock(item.startSec)}–{formatClock(item.endSec)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                  <span className="badge">→ {formatGrams(item.targetWaterGrams)} g</span>
                  {item.addedWaterGrams > 0 && (
                    <span className="badge">+{formatGrams(item.addedWaterGrams)} g</span>
                  )}
                  {item.pourDurationSec > 0 && (
                    <span className="badge">pour {Math.round(item.pourDurationSec)} s</span>
                  )}
                </div>

                {item.step.tip && (
                  <p
                    style={{
                      margin: '0.35rem 0 0',
                      fontSize: '0.88rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {item.step.tip}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
