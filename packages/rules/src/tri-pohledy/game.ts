/**
 * Tři pohledy — postav z kostek stavbu, která má zadaný pohled shora,
 * zepředu a zboku. Stavba jsou sloupce kostek na mřížce N×N; uznává se
 * jakékoli řešení se shodnými pohledy, ne jen to „vymyšlené".
 */

import { createRng } from '@vevit-games/engine/core';

export const TRI_POHLEDY_RULES_VERSION = 1;

export interface Views { top: boolean[]; front: number[]; side: number[] }
export interface Puzzle { size: number; max: number; target: number[]; views: Views }

/** Výška sloupce na (x, z) je `h[z * size + x]`. Zepředu se kouká podél z. */
export function views(h: number[], size: number): Views {
  const front = Array<number>(size).fill(0);
  const side = Array<number>(size).fill(0);
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const v = h[z * size + x]!;
    front[x] = Math.max(front[x]!, v);
    side[z] = Math.max(side[z]!, v);
  }
  return { top: h.map((v) => v > 0), front, side };
}

export function sameViews(a: Views, b: Views): boolean {
  return a.top.every((v, i) => v === b.top[i]) && a.front.every((v, i) => v === b.front[i]) && a.side.every((v, i) => v === b.side[i]);
}

const SIZES: [number, number][] = [[3, 2], [3, 2], [3, 3], [3, 3], [4, 2], [4, 3], [4, 3], [4, 3], [4, 4], [4, 4], [4, 4], [5, 3], [5, 3], [5, 4], [5, 4], [5, 4], [5, 5], [5, 5], [6, 4], [6, 4], [6, 5], [6, 5], [6, 5], [6, 6]];
export const LEVEL_COUNT = SIZES.length;

export function puzzle(level: number, seed = 'pohledy'): Puzzle {
  const [size, max] = SIZES[level % SIZES.length]!;
  const rng = createRng(`${seed}:${level}`);
  for (;;) {
    const target = Array.from({ length: size * size }, () => (rng.chance(0.28) ? 0 : rng.int(1, max + 1)));
    const v = views(target, size);
    // Každý řádek i sloupec musí něco obsahovat, a aspoň jedna věž musí mít plnou výšku.
    if (v.front.some((f) => f === 0) || v.side.some((s) => s === 0) || !target.includes(max)) continue;
    return { size, max, target, views: v };
  }
}
