import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { aiTarget, allSunk, createLode, FLEET, randomFleet, shipAt, shoot, SIZE, viewOf, type Level, type Sea } from '../index.js';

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

  it('počítač nečte skryté lodě: stejný pohled dá stejný výstřel', () => {
    // Dvě různě rozmístěná moře, která zvenku vypadají úplně stejně.
    const a = createLode('a').seas[0], b = createLode('b').seas[0];
    const water = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !shipAt(a, i) && !shipAt(b, i)).slice(0, 12);
    for (const i of water) { a.shots.add(i); b.shots.add(i); }
    expect(viewOf(a)).toEqual(viewOf(b));
    for (const level of ['lehka', 'stredni', 'tezka'] as const) expect(aiTarget(a, level, createRng('x'))).toBe(aiTarget(b, level, createRng('x')));
  });

  it('po dvou zásazích těžký počítač střílí jen na konce lodi', () => {
    const sea: Sea = { ships: [{ cells: [44, 45, 46, 47] }, { cells: [0, 1] }], shots: new Set([45, 46]) };
    for (let k = 0; k < 20; k++) expect([44, 47]).toContain(aiTarget(sea, 'tezka', createRng(`k${k}`)));
  });

  it('loď jde přesunout jen tam, kde se jiné nedotkne', () => {
    const game = createLode('presun');
    const { ships } = game.seas[0];
    const other = ships[1]!.cells[0]!;
    expect(game.placeShip(0, 9, other % SIZE, Math.floor(other / SIZE), true)).toBe(false);
    expect(game.placeShip(0, 0, 8, 0, true)).toBe(false);
    let moved = 0;
    for (let i = 0; i < SIZE * SIZE; i++) if (game.placeShip(0, 9, i % SIZE, Math.floor(i / SIZE), true)) moved++;
    expect(moved).toBeGreaterThan(5);
    for (const [i, s] of ships.entries()) for (const c of s.cells) for (const [j, o] of ships.entries()) if (i !== j) for (const d of o.cells) {
      expect(Math.max(Math.abs(c % SIZE - d % SIZE), Math.abs(Math.floor(c / SIZE) - Math.floor(d / SIZE)))).toBeGreaterThan(1);
    }
  });
});
