export type BrewMethodId = string;
export const BREW_PHASES = ['Bloom', 'Pour', 'Wait', 'Drawdown'] as const;
export type BrewPhase = (typeof BREW_PHASES)[number];

export function isBrewPhase(value: unknown): value is BrewPhase {
  return BREW_PHASES.some((phase) => phase === value);
}

export type RoastLevel = 'light' | 'medium-light' | 'medium' | 'medium-dark' | 'dark';

export interface BrewStep {
  id: string;
  label: string;
  /** Explicit phase for recipes created with the phase-based editor. */
  phase?: BrewPhase;
  durationSec: number;
  /** Legacy active pouring time; explicit `phase` recipes use the full duration instead. */
  pourDurationSec?: number;
  /** Cumulative target water weight [g/ml] at the end of this step for the base dose. */
  targetWaterGrams: number;
  tip?: string;
}

export interface BrewRecipe {
  id: string;
  updatedAt?: string;
  name: string;
  author?: string;
  method: BrewMethodId;
  isBuiltIn: boolean;
  baseCoffeeGrams: number;
  baseWaterGrams: number;
  waterTempC?: number;
  waterTempRangeC?: { min: number; max: number };
  steps: BrewStep[];
  /** When set, this local recipe is a copy added from a community catalog entry with this id. */
  communityEntryId?: string;
  /** When set, id of the source recipe this custom copy was created from (e.g. a built-in id). */
  copiedFromRecipeId?: string;
}

export interface Grinder {
  id: string;
  updatedAt?: string;
  name: string;
  brand?: string;
  model?: string;
  type: 'hand' | 'electric';
  createdAt: string;
}

export interface CoffeeBean {
  id: string;
  updatedAt?: string;
  name: string;
  roaster?: string;
  roastLevel?: RoastLevel;
  process?: string;
  variety?: string[];
  tastingNotes: string[];
  species?: 'Arabica' | 'Robusta' | 'Liberica' | 'Blend';
  country?: string;
  region?: string[];
  sourceUrl?: string;
  /** Private notes; never included in community submissions. */
  personalNotes?: string;
  /** When set, this local bean is a copy added from a community catalog entry with this id. */
  communityEntryId?: string;
  createdAt: string;
}

export interface TastingRating {
  overall?: number;
  notesMatched?: string[];
  body?: number;
  acidity?: number;
  comment?: string;
}

export interface BrewLogEntry {
  id: string;
  updatedAt?: string;
  createdAt: string;
  coffeeId?: string;
  communityBeanId?: string;
  grinderId?: string;
  grinderPresetId?: string;
  grinderName?: string;
  grindSetting?: number;
  grindSettingNote?: string;
  recipeId?: string;
  coffeeGrams: number;
  waterGrams: number;
  totalTimeSec?: number;
  /** Water temperature [°C] used for this brew; from the recipe default or user-adjusted. Absent if unknown. */
  waterTempC?: number;
  rating?: TastingRating;
}