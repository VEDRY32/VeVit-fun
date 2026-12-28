import { describe, expect, it } from 'vitest';
import { createGolf, createField, find, heightAt, HOLES, MAX_STROKES, simulate, trace, type Golf } from '../index.js';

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
      if ('#=~ '.includes(rows[nz]![nx]!) || d[nz]![nx]! <= d[z]![x]! + 1) continue;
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

describe('minigolf — fyzika', () => {
  /** Kulička na dlouhé rovné jamce; vrací, kam a za jak dlouho dojela. */
  const run = (setup: (g: Golf) => void, hole = 0): { g: Golf; seen: string[]; ticks: number } => {
    const g = createGolf(hole), seen: string[] = [];
    g.shoot(0, 0.05);
    setup(g);
    let ticks = 0;
    while (g.state.moving && ticks < 2000) { seen.push(...g.step()); ticks++; }
    return { g, seen, ticks };
  };

  it('valivý odpor je stálý: dvojnásobná rychlost dojede zhruba čtyřikrát dál', () => {
    const far = (v: number): number => { const { g } = run((q) => { q.state.ball = { x: 1.3, z: 5.5, vx: v, vz: 0, y: 0, vy: 0 }; }); return g.state.ball.x - 1.3; };
    const ratio = far(0.1) / far(0.05);
    expect(ratio).toBeGreaterThan(3.4);
    expect(ratio).toBeLessThan(4.1);
  });

  it('pomalá kulička do jamky spadne, rychlá ji přeskočí', () => {
    const at = (v: number, off = 0): string[] => run((q) => { q.state.ball = { x: 3.5 + off, z: 2.6, vx: 0, vz: -v, y: 0, vy: 0 }; }).seen;
    expect(at(0.09)).toContain('jamka');
    expect(at(0.33)[0]).toBe('okraj');
  });

  it('kulička, která jamku lízne krajem, se stočí a jede dál', () => {
    const { g, seen } = run((q) => { q.state.ball = { x: 3.5 + 0.2, z: 2.6, vx: 0, vz: -0.16, y: 0, vy: 0 }; });
    expect(seen).toContain('okraj');
    expect(g.state.inHole || Math.abs(g.state.ball.x - 3.7) > 0.05).toBe(true);
  });

  it('kámen odráží hůř než dřevo a guma nejlíp', () => {
    const back = (rows: string[]): number => {
      const g = createGolf(0);
      g.shoot(0, 0.05);
      g.state.rows = rows; g.state.field = createField(rows);
      g.state.ball = { x: 2.2, z: 1.5, vx: 0.12, vz: 0, y: 0, vy: 0 };
      for (let t = 0; t < 60; t++) if (g.step().some((e) => e !== 'stop')) return Math.abs(g.state.ball.vx);
      return -1;
    };
    const wall = (ch: string): string[] => ['######', `#...${ch}#`, '#....#', '#O...#', '######'];
    expect(back(wall('='))).toBeLessThan(back(wall('#')));
    expect(back(wall('#'))).toBeLessThan(back(wall('b')));
  });

  it('svah má opravdovou výšku: kulička puštěná shora se výš už nedostane', () => {
    const rows = HOLES[4]!.rows, f = createField(rows);
    expect(heightAt(f, 3.1, 2.5)).toBeGreaterThan(heightAt(f, 7.9, 2.5) + 0.2);
    const { g } = run((q) => { q.state.ball = { x: 3.6, z: 2.5, vx: 0.001, vz: 0, y: 0, vy: 0 }; }, 4);
    expect(g.state.ball.x).toBeGreaterThan(5);
    expect(heightAt(f, g.state.ball.x, g.state.ball.z)).toBeLessThan(heightAt(f, 3.6, 2.5));
  });

  it('každá rána se sama zastaví a kulička nikdy neskončí ve zdi', () => {
    HOLES.forEach((hole, i) => {
      for (let a = 0; a < 24; a++) for (const p of [0.3, 1]) {
        const g = createGolf(i);
        g.shoot((a / 24) * Math.PI * 2 + 0.05, p);
        let t = 0;
        while (g.state.moving && t < 1400) { g.step(); t++; }
        expect(t, hole.name).toBeLessThan(1400);
        expect('#= ~').not.toContain(g.state.rows[Math.floor(g.state.ball.z)]![Math.floor(g.state.ball.x)]!);
      }
    });
  });

  it('předpověď dráhy sedí se skutečným úderem', () => {
    const g = createGolf(2), path = trace(g.state, -1.2, 0.5);
    g.shoot(-1.2, 0.5);
    for (let t = 1; t < path.length; t++) {
      g.step();
      expect(g.state.ball.x).toBeCloseTo(path[t]!.x, 9);
      expect(g.state.ball.z).toBeCloseTo(path[t]!.z, 9);
    }
  });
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
