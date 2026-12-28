/**
 * Piškvorky — pět v řadě na neomezené ploše.
 *
 * AI nepočítá minimax přes celou desku (ta je nekonečná), ale hledá hrozby:
 * ohodnotí každé volné pole v okolí už zahraných tahů podle toho, jaké
 * řady by tam vznikly pro oba hráče. Je to rychlé a hraje to lidsky.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const PISKVORKY_RULES_VERSION = 2;

export const WIN_LENGTH = 5;
/** Jak daleko od zahraných tahů se hledají kandidáti. */
const SEARCH_RADIUS = 2;

export type Mark = 'x' | 'o';
export type Difficulty = 'lehka' | 'stredni' | 'tezka';

export interface Move {
  x: number;
  y: number;
  mark: Mark;
}

export interface PiskvorkyState {
  /** Řídké pole: klíč `x,y`. Deska je neomezená. */
  board: Map<string, Mark>;
  current: Mark;
  moves: Move[];
  winner: Mark | null;
  winningLine: { x: number; y: number }[];
  /** Remíza jen v omezeném režimu, když je deska plná. */
  draw: boolean;
  /** Omezení plochy; `null` = neomezená. */
  bounds: { width: number; height: number } | null;
}

export interface PiskvorkyGame {
  readonly state: PiskvorkyState;
  readonly rulesVersion: number;
  markAt(x: number, y: number): Mark | null;
  place(x: number, y: number): boolean;
  aiMove(difficulty: Difficulty): { x: number; y: number } | null;
  undo(): boolean;
  reset(): void;
}

const key = (x: number, y: number): string => `${x},${y}`;

const DIRECTIONS = [
  [1, 0], [0, 1], [1, 1], [1, -1],
] as const;

/**
 * Ohodnocení řady: čtyřka s volným koncem je prakticky výhra, otevřená
 * trojka je vážná hrozba. Uzavřené řady (obě strany blokované) neplatí.
 */
function lineScore(length: number, openEnds: number): number {
  if (length >= WIN_LENGTH) return 1_000_000;
  if (openEnds === 0) return 0;
  const table: Record<number, [number, number]> = {
    // délka: [jeden volný konec, dva volné konce]
    4: [12_000, 120_000],
    3: [700, 9_000],
    2: [60, 400],
    1: [4, 12],
  };
  const entry = table[length];
  if (!entry) return 0;
  return openEnds === 2 ? entry[1] : entry[0];
}

/** Cena pětipolního okna podle počtu vlastních značek (včetně zvažované). */
const WINDOW = [0, 1, 14, 120, 900, 100_000] as const;

