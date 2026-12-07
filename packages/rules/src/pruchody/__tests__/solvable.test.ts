import { describe, expect, it } from 'vitest';
import { createPruchody, LEVELS, TILE } from '../index.js';

/** Všechna možná ústí průchodů v úrovni (dlaždice + strana jako bod pro `place`). */
function mouths(level: number): [number, number][] {
  const g = createPruchody('x', level);
  const out: [number, number][] = [];
  const { width, height } = g.state;
  for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) {
    if (g.charAt(tx, ty) !== '#') continue;
    for (const [px, py] of [[TILE / 2, 1], [TILE / 2, TILE - 1], [1, TILE / 2], [TILE - 1, TILE / 2]] as const) {
      const probe = createPruchody('x', level);
      if (probe.place(0, tx * TILE + px, ty * TILE + py)) out.push([tx * TILE + px, ty * TILE + py]);
    }
  }
  return out;
}

/** Projde všechny dvojice ústí a vrátí, kolik jich úroveň vyřeší. */
export function solutions(level: number, limit = Infinity): number {
  const m = mouths(level);
  let found = 0;
  for (let i = 0; i < m.length && found < limit; i++) for (let j = 0; j < m.length && found < limit; j++) {
    if (i === j) continue;
    const g = createPruchody('x', level);
    if (!g.place(0, ...m[i]!) || !g.place(1, ...m[j]!)) continue;
    g.release();
    for (let t = 0; t < 900 && !g.state.levelDone && g.state.released; t++) g.step();
    if (g.state.levelDone) found++;
  }
  return found;
}

describe('úrovně Průchodů jdou vyřešit', () => {
  it.each(LEVELS.map((l, i) => [l.name, i] as const))('%s', (_, i) => {
    expect(solutions(i, 1)).toBe(1);
    // A bez průchodů ne.
    const g = createPruchody('x', i);
    g.release();
    for (let t = 0; t < 900 && !g.state.levelDone; t++) g.step();
    expect(g.state.levelDone).toBe(false);
  }, 60_000);
});
