import { describe, expect, it } from 'vitest';
import { LEVELS, playSolution } from '../index.js';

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
