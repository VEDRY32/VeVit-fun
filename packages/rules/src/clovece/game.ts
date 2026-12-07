/**
 * Člověče, nezlob se — 2 až 4 hráči, lidé i počítač u jednoho zařízení.
 *
 * Figurka vyjde z domečku jen na šestku, šestka hází znovu. Kdo nemá
 * figurku na dráze, má tři pokusy na šestku. Doskočení na soupeře ho
 * pošle domů, na vlastní figurku skočit nejde. Do cíle se vchází přesným
 * hodem. Vyhrává, kdo má všechny čtyři figurky v cíli.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const CLOVECE_RULES_VERSION = 1;
export const TRACK = 40;
export const FINISH = 44; // pozice 40–43 = cílová políčka

/** Dráha na mřížce 11×11, od startu hráče 0 po směru hodin. */
export const TRACK_CELLS: [number, number][] = [
  [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0],
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [10, 5],
  [10, 6], [9, 6], [8, 6], [7, 6], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 10],
  [4, 10], [4, 9], [4, 8], [4, 7], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 5],
];
export const HOME_CELLS: [number, number][][] = [
  [[1, 5], [2, 5], [3, 5], [4, 5]],
  [[5, 1], [5, 2], [5, 3], [5, 4]],
  [[9, 5], [8, 5], [7, 5], [6, 5]],
  [[5, 9], [5, 8], [5, 7], [5, 6]],
];
export const YARD_CELLS: [number, number][][] = [
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[9, 0], [10, 0], [9, 1], [10, 1]],
  [[9, 9], [10, 9], [9, 10], [10, 10]],
  [[0, 9], [1, 9], [0, 10], [1, 10]],
];

export interface ClovekState {
  /** Které barvy hrají (indexy 0–3). */
  seats: number[];
  /** Pozice figurek: −1 domeček, 0–39 dráha (relativně od startu), 40–43 cíl. */
  pieces: number[][];
  /** Index do `seats` — kdo je na tahu. */
  current: number;
  dice: number;
  /** Hozeno a čeká se na tah figurkou. */
  rolled: boolean;
  attempts: number;
  winner: number;
  turns: number;
}

export const absolute = (color: number, progress: number): number => (color * 10 + progress) % TRACK;

export interface ClovekGame {
  readonly state: ClovekState;
  roll(): number;
  /** Figurky, se kterými jde po hodu táhnout. */
  movable(): number[];
  move(piece: number): boolean;
  /** Tah bez možnosti (žádná figurka nejde) — předá hod dál. */
  pass(): void;
  aiChoose(): number;
}

export function createClovece(seed: string, colors: number[]): ClovekGame {
  const rng: Rng = createRng(`clovece:${seed}`);
  const state: ClovekState = {
    seats: colors,
    pieces: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]),
    current: 0,
    dice: 0,
    rolled: false,
    attempts: 0,
    winner: -1,
    turns: 0,
  };
  const color = (): number => state.seats[state.current]!;

  const target = (c: number, p: number, d: number): number | null => {
    const pos = state.pieces[c]![p]!;
    if (pos >= 40 && pos + d >= FINISH) return null;
    if (pos === -1) return d === 6 ? 0 : null;
    const np = pos + d;
    if (np >= FINISH) return null;
    if (state.pieces[c]!.some((q, k) => k !== p && q === np && (np >= 40 || q >= 0))) return null;
    if (np < 40) {
      const abs = absolute(c, np);
      if (state.pieces[c]!.some((q, k) => k !== p && q >= 0 && q < 40 && absolute(c, q) === abs)) return null;
    }
    return np;
  };

  const onTrack = (c: number): boolean => state.pieces[c]!.some((q) => q >= 0 && q < 40) ||
    // Figurka v cíli, která ještě může popojet, se počítá jako ve hře.
    state.pieces[c]!.some((q, k) => q >= 40 && [1, 2, 3].some((d) => target(c, k, d) != null));

  const nextPlayer = (): void => {
    state.current = (state.current + 1) % state.seats.length;
    state.attempts = 0;
    state.turns++;
  };

  const endTurn = (): void => {
    state.rolled = false;
    if (state.dice === 6) { state.attempts = 0; return; }
    if (!onTrack(color()) && state.attempts < 3) return;
    nextPlayer();
  };

  const game: ClovekGame = {
    state,
    roll() {
      if (state.rolled || state.winner >= 0) return state.dice;
      state.dice = rng.int(1, 7);
      state.rolled = true;
      if (!onTrack(color())) state.attempts++;
      return state.dice;
    },
    movable() {
      if (!state.rolled) return [];
      const c = color();
      return [0, 1, 2, 3].filter((p) => target(c, p, state.dice) != null);
    },
    move(p) {
      const c = color();
      const np = state.rolled ? target(c, p, state.dice) : null;
      if (np == null) return false;
      state.pieces[c]![p] = np;
      if (np < 40) {
        const abs = absolute(c, np);
        for (const o of state.seats) {
          if (o === c) continue;
          state.pieces[o] = state.pieces[o]!.map((q) => (q >= 0 && q < 40 && absolute(o, q) === abs ? -1 : q));
        }
      }
      if (state.pieces[c]!.every((q) => q >= 40)) {
        state.winner = c;
        state.rolled = false;
        return true;
      }
      endTurn();
      return true;
    },
    pass() {
      if (!state.rolled) return;
      endTurn();
    },
    aiChoose() {
      const c = color();
      const options = game.movable();
      let best = options[0] ?? -1;
      let bestScore = -Infinity;
      for (const p of options) {
        const from = state.pieces[c]![p]!;
        const np = target(c, p, state.dice)!;
        let s = np / 4 + rng.next();
        if (from === -1) s += 30;
        if (np >= 40) s += 35;
        if (np < 40) {
          const abs = absolute(c, np);
          for (const o of state.seats) {
            if (o === c) continue;
            if (state.pieces[o]!.some((q) => q >= 0 && q < 40 && absolute(o, q) === abs)) s += 50;
            // Nebezpečí: soupeř 1–6 polí za novou pozicí.
            if (state.pieces[o]!.some((q) => q >= 0 && q < 40 && ((abs - absolute(o, q) + TRACK) % TRACK) <= 6 && ((abs - absolute(o, q) + TRACK) % TRACK) > 0)) s -= 18;
          }
        }
        if (s > bestScore) { bestScore = s; best = p; }
      }
      return best;
    },
  };
  return game;
}
