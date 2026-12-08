import { describe, expect, it } from 'vitest';
import { MAX_LEVEL, XP_TO_MAX_LEVEL, levelForXp, levelProgress, xpForLevel } from '../curve.js';

describe('křivka levelů', () => {
  it('začíná nulou a končí na stropu', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(MAX_LEVEL)).toBe(XP_TO_MAX_LEVEL);
    expect(xpForLevel(MAX_LEVEL + 50)).toBe(XP_TO_MAX_LEVEL);
  });

  it('každý level stojí víc než ten předchozí a prahy rostou', () => {
    let previousCost = 0;
    for (let level = 1; level < MAX_LEVEL; level++) {
      const cost = xpForLevel(level + 1) - xpForLevel(level);
      expect(cost, `level ${level}`).toBeGreaterThan(0);
      // Cena levelu nikdy neklesá (zaokrouhlení povoluje rozdíl o jedno XP).
      expect(cost, `level ${level}`).toBeGreaterThanOrEqual(previousCost - 1);
      previousCost = cost;
    }
  });

  it('levelForXp je inverzí xpForLevel, včetně hranic', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const need = xpForLevel(level);
      expect(levelForXp(need), `přesně na prahu ${level}`).toBe(level);
      if (level > 1) expect(levelForXp(need - 1), `o jedno pod ${level}`).toBe(level - 1);
    }
  });

  it('chybné vstupy nerozbijí výpočet', () => {
    expect(levelForXp(-5)).toBe(1);
    expect(levelForXp(Number.NaN)).toBe(1);
    expect(levelForXp(XP_TO_MAX_LEVEL * 10)).toBe(MAX_LEVEL);
  });

  it('postup v levelu', () => {
    const half = xpForLevel(10) + Math.floor((xpForLevel(11) - xpForLevel(10)) / 2);
    const progress = levelProgress(half);
    expect(progress.level).toBe(10);
    expect(progress.fraction).toBeGreaterThan(0.45);
    expect(progress.fraction).toBeLessThan(0.55);
    expect(progress.xpIntoLevel + xpForLevel(10)).toBe(half);

    const top = levelProgress(XP_TO_MAX_LEVEL + 123);
    expect(top.maxed).toBe(true);
    expect(top.fraction).toBe(1);
    expect(top.xpForNext).toBe(0);
  });

  it('první level přijde rychle, poslední trvá', () => {
    // Zhruba den až dva průměrného hraní na level 2 (~330 XP za den).
    expect(xpForLevel(2)).toBeLessThan(1000);
    expect(xpForLevel(MAX_LEVEL) - xpForLevel(MAX_LEVEL - 1)).toBeGreaterThan(10_000);
  });
});
