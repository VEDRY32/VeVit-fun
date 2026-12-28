/**
 * Mosty — spoj ostrovy mosty podle čísel.
 *
 * Číslo na ostrově říká, kolik mostů z něj vede. Mezi dvěma ostrovy smí
 * vést nejvýš dva mosty, jen vodorovně nebo svisle, nesmí se křížit a
 * všechny ostrovy musí být nakonec propojené. Generátor staví ostrovy
 * náhodným růstem a řešič ověří, že řešení je jediné.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const MOSTY_RULES_VERSION = 1;

export interface Island { x: number; y: number; need: number }
export interface Edge { a: number; b: number; horizontal: boolean }

export interface MostyPuzzle {
  width: number;
  height: number;
  islands: Island[];
  edges: Edge[];
  /** Řešení: počet mostů pro každou hranu. */
  solution: number[];
}

/** Hrany mezi ostrovy, které na sebe „vidí" (nic mezi nimi). */
export function visibleEdges(width: number, height: number, islands: { x: number; y: number }[]): Edge[] {
  const at = new Map<number, number>();
  islands.forEach((p, i) => at.set(p.y * width + p.x, i));
  const edges: Edge[] = [];
  islands.forEach((p, i) => {
    for (let x = p.x + 1; x < width; x++) {
      const j = at.get(p.y * width + x);
      if (j != null) { edges.push({ a: i, b: j, horizontal: true }); break; }
    }
    for (let y = p.y + 1; y < height; y++) {
      const j = at.get(y * width + p.x);
      if (j != null) { edges.push({ a: i, b: j, horizontal: false }); break; }
    }
  });
  return edges;
}

/** Kříží se dvě hrany? */
export function crosses(islands: { x: number; y: number }[], e: Edge, f: Edge): boolean {
  if (e.horizontal === f.horizontal) return false;
  const h = e.horizontal ? e : f;
  const v = e.horizontal ? f : e;
  const hy = islands[h.a]!.y;
  const hx0 = Math.min(islands[h.a]!.x, islands[h.b]!.x), hx1 = Math.max(islands[h.a]!.x, islands[h.b]!.x);
  const vx = islands[v.a]!.x;
  const vy0 = Math.min(islands[v.a]!.y, islands[v.b]!.y), vy1 = Math.max(islands[v.a]!.y, islands[v.b]!.y);
  return vx > hx0 && vx < hx1 && hy > vy0 && hy < vy1;
}

function isConnected(n: number, edges: Edge[], counts: number[]): boolean {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  edges.forEach((e, k) => { if (counts[k]! > 0) parent[find(e.a)] = find(e.b); });
  const root = find(0);
  for (let i = 1; i < n; i++) if (find(i) !== root) return false;
  return true;
}

/** Spočítá řešení (zastaví se na `limit`). */
export function countSolutions(width: number, height: number, islands: Island[], limit = 2): number {
  const edges = visibleEdges(width, height, islands);
  const counts = Array<number>(edges.length).fill(0);
  const sum = Array<number>(islands.length).fill(0);
  // Zbývající kapacita hran, které ještě nebyly rozhodnuté, pro každý ostrov.
  const open = Array<number>(islands.length).fill(0);
  edges.forEach((e) => { open[e.a]! += 2; open[e.b]! += 2; });
  const crossing = edges.map((e) => edges.map((f, j) => (crosses(islands, e, f) ? j : -1)).filter((j) => j >= 0));
  let found = 0;

  const rec = (k: number): void => {
    if (found >= limit) return;
    if (k === edges.length) {
      if (islands.every((p, i) => sum[i] === p.need) && isConnected(islands.length, edges, counts)) found++;
      return;
    }
    const e = edges[k]!;
    open[e.a]! -= 2;
    open[e.b]! -= 2;
    for (let c = 0; c <= 2; c++) {
      if (c > 0 && crossing[k]!.some((j) => j < k && counts[j]! > 0)) break;
      if (sum[e.a]! + c > islands[e.a]!.need || sum[e.b]! + c > islands[e.b]!.need) break;
      // Když ani zbylé hrany nedoplní ostrov, tahle volba nevede k řešení.
      if (sum[e.a]! + c + open[e.a]! < islands[e.a]!.need) continue;
      if (sum[e.b]! + c + open[e.b]! < islands[e.b]!.need) continue;
      counts[k] = c;
      sum[e.a]! += c;
      sum[e.b]! += c;
      rec(k + 1);
      sum[e.a]! -= c;
      sum[e.b]! -= c;
      counts[k] = 0;
    }
    open[e.a]! += 2;
    open[e.b]! += 2;
  };
  rec(0);
  return found;
}

