/**
 * Mlýn — tři fáze: pokládání devíti kamenů, posouvání po čarách a se
 * třemi kameny skákání kamkoliv. Tři v řadě („mlýn") berou soupeři kámen;
 * kámen v mlýně se brát nesmí, pokud soupeř nemá žádný mimo mlýn.
 * Prohrává, kdo má méně než tři kameny nebo nemůže táhnout.
 */

import { createRng } from '@vevit-games/engine/core';
import { finish, searchMove, WIN, type SearchGame } from '../ai/minimax.js';

export const MLYN_RULES_VERSION = 1;

/** Souřadnice 24 bodů na mřížce 7×7: tři čtverce, osm bodů na každém. */
export const POINTS: [number, number][] = [];
for (let r = 0; r < 3; r++) {
  const a = r, b = 6 - r;
  POINTS.push([a, a], [3, a], [b, a], [b, 3], [b, b], [3, b], [a, b], [a, 3]);
}

export const NEIGHBORS: number[][] = POINTS.map((_, i) => {
  const r = Math.floor(i / 8), k = i % 8;
  const out = [r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8)];
  if (k % 2 === 1) { if (r > 0) out.push(i - 8); if (r < 2) out.push(i + 8); }
  return out;
});

export const MILLS: number[][] = [];
for (let r = 0; r < 3; r++) for (const k of [0, 2, 4, 6]) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
for (const k of [1, 3, 5, 7]) MILLS.push([k, 8 + k, 16 + k]);

export interface MlynState { board: number[]; turn: 1 | 2; hand: [number, number]; quiet: number }
/** Tah: položení (`from` −1), posun nebo skok; `remove` = sebraný kámen po mlýnu. */
export interface MlynMove { from: number; to: number; remove: number }

export function initial(): MlynState {
  return { board: Array<number>(24).fill(0), turn: 1, hand: [9, 9], quiet: 0 };
}

export const onBoard = (s: MlynState, who: number): number => s.board.filter((v) => v === who).length;
export const inMill = (board: number[], i: number): boolean => board[i] !== 0 && MILLS.some((m) => m.includes(i) && m.every((j) => board[j] === board[i]));

function removals(board: number[], victim: number): number[] {
  const theirs = board.map((v, i) => (v === victim ? i : -1)).filter((i) => i >= 0);
  const free = theirs.filter((i) => !inMill(board, i));
  return free.length ? free : theirs;
}

export function legalMoves(s: MlynState): MlynMove[] {
  const me = s.turn, op = me === 1 ? 2 : 1;
  const base: { from: number; to: number }[] = [];
  const empty = s.board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  if (s.hand[me - 1]! > 0) for (const to of empty) base.push({ from: -1, to });
  else {
    const flying = onBoard(s, me) === 3;
    s.board.forEach((v, from) => {
      if (v !== me) return;
      const targets = flying ? empty : NEIGHBORS[from]!.filter((j) => s.board[j] === 0);
      for (const to of targets) base.push({ from, to });
    });
  }
  const out: MlynMove[] = [];
  for (const b of base) {
    const board = [...s.board];
    if (b.from >= 0) board[b.from] = 0;
    board[b.to] = me;
    if (MILLS.some((m) => m.includes(b.to) && m.every((j) => board[j] === me))) {
      for (const r of removals(board, op)) out.push({ ...b, remove: r });
    } else out.push({ ...b, remove: -1 });
  }
  return out;
}

export function play(s: MlynState, m: MlynMove): MlynState {
  const board = [...s.board];
  const hand: [number, number] = [...s.hand];
  if (m.from >= 0) board[m.from] = 0; else hand[s.turn - 1]!--;
  board[m.to] = s.turn;
  if (m.remove >= 0) board[m.remove] = 0;
  return { board, hand, turn: s.turn === 1 ? 2 : 1, quiet: m.remove >= 0 ? 0 : s.quiet + 1 };
}

export const DRAW_AFTER = 80;

/** Vítěz (1/2), 0 = remíza, null = hraje se. */
export function result(s: MlynState): number | null {
  for (const who of [1, 2]) if (s.hand[who - 1] === 0 && onBoard(s, who) < 3) return who === 1 ? 2 : 1;
  if (legalMoves(s).length === 0) return s.turn === 1 ? 2 : 1;
  if (s.quiet >= DRAW_AFTER) return 0;
  return null;
}

export const mlynSearch: SearchGame<MlynState, MlynMove> = {
  moves: legalMoves,
  play,
  terminal: (s) => result(s) != null,
  evaluate(s) {
    const r = result(s);
    const me = s.turn, op = me === 1 ? 2 : 1;
    if (r != null) return r === 0 ? 0 : r === me ? WIN : -WIN;
    const material = (onBoard(s, me) + s.hand[me - 1]!) - (onBoard(s, op) + s.hand[op - 1]!);
    let twos = 0;
    for (const mill of MILLS) {
      const mine = mill.filter((j) => s.board[j] === me).length, theirs = mill.filter((j) => s.board[j] === op).length;
      if (mine === 2 && theirs === 0) twos++;
      if (theirs === 2 && mine === 0) twos--;
    }
    let mobility = 0;
    s.board.forEach((v, i) => {
      if (!v) return;
      const free = NEIGHBORS[i]!.filter((j) => s.board[j] === 0).length;
      mobility += v === me ? free : -free;
    });
    return material * 100 + twos * 12 + mobility * 3;
  },
};

export type Level = 'lehka' | 'stredni' | 'tezka';
const DEPTH: Record<Level, number> = { lehka: 1, stredni: 2, tezka: 4 };

/** Rozmýšlení po kouskách; hra volá `next()` jednou za krok, obraz tak neškubne. */
export function* aiThink(s: MlynState, level: Level, seed: string): Generator<void, MlynMove | null> {
  const rng = createRng(`mlyn:${seed}:${s.board.join('')}:${s.hand.join(',')}`);
  return yield* searchMove(mlynSearch, s, DEPTH[level], rng, level === 'lehka' ? 150 : 1);
}

export const aiMove = (s: MlynState, level: Level, seed: string): MlynMove | null => finish(aiThink(s, level, seed));
