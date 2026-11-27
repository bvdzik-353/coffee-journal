import { describe, expect, it } from 'vitest';
import { parseGrindSetting } from './grinders';

describe('parseGrindSetting', () => {
  it('accepts optional settings from 1 to 100 in tenths', () => {
    expect(parseGrindSetting('')).toBeUndefined();
    expect(parseGrindSetting('1')).toBe(1);
    expect(parseGrindSetting('22.5')).toBe(22.5);
    expect(parseGrindSetting('100')).toBe(100);
  });

  it('rejects values outside the range, extra precision, and non-numeric text', () => {
    expect(parseGrindSetting('0.9')).toBeUndefined();
    expect(parseGrindSetting('100.1')).toBeUndefined();
    expect(parseGrindSetting('22.55')).toBeUndefined();
    expect(parseGrindSetting('22 clicks')).toBeUndefined();
  });
});
