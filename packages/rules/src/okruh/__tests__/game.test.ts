import { describe, expect, it } from 'vitest';
import { DRIFT_TICKS, aiControls, collide, createTrack, LAPS, startGrid, stepCar } from '../index.js';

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
    for (const seed of ['a', 'denni', 'mestsky-okruh', 'lesni-okruh', 'x1', 'x2', 'x3', 'x4']) {
      const t = createTrack(seed);
      const cars = startGrid(t, 4);
      let tick = 0;
      while (tick < 12000 && cars.some((c) => !c.finished)) {
        tick++;
        cars.forEach((c, k) => stepCar(c, aiControls(c, t, 0.85 + k * 0.04, cars), t, tick));
        collide(cars);
      }
      for (const c of cars) expect(c.lap).toBeGreaterThanOrEqual(LAPS);
    }
  }, 30_000);

  it('držený smyk dá na výjezdu krátké zrychlení', () => {
    const t = createTrack('a');
    t.trees = [];
    t.width = 400;
    const car = startGrid(t, 1)[0]!;
    let tick = 0;
    for (; tick < 200; tick++) stepCar(car, { steer: 0, throttle: 1 }, t, tick);
    for (let k = 0; k < 45; k++) stepCar(car, { steer: 1, throttle: 1, drift: true }, t, tick++);
    expect(car.drift).toBeGreaterThan(DRIFT_TICKS);
    expect(Math.abs(car.slip)).toBeGreaterThan(0.07);
    stepCar(car, { steer: 0, throttle: 1 }, t, tick++);
    expect(car.boost).toBeGreaterThan(0);
  });

  it('strom auto zastaví', () => {
    const t = createTrack('a');
    const car = startGrid(t, 1)[0]!;
    t.trees = [{ x: car.x + Math.cos(car.heading) * 6, z: car.z + Math.sin(car.heading) * 6, r: 2 }];
    for (let k = 0; k < 60; k++) stepCar(car, { steer: 0, throttle: 1 }, t, k);
    const d = Math.hypot(car.x - t.trees[0]!.x, car.z - t.trees[0]!.z);
    expect(d).toBeGreaterThan(1);
    expect(car.speed).toBeLessThan(0.2);
  });

  it('srážka zezadu předá rychlost autu vpředu', () => {
    const t = createTrack('a');
    const [a, b] = startGrid(t, 2) as [ReturnType<typeof startGrid>[number], ReturnType<typeof startGrid>[number]];
    b.heading = a.heading;
    b.x = a.x + Math.cos(a.heading) * 1.4;
    b.z = a.z + Math.sin(a.heading) * 1.4;
    a.speed = 0.5;
    expect(collide([a, b])).toBe(true);
    expect(b.speed).toBeGreaterThan(0.2);
    expect(a.speed).toBeLessThan(0.3);
  });
});
