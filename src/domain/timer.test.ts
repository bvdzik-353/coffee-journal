import { describe, expect, it } from 'vitest';
import { elapsedSecondsSince } from './timer';

describe('elapsedSecondsSince', () => {
  it('uses the actual elapsed time rather than timer tick count', () => {
    expect(elapsedSecondsSince(1000, 3250)).toBe(2.25);
  });

  it('does not return a negative duration', () => {
    expect(elapsedSecondsSince(2000, 1000)).toBe(0);
  });
});
