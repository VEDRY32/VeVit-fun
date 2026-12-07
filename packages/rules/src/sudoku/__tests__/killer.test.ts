import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { generateKiller, solveKiller } from '../killer.js';
import { CELLS, isConsistent } from '../solver.js';

describe('Součtové sudoku', () => {
  it.each(['a', 'b', 'c', 'd', 'e'])('zadání %s má jediné řešení a sedí součty klecí', (seed) => {
    const { puzzle, solution, cages } = generateKiller(createRng(seed));
    expect(isConsistent(solution)).toBe(true);
    expect(cages.reduce((n, c) => n + c.cells.length, 0)).toBe(CELLS);
    for (const cage of cages) {
      const digits = cage.cells.map((i) => solution[i]!);
      expect(new Set(digits).size).toBe(digits.length);
      expect(digits.reduce((a, b) => a + b, 0)).toBe(cage.sum);
    }
    const sols = solveKiller(puzzle, cages, 2);
    expect(sols.length).toBe(1);
    expect([...sols[0]!]).toEqual([...solution]);
    // Zadaných čísel je jen hrstka — podstatou jsou součty.
    expect(puzzle.filter((v) => v > 0).length).toBeLessThan(12);
  });

  it('lehčí varianta přidá čísla navíc', () => {
    const { puzzle } = generateKiller(createRng('x'), 14);
    expect(puzzle.filter((v) => v > 0).length).toBeGreaterThanOrEqual(14);
  });
});
