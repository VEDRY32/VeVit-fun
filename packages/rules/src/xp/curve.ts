/**
 * Křivka levelů.
 *
 * Každý hráč začíná na levelu 0. První level stojí 100 XP a každý další je
 * o 10 % dražší než ten předchozí (cena levelu L = 100 · 1,1^(L−1),
 * zaokrouhleno na celé XP). Strop levelů není: čím výš, tím je každý krok
 * dražší, a právě to brání farmení — denní limit už neexistuje.
 *
 * Orientačně celkem XP: level 10 ≈ 1 600, level 25 ≈ 9 800, level 50 ≈ 116 000,
 * level 100 ≈ 13,8 milionu.
 */

/** Cena prvního levelu v XP. */
export const FIRST_LEVEL_COST = 100;
/** O kolik je každý další level dražší (1,1 = o 10 %). */
export const LEVEL_GROWTH = 1.1;

/** XP, které stojí přechod z levelu `level − 1` na `level` (level ≥ 1). */
export function levelCost(level: number): number {
  return Math.round(FIRST_LEVEL_COST * LEVEL_GROWTH ** (level - 1));
}

/** `thresholds[n]` = kolik XP celkem je potřeba k levelu n. Roste podle potřeby. */
const thresholds: number[] = [0];

function extendTo(xp: number): void {
  while ((thresholds[thresholds.length - 1] ?? 0) <= xp) {
    thresholds.push((thresholds[thresholds.length - 1] ?? 0) + levelCost(thresholds.length));
  }
}

/** Kolik XP celkem je potřeba k dosažení levelu (level 0 = 0). */
export function xpForLevel(level: number): number {
  if (!(level >= 1)) return 0;
  const target = Math.floor(level);
  while (thresholds.length <= target) {
    thresholds.push((thresholds[thresholds.length - 1] ?? 0) + levelCost(thresholds.length));
  }
  return thresholds[target] ?? 0;
}

/** Level hráče s daným počtem XP. */
export function levelForXp(xp: number): number {
  if (!(xp > 0) || !Number.isFinite(xp)) return 0;
  extendTo(xp);
  // Největší n, pro které je thresholds[n] <= xp (binární hledání).
  let low = 0;
  let high = thresholds.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if ((thresholds[mid] ?? 0) <= xp) low = mid;
    else high = mid - 1;
  }
  return low;
}

export interface LevelProgress {
  level: number;
  xp: number;
  /** XP nasbírané v aktuálním levelu. */
  xpIntoLevel: number;
  /** Kolik XP stojí další level celkem. */
  xpForNext: number;
  /** 0–1, kolik z cesty k dalšímu levelu je hotovo. */
  fraction: number;
}

export function levelProgress(xp: number): LevelProgress {
  const safe = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  const level = levelForXp(safe);
  const floor = xpForLevel(level);
  const span = levelCost(level + 1);
  return {
    level,
    xp: safe,
    xpIntoLevel: safe - floor,
    xpForNext: span,
    fraction: Math.min(1, (safe - floor) / span),
  };
}
