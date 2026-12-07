/**
 * Točenka — otočná kostka N×N×N.
 *
 * Kostka je sada kostiček s celočíselnou polohou (zdvojené souřadnice,
 * aby i sudé N mělo celá čísla: −(N−1), …, N−1 po dvou) a nálepkami.
 * Každá nálepka nese normálu (kterým směrem kouká) a barvu. Otočení vrstvy
 * o 90° otočí polohu i normály kostiček ve vrstvě. Složeno = na každé
 * straně mají všechny nálepky stejnou barvu.
 */

import { createRng } from '@vevit-games/engine/core';

export const TOCENKA_RULES_VERSION = 1;

export type Axis = 0 | 1 | 2;
export type V3 = [number, number, number];

export interface Sticker {
  normal: V3;
  /** 0..5: +x, −x, +y, −y, +z, −z ve složeném stavu. */
  color: number;
}

export interface Cubie {
  pos: V3;
  stickers: Sticker[];
}

export interface Turn {
  axis: Axis;
  /** Vrstva ve zdvojených souřadnicích (−(N−1) … N−1). */
  layer: number;
  /** +1 nebo −1 (směr podle pravidla pravé ruky kolem osy). */
  dir: 1 | -1;
}

export interface TocenkaState {
  n: number;
  cubies: Cubie[];
  moves: number;
  solved: boolean;
  /** Zamíchání proběhlo — složený stav na začátku se nepočítá jako výhra. */
  scrambled: boolean;
  history: Turn[];
}

export interface TocenkaGame {
  readonly state: TocenkaState;
  turn(t: Turn, record?: boolean): void;
  undo(): boolean;
  scramble(seed: string, count?: number): void;
  isSolved(): boolean;
  layers(): number[];
}

/** Otočení vektoru o 90° kolem osy (pravidlo pravé ruky), celá čísla. */
export function rotate90(v: V3, axis: Axis, dir: 1 | -1): V3 {
  const r = rotateRaw(v, axis, dir);
  // Záporná nula by rozbila porovnávání a klíče.
  return [r[0] + 0, r[1] + 0, r[2] + 0];
}

function rotateRaw(v: V3, axis: Axis, dir: 1 | -1): V3 {
  const [x, y, z] = v;
  if (axis === 0) return dir === 1 ? [x, -z, y] : [x, z, -y];
  if (axis === 1) return dir === 1 ? [z, y, -x] : [-z, y, x];
  return dir === 1 ? [-y, x, z] : [y, -x, z];
}

const FACE_NORMALS: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export function createTocenka(n: number): TocenkaGame {
  const max = n - 1;
  const coords: number[] = [];
  for (let i = -max; i <= max; i += 2) coords.push(i);

  const cubies: Cubie[] = [];
  for (const x of coords) for (const y of coords) for (const z of coords) {
    const stickers: Sticker[] = [];
    FACE_NORMALS.forEach((nrm, color) => {
      const onFace = (nrm[0] !== 0 && x === nrm[0] * max) || (nrm[1] !== 0 && y === nrm[1] * max) || (nrm[2] !== 0 && z === nrm[2] * max);
      if (onFace) stickers.push({ normal: [...nrm] as V3, color });
    });
    if (stickers.length > 0) cubies.push({ pos: [x, y, z], stickers });
  }

  const state: TocenkaState = { n, cubies, moves: 0, solved: true, scrambled: false, history: [] };

  const isSolved = (): boolean => {
    const faceColor = new Map<string, number>();
    for (const c of state.cubies) {
      for (const s of c.stickers) {
        const key = s.normal.join(',');
        const seen = faceColor.get(key);
        if (seen == null) faceColor.set(key, s.color);
        else if (seen !== s.color) return false;
      }
    }
    return true;
  };

  const turn = (t: Turn, record = true): void => {
    for (const c of state.cubies) {
      if (c.pos[t.axis] !== t.layer) continue;
      c.pos = rotate90(c.pos, t.axis, t.dir);
      for (const s of c.stickers) s.normal = rotate90(s.normal, t.axis, t.dir);
    }
    if (record) {
      state.moves++;
      state.history.push(t);
      state.solved = isSolved();
    }
  };

  return {
    state,
    turn,
    undo() {
      const last = state.history.pop();
      if (!last) return false;
      turn({ ...last, dir: (last.dir === 1 ? -1 : 1) as 1 | -1 }, false);
      state.moves++;
      state.solved = isSolved();
      return true;
    },
    scramble(seed, count = n === 2 ? 14 : n === 3 ? 24 : 40) {
      const rng = createRng(`tocenka:${n}:${seed}`);
      let prevAxis = -1;
      for (let i = 0; i < count; i++) {
        let axis = rng.int(0, 3) as Axis;
        // Dva tahy po sobě na stejné ose se často vyruší — přeskočit.
        if (axis === prevAxis) axis = ((axis + 1 + rng.int(0, 2)) % 3) as Axis;
        prevAxis = axis;
        turn({ axis, layer: rng.pick(coords), dir: rng.chance(0.5) ? 1 : -1 }, false);
      }
      if (isSolved()) turn({ axis: 0, layer: coords[0]!, dir: 1 }, false);
      state.moves = 0;
      state.history = [];
      state.solved = false;
      state.scrambled = true;
    },
    isSolved,
    layers: () => [...coords],
  };
}
