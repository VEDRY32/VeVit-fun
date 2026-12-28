/**
 * Vodovod — otáčíš trubky, voda už teče.
 *
 * Každá úroveň má skrytou cestu od přítoku (levý okraj) k odtoku (pravý
 * okraj), poskládanou z rovinek a kolen; ostatní pole jsou náhodné kusy.
 * Všechny dílky jsou náhodně pootočené. Po odpočtu se voda pustí a postupuje
 * po dílcích — dílek s vodou už otočit nejde. Když voda narazí na dílek,
 * který na ni nenavazuje, nebo vyteče mimo, hra končí.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const VODOVOD_RULES_VERSION = 2;

/** Strany jako bity: sever, východ, jih, západ. */
export const N = 1, E = 2, S = 4, W = 8;
const DIRS = [N, E, S, W] as const;
const DX: Record<number, number> = { [N]: 0, [E]: 1, [S]: 0, [W]: -1 };
const DY: Record<number, number> = { [N]: -1, [E]: 0, [S]: 1, [W]: 0 };
export const opposite = (d: number): number => (d === N ? S : d === S ? N : d === E ? W : E);
/** Otočení dílku o 90° po směru hodin. */
export const rotateMask = (m: number): number => ((m << 1) | (m >> 3)) & 15;

export interface VodovodState {
  level: number;
  width: number;
  height: number;
  tiles: number[];
  /** Kolik vody už v dílku je (0 = sucho, 1 = plno). */
  fill: number[];
  sourceRow: number;
  drainRow: number;
  /** Kroky do puštění vody. */
  countdown: number;
  /** Kroků na jeden dílek. */
  speed: number;
  fast: boolean;
  /** Pole, kterým voda právě teče, a strana, odkud přitekla. */
  head: number;
  headFrom: number;
  headProgress: number;
  filled: number;
  score: number;
  tick: number;
  /** Kroky zbývající do další úrovně po úspěchu (0 = hraje se). */
  levelDone: number;
  leak: number;
  /** Trasa až k odtoku je hotová, voda už jen doběhne. */
  sure: boolean;
  over: boolean;
}

export interface VodovodGame {
  readonly state: VodovodState;
  rotate(index: number): boolean;
  /** Pustit vodu hned (a tím zrychlit), odměnou je bonus za ušetřený čas. */
  hurry(): void;
  step(): void;
  /** Kudy voda poteče od místa, kde je teď: konec trasy a jestli dojde do odtoku. */
  trace(): { complete: boolean; stop: number; steps: number };
  /** Je dílek s indexem součástí vody? */
  wet(index: number): boolean;
}

interface LevelSpec { width: number; height: number; countdown: number; speed: number }

export function levelSpec(level: number): LevelSpec {
  return {
    width: 6 + Math.min(4, level),
    height: 5 + Math.min(3, Math.floor(level / 2)),
    countdown: Math.max(240, 720 - level * 50),
    speed: Math.max(28, 75 - level * 5),
  };
}

/** Vygeneruje úroveň: monotónní cesta zleva doprava + náhodné výplně, vše pootočené. */
export function generateLevel(rng: Rng, spec: LevelSpec): { tiles: number[]; solution: number[]; sourceRow: number; drainRow: number; path: number[] } {
  const { width, height } = spec;
  const solution = Array<number>(width * height).fill(0);
  const path: number[] = [];
  const sourceRow = rng.int(0, height);
  let row = sourceRow;
  let from = W;
  for (let x = 0; x < width; x++) {
    const target = x === width - 1 && rng.chance(0.5) ? row : rng.int(0, height);
    const step = target > row ? 1 : -1;
    while (row !== target) {
      const i = row * width + x;
      const out = step === 1 ? S : N;
      solution[i] = from | out;
      path.push(i);
      from = opposite(out);
      row += step;
    }
    const i = row * width + x;
    solution[i] = from | E;
    path.push(i);
    from = W;
  }
  const drainRow = row;
  const tiles = solution.map((m) => {
    let t = m === 0 ? (rng.chance(0.5) ? N | S : N | E) : m;
    for (let k = rng.int(0, 4); k > 0; k--) t = rotateMask(t);
    return t;
  });
  // Aspoň první dílek musí být špatně, jinak by úroveň začínala napůl hotová.
  const first = path[0]!;
  if (tiles[first] === solution[first]) tiles[first] = rotateMask(tiles[first]!);
  return { tiles, solution, sourceRow, drainRow, path };
}

