export type GrinderCategory = 'manual' | 'electric';
export type GrindScaleType = 'clicks' | 'numbered' | 'stepless';

export interface GrindScale {
  type: GrindScaleType;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface GrinderPreset {
  id: string;
  name: string;
  brand: string;
  category: GrinderCategory;
  scale: GrindScale;
}

export const GRINDER_PRESETS: GrinderPreset[] = [
  // Ręczne
  {
    id: '1zpresso-k-ultra',
    brand: '1Zpresso',
    name: '1Zpresso K-Ultra',
    category: 'manual',
    scale: { type: 'clicks', label: 'Clicks', min: 0, max: 90, step: 1, unit: 'clicks' },
  },
  {
    id: '1zpresso-zp6',
    brand: '1Zpresso',
    name: '1Zpresso ZP6 Special',
    category: 'manual',
    scale: { type: 'clicks', label: 'Clicks', min: 0, max: 90, step: 1, unit: 'clicks' },
  },
  {
    id: 'comandante-c40',
    brand: 'Comandante',
    name: 'Comandante C40 Mk4',
    category: 'manual',
    scale: { type: 'clicks', label: 'Clicks', min: 0, max: 50, step: 1, unit: 'clicks' },
  },
  {
    id: 'kingrinder-k6',
    brand: 'KINGrinder',
    name: 'KINGrinder K6',
    category: 'manual',
    scale: { type: 'clicks', label: 'Clicks', min: 0, max: 100, step: 1, unit: 'clicks' },
  },
  {
    id: 'timemore-c3',
    brand: 'TIMEMORE',
    name: 'TIMEMORE Chestnut C3',
    category: 'manual',
    scale: { type: 'clicks', label: 'Clicks', min: 0, max: 45, step: 1, unit: 'clicks' },
  },
  // Automatyczne / elektryczne
  {
    id: 'fellow-ode-gen2',
    brand: 'Fellow',
    name: 'Fellow Ode Gen 2',
    category: 'electric',
    scale: { type: 'numbered', label: 'Setting', min: 1, max: 11, step: 0.5 },
  },
  {
    id: 'df64-gen2',
    brand: 'DF',
    name: 'DF64 Gen 2',
    category: 'electric',
    scale: { type: 'stepless', label: 'Dial', min: 0, max: 90, step: 1 },
  },
  {
    id: 'baratza-encore-esp',
    brand: 'Baratza',
    name: 'Baratza Encore ESP',
    category: 'electric',
    scale: { type: 'numbered', label: 'Setting', min: 1, max: 40, step: 1, unit: 'steps' },
  },
  {
    id: 'wilfa-uniform',
    brand: 'Wilfa',
    name: 'Wilfa Uniform',
    category: 'electric',
    scale: { type: 'numbered', label: 'Setting', min: 1, max: 41, step: 1, unit: 'steps' },
  },
];

// Formatuje wartość ustawienia pod skalę danego młynka (np. "24 klików", "5.5", "18 st.")
export function formatGrindSetting(grinder: GrinderPreset | undefined, value?: number): string {
  if (value === undefined || Number.isNaN(value)) return '—';
  if (!grinder?.scale.unit) return `${value}`;
  return `${value} ${grinder.scale.unit}`;
}