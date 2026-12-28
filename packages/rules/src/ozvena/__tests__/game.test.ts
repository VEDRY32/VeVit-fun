import { describe, expect, it } from 'vitest';
import { createOzvena, LEVELS, playSolution, type Move } from '../index.js';

const SOLUTIONS = [
  'RRR|RRRRRRDDLLLLLL',
  'LLLL|WRRRRR',
  'RR|RRRR|RRRRRRRRRR',
  'LLL|RRRRRRRRRR',
  'RR|RRRRRR|RRRRRRRDDLLLLLLL',
  'DDWWRRRR|RRRRRRWWRRR',
  'D|RRRD|RRRRRRR',
  'LLLLL|RRRRR|RRRRRDDLLLLL|RRRRRDDLLLLLDDDD',
];

describe('Ozvěna', () => {
  it('každá úroveň má start, východ a stejně dlouhé řádky', () => {
    for (const l of LEVELS) {
      expect(l.rows.join('')).toContain('S');
      expect(l.rows.join('')).toContain('E');
      expect(new Set(l.rows.map((r) => r.length)).size).toBe(1);
    }
  });

  it.each(LEVELS.map((l, i) => [l.name, i] as const))('úroveň %s má řešení', (_, i) => {
    expect(playSolution(i, SOLUTIONS[i]!)).toBe(true);
  });

  it('bez ozvěny se první úroveň vyřešit nedá', () => {
    expect(playSolution(0, 'RRRRRRDDLLLLLL')).toBe(false);
  });
});

describe('Ozvěna — ozvěny jsou nutné', () => {
  it('bez ozvěn se žádná úroveň vyřešit nedá', () => {
    for (let i = 0; i < LEVELS.length; i++) {
      // Poslední pokus každého řešení zahraný sám, bez předchozích smyček.
      const last = SOLUTIONS[i]!.split('|').pop()!;
      expect(playSolution(i, last)).toBe(false);
    }
  });
});

describe('Ozvěna — převinutí a mazání', () => {
  it('převinutí vrátí přesně stav před tahem, i s ozvěnami', () => {
    SOLUTIONS.forEach((solution, i) => {
      const g = createOzvena(i);
      for (const ch of solution) {
        if (ch === '|') { g.endLoop(); continue; }
        const before = JSON.stringify([g.state.player, g.state.tick, g.state.echoes.map((e) => e.pos)]);
        if (g.act(ch as Move) === 'vyhra') break;
        expect(g.rewind()).toBe(true);
        expect(JSON.stringify([g.state.player, g.state.tick, g.state.echoes.map((e) => e.pos)])).toBe(before);
        g.act(ch as Move);
      }
      expect(g.state.won).toBe(true);
    });
  });

  it('jde smazat libovolnou ozvěnu a zbylé se přehrají dál', () => {
    const g = createOzvena(2);
    for (const ch of 'RR|RRRR|') { if (ch === '|') g.endLoop(); else g.act(ch as Move); }
    g.removeEcho(0);
    expect(g.state.echoes).toHaveLength(1);
    expect(g.state.echoes[0]!.moves).toHaveLength(4);
    expect(g.state.tick).toBe(0);
  });
});
