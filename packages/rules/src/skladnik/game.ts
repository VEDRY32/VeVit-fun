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
  };
}
