import { describe, expect, it } from 'vitest';
import { createOkoBere, handValue, isOko, ROUNDS } from '../index.js';

describe('Oko bere', () => {
  it('hodnoty karet', () => {
    expect(handValue([{ suit: 0, rank: 14 }, { suit: 1, rank: 10 }])).toBe(21);
    expect(handValue([{ suit: 0, rank: 11 }, { suit: 1, rank: 12 }, { suit: 2, rank: 13 }])).toBe(4);
    expect(isOko([{ suit: 0, rank: 14 }, { suit: 3, rank: 14 }])).toBe(true);
  });

  it('přetažení prohrává sázku', () => {
    const g = createOkoBere('a');
    g.placeBet(10);
    while (g.state.phase === 'hrac') g.hit();
    if (g.state.outcome === 'pretah') expect(g.state.chips).toBe(90);
  });

  it('partie skončí po deseti kolech nebo bez žetonů', () => {
    for (const seed of ['x', 'y', 'z', 'w']) {
      const g = createOkoBere(seed);
      for (let k = 0; k < 500 && g.state.phase !== 'konec'; k++) {
        const s = g.state;
        if (s.phase === 'sazka') g.placeBet(Math.min(10, s.chips));
        else if (s.phase === 'hrac') { if (handValue(s.player) < 15) g.hit(); else g.stand(); }
        else if (s.phase === 'banker') g.bankStep();
        else if (s.phase === 'vysledek') g.nextRound();
      }
      expect(g.state.phase).toBe('konec');
      expect(g.state.round).toBeLessThanOrEqual(ROUNDS);
    }
  });
});
