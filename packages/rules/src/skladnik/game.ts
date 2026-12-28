/**
 * Skladník — tlačíš bedny na vyznačená místa. Bedna se dá jen tlačit,
 * ne táhnout, a jen jedna naráz. Všechny úrovně prošly řešičem.
 */

import { parseLevel, type ParsedLevel } from './solver.js';
import { LEVELS } from './levels.js';

export const SKLADNIK_RULES_VERSION = 1;

export interface SkladnikState {
  level: number;
  map: ParsedLevel;
  boxes: number[];
  player: number;
  moves: number;
  pushes: number;
  facing: number;
}

export interface SkladnikGame {
  readonly state: SkladnikState;
  /** Krok: 'move', 'push', nebo null (zeď / nejde). */
  move(dx: number, dy: number): 'move' | 'push' | null;
  undo(): boolean;
  restart(): void;
  solved(): boolean;
  isGoal(i: number): boolean;
  /** Nejkratší cesta na pole bez posunutí bedny (pole po krocích), nebo null. */
  route(to: number): number[] | null;
  /** Bedny, které už z místa nikdo nedostane a nestojí na cíli. */
  stuck(): number[];
}

export function createSkladnik(level: number): SkladnikGame {
  const def = LEVELS[level % LEVELS.length]!;
  const map = parseLevel(def.rows);
  const goals = new Set(map.goals);
  const history: { boxes: number[]; player: number; pushes: number }[] = [];
  const state: SkladnikState = { level, map, boxes: [...map.boxes], player: map.player, moves: 0, pushes: 0, facing: 0 };

  return {
    state,
    move(dx, dy) {
      const d = dy * map.width + dx;
      const to = state.player + d;
      if (map.walls[to]) return null;
      const bi = state.boxes.indexOf(to);
      state.facing = dx === 1 ? 0 : dx === -1 ? 2 : dy === 1 ? 1 : 3;
      if (bi >= 0) {
        const beyond = to + d;
        if (map.walls[beyond] || state.boxes.includes(beyond)) return null;
        history.push({ boxes: [...state.boxes], player: state.player, pushes: state.pushes });
        state.boxes[bi] = beyond;
        state.player = to;
        state.moves++;
        state.pushes++;
        return 'push';
      }
      history.push({ boxes: [...state.boxes], player: state.player, pushes: state.pushes });
      state.player = to;
      state.moves++;
      return 'move';
    },
    undo() {
      const h = history.pop();
      if (!h) return false;
      state.boxes = h.boxes;
      state.player = h.player;
      state.pushes = h.pushes;
      state.moves++;
      return true;
    },
    restart() {
      history.length = 0;
      state.boxes = [...map.boxes];
      state.player = map.player;
      state.moves = 0;
      state.pushes = 0;
    },
    solved: () => state.boxes.every((b) => goals.has(b)),
    isGoal: (i) => goals.has(i),
    route(to) {
      if (map.walls[to] !== false || state.boxes.includes(to)) return null;
      const from = new Map<number, number>([[state.player, -1]]);
      const queue = [state.player];
      for (let q = 0; q < queue.length && !from.has(to); q++) {
        for (const d of [1, -1, map.width, -map.width]) {
          const next = queue[q]! + d;
          if (map.walls[next] !== false || from.has(next) || state.boxes.includes(next)) continue;
          from.set(next, queue[q]!);
          queue.push(next);
        }
      }
      if (!from.has(to)) return null;
      const path: number[] = [];
      for (let i = to; i !== state.player; i = from.get(i)!) path.unshift(i);
      return path;
    },
    stuck() {
      const w = map.width;
      const solid = (i: number): boolean => map.walls[i] !== false;
      const full = (i: number): boolean => solid(i) || state.boxes.includes(i);
      const bad = new Set<number>();
      for (const b of state.boxes) {
        // Roh ze dvou stěn.
        if (!goals.has(b) && (solid(b - 1) || solid(b + 1)) && (solid(b - w) || solid(b + w))) bad.add(b);
        // Čtverec 2×2 z beden a stěn už nejde rozebrat.
        for (const corner of [b, b - 1, b - w, b - w - 1]) {
          const four = [corner, corner + 1, corner + w, corner + w + 1];
          if (four.every(full)) for (const i of four) if (state.boxes.includes(i) && !goals.has(i)) bad.add(i);
        }
      }
      return [...bad];
    },
  };
}
