import { describe, expect, it } from 'vitest';
import { analyzeMeld, bestMelds, createZoliky, fullDeck, type Card } from '../index.js';

let id = 1000;
const c = (rank: number, suit = 0): Card => ({ id: id++, rank, suit });

describe('Žolíky', () => {
  it('balíček má 108 karet', () => {
    expect(fullDeck()).toHaveLength(108);
  });

  it('skupina a postupka', () => {
    expect(analyzeMeld([c(7, 0), c(7, 1), c(7, 2)])?.kind).toBe('skupina');
    expect(analyzeMeld([c(7, 0), c(7, 0), c(7, 2)])).toBeNull();
    expect(analyzeMeld([c(5), c(6), c(7)])?.points).toBe(18);
    expect(analyzeMeld([c(12), c(13), c(1)])?.kind).toBe('postupka'); // dáma, král, eso nahoře
    expect(analyzeMeld([c(1), c(2), c(3)])?.points).toBe(15);
  });

  it('žolík doplní mezeru i konec', () => {
    const r = analyzeMeld([c(5), c(0), c(7)]);
    expect(r?.kind).toBe('postupka');
    expect(r?.order.map((x) => x.rank)).toEqual([5, 0, 7]);
    expect(analyzeMeld([c(9, 2), c(9, 3), c(0)])?.kind).toBe('skupina');
    expect(analyzeMeld([c(0), c(0), c(4)])).toBeNull();
  });

  it('nejlepší kombinace z ruky se nepřekrývají', () => {
    const hand = [c(5, 1), c(6, 1), c(7, 1), c(7, 2), c(7, 3), c(13, 0)];
    const melds = bestMelds(hand);
    const ids = melds.flat().map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(melds.length).toBeGreaterThanOrEqual(1);
  });

  it('první vyložení chce 42 bodů', () => {
    const g = createZoliky('a');
    g.drawStock();
    g.state.hands[0] = [c(2, 0), c(3, 0), c(4, 0), c(9, 1)];
    const ids = g.state.hands[0]!.slice(0, 3).map((x) => x.id);
    expect(g.meld([ids])).toMatch(/42/);
  });

  it('dva počítače dohrají partii', () => {
    for (const seed of ['x', 'y', 'z']) {
      const g = createZoliky(seed);
      for (let k = 0; k < 600 && g.state.winner < 0; k++) g.aiTurn();
      const total = g.state.hands.flat().length + g.state.stock.length + g.state.discard.length + g.state.melds.flat().length;
      expect(total).toBe(108);
      expect(g.state.winner).toBeGreaterThanOrEqual(0);
    }
  }, 30_000);
});
