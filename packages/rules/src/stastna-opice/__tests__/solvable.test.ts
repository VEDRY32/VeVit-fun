import { describe, expect, it } from 'vitest';
import { createStastnaOpice, SCENES, validateScene } from '../index.js';

describe('scény Šťastné opice jdou vyřešit', () => {
  it.each(SCENES.map((s, i) => [s.name, i] as const))('%s', (_, i) => {
    expect(validateScene(SCENES[i]!)).toEqual([]);
    const g = createStastnaOpice('x', i);
    // Systematické klikání na všechno, dokud se scéna nevyřeší.
    for (let round = 0; round < 10 && !g.state.solved; round++) {
      for (const spot of g.spots()) { g.click(spot.id); if (g.state.solved) break; }
    }
    expect(g.state.solved).toBe(true);
  });
});
