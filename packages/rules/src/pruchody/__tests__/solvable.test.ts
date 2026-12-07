import { describe, expect, it } from 'vitest';
import { LEVELS, solve, encodeLevel, decodeLevel, emptyLevel, validateLevel } from '../index.js';

describe('úrovně Průchodů jdou vyřešit', () => {
  it.each(LEVELS.map((l, i) => [l.name, i] as const))('%s', (_, i) => {
    // Řešení existuje a bez průchodů to nejde.
    expect(solve(LEVELS[i]!).kind).toBe('reseni');
  }, 60_000);
});

describe('vlastní úrovně', () => {
  it('kód z odkazu je bezztrátový a krátký', () => {
    for (const level of LEVELS) {
      const code = encodeLevel(level.rows);
      expect(code).toMatch(/^[0-9a-z_]+$/);
      expect(code.length).toBeLessThan(level.rows.join('').length);
      expect(decodeLevel(code)?.rows).toEqual(level.rows);
    }
  });

  it('poškozený kód se odmítne', () => {
    expect(decodeLevel('')).toBeNull();
    expect(decodeLevel('20w_w<script>')).toBeNull();
    expect(decodeLevel('99w')).toBeNull();
    // Bez kuličky není úroveň platná.
    expect(decodeLevel(encodeLevel(['####', '#.C#', '####']))).toBeNull();
  });

  it('prázdná místnost je platná a bez průchodů nejde', () => {
    const rows = emptyLevel();
    expect(validateLevel({ name: '', hint: '', rows })).toEqual([]);
    expect(solve({ name: '', hint: '', rows }).kind).not.toBe('bez-pruchodu');
  }, 60_000);
});
