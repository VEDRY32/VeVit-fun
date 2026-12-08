import { describe, expect, it } from 'vitest';
import {
  FIRST_LEVEL_COST, LEVEL_GROWTH, levelCost, levelForXp, levelProgress, xpForLevel,
} from '../curve.js';

describe('křivka levelů', () => {
  it('každý začíná na levelu 0 a první level stojí 100 XP', () => {
    expect(levelForXp(0)).toBe(0);
    expect(levelForXp(99)).toBe(0);
    expect(levelForXp(100)).toBe(1);
    expect(xpForLevel(0)).toBe(0);
    expect(xpForLevel(1)).toBe(FIRST_LEVEL_COST);
    expect(FIRST_LEVEL_COST).toBe(100);
  });

  it('každý další level je o 10 % dražší', () => {
    expect(LEVEL_GROWTH).toBe(1.1);
    expect(levelCost(1)).toBe(100);
    expect(levelCost(2)).toBe(110);
    expect(levelCost(3)).toBe(121);
    expect(levelCost(4)).toBe(133);
    for (let level = 2; level <= 200; level++) {
      const previous = levelCost(level - 1);
      // Ceny jsou na celá XP, takže poměr se od 1,1 odchýlí nejvýš o zaokrouhlení.
      expect(Math.abs(levelCost(level) / previous - 1.1), `level ${level}`).toBeLessThanOrEqual(1.5 / previous);
    }
  });

  it('prahy jsou součet cen levelů', () => {
    let sum = 0;
    for (let level = 1; level <= 150; level++) {
      sum += levelCost(level);
      expect(xpForLevel(level), `level ${level}`).toBe(sum);
    }
    expect(xpForLevel(2)).toBe(210);
    expect(xpForLevel(10)).toBe(1593);
  });

  it('levelForXp je inverzí xpForLevel, včetně hranic', () => {
    for (let level = 1; level <= 150; level++) {
      const need = xpForLevel(level);
      expect(levelForXp(need), `přesně na prahu ${level}`).toBe(level);
      expect(levelForXp(need - 1), `o jedno pod ${level}`).toBe(level - 1);
    }
  });

  it('strop levelů není, jen je každý krok dražší', () => {
    expect(levelForXp(xpForLevel(100))).toBe(100);
    expect(levelForXp(xpForLevel(100) + 1)).toBe(100);
    expect(levelForXp(xpForLevel(101))).toBe(101);
    // Level 100 stojí necelých 14 milionů XP celkem.
    expect(xpForLevel(100)).toBeGreaterThan(13_000_000);
  });

  it('chybné vstupy nerozbijí výpočet', () => {
    expect(levelForXp(-5)).toBe(0);
    expect(levelForXp(Number.NaN)).toBe(0);
    expect(levelForXp(Number.POSITIVE_INFINITY)).toBe(0);
    expect(xpForLevel(-3)).toBe(0);
    expect(levelProgress(Number.NaN).level).toBe(0);
  });

  it('postup v levelu', () => {
    const start = levelProgress(0);
    expect(start).toMatchObject({ level: 0, xpIntoLevel: 0, xpForNext: 100, fraction: 0 });

    const half = xpForLevel(10) + Math.floor(levelCost(11) / 2);
    const progress = levelProgress(half);
    expect(progress.level).toBe(10);
    expect(progress.xpForNext).toBe(levelCost(11));
    expect(progress.fraction).toBeGreaterThan(0.45);
    expect(progress.fraction).toBeLessThan(0.55);
    expect(progress.xpIntoLevel + xpForLevel(10)).toBe(half);
  });
});
