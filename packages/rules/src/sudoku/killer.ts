/**
 * Součtové (killer) sudoku — místo zadaných čísel jsou mřížkou rozeseté
 * „klece" s předepsaným součtem. V kleci se číslo nesmí opakovat.
 *
 * Generátor: náhodné řešení → náhodné souvislé klece (bez opakujících se
 * číslic) → řešič hledá dvě řešení; dokud existují, doplní zadané číslo
 * do buňky, kde se ta dvě řešení liší. Výsledek má jediné řešení.
 */

import type { Rng } from '@vevit-games/engine/core';
import { generateSolution, rowOf, colOf, boxOf, CELLS, SIZE, type Grid } from './solver.js';

export interface Cage { cells: number[]; sum: number }

const ALL = 0b1111111110;
const bitCount = (m: number): number => { let n = 0; for (let x = m; x; x &= x - 1) n++; return n; };

export function makeCages(solution: Grid, rng: Rng): Cage[] {
  const owner = new Int16Array(CELLS).fill(-1);
  const cages: Cage[] = [];
  for (const start of rng.shuffle(Array.from({ length: CELLS }, (_, i) => i))) {
    if (owner[start] !== -1) continue;
    const roll = rng.next();
    const want = roll < 0.06 ? 1 : roll < 0.4 ? 2 : roll < 0.75 ? 3 : roll < 0.94 ? 4 : 5;
    const cells = [start];
    owner[start] = cages.length;
    let used = 1 << solution[start]!;
    while (cells.length < want) {
      const frontier: number[] = [];
      for (const c of cells) {
        const r = rowOf(c), k = colOf(c);
        for (const n of [r > 0 ? c - SIZE : -1, r < SIZE - 1 ? c + SIZE : -1, k > 0 ? c - 1 : -1, k < SIZE - 1 ? c + 1 : -1]) {
          if (n >= 0 && owner[n] === -1 && !(used & (1 << solution[n]!)) && !frontier.includes(n)) frontier.push(n);
        }
      }
      if (!frontier.length) break;
      const next = rng.pick(frontier);
      cells.push(next);
      owner[next] = cages.length;
      used |= 1 << solution[next]!;
    }
    cages.push({ cells: cells.sort((a, b) => a - b), sum: cells.reduce((s, c) => s + solution[c]!, 0) });
  }
  return cages;
}

export function cageIndex(cages: Cage[]): Int16Array {
  const out = new Int16Array(CELLS);
  cages.forEach((cage, k) => { for (const c of cage.cells) out[c] = k; });
  return out;
}

/** Najde až `limit` řešení součtového sudoku (se zadanými čísly `givens`). */
export function solveKiller(givens: Grid, cages: Cage[], limit = 2): Grid[] {
  const owner = cageIndex(cages);
  const grid = Int8Array.from(givens);
  const rows = new Int32Array(SIZE), cols = new Int32Array(SIZE), boxes = new Int32Array(SIZE);
  const cMask = new Int32Array(cages.length), cSum = new Int32Array(cages.length), cLeft = new Int32Array(cages.length);
  cages.forEach((cage, k) => { cLeft[k] = cage.cells.length; });
  for (let i = 0; i < CELLS; i++) {
    const v = grid[i]!;
    if (!v) continue;
    const bit = 1 << v, k = owner[i]!;
    if ((rows[rowOf(i)]! | cols[colOf(i)]! | boxes[boxOf(i)]! | cMask[k]!) & bit) return [];
    rows[rowOf(i)]! |= bit; cols[colOf(i)]! |= bit; boxes[boxOf(i)]! |= bit; cMask[k]! |= bit; cSum[k]! += v; cLeft[k]!--;
  }
  /** Dají se `count` různé volné číslice (mimo `mask`) sečíst na `target`? */
  const feasible = (mask: number, count: number, target: number): boolean => {
    if (count === 0) return target === 0;
    let lo = 0, hi = 0, n = 0;
    for (let d = 1; d <= 9 && n < count; d++) if (!(mask & (1 << d))) { lo += d; n++; }
    if (n < count) return false;
    n = 0;
    for (let d = 9; d >= 1 && n < count; d--) if (!(mask & (1 << d))) { hi += d; n++; }
    return target >= lo && target <= hi;
  };
  const candidates = (i: number): number => {
    const k = owner[i]!;
    let m = ALL & ~(rows[rowOf(i)]! | cols[colOf(i)]! | boxes[boxOf(i)]! | cMask[k]!);
    const rest = cages[k]!.sum - cSum[k]!;
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      if (m & bit && !feasible(cMask[k]! | bit, cLeft[k]! - 1, rest - d)) m &= ~bit;
    }
    return m;
  };
  const out: Grid[] = [];
  const search = (): void => {
    let best = -1, bestMask = 0, bestCount = 10;
    for (let i = 0; i < CELLS; i++) {
      if (grid[i]) continue;
      const m = candidates(i);
      const n = bitCount(m);
      if (n === 0) return;
      if (n < bestCount) { best = i; bestMask = m; bestCount = n; if (n === 1) break; }
    }
    if (best < 0) { out.push(Int8Array.from(grid)); return; }
    const k = owner[best]!, r = rowOf(best), c = colOf(best), b = boxOf(best);
    for (let d = 1; d <= 9 && out.length < limit; d++) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      grid[best] = d;
      rows[r]! |= bit; cols[c]! |= bit; boxes[b]! |= bit; cMask[k]! |= bit; cSum[k]! += d; cLeft[k]!--;
      search();
      rows[r]! &= ~bit; cols[c]! &= ~bit; boxes[b]! &= ~bit; cMask[k]! &= ~bit; cSum[k]! -= d; cLeft[k]!++;
      grid[best] = 0;
    }
  };
  search();
  return out;
}

export interface KillerPuzzle { puzzle: Grid; solution: Grid; cages: Cage[] }

/** `extraGivens` přidá čísla navíc pro lehčí variantu. */
export function generateKiller(rng: Rng, extraGivens = 0): KillerPuzzle {
  const solution = generateSolution(rng);
  const cages = makeCages(solution, rng);
  const puzzle = new Int8Array(CELLS);
  for (let guard = 0; guard < CELLS; guard++) {
    const sols = solveKiller(puzzle, cages, 2);
    if (sols.length < 2) break;
    const diff: number[] = [];
    for (let i = 0; i < CELLS; i++) if (sols[0]![i] !== sols[1]![i]) diff.push(i);
    const i = rng.pick(diff);
    puzzle[i] = solution[i]!;
  }
  const empty = rng.shuffle(Array.from({ length: CELLS }, (_, i) => i).filter((i) => !puzzle[i]));
  for (const i of empty.slice(0, extraGivens)) puzzle[i] = solution[i]!;
  return { puzzle, solution, cages };
}
