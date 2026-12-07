import { describe, expect, it } from 'vitest';
import { aiMove, initial, legalMoves, MILLS, NEIGHBORS, play, result } from '../index.js';

describe('Mlýn', () => {
  it('16 mlýnů a souměrné sousedství', () => {
    expect(MILLS).toHaveLength(16);
    NEIGHBORS.forEach((ns, i) => ns.forEach((j) => expect(NEIGHBORS[j]).toContain(i)));
  });

  it('mlýn sebere soupeři kámen', () => {
    let s = initial();
    s = play(s, { from: -1, to: 0, remove: -1 });
    s = play(s, { from: -1, to: 8, remove: -1 });
    s = play(s, { from: -1, to: 1, remove: -1 });
    s = play(s, { from: -1, to: 9, remove: -1 });
    const moves = legalMoves(s).filter((m) => m.to === 2);
    expect(moves.every((m) => m.remove >= 0)).toBe(true);
    s = play(s, moves[0]!);
    expect(s.board.filter((v) => v === 2)).toHaveLength(1);
  });

  it('kámen v mlýně se nebere, dokud jsou jiné', () => {
    const s = initial();
    s.hand = [1, 0];
    s.board[0] = 2; s.board[1] = 2; s.board[2] = 2; s.board[20] = 2;
    s.board[8] = 1; s.board[9] = 1;
    const mills = legalMoves(s).filter((m) => m.to === 10);
    expect(mills.length).toBeGreaterThan(0);
    for (const m of mills) expect(m.remove).toBe(20);
  });

  it('počítače dohrají partii', () => {
    let s = initial();
    for (let k = 0; k < 300 && result(s) == null; k++) s = play(s, aiMove(s, k % 2 ? 'lehka' : 'stredni', 'q')!);
    expect(result(s)).not.toBeNull();
  });
});
