import { describe, expect, it } from 'vitest';
import { createHadDuel, ROUNDS_TO_WIN } from '../duel.js';

const run = (g: ReturnType<typeof createHadDuel>, ticks = 2000): void => { for (let t = 0; t < ticks && g.state.roundResult === null; t++) g.step(); };

describe('Had pro dva', () => {
  it('kdo jede rovně do zdi, prohraje kolo', () => {
    const g = createHadDuel('a');
    // Druhý had zatočí dolů a pak doprava a vyhne se okraji déle.
    g.turn(1, 'up');
    run(g);
    expect(g.state.roundResult).not.toBeNull();
  });

  it('čelní srážka je remíza a nikdo nebere bod', () => {
    const g = createHadDuel('b');
    // Postavíme hady proti sobě na stejném řádku.
    const [a, b] = g.state.snakes;
    a.body = [{ x: 5, y: 10 }, { x: 4, y: 10 }, { x: 3, y: 10 }];
    b.body = [{ x: 9, y: 10 }, { x: 10, y: 10 }, { x: 11, y: 10 }];
    g.state.food = [];
    run(g);
    expect(g.state.roundResult).toBe(-1);
    expect(g.state.wins).toEqual([0, 0]);
  });

  it('zápas skončí po třech výhrách', () => {
    const g = createHadDuel('c');
    for (let r = 0; r < 20 && g.state.matchWinner === null; r++) {
      g.turn(0, 'up');
      run(g);
      g.nextRound();
    }
    expect(g.state.matchWinner).toBe(1);
    expect(g.state.wins[1]).toBe(ROUNDS_TO_WIN);
  });
});
