import { describe, expect, it } from 'vitest';
import { createSopka, GH, GW, housesAlive, LEVEL_COUNT } from '../index.js';

describe('Sopka', () => {
  it('láva teče z kopce', () => {
    const g = createSopka(0);
    g.start();
    for (let t = 0; t < 400; t++) g.step();
    const s = g.state;
    let lowest = 0;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (s.lava[y * GW + x]! > 0.01) lowest = Math.max(lowest, y);
    expect(lowest).toBeGreaterThan(s.source[1] + 3);
  });

  it('bez zásahu přijde vesnice o domy, erupce skončí', () => {
    for (let l = 0; l < LEVEL_COUNT; l++) {
      const g = createSopka(l);
      g.start();
      for (let t = 0; t < 12000 && g.state.phase !== 'konec'; t++) g.step();
      expect(g.state.phase).toBe('konec');
      expect(housesAlive(g.state)).toBeLessThan(g.state.houses.length);
    }
  }, 60_000);
});

describe('Sopka — hratelnost', () => {
  it('obezděním domů jde zachránit víc než bez zásahu', () => {
    for (let l = 0; l < LEVEL_COUNT; l += 3) {
      const base = createSopka(l);
      base.start();
      for (let t = 0; t < 12000 && base.state.phase !== 'konec'; t++) base.step();
      const g = createSopka(l);
      for (const h of g.state.houses) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (dx || dy) { g.build(h.x + dx, h.y + dy); g.build(h.x + dx, h.y + dy); }
        }
      }
      g.start();
      for (let t = 0; t < 12000 && g.state.phase !== 'konec'; t++) g.step();
      expect(housesAlive(g.state)).toBeGreaterThan(housesAlive(base.state));
    }
  }, 60_000);
});
