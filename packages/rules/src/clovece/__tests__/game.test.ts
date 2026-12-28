import { describe, expect, it } from 'vitest';
import { absolute, createClovece, TRACK_CELLS, HOME_CELLS } from '../index.js';

describe('Člověče, nezlob se', () => {
  it('dráha má 40 sousedních polí', () => {
    expect(TRACK_CELLS).toHaveLength(40);
    expect(new Set(TRACK_CELLS.map(([x, y]) => `${x},${y}`)).size).toBe(40);
    TRACK_CELLS.forEach(([x, y], i) => {
      const [nx, ny] = TRACK_CELLS[(i + 1) % 40]!;
      expect(Math.abs(nx - x) + Math.abs(ny - y)).toBe(1);
    });
    // Vchod do cíle sousedí s posledním polem dráhy každé barvy.
    HOME_CELLS.forEach((home, c) => {
      const [lx, ly] = TRACK_CELLS[absolute(c, 39)]!;
      expect(Math.abs(home[0]![0] - lx) + Math.abs(home[0]![1] - ly)).toBe(1);
    });
  });

  it('z domečku jen na šestku, vyhození pošle domů', () => {
    const g = createClovece('a', [0, 1]);
    const s = g.state;
    s.rolled = true;
    s.dice = 5;
    expect(g.movable()).toEqual([]);
    s.dice = 6;
    expect(g.movable()).toEqual([0, 1, 2, 3]);
    // Soupeř stojí na startu barvy 0 → vyhodíme ho.
    s.pieces[1]![0] = 30; // absolutně (10 + 30) % 40 = 0
    g.move(0);
    expect(s.pieces[1]![0]).toBe(-1);
  });

  it('do cíle se vchází přesným hodem', () => {
    const g = createClovece('b', [0, 1]);
    const s = g.state;
    s.pieces[0] = [38, 40, 41, 42];
    s.rolled = true;
    s.dice = 6;
    expect(g.movable()).toEqual([]);
    s.dice = 5;
    expect(g.movable()).toEqual([0]);
  });

  it('čtyři počítače dohrají hru', () => {
    for (const seed of ['x', 'y']) {
      const g = createClovece(seed, [0, 1, 2, 3]);
      for (let k = 0; k < 20000 && g.state.winner < 0; k++) {
        g.roll();
        const m = g.movable();
        if (m.length) g.move(g.aiChoose()); else g.pass();
      }
      expect(g.state.winner).toBeGreaterThanOrEqual(0);
    }
  });

  it('kostka je poctivá: 60 000 hodů odpovídá rovnoměrnému rozdělení', () => {
    const counts = [0, 0, 0, 0, 0, 0];
    const g = createClovece('statistika', [0, 1, 2, 3]);
    // Bez tahů se hra nikdy neskončí a hází se pořád dokola.
    for (let i = 0; i < 60_000; i++) { counts[g.roll() - 1]!++; g.pass(); }
    const chi = counts.reduce((sum, n) => sum + (n - 10_000) ** 2 / 10_000, 0);
    // Pět stupňů volnosti: nad 20,5 by poctivá kostka vyšla jednou z tisíce.
    expect(chi).toBeLessThan(20.5);
  });
});