export function createPiskvorky(
  seed: string,
  bounds: { width: number; height: number } | null = null,
): PiskvorkyGame {
  const rng: Rng = createRng(seed);

  const state: PiskvorkyState = {
    board: new Map(),
    current: 'x',
    moves: [],
    winner: null,
    winningLine: [],
    draw: false,
    bounds,
  };

  const inBounds = (x: number, y: number): boolean => {
    if (!state.bounds) return true;
    const halfW = Math.floor(state.bounds.width / 2);
    const halfH = Math.floor(state.bounds.height / 2);
    return x >= -halfW && x <= halfW && y >= -halfH && y <= halfH;
  };

  const markAt = (x: number, y: number): Mark | null => state.board.get(key(x, y)) ?? null;

  /** Najde vítěznou pětici procházející daným polem. */
  const findWin = (x: number, y: number): { x: number; y: number }[] | null => {
    const mark = markAt(x, y);
    if (!mark) return null;

    for (const [dx, dy] of DIRECTIONS) {
      const line = [{ x, y }];
      for (const sign of [1, -1] as const) {
        let cx = x + dx * sign;
        let cy = y + dy * sign;
        while (markAt(cx, cy) === mark) {
          line.push({ x: cx, y: cy });
          cx += dx * sign;
          cy += dy * sign;
        }
      }
      if (line.length >= WIN_LENGTH) {
        // Seřadíme podél směru, ať jde čára vykreslit.
        return line
          .sort((a, b) => (a.x - b.x) || (a.y - b.y))
          .slice(0, Math.max(WIN_LENGTH, line.length));
      }
    }
    return null;
  };

  /** Volná pole blízko už zahraných tahů. Prázdná deska → střed. */
  const candidates = (): { x: number; y: number }[] => {
    if (state.moves.length === 0) return [{ x: 0, y: 0 }];

    const seen = new Set<string>();
    const out: { x: number; y: number }[] = [];
    for (const move of state.moves) {
      for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
        for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
          const x = move.x + dx;
          const y = move.y + dy;
          const k = key(x, y);
          if (seen.has(k) || state.board.has(k) || !inBounds(x, y)) continue;
          seen.add(k);
          out.push({ x, y });
        }
      }
    }
    return out;
  };

  /**
   * Kolik by dané pole přineslo danému hráči.
   * Sečte hodnotu řad ve všech čtyřech směrech.
   */
  const scoreFor = (x: number, y: number, mark: Mark): number => {
    let total = 0;
    for (const [dx, dy] of DIRECTIONS) {
      let length = 1;
      let openEnds = 0;

      for (const sign of [1, -1] as const) {
        let cx = x + dx * sign;
        let cy = y + dy * sign;
        while (markAt(cx, cy) === mark) {
          length++;
          cx += dx * sign;
          cy += dy * sign;
        }
        // Konec je volný, jen když tam není soupeř ani okraj.
        if (markAt(cx, cy) === null && inBounds(cx, cy)) openEnds++;
      }
      total += lineScore(length, openEnds);
    }
    return total;
  };

  /** Kolik různých polí v okolí by hráči hned dalo pětici. */
  const fives = (x: number, y: number, mark: Mark): number => {
    let n = 0;
    for (const [dx, dy] of DIRECTIONS) {
      for (let k = -4; k <= 4; k++) {
        const cx = x + dx * k, cy = y + dy * k;
        if (!k || markAt(cx, cy) !== null || !inBounds(cx, cy)) continue;
        let length = 1;
        for (const sign of [1, -1] as const) {
          for (let a = cx + dx * sign, b = cy + dy * sign; markAt(a, b) === mark; a += dx * sign, b += dy * sign) length++;
        }
        if (length >= WIN_LENGTH) n++;
      }
    }
    return n;
  };

  /** Dvojí hrozba: po tomhle tahu by hráč mohl dát pětici na dvou místech. */
  const fork = (x: number, y: number, mark: Mark): boolean => {
    state.board.set(key(x, y), mark);
    const n = fives(x, y, mark);
    state.board.delete(key(x, y));
    return n >= 2;
  };

  /** Řady s mezerou: kolik pětic se tudy ještě dá postavit a jak jsou rozestavěné. */
  const windowScore = (x: number, y: number, mark: Mark): number => {
    let total = 0;
    for (const [dx, dy] of DIRECTIONS) {
      let line = 0;
      for (let start = -4; start <= 0; start++) {
        let own = 1;
        for (let k = start; k < start + WIN_LENGTH; k++) {
          if (!k) continue;
          const cx = x + dx * k, cy = y + dy * k, there = markAt(cx, cy);
          if (there === mark) own++;
          else if (there !== null || !inBounds(cx, cy)) { own = 0; break; }
        }
        line += WINDOW[own]!;
      }
      total += line;
    }
    return total;
  };

  /**
   * Těžký počítač: výhra, zákryt, vlastní dvojí hrozba, zákryt soupeřovy
   * dvojí hrozby a teprve potom nejlepší stavba.
   */
  const hardMove = (options: { x: number; y: number }[], me: Mark, other: Mark): { x: number; y: number } => {
    const block = options.find((o) => scoreFor(o.x, o.y, other) >= 1_000_000);
    if (block) return block;
    const rated = options
      .map((o) => ({ ...o, score: windowScore(o.x, o.y, me) * 1.1 + windowScore(o.x, o.y, other) }))
      .sort((a, b) => b.score - a.score);
    const near = rated.slice(0, 40);
    const winning = near.find((o) => fork(o.x, o.y, me));
    if (winning) return winning;
    const threats = near.filter((o) => fork(o.x, o.y, other));
    if (threats.length) {
      // Dobrý zákryt je ten, po kterém soupeři žádná dvojí hrozba nezbude.
      for (const o of near) {
        state.board.set(key(o.x, o.y), me);
        const safe = threats.every((t) => (t.x === o.x && t.y === o.y) || !fork(t.x, t.y, other));
        state.board.delete(key(o.x, o.y));
        if (safe) return o;
      }
    }
    return near[0]!;
  };

  const game: PiskvorkyGame = {
    state,
    rulesVersion: PISKVORKY_RULES_VERSION,
    markAt,

    place(x, y) {
      if (state.winner || state.draw) return false;
      if (!inBounds(x, y) || state.board.has(key(x, y))) return false;

      state.board.set(key(x, y), state.current);
      state.moves.push({ x, y, mark: state.current });

      const win = findWin(x, y);
      if (win) {
        state.winner = state.current;
        state.winningLine = win;
        return true;
      }

      if (state.bounds && state.board.size >= state.bounds.width * state.bounds.height) {
        state.draw = true;
        return true;
      }

      state.current = state.current === 'x' ? 'o' : 'x';
      return true;
    },

    aiMove(difficulty) {
      const options = candidates();
      if (options.length === 0) return null;

      const me = state.current;
      const other: Mark = me === 'x' ? 'o' : 'x';

      // Vlastní výhra má vždycky přednost před blokem. Bez téhle kontroly
      // by váha obrany mohla přebít dokončení vlastní pětice a AI by
      // místo výhry bránila — což testy odhalily.
      for (const option of options) {
        if (scoreFor(option.x, option.y, me) >= 1_000_000) {
          return { x: option.x, y: option.y };
        }
      }

      if (difficulty === 'tezka' && state.moves.length > 1) {
        const { x, y } = hardMove(options, me, other);
        return { x, y };
      }

      // Útok i obrana: vlastní hodnota pole plus váha toho, co bychom
      // soupeři sebrali. Vyšší obtížnost si obrany víc všímá.
      const defenceWeight = { lehka: 0.6, stredni: 0.95, tezka: 1.15 }[difficulty];

      const scored = options.map((option) => ({
        ...option,
        score: scoreFor(option.x, option.y, me) + scoreFor(option.x, option.y, other) * defenceWeight,
      }));
      scored.sort((a, b) => b.score - a.score);

      const bestScore = scored[0]!.score;
      // Nutnou obranu nezahodí ani lehká obtížnost.
      if (bestScore >= 100_000) return { x: scored[0]!.x, y: scored[0]!.y };

      const window = { lehka: 8, stredni: 3, tezka: 1 }[difficulty];
      const pool = scored.slice(0, Math.max(1, Math.min(window, scored.length)));
      const pick = pool[rng.int(0, pool.length)]!;
      return { x: pick.x, y: pick.y };
    },

    undo() {
      const last = state.moves.pop();
      if (!last) return false;
      state.board.delete(key(last.x, last.y));
      state.current = last.mark;
      state.winner = null;
      state.winningLine = [];
      state.draw = false;
      return true;
    },

    reset() {
      state.board.clear();
      state.moves = [];
      state.current = 'x';
      state.winner = null;
      state.winningLine = [];
      state.draw = false;
    },
  };

  return game;
}
