/**
 * Had pro dva — dva hadi na jedné ploše, společné jídlo. Kdo narazí
 * (do zdi, do sebe nebo do soupeře), prohrává kolo; čelní srážka je
 * remíza. Zápas hraje na tři vítězná kola.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import type { Dir, Point } from './game.js';

export const DUEL_SIZE = 24;
export const ROUNDS_TO_WIN = 3;

const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DELTA: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export interface DuelSnake { body: Point[]; direction: Dir; queue: Dir[]; alive: boolean; grow: number }
export interface DuelState {
  snakes: [DuelSnake, DuelSnake];
  food: Point[];
  wins: [number, number];
  round: number;
  /** Výsledek posledního kola: 0/1 = vítěz, -1 = remíza, null = běží. */
  roundResult: number | null;
  matchWinner: number | null;
  moveTimer: number;
  interval: number;
  tick: number;
}

export function createHadDuel(seed: string) {
  const rng: Rng = createRng(seed);
  const fresh = (): [DuelSnake, DuelSnake] => {
    const y1 = Math.floor(DUEL_SIZE / 3), y2 = DUEL_SIZE - 1 - y1;
    return [
      { body: [{ x: 5, y: y1 }, { x: 4, y: y1 }, { x: 3, y: y1 }], direction: 'right', queue: [], alive: true, grow: 0 },
      { body: [{ x: DUEL_SIZE - 6, y: y2 }, { x: DUEL_SIZE - 5, y: y2 }, { x: DUEL_SIZE - 4, y: y2 }], direction: 'left', queue: [], alive: true, grow: 0 },
    ];
  };
  const state: DuelState = { snakes: fresh(), food: [], wins: [0, 0], round: 1, roundResult: null, matchWinner: null, moveTimer: 0, interval: 8, tick: 0 };

  const occupied = (p: Point): boolean => state.snakes.some((s) => s.body.some((b) => b.x === p.x && b.y === p.y)) || state.food.some((f) => f.x === p.x && f.y === p.y);
  const placeFood = (): void => {
    const free: Point[] = [];
    for (let y = 0; y < DUEL_SIZE; y++) for (let x = 0; x < DUEL_SIZE; x++) if (!occupied({ x, y })) free.push({ x, y });
    if (free.length) state.food.push(rng.pick(free));
  };
  const resetRound = (): void => {
    state.snakes = fresh();
    state.food = [];
    for (let i = 0; i < 3; i++) placeFood();
    state.roundResult = null;
    state.moveTimer = 0;
    state.interval = 8;
  };
  resetRound();

  const advance = (): void => {
    const heads = state.snakes.map((s) => {
      s.direction = s.queue.shift() ?? s.direction;
      const h = s.body[0]!, d = DELTA[s.direction];
      return { x: h.x + d.x, y: h.y + d.y };
    });
    // Ocasy, které se v tomto kroku posunou, už nepřekáží.
    const bodies = state.snakes.map((s) => (s.grow > 0 ? s.body : s.body.slice(0, -1)));
    const dead = heads.map((h, i) => {
      if (h.x < 0 || h.y < 0 || h.x >= DUEL_SIZE || h.y >= DUEL_SIZE) return true;
      return bodies.some((b) => b.some((p) => p.x === h.x && p.y === h.y)) || (heads[1 - i]!.x === h.x && heads[1 - i]!.y === h.y);
    });
    if (dead[0] || dead[1]) {
      state.snakes.forEach((s, i) => { s.alive = !dead[i]; });
      state.roundResult = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;
      if (state.roundResult >= 0) {
        state.wins[state.roundResult]!++;
        if (state.wins[state.roundResult]! >= ROUNDS_TO_WIN) state.matchWinner = state.roundResult;
      }
      return;
    }
    state.snakes.forEach((s, i) => {
      const h = heads[i]!;
      s.body.unshift(h);
      const f = state.food.findIndex((p) => p.x === h.x && p.y === h.y);
      if (f >= 0) { state.food.splice(f, 1); s.grow += 2; placeFood(); state.interval = Math.max(4, state.interval - 0.1); }
      if (s.grow > 0) s.grow--; else s.body.pop();
    });
  };

  return {
    state,
    turn(player: 0 | 1, direction: Dir): void {
      const s = state.snakes[player];
      if (s.queue.length >= 2) return;
      const last = s.queue[s.queue.length - 1] ?? s.direction;
      if (direction === last || direction === OPPOSITE[last]) return;
      s.queue.push(direction);
    },
    /** Další kolo po skončeném (titul volá po pauze). */
    nextRound(): void {
      if (state.roundResult === null || state.matchWinner !== null) return;
      state.round++;
      resetRound();
    },
    step(): void {
      if (state.roundResult !== null) return;
      state.tick++;
      if (++state.moveTimer >= Math.round(state.interval)) { state.moveTimer = 0; advance(); }
    },
  };
}

export type HadDuel = ReturnType<typeof createHadDuel>;
