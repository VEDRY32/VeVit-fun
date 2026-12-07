import { describe, expect, it } from 'vitest';
import { createRytmoskok, TICKS_PER_BEAT } from '../index.js';

/** Bot skáče na každou dobu, za kterou je překážka (osten / díra). */
function play(offsetTicks: number, bars: number) {
  const g = createRytmoskok('test');
  const pressAt = new Set<number>();
  let hits = 0;
  for (let t = 0; t < bars * 4 * TICKS_PER_BEAT && !g.state.over; t++) {
    for (const o of g.state.obstacles) if (o.kind !== 3) pressAt.add(Math.round((o.beat - 0.5) * TICKS_PER_BEAT + offsetTicks));
    const ev = g.step(pressAt.has(g.state.tick + 1));
    hits += ev.filter((e) => e.type === 'naraz').length;
  }
  return { hits, g };
}

describe('Rytmoskok', () => {
  it('skoky přesně na dobu projdou bez nárazu i v nejtěžších taktech', () => {
    const { hits, g } = play(0, 60);
    expect(hits).toBe(0);
    expect(g.state.perfect).toBeGreaterThan(100);
  });

  it('mírně opožděné skoky (4 snímky) ještě projdou', () => {
    expect(play(4, 40).hits).toBe(0);
  });

  it('úplně mimo rytmus to nejde', () => {
    expect(play(12, 40).hits).toBeGreaterThan(0);
  });

  it('kdo neskáče, přijde o životy', () => {
    const g = createRytmoskok('x');
    for (let t = 0; t < 4000 && !g.state.over; t++) g.step(false);
    expect(g.state.over).toBe(true);
  });
});
