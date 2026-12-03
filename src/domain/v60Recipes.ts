import type { BrewRecipe } from './types';

/**
 * Built-in V60 recipes are read-only and are never synced to the cloud. They
 * are reconciled with this list every time the local database opens, so
 * replacing an entry here also replaces it for existing installations.
 *
 * Other brew methods (e.g. AeroPress) get their own recipe files so this list
 * stays focused on V60 recipes.
 */
export const V60_RECIPES: BrewRecipe[] = [
  {
    id: 'builtin-hoffmann-1cup-15g',
    name: 'A Better 1 Cup V60',
    author: 'James Hoffmann',
    method: 'v60',
    isBuiltIn: true,
    baseCoffeeGrams: 15,
    baseWaterGrams: 250,
    waterTempC: 100,
    steps: [
      {
        id: 'bloom',
        label: 'Bloom',
        durationSec: 45,
        pourDurationSec: 10,
        targetWaterGrams: 50,
        tip: 'Wlej 50 ml (do 50 ml) → tempo 5 ml/s. Delikatny swirl, czekaj do 0:45.',
      },
      {
        id: 'pour-100',
        label: 'First Pour',
        durationSec: 25,
        pourDurationSec: 15,
        targetWaterGrams: 100,
        tip: 'Dolej 50 ml (do 100 ml) → tempo ~3,3 ml/s.',
      },
      {
        id: 'pour-150',
        label: 'Second Pour',
        durationSec: 20,
        pourDurationSec: 10,
        targetWaterGrams: 150,
        tip: 'Dolej 50 ml (do 150 ml) → tempo 5 ml/s.',
      },
      {
        id: 'pour-200',
        label: 'Third Pour',
        durationSec: 20,
        pourDurationSec: 10,
        targetWaterGrams: 200,
        tip: 'Dolej 50 ml (do 200 ml) → tempo 5 ml/s.',
      },
      {
        id: 'pour-250',
        label: 'Final Pour',
        durationSec: 15,
        pourDurationSec: 10,
        targetWaterGrams: 250,
        tip: 'Dolej 50 ml (do 250 ml) → tempo 5 ml/s. Delikatny swirl, poczekaj do końca przelewu.',
      },
      {
        id: 'drawdown',
        label: 'Drawdown',
        durationSec: 55,
        pourDurationSec: 0,
        targetWaterGrams: 250,
        tip: 'Czekaj na pełny przelew. Całkowity czas 2:30–3:00.',
      },
    ],
  },
  {
    id: 'builtin-hoffmann-30g',
    name: 'The Ultimate V60 Technique',
    author: 'James Hoffmann',
    method: 'v60',
    isBuiltIn: true,
    baseCoffeeGrams: 30,
    baseWaterGrams: 500,
    waterTempC: 100,
    steps: [
      {
        id: 'bloom',
        label: 'Bloom',
        durationSec: 45,
        pourDurationSec: 10,
        targetWaterGrams: 60,
        tip: 'Wlej 60 ml (do 60 ml) → tempo 6 ml/s, następnie swirl i preinfuzja do 0:45.',
      },
      {
        id: 'pour-300',
        label: 'First Main Pour',
        durationSec: 30,
        pourDurationSec: 30,
        targetWaterGrams: 300,
        tip: 'Wlej 240 ml (do 300 ml) → tempo 8 ml/s (ciągły, spiralny wlew).',
      },
      {
        id: 'pour-500',
        label: 'Second Main Pour',
        durationSec: 30,
        pourDurationSec: 30,
        targetWaterGrams: 500,
        tip: 'Dolej 200 ml (do 500 ml) → tempo ~6,7 ml/s.',
      },
      {
        id: 'stir-swirl',
        label: 'Stir & Swirl',
        durationSec: 15,
        pourDurationSec: 0,
        targetWaterGrams: 500,
        tip: 'Zamieszaj łyżeczką w obu kierunkach i wykonaj delikatny swirl przy opadającym lustrze wody.',
      },
      {
        id: 'drawdown',
        label: 'Drawdown',
        durationSec: 90,
        pourDurationSec: 0,
        targetWaterGrams: 500,
        tip: 'Pełny przelew. Całkowity czas 3:30–4:00.',
      },
    ],
  },
  {
    id: 'builtin-hendrick-one-and-done',
    name: 'One and Done',
    author: 'Lance Hendrick',
    method: 'v60',
    isBuiltIn: true,
    baseCoffeeGrams: 15,
    baseWaterGrams: 225,
    waterTempC: 95,
    waterTempRangeC: { min: 93, max: 96 },
    steps: [
      {
        id: 'bloom-1',
        label: 'Bloom',
        durationSec: 30,
        pourDurationSec: 10,
        targetWaterGrams: 45,
        tip: 'Pierwszy bloom – wlej 45 ml (do 45 ml) → tempo ~4,5 ml/s, bez swirla, czekaj do 0:30.',
      },
      {
        id: 'bloom-2',
        label: 'Second Bloom',
        durationSec: 30,
        pourDurationSec: 10,
        targetWaterGrams: 90,
        tip: 'Drugi bloom – dolej 45 ml (do 90 ml) → tempo ~4,5 ml/s, czekaj do 1:00.',
      },
      {
        id: 'main-pour',
        label: 'Main Pour',
        durationSec: 15,
        pourDurationSec: 15,
        targetWaterGrams: 225,
        tip: 'Główny wlew – dolej 135 ml (do 225 ml) → tempo 9 ml/s.',
      },
      {
        id: 'drawdown',
        label: 'Drawdown',
        durationSec: 75,
        pourDurationSec: 0,
        targetWaterGrams: 225,
        tip: 'Swobodny spływ; opcjonalnie lekki swirl pod koniec. Całkowity czas 2:00–2:30.',
      },
    ],
  },
  {
    id: 'builtin-hendrick-two-and-through',
    name: '2 and Through',
    author: 'Lance Hendrick',
    method: 'v60',
    isBuiltIn: true,
    baseCoffeeGrams: 30,
    baseWaterGrams: 450,
    waterTempC: 86,
    waterTempRangeC: { min: 85, max: 88 },
    steps: [
      {
        id: 'bloom-1',
        label: 'Bloom',
        durationSec: 30,
        pourDurationSec: 18,
        targetWaterGrams: 90,
        tip: 'Pierwszy bloom – wlej 90 ml (do 90 ml) → tempo 5 ml/s, poczekaj na spłynięcie.',
      },
      {
        id: 'bloom-2',
        label: 'Second Bloom',
        durationSec: 40,
        pourDurationSec: 18,
        targetWaterGrams: 180,
        tip: 'Drugi bloom – dolej 90 ml (do 180 ml) → tempo 5–6 ml/s, odczekaj ok. 20–30 s.',
      },
      {
        id: 'main-pour',
        label: 'Main Pour',
        durationSec: 35,
        pourDurationSec: 35,
        targetWaterGrams: 450,
        tip: 'Główny wlew – dolej 270 ml (do 450 ml) → tempo ~8–9 ml/s.',
      },
      {
        id: 'drawdown',
        label: 'Drawdown',
        durationSec: 75,
        pourDurationSec: 0,
        targetWaterGrams: 450,
        tip: 'Swobodny spływ. Całkowity czas ok. 2:30–3:00.',
      },
    ],
  },
];

/**
 * Backwards-compatible alias used throughout the app and tests.
 */
export const DEFAULT_RECIPES = V60_RECIPES;
