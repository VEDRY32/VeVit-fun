import { describe, expect, it } from 'vitest';
import { LEVELS, simulate, straight } from '../index.js';

type L = [number, number, number, number];
const SOLUTIONS: L[][] = [
  [[277, 163, 107, 89]],
  [[285, 271, 641, 333]],
  [[456, 300, 76, 217]],
  [[411, 299, 373, 272]],
  [[614, 201, 638, 321]],
  [[4, 124, 351, 157]],
  [[461, 280, 468, 320]],
  [[43, 162, 101, 165]],
];

describe('Čára', () => {
  it.each(LEVELS.map((l, i) => [l.name, i] as const))('úroveň %s má řešení', (_, i) => {
    const r = simulate(i, SOLUTIONS[i]!.map((s) => straight(...s)));
    expect({ ...r, i }).toMatchObject({ result: 'vyhra', drawn: SOLUTIONS[i]!.length });
  });

  it('bez kreslení se žádná úroveň nevyřeší', () => {
    LEVELS.forEach((_, i) => expect(simulate(i, []).result).toBe('prohra'));
  });
});
