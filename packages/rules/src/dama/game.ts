/**
 * Dáma podle českých pravidel.
 *
 * Kameny táhnou šikmo o pole vpřed a berou jen vpřed. Dáma je „létající":
 * táhne i bere přes libovolně dlouhou úhlopříčku. Braní je povinné a
 * pokračuje, dokud je co brát; může-li brát dáma, musí brát dáma.
 * Kámen, který dojde na poslední řadu, se na konci tahu mění v dámu.
 */

import { createRng } from '@vevit-games/engine/core';
import { finish, searchMove, WIN, type SearchGame } from '../ai/minimax.js';

export const DAMA_RULES_VERSION = 2;

/** 1 bílý kámen, 2 bílá dáma, -1 černý kámen, -2 černá dáma. Bílý hraje zdola nahoru. */
export interface DamaState { board: number[]; turn: 1 | -1; quiet: number }
export interface DamaMove { path: number[]; captured: number[] }

export function initial(): DamaState {
  const board = Array<number>(64).fill(0);
  for (let i = 0; i < 64; i++) {
    const x = i % 8, y = Math.floor(i / 8);
    if ((x + y) % 2 === 1) {
      if (y < 3) board[i] = -1;
      if (y > 4) board[i] = 1;
    }
  }
  return { board, turn: 1, quiet: 0 };
}

const DIAG: [number, number][] = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const at = (x: number, y: number): number => (x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x);

function captures(board: number[], from: number, piece: number, taken: number[]): DamaMove[] {
  const side = Math.sign(piece);
  const king = Math.abs(piece) === 2;
  const fx = from % 8, fy = Math.floor(from / 8);
  const out: DamaMove[] = [];
  for (const [dx, dy] of DIAG) {
    if (!king && dy !== -side) continue; // kámen bere jen vpřed (bílý nahoru = dy −1)
    let x = fx + dx, y = fy + dy;
    if (king) while (at(x, y) >= 0 && board[at(x, y)] === 0) { x += dx; y += dy; }
    const over = at(x, y);
    if (over < 0 || Math.sign(board[over]!) !== -side || taken.includes(over)) continue;
    let lx = x + dx, ly = y + dy;
    const landings: number[] = [];
    while (at(lx, ly) >= 0 && board[at(lx, ly)] === 0) {
      landings.push(at(lx, ly));
      if (!king) break;
      lx += dx; ly += dy;
    }
    for (const land of landings) {
      const b2 = [...board];
      b2[from] = 0;
      b2[land] = piece;
      const more = captures(b2, land, piece, [...taken, over]);
      if (more.length === 0) out.push({ path: [from, land], captured: [over] });
      else for (const m of more) out.push({ path: [from, ...m.path], captured: [over, ...m.captured] });
    }
  }
  return out;
}

export function legalMoves(s: DamaState): DamaMove[] {
  const kingCaps: DamaMove[] = [];
  const manCaps: DamaMove[] = [];
  const quiet: DamaMove[] = [];
  s.board.forEach((piece, i) => {
    if (Math.sign(piece) !== s.turn) return;
    const caps = captures(s.board, i, piece, []);
    if (Math.abs(piece) === 2) kingCaps.push(...caps); else manCaps.push(...caps);
    const x = i % 8, y = Math.floor(i / 8);
    for (const [dx, dy] of DIAG) {
      if (Math.abs(piece) === 1 && dy !== -s.turn) continue;
      let k = 1;
      for (;;) {
        const j = at(x + dx * k, y + dy * k);
        if (j < 0 || s.board[j] !== 0) break;
        quiet.push({ path: [i, j], captured: [] });
        if (Math.abs(piece) === 1) break;
        k++;
      }
    }
  });
  if (kingCaps.length) return kingCaps;
  if (manCaps.length) return manCaps;
  return quiet;
}

export function play(s: DamaState, m: DamaMove): DamaState {
  const board = [...s.board];
  const from = m.path[0]!, to = m.path[m.path.length - 1]!;
  let piece = board[from]!;
  board[from] = 0;
  for (const c of m.captured) board[c] = 0;
  const row = Math.floor(to / 8);
  if (Math.abs(piece) === 1 && ((piece > 0 && row === 0) || (piece < 0 && row === 7))) piece *= 2;
  board[to] = piece;
  return { board, turn: s.turn === 1 ? -1 : 1, quiet: m.captured.length ? 0 : s.quiet + 1 };
}

export const DRAW_AFTER = 50;
export function result(s: DamaState): 1 | -1 | 0 | null {
  if (legalMoves(s).length === 0) return s.turn === 1 ? -1 : 1;
  if (s.quiet >= DRAW_AFTER) return 0;
  return null;
}

export const damaSearch: SearchGame<DamaState, DamaMove> = {
  moves: legalMoves,
  play,
  terminal: (s) => result(s) != null,
  // Povinné braní se musí dohrát, jinak počítač nabídne kámen těsně za obzorem.
  unsettled: (s) => (legalMoves(s)[0]?.captured.length ?? 0) > 0,
  evaluate(s) {
    const r = result(s);
    if (r != null) return r === 0 ? 0 : r === s.turn ? WIN : -WIN;
    let v = 0;
    s.board.forEach((p, i) => {
      if (!p) return;
      const y = Math.floor(i / 8), x = i % 8;
      let val = Math.abs(p) === 2 ? 320 : 100 + (p > 0 ? 7 - y : y) * 4;
      if (x === 0 || x === 7) val += 6;
      v += Math.sign(p) === s.turn ? val : -val;
    });
    return v;
  },
};

export type Level = 'lehka' | 'stredni' | 'tezka';
const DEPTH: Record<Level, number> = { lehka: 1, stredni: 3, tezka: 5 };

/** Rozmýšlení po kouskách; hra volá `next()` jednou za krok, obraz tak neškubne. */
export function* aiThink(s: DamaState, level: Level, seed: string): Generator<void, DamaMove | null> {
  const rng = createRng(`dama:${seed}:${s.board.join('')}`);
  return yield* searchMove(damaSearch, s, DEPTH[level], rng, level === 'lehka' ? 120 : 2);
}

export const aiMove = (s: DamaState, level: Level, seed: string): DamaMove | null => finish(aiThink(s, level, seed));
