import { describe, expect, it } from 'vitest';
import { autoPlay, createObrana, MAPS, pathCells, pointAt, WAVES } from '../index.js';

function run(map: number, play: boolean): ReturnType<typeof createObrana> {
  const g = createObrana(map);
  for (let w = 0; w < WAVES && !g.state.over; w++) {
    if (play) autoPlay(g);
    g.startWave();
    for (let t = 0; t < 60 * 600 && g.state.waveActive && !g.state.over; t++) g.step();
  }
  return g;
}

describe('Obrana věže', () => {
  it('cesta začíná u okraje a body leží na ní', () => {
    for (const m of MAPS) {
      expect(pathCells(m.path).size).toBeGreaterThan(15);
      const [x, y] = pointAt(m.path, 0.5);
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    }
  });

  it('na cestu se stavět nedá, peníze se odečtou', () => {
    const g = createObrana(0);
    expect(g.build(0, 2, 'sip')).toBe(false);
    expect(g.build(0, 0, 'sip')).toBe(true);
    expect(g.state.gold).toBe(110);
    expect(g.build(0, 0, 'sip')).toBe(false);
  });

  it('bez věží se prohraje', () => {
    expect(run(0, false).state.over).toBe('prohra');
  });

  it.each(MAPS.map((m, i) => [m.name, i] as const))('rozumná obrana ubrání mapu %s', (_, i) => {
    const g = run(i, true);
    expect({ over: g.state.over, wave: g.state.wave, lives: g.state.lives }).toMatchObject({ over: 'vyhra' });
  });
});

describe('Obrana věže — obtížnost', () => {
  it('samotní lučištníci bez vylepšení poslední vlnu neudrží', () => {
    const g = createObrana(1);
    for (let w = 0; w < WAVES && !g.state.over; w++) {
      while (g.state.towers.length < 4 && g.state.gold >= 50) {
        const free = [[1, 2], [5, 2], [9, 2], [12, 3]].find(([x, y]) => g.canBuild(x!, y!));
        if (!free || !g.build(free[0]!, free[1]!, 'sip')) break;
      }
      g.startWave();
      for (let t = 0; t < 60 * 600 && g.state.waveActive && !g.state.over; t++) g.step();
    }
    expect(g.state.over).toBe('prohra');
  });
});
