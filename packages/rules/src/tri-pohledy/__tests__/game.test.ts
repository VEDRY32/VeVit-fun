import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT, puzzle, sameViews, views } from '../index.js';

describe('Tři pohledy', () => {
  it('pohledy se počítají správně', () => {
    const v = views([1, 0, 0, 3], 2);
    expect(v.top).toEqual([true, false, false, true]);
    expect(v.front).toEqual([1, 3]);
    expect(v.side).toEqual([1, 3]);
  });

  it('cílová stavba splňuje vlastní pohledy', () => {
    for (let l = 0; l < LEVEL_COUNT; l++) {
      const p = puzzle(l);
      expect(sameViews(views(p.target, p.size), p.views)).toBe(true);
    }
  });

  it('úrovně jsou deterministické', () => {
    expect(puzzle(5).target).toEqual(puzzle(5).target);
  });
});
