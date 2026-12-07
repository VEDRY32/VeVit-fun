import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { COLS, EMPTY, floating, isShifted, neighbors, place, pushRow, type Grid } from '../index.js';

const empty = (rows: number): Grid => ({ cells: Array.from({ length: rows }, () => Array<number>(COLS).fill(EMPTY)), shift: 0 });

describe('Bublinář', () => {
  it('sousedství je souměrné', () => {
    const g = empty(6);
    for (let r = 0; r < 6; r++) for (let c = 0; c < COLS; c++) {
      if (isShifted(g, r) && c === COLS - 1) continue;
      for (const [nr, nc] of neighbors(g, r, c)) {
        if (nr >= 6) continue;
        expect(neighbors(g, nr, nc).some(([a, b]) => a === r && b === c)).toBe(true);
      }
    }
  });

  it('trojice praskne a visící bubliny spadnou', () => {
    const g = empty(3);
    g.cells[0]![0] = 1; g.cells[0]![1] = 1;
    g.cells[1]![0] = 2; // visí na (0,0) a (0,1)
    g.cells[2]![0] = 3; // visí na (1,0)
    const r = place(g, 0, 2, 1);
    expect(r.popped).toHaveLength(3);
    expect(r.dropped.length).toBe(2);
    expect(floating(g)).toHaveLength(0);
  });

  it('pokles stropu přidá řádek a otočí paritu', () => {
    const g = empty(2);
    g.cells[0]![3] = 1;
    pushRow(g, createRng('x'), 4);
    expect(g.cells).toHaveLength(3);
    expect(g.shift).toBe(1);
    expect(g.cells[1]![3]).toBe(1);
  });
});
