import { describe, expect, it } from 'vitest';
import { aiMove, count, flips, gameOver, initial, legalMoves, play } from '../index.js';

describe('Reversi', () => {
  it('na začátku má černý čtyři tahy', () => {
    expect(legalMoves(initial()).sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
  });

  it('tah otočí kámen mezi', () => {
    const s = initial();
    expect(flips(s, 19)).toEqual([27]);
    const n = play(s, 19);
    expect(count(n, 1)).toBe(4);
    expect(count(n, 2)).toBe(1);
  });

  it('počítač proti počítači dohraje partii', () => {
    let s = initial();
    for (let k = 0; k < 200 && !gameOver(s); k++) s = play(s, aiMove(s, k % 2 ? 'lehka' : 'stredni', 'x'));
    expect(gameOver(s)).toBe(true);
  });

  it('nemá-li hráč tah, stojí', () => {
    const s = initial();
    s.board = Array<number>(64).fill(1);
    s.board[0] = 0;
    s.board[62] = 2;
    s.turn = 2;
    expect(legalMoves(s)).toEqual([]);
    expect(aiMove(s, 'tezka', 'y')).toBe(-1);
  });
});
