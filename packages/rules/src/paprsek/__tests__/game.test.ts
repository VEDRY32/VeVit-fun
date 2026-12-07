import { describe, expect, it } from 'vitest';
import { createPaprsek, generatePaprsek, isSolved, reflect, PAPRSEK_LEVELS } from '../index.js';

describe('Paprsek', () => {
  it('odraz od zrcadel', () => {
    expect(reflect(0, true)).toBe(3); // doprava o „/" → nahoru
    expect(reflect(0, false)).toBe(1); // doprava o „\" → dolů
    expect(reflect(reflect(2, true), true)).toBe(2);
  });

  it.each(Array.from({ length: PAPRSEK_LEVELS }, (_, i) => i))('úroveň %i je zamíchaná a jde vyřešit', (i) => {
    const level = generatePaprsek('kampan', i);
    expect(isSolved(level)).toBe(false);
    level.cells.forEach((p, k) => { if (p.kind === 'mirror' || p.kind === 'splitter') p.slash = level.solution[k]!; });
    expect(isSolved(level)).toBe(true);
  });

  it('otočení zrcadel podle vzoru hru vyřeší', () => {
    const g = createPaprsek('kampan', 3);
    g.level.cells.forEach((p, k) => { if ((p.kind === 'mirror' || p.kind === 'splitter') && p.slash !== g.level.solution[k]) g.toggle(k); });
    expect(g.solved()).toBe(true);
    expect(g.clicks).toBe(g.minClicks());
  });
});
