import { describe, expect, it } from 'vitest';
import { bestMove, type SearchGame } from '../index.js';

/** Odebírání sirek: ze hromádky se bere 1–3, kdo bere poslední, vyhrál. */
const sirky: SearchGame<{ n: number }, number> = {
  moves: (s) => [1, 2, 3].filter((k) => k <= s.n),
  play: (s, k) => ({ n: s.n - k }),
  evaluate: (s) => (s.n === 0 ? -1000 : 0),
  terminal: (s) => s.n === 0,
};

describe('minimax', () => {
  it('najde vítězný tah v odebírání sirek', () => {
    expect(bestMove(sirky, { n: 5 }, 6)).toBe(1);
    expect(bestMove(sirky, { n: 7 }, 8)).toBe(3);
    expect(bestMove(sirky, { n: 3 }, 2)).toBe(3);
  });
});
