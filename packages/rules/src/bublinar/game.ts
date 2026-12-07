/**
 * Bublinář — šestiúhelníková mřížka bublin.
 *
 * Liché řádky jsou posunuté o půl bubliny doprava. Když strop klesne, celé
 * pole se posune o řádek dolů a parita se otočí — proto si mřížka nese
 * `shift` (0/1), který říká, jestli je řádek 0 posunutý.
 */

import type { Rng } from '@vevit-games/engine/core';

export const BUBLINAR_RULES_VERSION = 1;
export const COLS = 12;
export const EMPTY = -1;

export interface Grid { cells: number[][]; shift: 0 | 1 }

export const isShifted = (g: Grid, r: number): boolean => ((r + g.shift) & 1) === 1;

export function neighbors(g: Grid, r: number, c: number): [number, number][] {
  const s = isShifted(g, r) ? 1 : 0;
  const out: [number, number][] = [[r, c - 1], [r, c + 1], [r - 1, c - 1 + s], [r - 1, c + s], [r + 1, c - 1 + s], [r + 1, c + s]];
  return out.filter(([rr, cc]) => rr >= 0 && cc >= 0 && cc < COLS && !(isShifted(g, rr) && cc === COLS - 1));
}

export const get = (g: Grid, r: number, c: number): number => g.cells[r]?.[c] ?? EMPTY;

export function createGrid(rng: Rng, rows: number, colors: number): Grid {
  const g: Grid = { cells: [], shift: 0 };
  for (let r = 0; r < rows; r++) g.cells.push(randomRow(g, r, rng, colors));
  return g;
}

function randomRow(g: Grid, r: number, rng: Rng, colors: number): number[] {
  return Array.from({ length: COLS }, (_, c) => (isShifted(g, r) && c === COLS - 1 ? EMPTY : rng.int(0, colors)));
}

/** Souvislá skupina stejné barvy. */
export function cluster(g: Grid, r: number, c: number): [number, number][] {
  const color = get(g, r, c);
  if (color === EMPTY) return [];
  const seen = new Set([`${r},${c}`]);
  const out: [number, number][] = [[r, c]];
  for (let i = 0; i < out.length; i++) {
    for (const [nr, nc] of neighbors(g, out[i]![0], out[i]![1])) {
      const k = `${nr},${nc}`;
      if (seen.has(k) || get(g, nr, nc) !== color) continue;
      seen.add(k);
      out.push([nr, nc]);
    }
  }
  return out;
}

/** Bubliny, které nedrží na stropu. */
export function floating(g: Grid): [number, number][] {
  const seen = new Set<string>();
  const queue: [number, number][] = [];
  for (let c = 0; c < COLS; c++) if (get(g, 0, c) !== EMPTY) { seen.add(`0,${c}`); queue.push([0, c]); }
  for (let i = 0; i < queue.length; i++) {
    for (const [nr, nc] of neighbors(g, queue[i]![0], queue[i]![1])) {
      const k = `${nr},${nc}`;
      if (seen.has(k) || get(g, nr, nc) === EMPTY) continue;
      seen.add(k);
      queue.push([nr, nc]);
    }
  }
  const out: [number, number][] = [];
  g.cells.forEach((row, r) => row.forEach((v, c) => { if (v !== EMPTY && !seen.has(`${r},${c}`)) out.push([r, c]); }));
  return out;
}

export interface PlaceResult { popped: [number, number][]; dropped: [number, number][] }

/** Položí bublinu a vyhodnotí trojice a odpadlé. */
export function place(g: Grid, r: number, c: number, color: number): PlaceResult {
  while (g.cells.length <= r) g.cells.push(Array<number>(COLS).fill(EMPTY));
  g.cells[r]![c] = color;
  const group = cluster(g, r, c);
  if (group.length < 3) return { popped: [], dropped: [] };
  for (const [gr, gc] of group) g.cells[gr]![gc] = EMPTY;
  const dropped = floating(g);
  for (const [dr, dc] of dropped) g.cells[dr]![dc] = EMPTY;
  trim(g);
  return { popped: group, dropped };
}

function trim(g: Grid): void {
  while (g.cells.length && g.cells[g.cells.length - 1]!.every((v) => v === EMPTY)) g.cells.pop();
}

/** Strop klesne: nahoru přibude nový řádek. */
export function pushRow(g: Grid, rng: Rng, colors: number): void {
  g.shift = g.shift ? 0 : 1;
  g.cells.unshift(randomRow(g, 0, rng, colors));
}

export const isEmpty = (g: Grid): boolean => g.cells.every((row) => row.every((v) => v === EMPTY));
export const rowsUsed = (g: Grid): number => { trim(g); return g.cells.length; };

/** Barvy, které v poli ještě jsou (střílí se jen jimi). */
export function colorsLeft(g: Grid): number[] {
  const s = new Set<number>();
  for (const row of g.cells) for (const v of row) if (v !== EMPTY) s.add(v);
  return [...s].sort((a, b) => a - b);
}
