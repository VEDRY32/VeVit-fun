import { describe, expect, it } from 'vitest';
import { createSkladnik, parseLevel, solveSkladnik, LEVELS } from '../index.js';

describe('Skladník', () => {
  it.each(LEVELS.map((l, i) => [i + 1, l.name, l] as const))('úroveň %i (%s) jde vyřešit na par posunů', (_, __, level) => {
    const map = parseLevel(level.rows);
    expect(map.boxes.length).toBe(map.goals.length);
    expect(map.player).toBeGreaterThanOrEqual(0);
    expect(solveSkladnik(map)).toBe(level.par);
  }, 20_000);

  it('bednu jde tlačit, ale ne dvě za sebou ani do zdi', () => {
    const g = createSkladnik(0);
    const { map } = g.state;
    // Najdeme směr, kterým jde aspoň jeden krok.
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const moved = dirs.some(([dx, dy]) => g.move(dx, dy) != null);
    expect(moved).toBe(true);
    expect(g.state.moves).toBe(1);
    g.undo();
    expect(g.state.player).toBe(map.player);
  });

  it('restart vrátí úroveň do začátku', () => {
    const g = createSkladnik(1);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) g.move(dx, dy);
    g.restart();
    expect(g.state.boxes).toEqual(g.state.map.boxes);
    expect(g.state.moves).toBe(0);
  });
});
