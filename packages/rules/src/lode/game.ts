/**
 * Lodě — rozmísti flotilu, střílej naslepo do soupeřova moře.
 *
 * Lodě se nesmí dotýkat ani rohem. Zásah dává další výstřel. Kolem
 * potopené lodi se pole odkryjí sama (stejně by tam nic nebylo).
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const LODE_RULES_VERSION = 1;
export const SIZE = 10;
export const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

export interface Ship { cells: number[] }
export interface Sea { ships: Ship[]; shots: Set<number> }
export type ShotResult = 'voda' | 'zasah' | 'potopena' | 'neplatny';

const neighbors8 = (i: number): number[] => {
  const x = i % SIZE, y = Math.floor(i / SIZE);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if ((dx || dy) && nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE) out.push(ny * SIZE + nx);
  }
  return out;
};

export function randomFleet(rng: Rng): Ship[] {
  for (;;) {
    const blocked = new Set<number>();
    const ships: Ship[] = [];
    let ok = true;
    for (const len of FLEET) {
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const horizontal = rng.chance(0.5);
        const x = rng.int(0, horizontal ? SIZE - len + 1 : SIZE);
        const y = rng.int(0, horizontal ? SIZE : SIZE - len + 1);
        const cells = Array.from({ length: len }, (_, k) => (horizontal ? y * SIZE + x + k : (y + k) * SIZE + x));
        if (cells.some((c) => blocked.has(c))) continue;
        ships.push({ cells });
        for (const c of cells) { blocked.add(c); neighbors8(c).forEach((n) => blocked.add(n)); }
        placed = true;
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
}

export const shipAt = (sea: Sea, i: number): Ship | undefined => sea.ships.find((s) => s.cells.includes(i));
export const isSunk = (sea: Sea, ship: Ship): boolean => ship.cells.every((c) => sea.shots.has(c));
export const allSunk = (sea: Sea): boolean => sea.ships.every((s) => isSunk(sea, s));

export function shoot(sea: Sea, i: number): ShotResult {
  if (i < 0 || i >= SIZE * SIZE || sea.shots.has(i)) return 'neplatny';
  sea.shots.add(i);
  const ship = shipAt(sea, i);
  if (!ship) return 'voda';
  if (isSunk(sea, ship)) {
    // Okolí potopené lodi je jistě voda — odkryjeme ho.
    for (const c of ship.cells) neighbors8(c).forEach((n) => sea.shots.add(n));
    return 'potopena';
  }
  return 'zasah';
}

export type Level = 'lehka' | 'stredni' | 'tezka';

/** Kam vystřelí počítač. */
export function aiTarget(sea: Sea, level: Level, rng: Rng): number {
  const free = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !sea.shots.has(i));
  if (level === 'lehka') return rng.pick(free);
  // Zasažené, ale nepotopené lodě — dostřelit.
  const hits = [...sea.shots].filter((i) => { const s = shipAt(sea, i); return s && !isSunk(sea, s); });
  if (hits.length) {
    const horizontal = hits.length > 1 && hits.every((h) => Math.floor(h / SIZE) === Math.floor(hits[0]! / SIZE));
    const vertical = hits.length > 1 && hits.every((h) => h % SIZE === hits[0]! % SIZE);
    const cand: number[] = [];
    for (const h of hits) {
      const x = h % SIZE, y = Math.floor(h / SIZE);
      const opts: [number, number][] = horizontal ? [[1, 0], [-1, 0]] : vertical ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of opts) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
        const n = ny * SIZE + nx;
        if (!sea.shots.has(n)) cand.push(n);
      }
    }
    if (cand.length) return rng.pick(cand);
  }
  if (level === 'stredni') {
    const parity = free.filter((i) => (i % SIZE + Math.floor(i / SIZE)) % 2 === 0);
    return rng.pick(parity.length ? parity : free);
  }
  // Těžký: hustota možných poloh zbylých lodí.
  const remaining = sea.ships.filter((s) => !isSunk(sea, s)).map((s) => s.cells.length);
  const density = new Map<number, number>();
  for (const len of remaining) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      for (const horizontal of [true, false]) {
        if (horizontal ? x + len > SIZE : y + len > SIZE) continue;
        const cells = Array.from({ length: len }, (_, k) => (horizontal ? y * SIZE + x + k : (y + k) * SIZE + x));
        if (cells.some((c) => sea.shots.has(c))) continue;
        for (const c of cells) density.set(c, (density.get(c) ?? 0) + 1);
      }
    }
  }
  let best = -1;
  let bestV = -1;
  for (const i of rng.shuffle(free)) { const v = density.get(i) ?? 0; if (v > bestV) { bestV = v; best = i; } }
  return best >= 0 ? best : rng.pick(free);
}

export interface LodeGame {
  readonly seas: [Sea, Sea];
  /** Kdo střílí: 0 = hráč 1 (střílí do moře 1), 1 = hráč 2 / počítač. */
  turn: 0 | 1;
  winner: number;
  fire(i: number): ShotResult;
  rerollFleet(player: 0 | 1): void;
}

export function createLode(seed: string): LodeGame {
  const rng = createRng(`lode:${seed}`);
  const seas: [Sea, Sea] = [{ ships: randomFleet(rng), shots: new Set() }, { ships: randomFleet(rng), shots: new Set() }];
  const game: LodeGame = {
    seas,
    turn: 0,
    winner: -1,
    fire(i) {
      if (game.winner >= 0) return 'neplatny';
      const target = seas[game.turn === 0 ? 1 : 0];
      const r = shoot(target, i);
      if (r === 'neplatny') return r;
      if (allSunk(target)) game.winner = game.turn;
      else if (r === 'voda') game.turn = game.turn === 0 ? 1 : 0;
      return r;
    },
    rerollFleet(player) {
      seas[player].ships = randomFleet(rng);
    },
  };
  return game;
}
