import type { BrewRecipe, BrewStep } from './types';

export interface ActiveBrewState {
  currentStepIndex: number;
  currentStep: BrewStep | null;
  stepElapsedSec: number;
  stepRemainingSec: number;
  totalElapsedSec: number;
  scaledStepTargetWaterGrams: number;
  suggestedCurrentWaterGrams: number;
  isPouringPhase: boolean;
  totalTargetWaterGrams: number;
  isFinished: boolean;
}

export function scaleWaterGrams(
  baseWaterGrams: number,
  baseCoffeeGrams: number,
  actualCoffeeGrams: number
): number {
  if (baseCoffeeGrams <= 0 || actualCoffeeGrams <= 0) return 0;
  return Math.round(baseWaterGrams * (actualCoffeeGrams / baseCoffeeGrams) * 10) / 10;
}

function resolvePourDurationSec(step: BrewStep, addedWaterGrams: number): number {
  if (step.phase) {
    return step.phase === 'Bloom' || step.phase === 'Pour' ? step.durationSec : 0;
  }
  if (typeof step.pourDurationSec === 'number') {
    return Math.max(0, Math.min(step.durationSec, step.pourDurationSec));
  }
  if (addedWaterGrams <= 0) return 0;
  // Default to ~10 g/s when pourDurationSec is omitted.
  return Math.max(1, Math.min(step.durationSec, Math.ceil(addedWaterGrams / 10)));
}

export interface BrewScheduleStep {
  index: number;
  step: BrewStep;
  startSec: number;
  endSec: number;
  /** Cumulative water target at the end of this step, scaled to the actual dose. */
  targetWaterGrams: number;
  /** Water added during this step, scaled to the actual dose. */
  addedWaterGrams: number;
  /** Active pouring time; the rest of the step is rest or drawdown. */
  pourDurationSec: number;
}

export interface BrewSchedule {
  steps: BrewScheduleStep[];
  totalSec: number;
  totalWaterGrams: number;
  /** Water-to-coffee ratio, e.g. 16.7 for 1:16.7. */
  ratio: number;
}

/**
 * Builds the full timeline for a recipe so the steps can be read without
 * running the timer. Mirrors the scaling used by computeBrewState.
 */
export function computeBrewSchedule(recipe: BrewRecipe, actualCoffeeGrams: number): BrewSchedule {
  const scale = recipe.baseCoffeeGrams > 0 ? actualCoffeeGrams / recipe.baseCoffeeGrams : 1;
  const totalWaterGrams = scaleWaterGrams(
    recipe.baseWaterGrams,
    recipe.baseCoffeeGrams,
    actualCoffeeGrams
  );

  const steps: BrewScheduleStep[] = [];
  let cursorSec = 0;
  let previousTargetWaterGrams = 0;

  for (let index = 0; index < recipe.steps.length; index++) {
    const step = recipe.steps[index];
    const targetWaterGrams = Math.round(step.targetWaterGrams * scale * 10) / 10;
    const previousTarget = Math.round(previousTargetWaterGrams * scale * 10) / 10;
    const addedWaterGrams = Math.round(Math.max(0, targetWaterGrams - previousTarget) * 10) / 10;
    const startSec = cursorSec;
    const endSec = cursorSec + step.durationSec;

    steps.push({
      index,
      step,
      startSec,
      endSec,
      targetWaterGrams,
      addedWaterGrams,
      pourDurationSec: resolvePourDurationSec(step, addedWaterGrams),
    });

    cursorSec = endSec;
    previousTargetWaterGrams = step.targetWaterGrams;
  }

  return {
    steps,
    totalSec: cursorSec,
    totalWaterGrams,
    ratio: actualCoffeeGrams > 0 ? Math.round((totalWaterGrams / actualCoffeeGrams) * 10) / 10 : 0,
  };
}

export function computeBrewState(
  recipe: BrewRecipe,
  actualCoffeeGrams: number,
  elapsedSec: number
): ActiveBrewState {
  const safeElapsed = Math.max(0, elapsedSec);
  const scale = recipe.baseCoffeeGrams > 0 ? actualCoffeeGrams / recipe.baseCoffeeGrams : 1;
  const totalTargetWaterGrams = scaleWaterGrams(
    recipe.baseWaterGrams,
    recipe.baseCoffeeGrams,
    actualCoffeeGrams
  );

  if (recipe.steps.length === 0) {
    return {
      currentStepIndex: -1,
      currentStep: null,
      stepElapsedSec: 0,
      stepRemainingSec: 0,
      totalElapsedSec: safeElapsed,
      scaledStepTargetWaterGrams: totalTargetWaterGrams,
      suggestedCurrentWaterGrams: totalTargetWaterGrams,
      isPouringPhase: false,
      totalTargetWaterGrams,
      isFinished: true,
    };
  }

  let cursorSec = 0;
  let prevTargetWater = 0;

  for (let i = 0; i < recipe.steps.length; i++) {
    const step = recipe.steps[i];
    const stepEndSec = cursorSec + step.durationSec;
    const scaledStepTarget = Math.round(step.targetWaterGrams * scale * 10) / 10;
    const scaledPrevTarget = Math.round(prevTargetWater * scale * 10) / 10;
    const addedWaterInStep = Math.max(0, scaledStepTarget - scaledPrevTarget);

    if (safeElapsed < stepEndSec || i === recipe.steps.length - 1) {
      const stepElapsed = Math.min(safeElapsed - cursorSec, step.durationSec);
      const stepRemaining = Math.max(0, step.durationSec - stepElapsed);
      const pourDuration = resolvePourDurationSec(step, addedWaterInStep);

      let interpolatedWater = scaledStepTarget;
      let isPouringPhase = false;

      if (addedWaterInStep > 0 && pourDuration > 0 && stepElapsed < pourDuration) {
        isPouringPhase = true;
        interpolatedWater = scaledPrevTarget + addedWaterInStep * (stepElapsed / pourDuration);
      }

      return {
        currentStepIndex: i,
        currentStep: step,
        stepElapsedSec: Math.round(stepElapsed * 10) / 10,
        stepRemainingSec: Math.round(stepRemaining * 10) / 10,
        totalElapsedSec: safeElapsed,
        scaledStepTargetWaterGrams: scaledStepTarget,
        suggestedCurrentWaterGrams: Math.round(interpolatedWater * 10) / 10,
        isPouringPhase,
        totalTargetWaterGrams,
        isFinished: i === recipe.steps.length - 1 && safeElapsed >= stepEndSec,
      };
    }

    cursorSec = stepEndSec;
    prevTargetWater = step.targetWaterGrams;
  }

  return {
    currentStepIndex: recipe.steps.length - 1,
    currentStep: recipe.steps[recipe.steps.length - 1],
    stepElapsedSec: 0,
    stepRemainingSec: 0,
    totalElapsedSec: safeElapsed,
    scaledStepTargetWaterGrams: totalTargetWaterGrams,
    suggestedCurrentWaterGrams: totalTargetWaterGrams,
    isPouringPhase: false,
    totalTargetWaterGrams,
    isFinished: true,
  };
}