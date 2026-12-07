import { describe, expect, it } from 'vitest';
import { cluesOf, createKrizovka, generateNonogram, isLogical, motifPuzzle, MOTIFS } from '../index.js';

describe('Malované křížovky', () => {
  it('čísla řádku', () => {
    expect(cluesOf([1, 1, 0, 1, 0, 0, 1, 1, 1])).toEqual([2, 1, 3]);
    expect(cluesOf([0, 0])).toEqual([]);
  });

  it.each([5, 8, 10, 15])('generovaná křížovka %i×%i jde vyluštit úvahou', (size) => {
    for (const seed of ['a', 'b']) expect(isLogical(generateNonogram(seed, size))).toBe(true);
  });

  it('ručně kreslené motivy mají rozměr 10×10', () => {
    for (const m of MOTIFS) {
      expect(m.rows).toHaveLength(10);
      for (const r of m.rows) expect(r).toHaveLength(10);
    }
  });

  it('vybarvení řešení křížovku vyřeší', () => {
    const p = motifPuzzle(0);
    const g = createKrizovka(p);
    p.solution.forEach((v, i) => g.set(i, v === 1 ? 1 : 2));
    expect(g.solved()).toBe(true);
    expect(g.rowDone(3)).toBe(true);
  });
});

describe('motivy', () => {
  it.each(MOTIFS.map((m, i) => [m.name, i] as const))('motiv %s jde vyluštit úvahou', (_, i) => {
    expect(isLogical(motifPuzzle(i))).toBe(true);
  });
});
