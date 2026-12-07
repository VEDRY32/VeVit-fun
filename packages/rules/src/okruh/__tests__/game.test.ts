import { describe, expect, it } from 'vitest';
import { aiControls, collide, createTrack, LAPS, startGrid, stepCar } from '../index.js';

describe('Okruh', () => {
  it('trať je uzavřená a rovnoměrně navzorkovaná', () => {
    for (const seed of ['a', 'b', 'c']) {
      const t = createTrack(seed);
      expect(t.pts.length).toBeGreaterThan(150);
      for (let i = 0; i < t.pts.length; i++) {
        const a = t.pts[i]!, b = t.pts[(i + 1) % t.pts.length]!;
        expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(2.2);
      }
    }
  });

  it('počítače odjedou tři kola', () => {
    for (const seed of ['a', 'denni']) {
      const t = createTrack(seed);
      const cars = startGrid(t, 4);
      let tick = 0;
      while (tick < 12000 && cars.some((c) => !c.finished)) {
        tick++;
        cars.forEach((c, k) => stepCar(c, aiControls(c, t, 0.85 + k * 0.04), t, tick));
        collide(cars);
      }
      for (const c of cars) expect(c.lap).toBeGreaterThanOrEqual(LAPS);
    }
  }, 30_000);
});
