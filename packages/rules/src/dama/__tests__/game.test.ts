import { describe, expect, it } from 'vitest';
import { aiMove, initial, legalMoves, play, result, type DamaState } from '../index.js';

const empty = (turn: 1 | -1 = 1): DamaState => ({ board: Array<number>(64).fill(0), turn, quiet: 0 });
const sq = (x: number, y: number): number => y * 8 + x;

describe('Dáma', () => {
  it('na začátku má bílý 7 tahů', () => {
    expect(legalMoves(initial())).toHaveLength(7);
  });

  it('braní je povinné a kámen bere jen vpřed', () => {
    const s = empty();
    s.board[sq(3, 4)] = 1;
    s.board[sq(4, 3)] = -1; // vpřed vpravo — lze brát
    s.board[sq(2, 5)] = -1; // vzad vlevo — kámen brát nesmí
    const moves = legalMoves(s);
    expect(moves).toHaveLength(1);
    expect(moves[0]!.captured).toEqual([sq(4, 3)]);
  });

  it('vícenásobné braní pokračuje', () => {
    const s = empty();
    s.board[sq(1, 6)] = 1;
    s.board[sq(2, 5)] = -1;
    s.board[sq(4, 3)] = -1;
    const [m] = legalMoves(s);
    expect(m!.captured).toHaveLength(2);
    expect(m!.path[m!.path.length - 1]).toBe(sq(5, 2));
  });

  it('dáma létá a bere na dálku; má přednost před kamenem', () => {
    const s = empty();
    s.board[sq(0, 7)] = 2;
    s.board[sq(4, 3)] = -1;
    s.board[sq(6, 6)] = 1;
    s.board[sq(5, 5)] = -1;
    const moves = legalMoves(s);
    expect(moves.every((m) => m.path[0] === sq(0, 7))).toBe(true);
    expect(moves.map((m) => m.path[1]).sort((a, b) => a! - b!)).toEqual([sq(7, 0), sq(6, 1), sq(5, 2)].sort((a, b) => a - b));
  });

  it('kámen na poslední řadě se mění v dámu', () => {
    const s = empty();
    s.board[sq(2, 1)] = 1;
    const n = play(s, { path: [sq(2, 1), sq(1, 0)], captured: [] });
    expect(n.board[sq(1, 0)]).toBe(2);
  });

  it('počítače dohrají partii', () => {
    let s = initial();
    for (let k = 0; k < 400 && result(s) == null; k++) s = play(s, aiMove(s, k % 2 ? 'lehka' : 'stredni', 'p')!);
    expect(result(s)).not.toBeNull();
  });
});
