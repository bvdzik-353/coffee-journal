import { describe, expect, it } from 'vitest';
import {
  formatRoastLevel,
  getCoffeeBeanCommunityMissingFields,
  toCommunityCoffeeBeanPayload,
} from './coffeeBean';
import type { CoffeeBean } from './types';

const completeBean: CoffeeBean = {
  id: 'bean-1',
  name: 'Ethiopia Guji',
  roaster: 'Sey Coffee',
  roastLevel: 'light',
  process: 'Washed',
  variety: '74110',
  country: 'Ethiopia',
  region: 'Guji',
  tastingNotes: ['jasmine', 'peach'],
  sourceUrl: 'https://example.com/coffee',
  personalNotes: 'Buy again',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('getCoffeeBeanCommunityMissingFields', () => {
  it('returns no missing fields for a complete bean', () => {
    expect(getCoffeeBeanCommunityMissingFields(completeBean)).toEqual([]);
  });

  it('accepts "-" as a provided value', () => {
    const bean: CoffeeBean = {
      ...completeBean,
      roaster: '-',
      process: '-',
      variety: '-',
      country: '-',
      region: '-',
      tastingNotes: ['-'],
    };

    expect(getCoffeeBeanCommunityMissingFields(bean)).toEqual([]);
  });

  it('lists every required field that is empty', () => {
    const bean: CoffeeBean = {
      id: 'bean-2',
      name: '',
      tastingNotes: [],
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    expect(getCoffeeBeanCommunityMissingFields(bean)).toEqual([
      'Coffee Name',
      'Roaster',
      'Roast Level',
      'Process',
      'Variety',
      'Country',
      'Region',
      'Tasting Notes',
    ]);
  });
});

describe('toCommunityCoffeeBeanPayload', () => {
  it('builds the public payload without personal notes', () => {
    const payload = toCommunityCoffeeBeanPayload(completeBean);

    expect(payload).toMatchObject({
      name: 'Ethiopia Guji',
      roaster: 'Sey Coffee',
      roast_level: 'light',
      process: 'Washed',
      variety: '74110',
      country: 'Ethiopia',
      region: 'Guji',
      tasting_notes: ['jasmine', 'peach'],
      source_url: 'https://example.com/coffee',
    });
    expect(payload).not.toHaveProperty('personalNotes');
    expect(payload).not.toHaveProperty('personal_notes');
  });

  it('trims values and drops empty tasting notes', () => {
    const payload = toCommunityCoffeeBeanPayload({
      ...completeBean,
      name: '  Ethiopia Guji  ',
      region: '  Guji  ',
      tastingNotes: [' jasmine ', '', '  '],
    });

    expect(payload.name).toBe('Ethiopia Guji');
    expect(payload.region).toBe('Guji');
    expect(payload.tasting_notes).toEqual(['jasmine']);
  });
});

describe('formatRoastLevel', () => {
  it('returns a readable label', () => {
    expect(formatRoastLevel('medium-light')).toBe('Medium-Light');
    expect(formatRoastLevel(undefined)).toBeUndefined();
  });
});
