import { isBrewPhase, type BrewMethodId, type BrewRecipe, type BrewStep } from './types';

export type CommunityCatalogKind = 'grinder' | 'brew_method' | 'coffee_bean' | 'recipe';

/** Community coffee ratings use a 1..10 scale. */
export const COMMUNITY_RATING_MIN = 1;
export const COMMUNITY_RATING_MAX = 10;

export interface CommunityCatalogEntry {
  id: string;
  kind: CommunityCatalogKind;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CommunityCatalogSubmission {
  id: string;
  submitted_by: string;
  kind: CommunityCatalogKind;
  target_entry_id: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface SharedBrewMethod {
  id: BrewMethodId;
  name: string;
}

export interface SharedGrinder {
  id: string;
  brand: string;
  model: string;
  type: 'hand' | 'electric';
}

export interface SharedCoffeeBean {
  id: string;
  name: string;
  roaster?: string;
}

export interface CommunityCoffeeRating {
  id: string;
  user_id: string;
  rating: number;
  note: string | null;
  created_at: string;
}

/** Community discussion topic (separate from the catalog; visible once posted, admins can remove it). */
export interface CommunityDiscussion {
  id: string;
  title: string;
  body: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommunityDiscussionReply {
  id: string;
  discussion_id: string;
  body: string;
  created_by: string | null;
  created_at: string;
}

export function getCatalogEntryLabel(entry: CommunityCatalogEntry): string {
  if (entry.kind === 'grinder') {
    return [entry.payload.brand, entry.payload.model].filter((value) => typeof value === 'string').join(' ') || 'Unnamed grinder';
  }
  if (entry.kind === 'recipe') {
    return typeof entry.payload.name === 'string' ? entry.payload.name : 'Unnamed recipe';
  }
  return typeof entry.payload.name === 'string' ? entry.payload.name : 'Unnamed catalog entry';
}

export function toSharedRecipes(entries: CommunityCatalogEntry[]): BrewRecipe[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== 'recipe') return [];
    const payload = entry.payload;
    const name = payload.name;
    if (typeof name !== 'string' || !name.trim()) return [];

    const author = typeof payload.author === 'string' ? payload.author : undefined;
    const method = typeof payload.method === 'string' ? payload.method : 'other';
    const baseCoffeeGrams = Number(payload.baseCoffeeGrams);
    const baseWaterGrams = Number(payload.baseWaterGrams);
    if (!Number.isFinite(baseCoffeeGrams) || baseCoffeeGrams <= 0) return [];
    if (!Number.isFinite(baseWaterGrams) || baseWaterGrams <= 0) return [];

    const rawSteps = Array.isArray(payload.steps) ? payload.steps : [];
    const steps: BrewStep[] = rawSteps.flatMap((raw, index) => {
      if (typeof raw !== 'object' || raw === null) return [];
      const record = raw as Record<string, unknown>;
      const label = record.label;
      const phase = record.phase;
      const durationSec = Number(record.durationSec);
      const targetWaterGrams = Number(record.targetWaterGrams);
      if (typeof label !== 'string' || !label.trim()) return [];
      if (phase !== undefined && !isBrewPhase(phase)) return [];
      if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
      if (!Number.isFinite(targetWaterGrams) || targetWaterGrams < 0) return [];
      const pourDurationSec =
        record.pourDurationSec === undefined || record.pourDurationSec === null
          ? undefined
          : Number(record.pourDurationSec);
      if (pourDurationSec !== undefined && (!Number.isFinite(pourDurationSec) || pourDurationSec < 0)) return [];
      const tip = typeof record.tip === 'string' ? record.tip : undefined;
      const id = typeof record.id === 'string' && record.id.trim() ? record.id : `step-${index + 1}`;
      return [
        {
          id,
          label: label.trim(),
          phase: isBrewPhase(phase) ? phase : undefined,
          durationSec,
          pourDurationSec,
          targetWaterGrams,
          tip,
        },
      ];
    });

    if (steps.length === 0) return [];
    if (steps[steps.length - 1].targetWaterGrams !== baseWaterGrams) return [];
    if (steps.some((step, index) =>
      step.targetWaterGrams < (steps[index - 1]?.targetWaterGrams ?? 0) ||
      (step.phase !== undefined &&
        ((step.phase === 'Wait' || step.phase === 'Drawdown')
          ? step.targetWaterGrams !== (steps[index - 1]?.targetWaterGrams ?? 0)
          : step.targetWaterGrams <= (steps[index - 1]?.targetWaterGrams ?? 0)))
    )) return [];

    const waterTempC =
      payload.waterTempC === undefined || payload.waterTempC === null
        ? undefined
        : Number(payload.waterTempC);
    if (waterTempC !== undefined && (!Number.isFinite(waterTempC) || waterTempC < 0 || waterTempC > 100)) return [];
    let waterTempRangeC: { min: number; max: number } | undefined;
    if (payload.waterTempRangeC !== undefined && payload.waterTempRangeC !== null) {
      if (typeof payload.waterTempRangeC !== 'object' || Array.isArray(payload.waterTempRangeC)) return [];
      const range = payload.waterTempRangeC as Record<string, unknown>;
      const min = range.min;
      const max = range.max;
      if (
        typeof min !== 'number' ||
        !Number.isFinite(min) ||
        typeof max !== 'number' ||
        !Number.isFinite(max) ||
        min < 0 ||
        min > max ||
        max > 100 ||
        (waterTempC !== undefined && (waterTempC < min || waterTempC > max))
      ) return [];
      waterTempRangeC = { min, max };
    }

    const recipe: BrewRecipe = {
      id: entry.id,
      name: name.trim(),
      author,
      method,
      isBuiltIn: false,
      baseCoffeeGrams,
      baseWaterGrams,
      waterTempC,
      waterTempRangeC,
      steps,
      updatedAt: entry.updated_at,
      communityEntryId: entry.id,
    };

    return [recipe];
  });
}
