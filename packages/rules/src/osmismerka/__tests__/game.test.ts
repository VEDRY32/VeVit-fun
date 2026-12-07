import { describe, expect, it } from 'vitest';
import { createOsmismerka, generatePuzzle, lineCells } from '../index.js';

describe('Osmisměrka', () => {
  it.each(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])('mřížka ze seedu %s obsahuje všechna slova a zbytek je tajenka', (seed) => {
    const p = generatePuzzle(seed);
    expect(p.grid).toHaveLength(100);
    expect(p.words.length).toBeGreaterThanOrEqual(8);
    const used = new Set<number>();
    for (const w of p.words) {
      expect(w.cells.map((i) => p.grid[i]).join('')).toBe(w.word);
      w.cells.forEach((i) => used.add(i));
    }
    const rest = p.grid.filter((_, i) => !used.has(i)).join('');
    expect(rest).toBe(p.secret);
  });

  it('výběr slova pozpátku i popředu ho najde', () => {
    const g = createOsmismerka('x');
    const w = g.puzzle.words[0]!;
    expect(g.select(w.cells[w.cells.length - 1]!, w.cells[0]!)).toBe(0);
    expect(g.found.has(0)).toBe(true);
    expect(g.select(w.cells[0]!, w.cells[w.cells.length - 1]!)).toBe(-1);
  });

  it('přímka mimo osm směrů neplatí', () => {
    expect(lineCells(10, 0, 12)).toBeNull();
    expect(lineCells(10, 0, 22)).toEqual([0, 11, 22]);
  });

  it('po nalezení všech slov je vyřešeno', () => {
    const g = createOsmismerka('y');
    g.puzzle.words.forEach((w) => g.select(w.cells[0]!, w.cells[w.cells.length - 1]!));
    expect(g.solved()).toBe(true);
  });
});
