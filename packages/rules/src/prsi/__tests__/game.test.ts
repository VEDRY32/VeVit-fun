import { describe, expect, it } from 'vitest';
import { canPlay, createPrsi, fullDeck, legalActions, SVRSEK, type Difficulty } from '../index.js';

describe('Prší', () => {
  it('balíček má 32 karet', () => {
    expect(fullDeck()).toHaveLength(32);
  });

  it('po rozdání má každý 4 karty a karet je pořád 32', () => {
    const g = createPrsi('a', 4);
    g.state.hands.forEach((h) => expect(h).toHaveLength(4));
    expect(g.state.hands.flat().length + g.state.drawPile.length + g.state.discard.length).toBe(32);
  });

  it('svršek jde na cokoliv a mění barvu', () => {
    const g = createPrsi('b', 2);
    g.state.penalty = 0;
    g.state.ace = false;
    g.state.hands[0] = [{ suit: 0, rank: SVRSEK }];
    g.state.hands[1]!.push({ suit: 3, rank: 8 });
    expect(canPlay(g.state, { suit: 0, rank: SVRSEK })).toBe(true);
    g.apply({ type: 'play', index: 0, suit: 3 });
    expect(g.state.winner).toBe(0);
    expect(g.state.suit).toBe(3);
  });

  it('sedma: další bere dvě, pokud nepřebije', () => {
    const g = createPrsi('c', 2);
    Object.assign(g.state, { penalty: 0, ace: false, suit: 1 });
    g.state.discard.push({ suit: 1, rank: 9 });
    g.state.hands[0] = [{ suit: 1, rank: 7 }, { suit: 2, rank: 8 }];
    g.state.hands[1] = [{ suit: 0, rank: 10 }];
    g.apply({ type: 'play', index: 0 });
    expect(g.state.penalty).toBe(2);
    expect(legalActions(g.state)).toEqual([{ type: 'draw' }]);
    g.apply({ type: 'draw' });
    expect(g.state.hands[1]).toHaveLength(3);
    expect(g.state.penalty).toBe(0);
  });

  it('eso: další stojí', () => {
    const g = createPrsi('d', 2);
    Object.assign(g.state, { penalty: 0, ace: false, suit: 2 });
    g.state.discard.push({ suit: 2, rank: 9 });
    g.state.hands[0] = [{ suit: 2, rank: 14 }, { suit: 0, rank: 8 }];
    g.state.hands[1] = [{ suit: 3, rank: 10 }];
    g.apply({ type: 'play', index: 0 });
    expect(g.apply({ type: 'draw' })).toBe(false);
    expect(g.apply({ type: 'stand' })).toBe(true);
    expect(g.state.current).toBe(0);
  });

  it.each(['lehka', 'stredni', 'tezka'] as Difficulty[])('počítače (%s) se dohrají do konce', (d) => {
    for (const seed of ['x', 'y', 'z']) {
      const g = createPrsi(seed, 3);
      for (let k = 0; k < 2000 && g.state.winner < 0; k++) expect(g.apply(g.aiAction(d))).toBe(true);
      expect(g.state.winner).toBeGreaterThanOrEqual(0);
      expect(g.state.hands.flat().length + g.state.drawPile.length + g.state.discard.length).toBe(32);
    }
  });
});
