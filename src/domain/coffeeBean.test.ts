import { describe, expect, it } from 'vitest';
import {
  formatRoastLevel,
  getCoffeeBeanCommunityMissingFields,
  isCommunityBeanAdded,
  toCommunityCoffeeBeanPayload,
  toLocalCoffeeBeanFromCommunity,
} from './coffeeBean';
import type { CoffeeBean } from './types';
import type { CommunityCatalogEntry } from './communityCatalog';

const completeBean: CoffeeBean = {
  id: 'bean-1',
  name: 'Ethiopia Guji',
  roaster: 'Sey Coffee',
  roastLevel: 'light',
  process: 'Washed',
  variety: ['74110', 'Heirloom'],
  country: 'Ethiopia',
  region: ['Guji', 'Sidama'],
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
      variety: ['-'],
      country: '-',
      region: ['-'],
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
      variety: ['74110', 'Heirloom'],
      country: 'Ethiopia',
      region: ['Guji', 'Sidama'],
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
      region: [' Guji ', ' Sidama '],
      tastingNotes: [' jasmine ', '', '  '],
    });

    expect(payload.name).toBe('Ethiopia Guji');
    expect(payload.region).toEqual(['Guji', 'Sidama']);
    expect(payload.tasting_notes).toEqual(['jasmine']);
  });
});

describe('formatRoastLevel', () => {
  it('returns a readable label', () => {
    expect(formatRoastLevel('medium-light')).toBe('Medium-Light');
    expect(formatRoastLevel(undefined)).toBeUndefined();
  });
});

const communityBeanEntry: CommunityCatalogEntry = {
  id: 'community-bean-1',
  kind: 'coffee_bean',
  payload: {
    name: 'Ethiopia Guji',
    roaster: 'Sey Coffee',
    roast_level: 'light',
    process: 'Washed',
    variety: '74110',
    country: 'Ethiopia',
    region: 'Guji',
    tasting_notes: ['jasmine', 'peach', '', 42],
    source_url: 'https://example.com/coffee',
    personal_notes: 'should not be copied',
  },
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('toLocalCoffeeBeanFromCommunity', () => {
  it('maps a community entry to a local bean copy', () => {
    const bean = toLocalCoffeeBeanFromCommunity(communityBeanEntry, 'new-id', '2026-02-02T00:00:00.000Z');

    expect(bean).toMatchObject({
      id: 'new-id',
      name: 'Ethiopia Guji',
      roaster: 'Sey Coffee',
      roastLevel: 'light',
      process: 'Washed',
      variety: ['74110'],
      country: 'Ethiopia',
      region: ['Guji'],
      tastingNotes: ['jasmine', 'peach'],
      sourceUrl: 'https://example.com/coffee',
      communityEntryId: 'community-bean-1',
      createdAt: '2026-02-02T00:00:00.000Z',
    });
  });

  it('accepts multiple community varieties and regions', () => {
    const bean = toLocalCoffeeBeanFromCommunity(
      { ...communityBeanEntry, payload: { ...communityBeanEntry.payload, variety: ['74110', 'Heirloom'], region: ['Guji', 'Sidama'] } },
      'new-id',
      '2026-02-02T00:00:00.000Z'
    );

    expect(bean.variety).toEqual(['74110', 'Heirloom']);
    expect(bean.region).toEqual(['Guji', 'Sidama']);
  });

  it('does not carry over personal notes and drops invalid values', () => {
    const bean = toLocalCoffeeBeanFromCommunity(
      { ...communityBeanEntry, payload: { name: 'X', roast_level: 'super-dark', tasting_notes: 'nope' } },
      'id',
      '2026-02-02T00:00:00.000Z'
    );

    expect(bean.personalNotes).toBeUndefined();
    expect(bean.roastLevel).toBeUndefined();
    expect(bean.tastingNotes).toEqual([]);
    expect(bean.communityEntryId).toBe('community-bean-1');
  });
});

describe('isCommunityBeanAdded', () => {
  it('matches an explicit community copy by communityEntryId', () => {
    const local: CoffeeBean = { ...completeBean, name: 'Anything', roaster: undefined, communityEntryId: 'community-bean-1' };
    expect(isCommunityBeanAdded(communityBeanEntry, [local])).toBe(true);
  });

  it('falls back to matching name + roaster case-insensitively', () => {
    const local: CoffeeBean = { ...completeBean, name: '  ethiopia guji ', roaster: 'sey coffee' };
    expect(isCommunityBeanAdded(communityBeanEntry, [local])).toBe(true);
  });

  it('does not match different coffees', () => {
    const different: CoffeeBean = { ...completeBean, name: 'Kenya AA', roaster: 'Onyx' };
    expect(isCommunityBeanAdded(communityBeanEntry, [different])).toBe(false);
    expect(isCommunityBeanAdded(communityBeanEntry, [])).toBe(false);
  });
});
