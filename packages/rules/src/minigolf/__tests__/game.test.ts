import { describe, expect, it } from 'vitest';
import { createGolf, find, HOLES, MAX_STROKES, simulate, type Golf } from '../index.js';

/** Vzdálenost k jamce po trávě (BFS přes průchozí pole). */
function distances(rows: string[]): number[][] {
  const h = rows.length, w = rows[0]!.length;
  const d = rows.map((r) => [...r].map(() => Infinity));
  const o = find(rows, 'O');
  const q: [number, number][] = [[Math.floor(o.x), Math.floor(o.z)]];
  d[q[0]![1]]![q[0]![0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i]!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx!, nz = z + dz!;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      if ('#~ '.includes(rows[nz]![nx]!) || d[nz]![nx]! <= d[z]![x]! + 1) continue;
      d[nz]![nx] = d[z]![x]! + 1;
      q.push([nx, nz]);
    }
  }
  return d;
}

function clone(g: Golf, hole: number): Golf {
  const c = createGolf(hole);
  c.state.ball = { ...g.state.ball };
  c.state.strokes = g.state.strokes;
  return c;
}

describe('Minigolf', () => {
  it('každá jamka má start a jamku a je obehnaná', () => {
    for (const h of HOLES) {
      expect(h.rows.join('')).toContain('S');
      expect(h.rows.join('')).toContain('O');
      expect(new Set(h.rows.map((r) => r.length)).size).toBe(1);
    }
  });

  it.each(HOLES.map((h, i) => [h.name, i] as const))('jamka %s jde zahrát hladovým hráčem', (_, i) => {
    const golf = createGolf(i);
    const dist = distances(golf.state.rows);
    for (let stroke = 0; stroke < 7 && !golf.state.inHole; stroke++) {
      let best: [number, number] = [0, 0.5];
      let bestScore = Infinity;
      for (let a = 0; a < 48; a++) for (const p of [0.15, 0.3, 0.45, 0.6, 0.8, 1]) {
        const g = clone(golf, i);
        const angle = (a / 48) * Math.PI * 2;
        const ev = simulate(g, angle, p);
        const b = g.state.ball;
        const score = g.state.inHole ? -1 : ev.includes('voda') ? 999 : dist[Math.floor(b.z)]![Math.floor(b.x)]! + Math.hypot(b.x - find(g.state.rows, 'O').x, b.z - find(g.state.rows, 'O').z) * 0.1;
        if (score < bestScore) { bestScore = score; best = [angle, p]; }
      }
      simulate(golf, best[0], best[1]);
    }
    expect(golf.state.inHole).toBe(true);
    expect(golf.state.strokes).toBeLessThanOrEqual(HOLES[i]!.par + 2);
  }, 60_000);
});

describe('minigolf — strop ran ve vodě', () => {
  it('kdo pořád střílí do vody, skončí jamku na stropu ran', () => {
    let checked = 0;
    HOLES.forEach((hole, index) => {
      if (!hole.rows.some((row) => row.includes('~'))) return;
      const golf = createGolf(index);
      // Najdeme ránu, která končí ve vodě.
      let shot: [number, number] | null = null;
      for (let a = 0; a < 48 && !shot; a++) for (const p of [0.4, 0.7, 1]) {
        const probe = createGolf(index);
        if (simulate(probe, (a / 48) * Math.PI * 2, p).includes('voda')) { shot = [(a / 48) * Math.PI * 2, p]; break; }
      }
      if (!shot) return;
      let shots = 0;
      while (!golf.state.inHole && shots < 50) { simulate(golf, ...shot); shots++; }
      expect(golf.state.strokes).toBeLessThanOrEqual(MAX_STROKES + 1);
      expect(golf.state.card[index]).toBe(MAX_STROKES + 1);
      checked++;
    });
    expect(checked).toBeGreaterThan(0);
  });
});
