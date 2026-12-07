import { describe, expect, it } from 'vitest';
import { createNaklon, LEVELS, validateLevel, goalReachable } from '../index.js';
import { BIT } from '../../input-bits.js';

describe('úrovně Náklonu', () => {
  it.each(LEVELS.map((l) => [l.name, l] as const))('%s má správný tvar a dosažitelný cíl', (_name, level) => {
    expect(validateLevel(level)).toEqual([]);
    expect(goalReachable(level)).toBe(true);
  });
});

describe('fyzika', () => {
  it('bez náklonu kulička stojí', () => {
    const g = createNaklon('x');
    const { x, y } = g.state.ball;
    for (let i = 0; i < 60; i++) g.step(0);
    expect(g.state.ball.x).toBeCloseTo(x);
    expect(g.state.ball.y).toBeCloseTo(y);
  });

  it('náklon doprava rozjede kuličku doprava a zeď ji zastaví', () => {
    const g = createNaklon('x');
    for (let i = 0; i < 400; i++) g.step(BIT.right);
    expect(g.state.ball.x).toBeGreaterThan(5);
    expect(g.state.ball.x).toBeLessThanOrEqual(g.state.width - 1 - 0.29);
  });

  it('kulička v díře spadne a vezme život', () => {
    const g = createNaklon('x', 2);
    g.state.ball.x = 2.5;
    g.state.ball.y = 3.5;
    g.step(0);
    expect(g.state.falling).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) g.step(0);
    expect(g.state.lives).toBe(2);
  });

  it('cíl dokončí úroveň a načte další', () => {
    const g = createNaklon('x', 0);
    const y = g.state.rows.findIndex((r) => r.includes('o'));
    g.state.ball.x = g.state.rows[y]!.indexOf('o') + 0.5;
    g.state.ball.y = y + 0.5;
    g.step(0);
    expect(g.state.levelDone).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) g.step(0);
    expect(g.state.level).toBe(1);
  });

  it('drahokam přidá body', () => {
    const g = createNaklon('x', 0);
    const y = g.state.rows.findIndex((r) => r.includes('*'));
    g.state.ball.x = g.state.rows[y]!.indexOf('*') + 0.5;
    g.state.ball.y = y + 0.5;
    g.step(0);
    expect(g.state.gemsTaken).toBe(1);
    expect(g.state.score).toBe(100);
  });

  it('dohraje se první úroveň jednoduchým řízením', () => {
    const g = createNaklon('x', 0);
    // diagonálně dolů doprava — cíl je v protějším rohu
    for (let i = 0; i < 1200 && g.state.level === 0; i++) g.step(BIT.right | BIT.down);
    expect(g.state.level).toBe(1);
  });

  it('stejné vstupy dají stejný průběh', () => {
    const run = (): number[] => {
      const g = createNaklon('x', 3);
      const masks = [BIT.right, BIT.down, BIT.left, BIT.up, 0];
      for (let i = 0; i < 900; i++) g.step(masks[Math.floor(i / 37) % masks.length]!);
      return [g.state.ball.x, g.state.ball.y, g.state.lives];
    };
    expect(run()).toEqual(run());
  });
});
