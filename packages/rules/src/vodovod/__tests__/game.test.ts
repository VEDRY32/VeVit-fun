import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { createVodovod, type VodovodGame, generateLevel, levelSpec, rotateMask, N, E, S, W } from '../index.js';

/** Otočí dílky do řešení (hledá rotaci, která dá stejnou masku). */
function solve(game: ReturnType<typeof createVodovod>, solution: number[]): void {
  solution.forEach((target, i) => {
    if (target === 0) return;
    for (let k = 0; k < 4 && game.state.tiles[i] !== target; k++) game.rotate(i);
  });
}

describe('Vodovod', () => {
  it('rotace dílku po směru hodin', () => {
    expect(rotateMask(N | E)).toBe(E | S);
    expect(rotateMask(W | N)).toBe(N | E);
    expect(rotateMask(rotateMask(N | S))).toBe(N | S);
  });

  it('cesta v úrovni vede od přítoku k odtoku po sousedních polích', () => {
    for (let l = 0; l < 8; l++) {
      const spec = levelSpec(l);
      const lvl = generateLevel(createRng(`t${l}`), spec);
      expect(lvl.path[0]).toBe(lvl.sourceRow * spec.width);
      expect(lvl.path[lvl.path.length - 1]).toBe(lvl.drainRow * spec.width + spec.width - 1);
      expect(new Set(lvl.path).size).toBe(lvl.path.length);
      for (let k = 1; k < lvl.path.length; k++) {
        const a = lvl.path[k - 1]!, b = lvl.path[k]!;
        const d = Math.abs((a % spec.width) - (b % spec.width)) + Math.abs(Math.floor(a / spec.width) - Math.floor(b / spec.width));
        expect(d).toBe(1);
      }
    }
  });

  it('správně otočená cesta dovede vodu do odtoku a otevře další úroveň', () => {
    const game = createVodovod('sloz');
    // Úroveň znovu vygenerujeme stejným generátorem, ať známe řešení.
    const lvl = generateLevel(createRng('vodovod:sloz'), levelSpec(0));
    expect(game.state.tiles.length).toBe(lvl.tiles.length);
    solve(game, lvl.solution);
    game.hurry();
    for (let i = 0; i < 2000 && game.state.level === 0 && !game.state.over; i++) game.step();
    expect(game.state.over).toBe(false);
    expect(game.state.level).toBe(1);
    expect(game.state.score).toBeGreaterThan(200);
  });

  it('nenavazující dílek znamená únik a konec', () => {
    const game = createVodovod('unik');
    game.hurry();
    for (let i = 0; i < 3000 && !game.state.over; i++) game.step();
    expect(game.state.over).toBe(true);
    expect(game.state.leak).toBeGreaterThanOrEqual(0);
  });

  it('dílek s vodou už otočit nejde', () => {
    const game = createVodovod('mokro');
    const lvl = generateLevel(createRng('vodovod:mokro'), levelSpec(0));
    solve(game, lvl.solution);
    game.hurry();
    for (let i = 0; i < 20; i++) game.step();
    const first = lvl.path[0]!;
    expect(game.wet(first)).toBe(true);
    expect(game.rotate(first)).toBe(false);
  });
});

describe('hotová trasa', () => {
  /** Otáčí první dílek, na kterém se trasa láme, dokud nedojde k odtoku. */
  const connect = (game: VodovodGame): boolean => {
    const visit = (depth: number): boolean => {
      const at = game.trace();
      if (at.complete) return true;
      if (depth > 60) return false;
      for (let k = 0; k < 4; k++) {
        game.rotate(at.stop);
        const next = game.trace();
        if ((next.complete || next.steps > at.steps) && visit(depth + 1)) return true;
      }
      return false;
    };
    return visit(0);
  };

  it('trace pozná trasu až k odtoku a voda na ní nevyteče', () => {
    const game = createVodovod('trasa');
    expect(game.trace().complete).toBe(false);
    expect(connect(game)).toBe(true);
    game.state.countdown = 0;
    let steps = 0;
    while (game.state.levelDone === 0 && !game.state.over && steps++ < 5000) game.step();
    expect(game.state.over).toBe(false);
    expect(game.state.levelDone).toBeGreaterThan(0);
  });
});
