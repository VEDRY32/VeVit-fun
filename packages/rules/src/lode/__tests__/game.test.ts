import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { aiTarget, allSunk, createLode, FLEET, randomFleet, shoot, SIZE, type Level, type Sea } from '../index.js';

describe('Lodě', () => {
  it('flotila se nedotýká ani rohem', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const ships = randomFleet(createRng(seed));
      expect(ships.map((s) => s.cells.length)).toEqual(FLEET);
      ships.forEach((a, i) => ships.forEach((b, j) => {
        if (i === j) return;
        for (const p of a.cells) for (const q of b.cells) {
          const d = Math.max(Math.abs((p % SIZE) - (q % SIZE)), Math.abs(Math.floor(p / SIZE) - Math.floor(q / SIZE)));
          expect(d).toBeGreaterThan(1);
        }
      }));
    }
  });

  it('potopení odkryje okolí', () => {
    const sea: Sea = { ships: [{ cells: [55] }], shots: new Set() };
    expect(shoot(sea, 55)).toBe('potopena');
    expect(sea.shots.has(44)).toBe(true);
    expect(allSunk(sea)).toBe(true);
  });

  it.each(['lehka', 'stredni', 'tezka'] as Level[])('počítač (%s) potopí celou flotilu', (level) => {
    const rng = createRng('ai');
    const sea: Sea = { ships: randomFleet(rng), shots: new Set() };
    let shots = 0;
    while (!allSunk(sea) && shots < 100) { shoot(sea, aiTarget(sea, level, rng)); shots++; }
    expect(allSunk(sea)).toBe(true);
  });

  it('zásah dává další výstřel, voda předává tah', () => {
    const g = createLode('x');
    const ship = g.seas[1].ships[0]!.cells[0]!;
    expect(g.fire(ship)).toBe('zasah');
    expect(g.turn).toBe(0);
    const water = Array.from({ length: 100 }, (_, i) => i).find((i) => !g.seas[1].ships.some((s) => s.cells.includes(i)) && !g.seas[1].shots.has(i))!;
    expect(g.fire(water)).toBe('voda');
    expect(g.turn).toBe(1);
  });
});
