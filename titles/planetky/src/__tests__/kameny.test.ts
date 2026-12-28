import { describe, it, expect } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { bounceRocks, splitRock } from '../index.js';
import { RADII, type Rock } from '../render.js';

const rock = (over: Partial<Rock>): Rock => ({ x: 0, y: 0, vx: 0, vy: 0, size: 2, spin: 0, angle: 0, tone: 0, shape: [], craters: [], ...over });
const mass = (r: Rock): number => RADII[r.size]! ** 2;

describe('Planetky: kameny', () => {
  it('srážka zachová hybnost i energii', () => {
    const a = rock({ vx: 2, vy: 0.4, size: 3 });
    const b = rock({ x: 40, y: 12, vx: -1, size: 2 });
    const sum = (): number[] => [
      mass(a) * a.vx + mass(b) * b.vx,
      mass(a) * a.vy + mass(b) * b.vy,
      mass(a) * (a.vx ** 2 + a.vy ** 2) + mass(b) * (b.vx ** 2 + b.vy ** 2),
    ];
    const before = sum();
    expect(bounceRocks(a, b)).toBe(true);
    sum().forEach((v, i) => expect(v).toBeCloseTo(before[i]!, 6));
  });

  it('kameny, které se od sebe vzdalují, se znovu neodrazí', () => {
    expect(bounceRocks(rock({ vx: -1 }), rock({ x: 20, vx: 1 }))).toBe(false);
  });

  it('rozpad dá dva menší kusy, které letí od sebe a nesou rychlost původního', () => {
    const [p, q] = splitRock(createRng('rozpad'), rock({ size: 3, vx: 3 }), { vx: 0, vy: -8 }, 1);
    expect([p!.size, q!.size]).toEqual([2, 2]);
    expect((p!.vx + q!.vx) / 2).toBeCloseTo(3, 6);
    expect((p!.vx - q!.vx) * (p!.x - q!.x) + (p!.vy - q!.vy) * (p!.y - q!.y)).toBeGreaterThan(0);
    expect(splitRock(createRng('x'), rock({ size: 1 }), { vx: 0, vy: 0 }, 1)).toEqual([]);
  });
});
