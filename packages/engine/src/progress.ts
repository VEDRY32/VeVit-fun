/**
 * Postup v hrách s úrovněmi: odemčené úrovně a hvězdičky.
 *
 * Drží ho portál nad úložištěm hry, hra jen hlásí událost `level`.
 */

import type { GameStorage } from './storage.js';

export interface LevelProgressData {
  /** Nejvyšší odemčená úroveň (index). */
  unlocked: number;
  /** Hvězdičky podle indexu úrovně (0–3). */
  stars: Record<number, number>;
  /** Poslední hraná úroveň — výběr na ni rovnou ukáže. */
  last: number;
}

export interface LevelProgress {
  get(): LevelProgressData;
  /** Zapíše dokončení; vrací nový stav. Hvězdičky se nikdy nezhorší. */
  complete(index: number, stars?: number): LevelProgressData;
  setLast(index: number): void;
  isUnlocked(index: number): boolean;
  totalStars(): number;
}

const KEY = 'levels';

export function createLevelProgress(storage: GameStorage, count: number, initiallyUnlocked = 1): LevelProgress {
  const empty = (): LevelProgressData => ({ unlocked: Math.max(0, initiallyUnlocked - 1), stars: {}, last: 0 });
  const read = (): LevelProgressData => {
    const data = storage.get<LevelProgressData | null>(KEY, null);
    if (!data || typeof data.unlocked !== 'number') return empty();
    return {
      unlocked: Math.min(count - 1, Math.max(data.unlocked, initiallyUnlocked - 1)),
      stars: data.stars ?? {},
      last: Math.min(count - 1, Math.max(0, data.last ?? 0)),
    };
  };

  return {
    get: read,
    complete(index, stars = 1) {
      const data = read();
      data.unlocked = Math.min(count - 1, Math.max(data.unlocked, index + 1));
      const clamped = Math.max(0, Math.min(3, Math.round(stars)));
      data.stars[index] = Math.max(data.stars[index] ?? 0, clamped);
      data.last = Math.min(count - 1, index + 1);
      storage.set(KEY, data);
      return data;
    },
    setLast(index) {
      const data = read();
      data.last = Math.max(0, Math.min(count - 1, index));
      storage.set(KEY, data);
    },
    isUnlocked(index) {
      return index <= read().unlocked;
    },
    totalStars() {
      return Object.values(read().stars).reduce((a, b) => a + b, 0);
    },
  };
}

/**
 * Hvězdičky z čísla, kde menší je lepší (tahy, čas, ztracené životy).
 * `three` a `two` jsou hranice včetně.
 */
export function starsFor(value: number, three: number, two: number): number {
  if (value <= three) return 3;
  if (value <= two) return 2;
  return 1;
}
