import { describe, expect, it } from 'vitest';
import { createMahjong, layout } from '../index.js';

describe('Mahjong páskování', () => {
  it('hromada má sudý počet kamenů', () => {
    expect(layout().length % 2).toBe(0);
  });

  it.each(['a', 'b', 'c'])('rozdání %s jde dohrát hladovým odebíráním s návratem', (seed) => {
    const g = createMahjong(seed);
    // Hledání do hloubky s omezením — rozdání má řešení podle konstrukce.
    let budget = 20000;
    const solve = (): boolean => {
      if (g.cleared()) return true;
      if (--budget < 0) return false;
      for (const [a, b] of g.moves()) {
        g.match(a, b);
        if (solve()) return true;
        g.undo();
      }
      return false;
    };
    expect(solve()).toBe(true);
  });

  it('nevolný kámen nejde odebrat', () => {
    const g = createMahjong('x');
    const blocked = g.tiles.findIndex((_, i) => !g.free(i));
    const same = g.tiles.findIndex((t, i) => i !== blocked && t.type === g.tiles[blocked]!.type);
    expect(g.match(blocked, same)).toBe(false);
  });

  it('zamíchání zachová počty motivů', () => {
    const g = createMahjong('y');
    const [a, b] = g.moves()[0]!;
    g.match(a, b);
    const before = g.tiles.filter((t) => !t.removed).map((t) => t.type).sort((p, q) => p - q);
    g.shuffle('z');
    const after = g.tiles.filter((t) => !t.removed).map((t) => t.type).sort((p, q) => p - q);
    expect(after).toEqual(before);
    expect(g.moves().length).toBeGreaterThan(0);
  });

  it('po zamíchání jde hrát dál na 200 rozdáních, i když kameny leží na sobě', () => {
    for (let seed = 0; seed < 200; seed++) {
      const g = createMahjong(`zamichat${seed}`);
      for (let guard = 0; guard < 400 && !g.cleared(); guard++) {
        const move = g.moves()[0];
        if (move) { g.match(move[0], move[1]); continue; }
        const left = g.tiles.filter((t) => !t.removed).length;
        g.shuffle(`${seed}:${guard}`);
        expect(g.tiles.filter((t) => !t.removed).length).toBe(left);
        expect(g.moves().length).toBeGreaterThan(0);
      }
      expect(g.cleared()).toBe(true);
    }
  }, 60_000);
});
