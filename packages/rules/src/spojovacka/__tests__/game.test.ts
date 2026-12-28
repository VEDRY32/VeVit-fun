import { describe, expect, it } from 'vitest';
import { createSpojovacka, generateSpojovacka, adjacent } from '../index.js';

describe('Spojovačka', () => {
  it.each([5, 7, 9])('vzorové řešení %i×%i pokryje všechna pole souvislými úseky', (size) => {
    for (const seed of ['a', 'b', 'c']) {
      const p = generateSpojovacka(seed, size);
      const all = p.solution.flat();
      expect(new Set(all).size).toBe(size * size);
      for (const seg of p.solution) {
        expect(seg.length).toBeGreaterThanOrEqual(3);
        for (let k = 1; k < seg.length; k++) expect(adjacent(size, seg[k - 1]!, seg[k]!)).toBe(true);
      }
    }
  });

  it('nakreslení vzorového řešení hru vyřeší', () => {
    const g = createSpojovacka('x', 6);
    g.puzzle.solution.forEach((seg) => {
      g.begin(seg[0]!);
      seg.slice(1).forEach((cell) => expect(g.extend(cell)).toBe(true));
      g.end();
    });
    expect(g.solved()).toBe(true);
  });

  it('čára přes cizí čáru ji přetne', () => {
    const g = createSpojovacka('y', 5);
    const [a] = g.puzzle.solution;
    g.begin(a![0]!);
    a!.slice(1).forEach((c) => g.extend(c));
    g.end();
    const victim = a![1]!;
    // Najdeme jinou barvu sousedící s polem `victim` a protáhneme ji přes něj.
    const other = g.puzzle.pairs.findIndex(([s], c) => c !== 0 && adjacent(5, s, victim));
    if (other < 0) return;
    g.begin(g.puzzle.pairs[other]![0]);
    expect(g.extend(victim)).toBe(true);
    expect(g.paths[0]!.includes(victim)).toBe(false);
  });

  it('do cizího koncového bodu nejde vjet', () => {
    const g = createSpojovacka('z', 5);
    const [s0] = g.puzzle.pairs[0]!;
    const blocked = g.puzzle.pairs.slice(1).flat().find((e) => adjacent(5, s0, e));
    if (blocked == null) return;
    g.begin(s0);
    expect(g.extend(blocked)).toBe(false);
  });

  it('při couvání se přetnutá čára obnoví a krok zpět vrátí celý tah', () => {
    const size = 5;
    let tried = 0;
    for (let seed = 0; seed < 20; seed++) {
      const g = createSpojovacka(`couvani${seed}`, size);
      const first = g.puzzle.solution[0]!;
      g.begin(first[0]!);
      first.slice(1).forEach((c) => g.extend(c));
      g.end();
      const whole = [...g.paths[0]!];
      for (let col = 1; col < g.puzzle.pairs.length; col++) {
        const start = g.puzzle.pairs[col]![0];
        const cut = first.slice(1, -1).find((c) => adjacent(size, start, c));
        if (cut == null) continue;
        g.begin(start);
        expect(g.extend(cut)).toBe(true);
        expect(g.paths[0]!.length).toBeLessThan(whole.length);
        g.extend(start);
        expect(g.paths[0]).toEqual(whole);
        g.extend(cut);
        g.end();
        expect(g.undo()).toBe(true);
        expect(g.paths[0]).toEqual(whole);
        expect(g.paths[col]).toEqual([]);
        tried++;
      }
    }
    expect(tried).toBeGreaterThan(3);
  });
});
