import { describe, expect, it } from 'vitest';
import { createMotion, ease, grain } from '../render/sada.js';

describe('pohyb', () => {
  it('nespuštěná i dohraná animace je v cíli', () => {
    const m = createMotion();
    expect(m.t('a')).toBe(1);
    m.play('a', 0.5);
    expect(m.t('a')).toBe(0);
    m.tick(0.25);
    expect(m.t('a')).toBeCloseTo(0.5);
    m.tick(0.3);
    expect([m.t('a'), m.running('a')]).toEqual([1, false]);
  });

  it('zpoždění čeká na začátku, záporné začne uprostřed', () => {
    const m = createMotion();
    m.play('a', 1, 0.5);
    m.play('b', 1, -0.5);
    m.tick(0.25);
    expect([m.t('a'), m.running('a')]).toEqual([0, true]);
    expect(m.t('b')).toBeCloseTo(0.75);
  });

  it('hodnota dojede k cíli stejně při 60 i 144 snímcích', () => {
    const run = (fps: number): number => {
      const m = createMotion();
      m.to('x', 100, 8, 0);
      // Hodnota se posouvá při čtení, hra ji čte jednou za snímek.
      let x = 0;
      for (let i = 0; i < fps / 4; i++) { m.tick(1 / fps); x = m.to('x', 100, 8); }
      return x;
    };
    expect(run(60)).toBeGreaterThan(80);
    expect(run(60)).toBeCloseTo(run(144), 3);
  });

  it('omezený pohyb skočí rovnou do cíle', () => {
    const m = createMotion(true);
    m.play('a', 1);
    expect([m.t('a'), m.running('a'), m.to('x', 5, 1, 0)]).toEqual([1, false, 5]);
  });
});

it('průběhy začínají a končí, kde mají', () => {
  for (const f of [ease.out, ease.inOut, ease.back, ease.bounce]) {
    expect(f(0)).toBeCloseTo(0);
    expect(f(1)).toBeCloseTo(1);
  }
  expect(ease.pulse(0.5)).toBeCloseTo(1);
  expect(ease.pulse(1)).toBeCloseTo(0);
});

it('zrno je stálé, v rozsahu a rovnoměrné', () => {
  let sum = 0;
  for (let i = 0; i < 2000; i++) {
    const g = grain(i, 3);
    expect(g).toBe(grain(i, 3));
    expect(g >= 0 && g < 1).toBe(true);
    sum += g;
  }
  expect(sum / 2000).toBeCloseTo(0.5, 1);
});
