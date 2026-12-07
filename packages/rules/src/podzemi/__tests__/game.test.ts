import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { bfs, createPodzemi, DIRS, generateFloor, type Action } from '../index.js';

describe('Podzemí', () => {
  it('schody jsou ze startu dosažitelné', () => {
    for (let f = 1; f < 12; f++) {
      const g = generateFloor(createRng(`t${f}`), f);
      const d = bfs(g.map, g.start[0], g.start[1]);
      expect(d[g.stairs[1] * g.map[0]!.length + g.stairs[0]]).toBeGreaterThan(0);
    }
  });

  it('hráč, který jde po nejkratší cestě a bojuje, sestoupí aspoň o patro', () => {
    const p = createPodzemi('beh');
    const s = p.state;
    for (let k = 0; k < 400 && s.floor < 2 && !s.over; k++) {
      // Cíl: schody; tah směrem, který zkracuje vzdálenost.
      let sx = 0, sy = 0;
      s.map.forEach((row, y) => { const x = row.indexOf('>'); if (x >= 0) { sx = x; sy = y; } });
      const d = bfs(s.map, sx, sy);
      const opts = DIRS.map(([dx, dy], i) => ({ i, v: d[(s.py + dy) * s.w + s.px + dx] ?? -1 })).filter((o) => o.v >= 0);
      const best = opts.sort((a, b) => a.v - b.v)[0]!;
      while (s.dir !== best.i) p.act('otocP');
      p.act('vpred' as Action);
    }
    expect(s.floor).toBeGreaterThanOrEqual(2);
  });

  it('útok ubírá příšeře životy', () => {
    const p = createPodzemi('boj');
    const s = p.state;
    const m = s.monsters[0]!;
    s.px = m.x; s.py = m.y - 1;
    if (s.map[s.py]![s.px] === '#') s.map[s.py] = s.map[s.py]!.slice(0, s.px) + '.' + s.map[s.py]!.slice(s.px + 1);
    s.dir = 2;
    const hp = m.hp;
    const ev = p.act('vpred');
    expect(ev[0]?.type).toBe('utok');
    expect(m.hp < hp || !s.monsters.includes(m)).toBe(true);
  });
});
