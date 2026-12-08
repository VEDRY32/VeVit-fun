/**
 * Křivka levelů.
 *
 * Úroveň 100 má trvat zhruba sedm let průměrného hraní (viz `AVERAGE_PLAYER`
 * v testu `calibration.test.ts`, který to hlídá). Křivka je mocninná:
 * první levely přijdou během prvních dnů, aby hráč hned viděl pokrok,
 * a pak se každý další natahuje.
 */

export const MAX_LEVEL = 100;

/** Kolik XP je potřeba na level 100. Kalibruje ho test simulace. */
export const XP_TO_MAX_LEVEL = 820_000;

const EXPONENT = 1.6;

/** Kolik XP celkem je potřeba k dosažení levelu (level 1 = 0). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level >= MAX_LEVEL) return XP_TO_MAX_LEVEL;
  return Math.round(XP_TO_MAX_LEVEL * ((level - 1) / (MAX_LEVEL - 1)) ** EXPONENT);
}

/** Level hráče s daným počtem XP. */
export function levelForXp(xp: number): number {
  if (!(xp > 0)) return 1;
  if (xp >= XP_TO_MAX_LEVEL) return MAX_LEVEL;
  // Inverze křivky, pak oprava o zaokrouhlení.
  let level = Math.floor(1 + (MAX_LEVEL - 1) * (xp / XP_TO_MAX_LEVEL) ** (1 / EXPONENT));
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= xp) level++;
  while (level > 1 && xpForLevel(level) > xp) level--;
  return level;
}

export interface LevelProgress {
  level: number;
  xp: number;
  /** XP nasbírané v aktuálním levelu. */
  xpIntoLevel: number;
  /** Kolik XP má aktuální level celkem (0 na maximu). */
  xpForNext: number;
  /** 0–1, kolik z aktuálního levelu je hotovo (1 na maximu). */
  fraction: number;
  maxed: boolean;
}

export function levelProgress(xp: number): LevelProgress {
  const safe = Math.max(0, Math.floor(xp));
  const level = levelForXp(safe);
  if (level >= MAX_LEVEL) {
    return { level, xp: safe, xpIntoLevel: 0, xpForNext: 0, fraction: 1, maxed: true };
  }
  const floor = xpForLevel(level);
  const span = xpForLevel(level + 1) - floor;
  return {
    level,
    xp: safe,
    xpIntoLevel: safe - floor,
    xpForNext: span,
    fraction: Math.min(1, (safe - floor) / span),
    maxed: false,
  };
}