function grow(rng: Rng, width: number, height: number, target: number): { islands: Island[]; bridges: { a: number; b: number; c: number }[] } {
  const islands: Island[] = [{ x: rng.int(0, width), y: rng.int(0, height), need: 0 }];
  const occupied = new Set<number>([islands[0]!.y * width + islands[0]!.x]);
  const bridgeCells = new Set<number>();
  const bridges: { a: number; b: number; c: number }[] = [];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  for (let tries = 0; tries < 600 && islands.length < target; tries++) {
    const from = rng.int(0, islands.length);
    const p = islands[from]!;
    const [dx, dy] = rng.pick(DIRS);
    const dist = rng.int(2, 5);
    const nx = p.x + dx * dist, ny = p.y + dy * dist;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    let ok = true;
    const cells: number[] = [];
    for (let k = 1; k < dist; k++) {
      const i = (p.y + dy * k) * width + p.x + dx * k;
      if (occupied.has(i) || bridgeCells.has(i)) { ok = false; break; }
      cells.push(i);
    }
    const ni = ny * width + nx;
    if (!ok || occupied.has(ni) || bridgeCells.has(ni)) continue;
    // Nový ostrov nesmí sousedit s jiným — pak by se to špatně četlo.
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => occupied.has((ny + ay!) * width + nx + ax!) && !(nx + ax! === p.x && ny + ay! === p.y))) continue;
    islands.push({ x: nx, y: ny, need: 0 });
    occupied.add(ni);
    cells.forEach((i) => bridgeCells.add(i));
    bridges.push({ a: from, b: islands.length - 1, c: rng.chance(0.4) ? 2 : 1 });
  }
  return { islands, bridges };
}

export function generateMosty(seed: string, width: number, height: number, target: number): MostyPuzzle {
  for (let round = 0; round < 400; round++) {
    const rng = createRng(`mosty:${width}x${height}:${seed}:${round}`);
    const { islands, bridges } = grow(rng, width, height, target);
    if (islands.length < target) continue;
    const edges = visibleEdges(width, height, islands);
    const solution = Array<number>(edges.length).fill(0);
    let valid = true;
    for (const b of bridges) {
      const k = edges.findIndex((e) => (e.a === b.a && e.b === b.b) || (e.a === b.b && e.b === b.a));
      if (k < 0) { valid = false; break; }
      solution[k] = b.c;
    }
    if (!valid) continue;
    islands.forEach((p) => { p.need = 0; });
    edges.forEach((e, k) => { islands[e.a]!.need += solution[k]!; islands[e.b]!.need += solution[k]!; });
    if (countSolutions(width, height, islands) !== 1) continue;
    return { width, height, islands, edges, solution };
  }
  throw new Error('Mosty se nepodařilo vygenerovat');
}

export interface MostyGame {
  readonly puzzle: MostyPuzzle;
  readonly counts: number[];
  /** Přidá most mezi ostrovy (0 → 1 → 2 → 0). Vrací false, když by most křížil jiný. */
  cycle(a: number, b: number): boolean;
  /** Hrana s mostem, který by nový most mezi ostrovy křížil, nebo -1. */
  blocker(a: number, b: number): number;
  /** Vrátí poslední postavený nebo zbořený most. */
  undo(): boolean;
  /** Soused ostrova v daném směru, nebo -1. */
  neighbor(island: number, dx: number, dy: number): number;
  bridgesAt(island: number): number;
  solved(): boolean;
  moves: number;
}

export function createMosty(seed: string, width: number, height: number, target: number): MostyGame {
  const puzzle = generateMosty(seed, width, height, target);
  const counts = Array<number>(puzzle.edges.length).fill(0);
  const edgeOf = (a: number, b: number): number => puzzle.edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const history: [number, number][] = [];
  const game: MostyGame = {
    puzzle,
    counts,
    moves: 0,
    cycle(a, b) {
      const k = edgeOf(a, b);
      if (k < 0) return false;
      const next = (counts[k]! + 1) % 3;
      if (next > 0 && game.blocker(a, b) >= 0) return false;
      history.push([k, counts[k]!]);
      counts[k] = next;
      game.moves++;
      return true;
    },
    blocker(a, b) {
      const k = edgeOf(a, b);
      return k < 0 ? -1 : puzzle.edges.findIndex((f, j) => counts[j]! > 0 && crosses(puzzle.islands, puzzle.edges[k]!, f));
    },
    undo() {
      const last = history.pop();
      if (!last) return false;
      counts[last[0]] = last[1];
      return true;
    },
    neighbor(island, dx, dy) {
      const p = puzzle.islands[island]!;
      let best = -1;
      let bestDist = Infinity;
      puzzle.edges.forEach((e) => {
        const other = e.a === island ? e.b : e.b === island ? e.a : -1;
        if (other < 0) return;
        const q = puzzle.islands[other]!;
        const ox = Math.sign(q.x - p.x), oy = Math.sign(q.y - p.y);
        if (ox === dx && oy === dy) {
          const d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
          if (d < bestDist) { bestDist = d; best = other; }
        }
      });
      return best;
    },
    bridgesAt(island) {
      return puzzle.edges.reduce((n, e, k) => n + (e.a === island || e.b === island ? counts[k]! : 0), 0);
    },
    solved() {
      return puzzle.islands.every((p, i) => game.bridgesAt(i) === p.need) && isConnected(puzzle.islands.length, puzzle.edges, counts);
    },
  };
  return game;
}
