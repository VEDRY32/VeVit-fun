/**
 * Reversi — kameny mezi tvým nově položeným a tvým dalším kamenem se
 * otočí na tvou barvu. Kdo nemůže táhnout, stojí; konec, když nemůže nikdo.
 */

import { createRng } from '@vevit-games/engine/core';
import { finish, searchMove, WIN, type SearchGame } from '../ai/minimax.js';

export const REVERSI_RULES_VERSION = 1;

/** 0 prázdné, 1 černý (začíná), 2 bílý. */
export interface ReversiState { board: number[]; turn: 1 | 2; passes: number }

const DIRS = [-9, -8, -7, -1, 1, 7, 8, 9];

export function initial(): ReversiState {
  const board = Array<number>(64).fill(0);
  board[27] = 2; board[28] = 1; board[35] = 1; board[36] = 2;
  return { board, turn: 1, passes: 0 };
}

const step = (i: number, d: number): number => {
  const x = i % 8;
  const j = i + d;
  if (j < 0 || j >= 64) return -1;
  const jx = j % 8;
  if (Math.abs(jx - x) > 1) return -1;
  return j;
};

export function flips(s: ReversiState, i: number, who = s.turn): number[] {
  if (s.board[i] !== 0) return [];
  const other = who === 1 ? 2 : 1;
  const out: number[] = [];
  for (const d of DIRS) {
    const line: number[] = [];
    let j = step(i, d);
    while (j >= 0 && s.board[j] === other) { line.push(j); j = step(j, d); }
    if (j >= 0 && s.board[j] === who && line.length > 0) out.push(...line);
  }
  return out;
}

export function legalMoves(s: ReversiState, who = s.turn): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if (flips(s, i, who).length > 0) out.push(i);
  return out;
}

/** Tah, nebo -1 = stát. */
export function play(s: ReversiState, i: number): ReversiState {
  const board = [...s.board];
  const next: 1 | 2 = s.turn === 1 ? 2 : 1;
  if (i < 0) return { board, turn: next, passes: s.passes + 1 };
  for (const f of flips(s, i)) board[f] = s.turn;
  board[i] = s.turn;
  return { board, turn: next, passes: 0 };
}

export const count = (s: ReversiState, who: number): number => s.board.filter((v) => v === who).length;
export const gameOver = (s: ReversiState): boolean => s.passes >= 2 || (legalMoves(s, 1).length === 0 && legalMoves(s, 2).length === 0);

const WEIGHTS = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

export const reversiSearch: SearchGame<ReversiState, number> = {
  moves: (s) => { const m = legalMoves(s); return m.length ? m : gameOver(s) ? [] : [-1]; },
  play,
  terminal: gameOver,
  evaluate(s) {
    const me = s.turn, op = me === 1 ? 2 : 1;
    if (gameOver(s)) {
      const d = count(s, me) - count(s, op);
      return d > 0 ? WIN + d : d < 0 ? -WIN + d : 0;
    }
    let v = 0;
    for (let i = 0; i < 64; i++) v += s.board[i] === me ? WEIGHTS[i]! : s.board[i] === op ? -WEIGHTS[i]! : 0;
    v += (legalMoves(s, me).length - legalMoves(s, op).length) * 8;
    return v;
  },
};

export type Level = 'lehka' | 'stredni' | 'tezka';
const DEPTH: Record<Level, number> = { lehka: 1, stredni: 3, tezka: 5 };

/** Rozmýšlení po kouskách; hra volá `next()` jednou za krok, obraz tak neškubne. */
export function* aiThink(s: ReversiState, level: Level, seed: string): Generator<void, number> {
  const rng = createRng(`reversi:${seed}:${s.board.join('')}`);
  return (yield* searchMove(reversiSearch, s, DEPTH[level], rng, level === 'lehka' ? 200 : 0)) ?? -1;
}

export const aiMove = (s: ReversiState, level: Level, seed: string): number => finish(aiThink(s, level, seed));
