import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { createDelostrelci, crater, generateTerrain, groundAt, HOG_R, TIDE_TURN, W } from '../index.js';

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
      g.fire(plan.power, plan.weapon);
      for (let t = 0; t < 2000 && g.state.phase !== 'mireni' && g.state.phase !== 'konec'; t++) g.step();
    }
    expect(g.state.phase).toBe('konec');
    expect(g.state.turns).toBeLessThan(30);
  });

  /** Rovná pláň s oběma ježky daleko od sebe. */
  const plain = (shape: (x: number) => number = () => 300) => {
    const g = createDelostrelci('plan', 2);
    for (let x = 0; x < W; x++) g.state.top[x] = shape(x);
    for (const h of g.state.hogs) h.y = groundAt(g.state.top, h.x) - HOG_R;
    g.state.wind = 0;
    return g;
  };

  it('stejný výbuch na stejném místě dopadne stejně', () => {
    const run = (): unknown => {
      const g = createDelostrelci('stejny', 4);
      g.current().angle = -0.7;
      g.fire(0.62, 'granat');
      for (let t = 0; t < 700; t++) g.step();
      return [g.state.hogs, [...g.state.top]];
    };
    expect(run()).toEqual(run());
  });

  it('pád z výšky bolí, seskok ne', () => {
    for (const [height, hurts] of [[40, false], [200, true]] as const) {
      const g = plain();
      g.state.hogs[0]!.y -= height;
      for (let t = 0; t < 200; t++) g.step();
      expect(g.state.hogs[0]!.hp < 100, String(height)).toBe(hurts);
    }
  });

  it('po strmém svahu ježek sjede, na mírném stojí', () => {
    for (const [slope, slides] of [[0.5, false], [1.8, true]] as const) {
      const g = plain((x) => Math.min(440, Math.max(150, 150 + (x - 60) * slope)));
      const h = g.state.hogs[0]!;
      h.x = 110; h.y = groundAt(g.state.top, 110) - HOG_R;
      for (let t = 0; t < 300; t++) g.step();
      expect(h.x > 140, String(slope)).toBe(slides);
    }
  });

  it('granát ježka praští, odrazí se a vybuchne až po čase', () => {
    const g = plain();
    const [a, b] = g.state.hogs as [typeof g.state.hogs[0], typeof g.state.hogs[0]];
    b.x = a.x + 90;
    a.facing = 1; a.angle = 0;
    g.fire(0.9, 'granat');
    const seen: string[] = [];
    for (let t = 0; t < 60; t++) for (const ev of g.step()) seen.push(ev.type);
    expect(seen).toContain('zasah');
    expect(seen).not.toContain('vybuch');
    for (let t = 0; t < 200; t++) for (const ev of g.step()) seen.push(ev.type);
    expect(seen).toContain('vybuch');
  });

  it('tah skončí, i kdyby se někdo nikdy neuklidnil', () => {
    const g = plain();
    g.fire(0.3, 'jablko');
    let t = 0;
    for (; t < 1500 && g.state.turns === 0; t++) { g.state.hogs[1]!.vx = 0.5; g.state.hogs[1]!.x = 400; g.step(); }
    expect(g.state.turns).toBe(1);
  });

  it('souboj, kde nikdo netrefuje, ukončí příliv', () => {
    const g = createDelostrelci('priliv', 2);
    for (let t = 0; t < 60000 && g.state.phase !== 'konec'; t++) {
      if (g.state.phase === 'mireni') { g.current().angle = -0.7; g.current().facing = g.current().x < W / 2 ? -1 : 1; g.fire(1, 'jablko'); }
      g.step();
    }
    expect(g.state.phase).toBe('konec');
    expect(g.state.turns).toBeGreaterThanOrEqual(TIDE_TURN);
  });
});
