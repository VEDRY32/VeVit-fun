import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { createDelostrelci, crater, generateTerrain, W } from '../index.js';

describe('Ježčí dělostřelci', () => {
  it('výbuch vykousne kráter', () => {
    const top = generateTerrain(createRng('t'));
    const before = top[300]!;
    crater(top, 300, before, 30);
    expect(top[300]).toBeCloseTo(before + 30, 0);
    expect(top[250]).toBe(generateTerrain(createRng('t'))[250]);
  });

  it('ježci stojí na zemi a terén je v mezích', () => {
    const g = createDelostrelci('a', 4);
    for (let t = 0; t < 120; t++) g.step();
    for (const h of g.state.hogs) expect(h.alive).toBe(true);
    expect(g.state.top.length).toBe(W);
  });

  it('silný počítač trefí soupeře do pár tahů a hra skončí', () => {
    const g = createDelostrelci('duel', 2, [3, 3]);
    const rng = createRng('ai');
    for (let turn = 0; turn < 40 && g.state.phase !== 'konec'; turn++) {
      for (let t = 0; t < 60; t++) g.step();
      if (g.state.phase !== 'mireni') continue;
      const plan = g.aiPlan(3, rng);
      g.current().facing = plan.facing;
      g.current().angle = plan.angle;
      g.fire(plan.power, 'jablko');
      for (let t = 0; t < 2000 && g.state.phase !== 'mireni' && g.state.phase !== 'konec'; t++) g.step();
    }
    expect(g.state.phase).toBe('konec');
    expect(g.state.turns).toBeLessThan(30);
  });
});
