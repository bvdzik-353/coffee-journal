export interface GrinderPreset {
  id: string;
  brand: string;
  model: string;
  type: 'hand' | 'electric';
}

export const GRINDER_PRESETS: GrinderPreset[] = [
  {
    id: '1zpresso-k-ultra',
    brand: '1Zpresso',
    model: 'K-Ultra',
    type: 'hand',
  },
  {
    id: '1zpresso-zp6',
    brand: '1Zpresso',
    model: 'ZP6 Special',
    type: 'hand',
  },
  {
    id: 'comandante-c40',
    brand: 'Comandante',
    model: 'C40 Mk4',
    type: 'hand',
  },
  {
    id: 'comandante-mk4-c40',
    brand: 'Comandante',
    model: 'MK4 C40',
    type: 'hand',
  },
  {
    id: 'comandante-mk4-c40-red-click',
    brand: 'Comandante',
    model: 'MK4 C40 Red Click',
    type: 'hand',
  },
  {
    id: 'kingrinder-k6',
    brand: 'KINGrinder',
    model: 'K6',
    type: 'hand',
  },
  {
    id: 'timemore-c3',
    brand: 'TIMEMORE',
    model: 'Chestnut C3',
    type: 'hand',
  },
  {
    id: 'timemore-c3-simple',
    brand: 'Timemore',
    model: 'C3',
    type: 'hand',
  },
  {
    id: 'fellow-ode-gen2',
    brand: 'Fellow',
    model: 'Ode Gen 2',
    type: 'electric',
  },
  {
    id: 'df64-gen2',
    brand: 'DF',
    model: 'DF64 Gen 2',
    type: 'electric',
  },
  {
    id: 'baratza-encore-esp',
    brand: 'Baratza',
    model: 'Encore ESP',
    type: 'electric',
  },
  {
    id: 'wilfa-uniform',
    brand: 'Wilfa',
    model: 'Uniform',
    type: 'electric',
  },
];

export function getGrinderDisplayName(grinder: {
  brand?: string;
  model?: string;
  name?: string;
}): string {
  const exactName = [grinder.brand, grinder.model].filter(Boolean).join(' ');
  return exactName || grinder.name || 'Grinder';
}

export function parseGrindSetting(rawValue: string): number | undefined {
  if (!rawValue.trim()) return undefined;

  const value = Number(rawValue);
  const tenths = value * 10;
  if (
    !Number.isFinite(value) ||
    value < 1 ||
    value > 100 ||
    Math.abs(tenths - Math.round(tenths)) > 1e-8
  ) {
    return undefined;
  }

  return value;
}