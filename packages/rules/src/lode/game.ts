/**
 * Lodě — rozmísti flotilu, střílej naslepo do soupeřova moře.
 *
 * Lodě se nesmí dotýkat ani rohem. Zásah dává další výstřel. Kolem
 * potopené lodi se pole odkryjí sama (stejně by tam nic nebylo).
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const LODE_RULES_VERSION = 2;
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

/** Pole lodi od levého horního konce. */
export const shipCells = (from: number, length: number, horizontal: boolean): number[] =>
  Array.from({ length }, (_, k) => from + k * (horizontal ? 1 : SIZE));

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

/** Co o soupeřově moři ví ten, kdo do něj střílí. Skryté lodě tu nejsou. */
export interface EnemyView {
  /** Pole, kam už nemá smysl střílet. */
  closed: ReadonlySet<number>;
  /** Zásahy do lodí, které ještě plavou. */
  hits: number[];
  /** Délky lodí, které zbývají. */
  left: number[];
}

export function viewOf(sea: Sea): EnemyView {
  const afloat = sea.ships.filter((s) => !isSunk(sea, s));
  return {
    closed: new Set(sea.shots),
    hits: afloat.flatMap((s) => s.cells.filter((c) => sea.shots.has(c))),
    left: afloat.map((s) => s.cells.length),
  };
}

/** Kolika způsoby se na každé pole vejdou zbylé lodě; `through` chce jen polohy přes zásah. */
function density(view: EnemyView, through: boolean): Map<number, number> {
  const out = new Map<number, number>();
  const hits = new Set(view.hits);
  for (const len of view.left) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      for (const horizontal of len === 1 ? [true] : [true, false]) {
        if (horizontal ? x + len > SIZE : y + len > SIZE) continue;
        const cells = shipCells(y * SIZE + x, len, horizontal);
        if (cells.some((c) => view.closed.has(c) && !hits.has(c))) continue;
        const known = cells.filter((c) => hits.has(c)).length;
        if (through ? known === 0 : known > 0) continue;
        // Poloha, která vysvětlí víc zásahů, je mnohem pravděpodobnější.
        const weight = through ? 10 ** known : 1;
        for (const c of cells) if (!hits.has(c)) out.set(c, (out.get(c) ?? 0) + weight);
      }
    }
  }
  return out;
}

/** Kam vystřelí počítač — rozhoduje jen z toho, co vidí i hráč. */
export function pickTarget(view: EnemyView, level: Level, rng: Rng): number {
  const free = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !view.closed.has(i));
  if (level === 'lehka') return rng.pick(free);
  const { hits } = view;
  const best = (values: Map<number, number>): number => {
    let target = -1, top = 0;
    for (const i of rng.shuffle(free)) { const v = values.get(i) ?? 0; if (v > top) { top = v; target = i; } }
    return target;
  };
  if (hits.length) {
    if (level === 'tezka') { const t = best(density(view, true)); if (t >= 0) return t; }
    const row = (i: number): number => Math.floor(i / SIZE);
    const horizontal = hits.length > 1 && hits.every((h) => row(h) === row(hits[0]!));
    const vertical = hits.length > 1 && hits.every((h) => h % SIZE === hits[0]! % SIZE);
    const steps: [number, number][] = horizontal ? [[1, 0], [-1, 0]] : vertical ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const next = hits.flatMap((h) => steps.map(([dx, dy]) => [h % SIZE + dx, row(h) + dy] as const))
      .filter(([x, y]) => x >= 0 && y >= 0 && x < SIZE && y < SIZE)
      .map(([x, y]) => y * SIZE + x)
      .filter((i) => !view.closed.has(i));
    if (next.length) return rng.pick(next);
  }
  if (level === 'stredni') {
    const parity = free.filter((i) => (i % SIZE + Math.floor(i / SIZE)) % 2 === 0);
    return rng.pick(parity.length ? parity : free);
  }
  const target = best(density(view, false));
  return target >= 0 ? target : rng.pick(free);
}

export const aiTarget = (sea: Sea, level: Level, rng: Rng): number => pickTarget(viewOf(sea), level, rng);

export interface LodeGame {
  readonly seas: [Sea, Sea];
  /** Kdo střílí: 0 = hráč 1 (střílí do moře 1), 1 = hráč 2 / počítač. */
  turn: 0 | 1;
  winner: number;
  fire(i: number): ShotResult;
  rerollFleet(player: 0 | 1): void;
  /** Přesune loď, když se vejde na desku a žádné jiné se nedotkne ani rohem. */
  placeShip(player: 0 | 1, ship: number, x: number, y: number, horizontal: boolean): boolean;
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
    placeShip(player, ship, x, y, horizontal) {
      const { ships, shots } = seas[player];
      const length = ships[ship]?.cells.length ?? 0;
      if (!length || shots.size || x < 0 || y < 0 || (horizontal ? x + length > SIZE || y >= SIZE : y + length > SIZE || x >= SIZE)) return false;
      const cells = shipCells(y * SIZE + x, length, horizontal);
      const taken = new Set(ships.flatMap((s, i) => (i === ship ? [] : s.cells.flatMap((c) => [c, ...neighbors8(c)]))));
      if (cells.some((c) => taken.has(c))) return false;
      ships[ship]!.cells = cells;
      return true;
    },
  };
  return game;
}
