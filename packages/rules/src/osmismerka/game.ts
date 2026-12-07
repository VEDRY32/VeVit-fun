/**
 * Osmisměrka — slova schovaná v mřížce v osmi směrech.
 *
 * Generátor rozmístí slova tématu tak, aby po jejich vyškrtání zbylo přesně
 * tolik písmen, kolik má tajenka; zbylá pole pak tajenku vyplní po řádcích.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import { THEMES, SECRETS } from './words.js';

export const OSMISMERKA_RULES_VERSION = 1;

export const DIRECTIONS: readonly [number, number][] = [
  [1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1],
];

export interface Placed { word: string; cells: number[] }

export interface Puzzle {
  size: number;
  theme: string;
  grid: string[];
  words: Placed[];
  secret: string;
}

/** Písmena slova jako pole (diakritika je součást písmene). */
const letters = (w: string): string[] => [...w];

function tryPlace(rng: Rng, grid: (string | null)[], size: number, word: string, usedBy: number[]): number[] | null {
  const chars = letters(word);
  const options: number[][] = [];
  for (const [dx, dy] of DIRECTIONS) {
    for (let y0 = 0; y0 < size; y0++) for (let x0 = 0; x0 < size; x0++) {
      const x1 = x0 + dx * (chars.length - 1), y1 = y0 + dy * (chars.length - 1);
      if (x1 < 0 || y1 < 0 || x1 >= size || y1 >= size) continue;
      const cells: number[] = [];
      let ok = true;
      for (let k = 0; k < chars.length; k++) {
        const i = (y0 + dy * k) * size + (x0 + dx * k);
        if (grid[i] != null && grid[i] !== chars[k]) { ok = false; break; }
        cells.push(i);
      }
      // Slovo, které celé leží na jiném slově, nejde najít jako samostatné.
      if (ok && !cells.every((i) => usedBy[i]! > 0)) options.push(cells);
    }
  }
  return options.length > 0 ? rng.pick(options) : null;
}

export function generatePuzzle(seed: string, size = 10): Puzzle {
  for (let round = 0; round < 200; round++) {
    const rng = createRng(`osmismerka:${seed}:${round}`);
    const themeNames = Object.keys(THEMES);
    const theme = rng.pick(themeNames);
    // Delší slova napřed — mřížka se zaplní menším počtem slov a seznam se vejde.
    const pool = THEMES[theme]!.filter((w) => letters(w).length <= size && letters(w).length >= 4)
      .map((w) => ({ w, key: letters(w).length + rng.next() * 3 }))
      .sort((a, b) => b.key - a.key)
      .map((o) => o.w);
    const grid: (string | null)[] = Array(size * size).fill(null);
    const usedBy = Array<number>(size * size).fill(0);
    const words: Placed[] = [];
    const secretLengths = new Set(SECRETS.map((s) => letters(s).length));
    const free = (): number => grid.filter((g) => g == null).length;

    for (const word of [...pool, ...pool]) {
      if (words.some((w) => w.word === word)) continue;
      const now = free();
      if (now <= 12 && secretLengths.has(now) && words.length >= 8) break;
      const cells = tryPlace(rng, grid, size, word, usedBy);
      if (!cells) continue;
      const chars = letters(word);
      const fresh = cells.filter((i) => grid[i] == null).length;
      if (now - fresh < 3) continue;
      cells.forEach((i, k) => { grid[i] = chars[k]!; usedBy[i]!++; });
      words.push({ word, cells });
    }
    const left = free();
    if (!secretLengths.has(left) || words.length < 8 || words.length > 16) continue;
    const secret = rng.pick(SECRETS.filter((s) => letters(s).length === left));
    const secretChars = letters(secret);
    let k = 0;
    const filled = grid.map((g) => g ?? secretChars[k++]!);
    return { size, theme, grid: filled, words, secret };
  }
  throw new Error('Osmisměrku se nepodařilo vygenerovat');
}

/** Buňky na přímce mezi dvěma poli, nebo `null`, když neleží v jednom z osmi směrů. */
export function lineCells(size: number, a: number, b: number): number[] | null {
  const ax = a % size, ay = Math.floor(a / size), bx = b % size, by = Math.floor(b / size);
  const dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
  const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  if (!(ax === bx || ay === by || Math.abs(bx - ax) === Math.abs(by - ay))) return null;
  const out: number[] = [];
  for (let k = 0; k <= len; k++) out.push((ay + dy * k) * size + ax + dx * k);
  return out;
}

export interface OsmismerkaGame {
  readonly puzzle: Puzzle;
  readonly found: Set<number>;
  /** Zkusí výběr od pole `a` k poli `b`; vrací index nalezeného slova, nebo -1. */
  select(a: number, b: number): number;
  solved(): boolean;
}

export function createOsmismerka(seed: string, size = 10): OsmismerkaGame {
  const puzzle = generatePuzzle(seed, size);
  const found = new Set<number>();
  const same = (x: number[], y: number[]): boolean => x.length === y.length && x.every((v, i) => v === y[i]);
  return {
    puzzle,
    found,
    select(a, b) {
      const cells = lineCells(puzzle.size, a, b);
      if (!cells || cells.length < 2) return -1;
      const reversed = [...cells].reverse();
      const idx = puzzle.words.findIndex((w, i) => !found.has(i) && (same(w.cells, cells) || same(w.cells, reversed)));
      if (idx >= 0) found.add(idx);
      return idx;
    },
    solved: () => found.size === puzzle.words.length,
  };
}
