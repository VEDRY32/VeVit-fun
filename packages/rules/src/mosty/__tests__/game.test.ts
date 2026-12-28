import { describe, expect, it } from 'vitest';
import { createMosty, generateMosty, countSolutions } from '../index.js';

describe('Mosty', () => {
  it.each([['a', 7, 9], ['b', 7, 9], ['c', 9, 14], ['d', 9, 14], ['e', 11, 20]] as const)('hádanka %s má jediné řešení', (seed, size, n) => {
    const p = generateMosty(seed, size, size, n);
    expect(p.islands.length).toBe(n);
    expect(countSolutions(size, size, p.islands)).toBe(1);
  });

  it('postavení řešení hádanku vyřeší', () => {
    const g = createMosty('x', 7, 7, 9);
    g.puzzle.edges.forEach((e, k) => {
      for (let c = 0; c < g.puzzle.solution[k]!; c++) g.cycle(e.a, e.b);
    });
    expect(g.solved()).toBe(true);
  });

  it('most se cyklí 0 → 1 → 2 → 0', () => {
    const g = createMosty('y', 7, 7, 9);
    const e = g.puzzle.edges[0]!;
    g.cycle(e.a, e.b); g.cycle(e.a, e.b);
    expect(g.counts[0]).toBe(2);
    g.cycle(e.a, e.b);
    expect(g.counts[0]).toBe(0);
  });

  it('krok zpět vrátí poslední most a křížení najde překážku', () => {
    const g = createMosty('zpet', 9, 9, 14);
    const e = g.puzzle.edges[0]!;
    g.cycle(e.a, e.b);
    g.cycle(e.a, e.b);
    expect(g.counts[0]).toBe(2);
    expect(g.undo()).toBe(true);
    expect(g.counts[0]).toBe(1);
    expect(g.undo()).toBe(true);
    expect(g.counts[0]).toBe(0);
    expect(g.undo()).toBe(false);
    expect(g.blocker(e.a, e.b)).toBe(-1);
  });
});
