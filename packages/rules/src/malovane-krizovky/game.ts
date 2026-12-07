/**
 * Malované křížovky — čísla u řádků a sloupců říkají délky souvislých
 * úseků vybarvených polí; z nich se odvodí obrázek.
 *
 * Generátor bere jen obrázky, které vyřeší čistě řádková logika (bez
 * hádání) — takové mají jediné řešení a dají se vyluštit úvahou.
 */

import { createRng } from '@vevit-games/engine/core';
import { MOTIFS } from './motifs.js';

export const MALOVANE_KRIZOVKY_RULES_VERSION = 1;

export interface Nonogram {
  width: number;
  height: number;
  /** 1 = vybarvené pole. */
  solution: number[];
  rows: number[][];
  cols: number[][];
  name: string;
}

export function cluesOf(line: number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v === 1) run++;
    else if (run > 0) { out.push(run); run = 0; }
  }
  if (run > 0) out.push(run);
  return out;
}

/** Stav pole při luštění: -1 neznámé, 0 prázdné, 1 plné. */
function solveLine(clues: number[], line: number[]): number[] | null {
  const n = line.length;
  const canFill = Array<boolean>(n).fill(false);
  const canEmpty = Array<boolean>(n).fill(false);
  let any = false;
  const cur = Array<number>(n).fill(0);
  // Memo: (index klue, pozice) už prozkoumané bez úspěchu.
  const dead = new Set<number>();
  const rec = (k: number, pos: number): boolean => {
    const key = k * (n + 2) + pos;
    if (dead.has(key)) return false;
    if (k === clues.length) {
      for (let i = pos; i < n; i++) if (line[i] === 1) { dead.add(key); return false; }
      for (let i = pos; i < n; i++) cur[i] = 0;
      for (let i = 0; i < n; i++) { if (cur[i] === 1) canFill[i] = true; else canEmpty[i] = true; }
      any = true;
      return true;
    }
    const len = clues[k]!;
    let ok = false;
    for (let start = pos; start + len <= n; start++) {
      // Mezi pos a start musí být prázdno.
      if (start > pos && line[start - 1] === 1) break;
      let fits = true;
      for (let i = start; i < start + len; i++) if (line[i] === 0) { fits = false; break; }
      if (!fits) continue;
      if (start + len < n && line[start + len] === 1) continue;
      for (let i = pos; i < start; i++) cur[i] = 0;
      for (let i = start; i < start + len; i++) cur[i] = 1;
      if (start + len < n) cur[start + len] = 0;
      if (rec(k + 1, Math.min(n, start + len + 1))) ok = true;
    }
    if (!ok) dead.add(key);
    return ok;
  };
  rec(0, 0);
  if (!any) return null;
  return line.map((v, i) => (v !== -1 ? v : canFill[i] && !canEmpty[i] ? 1 : canEmpty[i] && !canFill[i] ? 0 : -1));
}

/** Vyluští křížovku řádkovou logikou. Vrací mřížku (-1 = nerozhodnuto) nebo null při rozporu. */
export function lineSolve(width: number, height: number, rows: number[][], cols: number[][]): number[] | null {
  const grid = Array<number>(width * height).fill(-1);
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 0; y < height; y++) {
      const line = grid.slice(y * width, y * width + width);
      const res = solveLine(rows[y]!, line);
      if (!res) return null;
      res.forEach((v, x) => { if (grid[y * width + x] !== v) { grid[y * width + x] = v; changed = true; } });
    }
    for (let x = 0; x < width; x++) {
      const line = Array.from({ length: height }, (_, y) => grid[y * width + x]!);
      const res = solveLine(cols[x]!, line);
      if (!res) return null;
      res.forEach((v, y) => { if (grid[y * width + x] !== v) { grid[y * width + x] = v; changed = true; } });
    }
  }
  return grid;
}

export function fromSolution(width: number, height: number, solution: number[], name: string): Nonogram {
  const rows = Array.from({ length: height }, (_, y) => cluesOf(solution.slice(y * width, y * width + width)));
  const cols = Array.from({ length: width }, (_, x) => cluesOf(Array.from({ length: height }, (_, y) => solution[y * width + x]!)));
  return { width, height, solution, rows, cols, name };
}

export function isLogical(p: Nonogram): boolean {
  const g = lineSolve(p.width, p.height, p.rows, p.cols);
  return g != null && g.every((v, i) => v === p.solution[i]);
}

/** Náhodný „obrázek": shluky vyhlazené podle sousedů, ať nevzniká šum. */
export function generateNonogram(seed: string, size: number): Nonogram {
  for (let round = 0; round < 500; round++) {
    const rng = createRng(`krizovky:${size}:${seed}:${round}`);
    let cells: number[] = Array.from({ length: size * size }, () => (rng.chance(0.55) ? 1 : 0));
    for (let pass = 0; pass < 2; pass++) {
      cells = cells.map((v, i) => {
        const x = i % size, y = Math.floor(i / size);
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if ((dx || dy) && xx >= 0 && yy >= 0 && xx < size && yy < size) n += cells[yy * size + xx]!;
        }
        return n >= 5 ? 1 : n <= 2 ? 0 : v;
      });
    }
    // Symetrie podle svislé osy — obrázky pak víc připomínají něco.
    if (rng.chance(0.6)) cells = cells.map((v, i) => { const x = i % size; return x < size / 2 ? v : cells[i - x + (size - 1 - x)]!; });
    const filled = cells.reduce((a, b) => a + b, 0);
    if (filled < size * size * 0.3 || filled > size * size * 0.75) continue;
    const p = fromSolution(size, size, cells, 'Náhodný obrázek');
    if (isLogical(p)) return p;
  }
  throw new Error('Křížovku se nepodařilo vygenerovat');
}

export function motifPuzzle(index: number): Nonogram {
  const m = MOTIFS[index % MOTIFS.length]!;
  const height = m.rows.length;
  const width = m.rows[0]!.length;
  const solution = m.rows.join('').split('').map((ch) => (ch === '#' ? 1 : 0));
  return fromSolution(width, height, solution, m.name);
}

export type CellMark = 0 | 1 | 2; // prázdné, vybarvené, křížek

export interface KrizovkaGame {
  readonly puzzle: Nonogram;
  readonly marks: CellMark[];
  set(i: number, mark: CellMark): void;
  solved(): boolean;
  /** Je řádek / sloupec v souladu s čísly? (pro odškrtnutí čísel) */
  rowDone(y: number): boolean;
  colDone(x: number): boolean;
}

export function createKrizovka(puzzle: Nonogram): KrizovkaGame {
  const marks: CellMark[] = Array<CellMark>(puzzle.width * puzzle.height).fill(0);
  const filled = (i: number): number => (marks[i] === 1 ? 1 : 0);
  const same = (a: number[], b: number[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
  return {
    puzzle,
    marks,
    set(i, mark) { marks[i] = mark; },
    solved: () => puzzle.solution.every((v, i) => v === filled(i)),
    rowDone: (y) => same(cluesOf(Array.from({ length: puzzle.width }, (_, x) => filled(y * puzzle.width + x))), puzzle.rows[y]!),
    colDone: (x) => same(cluesOf(Array.from({ length: puzzle.height }, (_, y) => filled(y * puzzle.width + x))), puzzle.cols[x]!),
  };
}
