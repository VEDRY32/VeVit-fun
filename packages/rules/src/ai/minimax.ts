/**
 * Obecné prohledávání pro deskovky — negamax s alfa-beta ořezáváním.
 *
 * Hra dodá tahy, provedení tahu (vrací nový stav) a ohodnocení z pohledu
 * hráče na tahu. Shody v ohodnocení rozhoduje deterministický generátor,
 * aby počítač nehrál pořád stejně, ale replay zůstal stejný.
 */

import type { Rng } from '@vevit-games/engine/core';

export interface SearchGame<S, M> {
  moves(state: S): M[];
  play(state: S, move: M): S;
  /** Ohodnocení z pohledu hráče, který je ve stavu `state` na tahu. */
  evaluate(state: S): number;
  terminal(state: S): boolean;
  /** Zůstává na tahu stejný hráč i po tahu? (např. vícenásobné braní) */
  sameSide?(before: S, after: S): boolean;
  /** Rozehraná výměna (povinné braní): na dně hloubky se hodnotí až po ní. */
  unsettled?(state: S): boolean;
}

export const WIN = 1_000_000;

export function negamax<S, M>(game: SearchGame<S, M>, state: S, depth: number, alpha: number, beta: number): number {
  if (depth <= 0 && !game.unsettled?.(state)) return game.evaluate(state);
  if (game.terminal(state)) return game.evaluate(state);
  const moves = game.moves(state);
  if (moves.length === 0) return game.evaluate(state);
  let best = -Infinity;
  for (const m of moves) {
    const next = game.play(state, m);
    const same = game.sameSide?.(state, next) ?? false;
    const v = same ? negamax(game, next, depth - 1, alpha, beta) : -negamax(game, next, depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Hledání rozdělené na kousky: po každé dvojici tah a odpověď předá řízení
 * zpět, takže hra může počítat po snímcích a obraz se nezadrhne.
 * Výsledek je stejný, ať se dopočítá najednou, nebo po částech.
 */
export function* searchMove<S, M>(game: SearchGame<S, M>, state: S, depth: number, rng?: Rng, noise = 0): Generator<void, M | null> {
  const moves = game.moves(state);
  if (moves.length === 0) return null;
  let best: M | null = null;
  let bestScore = -Infinity;
  for (const m of rng ? rng.shuffle(moves) : moves) {
    const next = game.play(state, m);
    // Tah, který ani s náhodnou odchylkou nepřekoná nejlepší, se nemusí dopočítat.
    const floor = bestScore - noise;
    let v: number;
    if (game.sameSide?.(state, next)) v = negamax(game, next, depth - 1, floor, Infinity);
    else if (depth <= 2 || game.terminal(next)) v = -negamax(game, next, depth - 1, -Infinity, -floor);
    else {
      let reply = -Infinity;
      for (const r of game.moves(next)) {
        const after = game.play(next, r);
        const w = game.sameSide?.(next, after)
          ? negamax(game, after, depth - 2, reply, -floor)
          : -negamax(game, after, depth - 2, floor, -reply);
        if (w > reply) reply = w;
        yield;
        if (reply >= -floor) break;
      }
      v = -reply;
    }
    if (noise > 0 && rng) v += (rng.next() - 0.5) * noise;
    if (v > bestScore) { bestScore = v; best = m; }
    yield;
  }
  return best;
}

/** Dopočítá rozdělené hledání najednou. */
export function finish<T>(steps: Generator<void, T>): T {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** Nejlepší tah do dané hloubky (shody náhodně podle `rng`). */
export function bestMove<S, M>(game: SearchGame<S, M>, state: S, depth: number, rng?: Rng, noise = 0): M | null {
  return finish(searchMove(game, state, depth, rng, noise));
}