export function createVodovod(seed: string): VodovodGame {
  const rng = createRng(`vodovod:${seed}`);
  const state: VodovodState = {
    level: 0, width: 0, height: 0, tiles: [], fill: [], sourceRow: 0, drainRow: 0,
    countdown: 0, speed: 0, fast: false, head: -1, headFrom: W, headProgress: 0,
    filled: 0, score: 0, tick: 0, levelDone: 0, leak: -1, sure: false, over: false,
  };

  const load = (level: number): void => {
    const spec = levelSpec(level);
    const lvl = generateLevel(rng, spec);
    Object.assign(state, {
      level, width: spec.width, height: spec.height, tiles: lvl.tiles,
      fill: Array<number>(spec.width * spec.height).fill(0),
      sourceRow: lvl.sourceRow, drainRow: lvl.drainRow,
      countdown: spec.countdown, speed: spec.speed, fast: false,
      head: -1, headFrom: W, headProgress: 0, filled: 0, levelDone: 0, leak: -1, sure: false,
    });
  };
  load(0);

  const enter = (index: number, from: number): void => {
    state.head = index;
    state.headFrom = from;
    state.headProgress = 0;
  };

  const fail = (index: number): void => {
    state.leak = index;
    state.over = true;
  };

  /** Voda dotekla do konce dílku `head` — kam dál? */
  const advance = (): void => {
    const i = state.head;
    state.fill[i] = 1;
    state.filled++;
    state.score += state.fast ? 20 : 10;
    const exits = state.tiles[i]! & ~state.headFrom;
    const out = DIRS.find((d) => (exits & d) !== 0);
    if (out == null) return fail(i);
    const x = (i % state.width) + DX[out]!;
    const y = Math.floor(i / state.width) + DY[out]!;
    if (x === state.width && y === state.drainRow && out === E) {
      state.score += 200 + state.level * 50 + Math.floor(state.countdown / 6);
      state.levelDone = 90;
      state.head = -1;
      return;
    }
    if (x < 0 || y < 0 || x >= state.width || y >= state.height) return fail(i);
    const next = y * state.width + x;
    if ((state.tiles[next]! & opposite(out)) === 0 || state.fill[next]! > 0) return fail(next);
    enter(next, opposite(out));
  };

  const trace = (): { complete: boolean; stop: number; steps: number } => {
    let i = state.head, from = state.headFrom;
    if (i < 0) { i = state.sourceRow * state.width; from = W; }
    const seen = new Set<number>();
    for (let steps = 0; ; steps++) {
      if ((state.tiles[i]! & from) === 0 || (i !== state.head && state.fill[i]! > 0) || seen.has(i)) return { complete: false, stop: i, steps };
      seen.add(i);
      const out = DIRS.find((d) => (state.tiles[i]! & ~from & d) !== 0)!;
      const x = (i % state.width) + DX[out]!;
      const y = Math.floor(i / state.width) + DY[out]!;
      if (x === state.width && y === state.drainRow && out === E) return { complete: true, stop: i, steps };
      if (x < 0 || y < 0 || x >= state.width || y >= state.height) return { complete: false, stop: i, steps };
      i = y * state.width + x;
      from = opposite(out);
    }
  };

  return {
    state,
    trace,
    rotate(index) {
      if (state.over || state.levelDone > 0) return false;
      if (index < 0 || index >= state.tiles.length) return false;
      if (state.fill[index]! > 0 || index === state.head) return false;
      state.tiles[index] = rotateMask(state.tiles[index]!);
      return true;
    },
    hurry() {
      if (state.over || state.levelDone > 0) return;
      if (state.countdown > 0) state.score += Math.floor(state.countdown / 6);
      state.countdown = 0;
      state.fast = true;
    },
    step() {
      if (state.over) return;
      state.tick++;
      if (state.levelDone > 0) {
        state.levelDone--;
        if (state.levelDone === 0) load(state.level + 1);
        return;
      }
      if (state.countdown > 0) {
        state.countdown--;
        return;
      }
      if (state.head < 0) {
        const first = state.sourceRow * state.width;
        if ((state.tiles[first]! & W) === 0) return fail(first);
        enter(first, W);
      }
      // Hotová trasa už se nemůže pokazit ničím než hráčem, tak voda přidá.
      state.sure = trace().complete;
      const bend = state.tiles[state.head]! !== (N | S) && state.tiles[state.head]! !== (E | W);
      // Koleno je kratší než rovinka, voda ho proteče dřív.
      state.headProgress += (bend ? 1.27 : 1) / (state.fast ? 5 : state.sure ? Math.min(12, state.speed) : state.speed);
      if (state.headProgress >= 1) advance();
    },
    wet(index) {
      return state.fill[index]! > 0 || index === state.head;
    },
  };
}
