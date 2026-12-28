/**
 * Spojovačka — spoj dvojice stejných barev čarami a vyplň celou plochu.
 *
 * Generátor vezme hamiltonovskou cestu přes celou mřížku (hadovitá cesta
 * zamíchaná „backbite" tahy), rozseká ji na úseky a konce úseků jsou
 * dvojice. Řešení tedy vždy existuje; hra přijme jakékoliv, které spojí
 * všechny dvojice a vyplní všechna pole.
 */

import { createRng } from '@vevit-games/engine/core';

export const SPOJOVACKA_RULES_VERSION = 1;

export interface SpojovackaPuzzle {
  size: number;
  /** Dvojice koncových polí, index = barva. */
  pairs: [number, number][];
  /** Vzorové řešení (úseky cesty). */
  solution: number[][];
}

const neighbors = (size: number, i: number): number[] => {
  const x = i % size, y = Math.floor(i / size);
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < size - 1) out.push(i + 1);
  if (y > 0) out.push(i - size);
  if (y < size - 1) out.push(i + size);
  return out;
};

export const adjacent = (size: number, a: number, b: number): boolean => neighbors(size, a).includes(b);

export function generateSpojovacka(seed: string, size: number): SpojovackaPuzzle {
  const rng = createRng(`spojovacka:${size}:${seed}`);
  // Hadovitá cesta po řádcích.
  let path: number[] = [];
  for (let y = 0; y < size; y++) for (let k = 0; k < size; k++) path.push(y * size + (y % 2 === 0 ? k : size - 1 - k));
  // Backbite: konec cesty se „zakousne" do souseda a kus cesty se otočí.
  for (let m = 0; m < size * size * 30; m++) {
    if (rng.chance(0.5)) path.reverse();
    const end = path[0]!;
    const options = neighbors(size, end).filter((n) => n !== path[1]);
    const n = rng.pick(options);
    const k = path.indexOf(n);
    path = [...path.slice(0, k).reverse(), ...path.slice(k)];
  }
  const colors = Math.min(12, size + Math.floor(size / 3));
  const segments: number[][] = [];
  let rest = path;
  for (let c = 0; c < colors - 1 && rest.length >= 6; c++) {
    const remainingColors = colors - c;
    const avg = rest.length / remainingColors;
    const len = Math.max(3, Math.min(rest.length - 3, Math.round(avg * (0.6 + rng.next() * 0.8))));
    segments.push(rest.slice(0, len));
    rest = rest.slice(len);
  }
  segments.push(rest);
  return { size, pairs: segments.map((s) => [s[0]!, s[s.length - 1]!]), solution: segments };
}

export interface SpojovackaGame {
  readonly puzzle: SpojovackaPuzzle;
  /** Nakreslené čáry, index = barva. */
  readonly paths: number[][];
  colorAt(cell: number): number;
  endpointColor(cell: number): number;
  /** Začne tah z pole (koncový bod nebo kus vlastní čáry). Vrací barvu, nebo -1. */
  begin(cell: number): number;
  /** Prodlouží aktivní čáru o sousední pole. */
  extend(cell: number): boolean;
  end(): void;
  /** Vrátí poslední tah. */
  undo(): boolean;
  connected(color: number): boolean;
  solved(): boolean;
  moves: number;
}

export function createSpojovacka(seed: string, size: number): SpojovackaGame {
  const puzzle = generateSpojovacka(seed, size);
  const paths: number[][] = puzzle.pairs.map(() => []);
  const endpoint = new Map<number, number>();
  puzzle.pairs.forEach(([a, b], c) => { endpoint.set(a, c); endpoint.set(b, c); });
  let active = -1;
  /** Stav čar na začátku tahu: přetnutá cizí čára se při couvání obnoví. */
  let before: number[][] = [];
  const history: number[][][] = [];
  const recut = (): void => {
    const own = new Set(paths[active]);
    before.forEach((p, c) => {
      if (c === active) return;
      const at = p.findIndex((cell) => own.has(cell));
      paths[c] = at < 0 ? [...p] : p.slice(0, at);
    });
  };

  const colorAt = (cell: number): number => paths.findIndex((p) => p.includes(cell));
  const connected = (c: number): boolean => {
    const p = paths[c]!;
    const [a, b] = puzzle.pairs[c]!;
    return p.length >= 2 && ((p[0] === a && p[p.length - 1] === b) || (p[0] === b && p[p.length - 1] === a));
  };

  const game: SpojovackaGame = {
    puzzle,
    paths,
    moves: 0,
    colorAt,
    endpointColor: (cell) => endpoint.get(cell) ?? -1,
    begin(cell) {
      const ep = endpoint.get(cell);
      before = paths.map((p) => [...p]);
      if (ep != null) {
        paths[ep] = [cell];
        active = ep;
        return ep;
      }
      const c = colorAt(cell);
      if (c < 0) return -1;
      paths[c] = paths[c]!.slice(0, paths[c]!.indexOf(cell) + 1);
      active = c;
      return c;
    },
    extend(cell) {
      if (active < 0) return false;
      const p = paths[active]!;
      const last = p[p.length - 1]!;
      if (cell === last) return false;
      const at = p.indexOf(cell);
      if (at >= 0) { paths[active] = p.slice(0, at + 1); recut(); return true; }
      if (!adjacent(size, last, cell)) return false;
      if (connected(active)) return false;
      const ep = endpoint.get(cell);
      if (ep != null && ep !== active) return false;
      p.push(cell);
      recut();
      return true;
    },
    end() {
      if (active >= 0) {
        game.moves++;
        if (paths.some((p, c) => p.join() !== before[c]!.join())) history.push(before);
      }
      active = -1;
    },
    undo() {
      const last = history.pop();
      if (!last || active >= 0) return false;
      last.forEach((p, c) => { paths[c] = p; });
      return true;
    },
    connected,
    solved() {
      if (!puzzle.pairs.every((_, c) => connected(c))) return false;
      return paths.reduce((n, p) => n + p.length, 0) === size * size;
    },
  };
  return game;
}
