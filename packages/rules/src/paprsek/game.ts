/**
 * Paprsek — natáčíš zrcadla tak, aby barevné paprsky došly do cílů stejné
 * barvy. Polopropustné sklo paprsek rozdělí, barevný filtr pustí jen svou
 * barvu. Úroveň vzniká vedením paprsku od zdroje k cíli přes náhodná
 * zrcadla (takže řešení existuje), pak se přidají návnady a vše se pootočí.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const PAPRSEK_RULES_VERSION = 1;

export type Piece =
  | { kind: 'empty' }
  | { kind: 'wall' }
  | { kind: 'emitter'; color: number; dir: number }
  | { kind: 'target'; color: number }
  | { kind: 'mirror'; slash: boolean; fixed: boolean }
  | { kind: 'splitter'; slash: boolean }
  | { kind: 'filter'; color: number };

/** Směry: 0 = vpravo, 1 = dolů, 2 = vlevo, 3 = nahoru. */
export const DX = [1, 0, -1, 0];
export const DY = [0, 1, 0, -1];

/** Odraz od zrcadla „/" a „\". */
export const reflect = (dir: number, slash: boolean): number => (slash ? [3, 2, 1, 0][dir]! : [1, 0, 3, 2][dir]!);

export interface PaprsekLevel { size: number; cells: Piece[]; colors: number; solution: boolean[] }

export interface BeamSegment { x0: number; y0: number; x1: number; y1: number; color: number }

/** Proletí paprsky a vrátí úseky a rozsvícené cíle (index → barvy). */
export function trace(level: { size: number; cells: Piece[] }): { segments: BeamSegment[]; lit: Map<number, Set<number>> } {
  const { size, cells } = level;
  const segments: BeamSegment[] = [];
  const lit = new Map<number, Set<number>>();
  const seen = new Set<number>();
  const queue: { x: number; y: number; dir: number; color: number }[] = [];
  cells.forEach((p, i) => { if (p.kind === 'emitter') queue.push({ x: i % size, y: Math.floor(i / size), dir: p.dir, color: p.color }); });
  while (queue.length) {
    const beam = queue.shift()!;
    let { x, y, dir } = beam;
    const sx = x, sy = y;
    for (;;) {
      const nx = x + DX[dir]!, ny = y + DY[dir]!;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) { segments.push({ x0: sx, y0: sy, x1: x + DX[dir]! * 0.5, y1: y + DY[dir]! * 0.5, color: beam.color }); break; }
      x = nx; y = ny;
      const i = y * size + x;
      const key = (i * 4 + dir) * 8 + beam.color;
      if (seen.has(key)) { segments.push({ x0: sx, y0: sy, x1: x, y1: y, color: beam.color }); break; }
      seen.add(key);
      const p = cells[i]!;
      if (p.kind === 'empty') continue;
      segments.push({ x0: sx, y0: sy, x1: x, y1: y, color: beam.color });
      if (p.kind === 'mirror') queue.push({ x, y, dir: reflect(dir, p.slash), color: beam.color });
      else if (p.kind === 'splitter') {
        queue.push({ x, y, dir: reflect(dir, p.slash), color: beam.color });
        queue.push({ x, y, dir, color: beam.color });
      } else if (p.kind === 'filter') {
        if (p.color === beam.color) queue.push({ x, y, dir, color: beam.color });
      } else if (p.kind === 'target') {
        let set = lit.get(i);
        if (!set) { set = new Set(); lit.set(i, set); }
        set.add(beam.color);
      }
      break;
    }
  }
  return { segments, lit };
}

export function isSolved(level: { size: number; cells: Piece[] }): boolean {
  const { lit } = trace(level);
  return level.cells.every((p, i) => p.kind !== 'target' || (lit.get(i)?.has(p.color) === true && lit.get(i)!.size === 1));
}

function tryBuild(rng: Rng, size: number, colors: number, mirrorsPerBeam: number, decoys: number): PaprsekLevel | null {
  const cells: Piece[] = Array.from({ length: size * size }, () => ({ kind: 'empty' }) as Piece);
  const pathCells = new Set<number>();
  for (let color = 0; color < colors; color++) {
    // Zdroj na okraji, svítí dovnitř.
    const side = rng.int(0, 4);
    const k = rng.int(1, size - 1);
    const [x0, y0, dir0] = [[0, k, 0], [k, 0, 1], [size - 1, k, 2], [k, size - 1, 3]][side]!;
    const start = y0! * size + x0!;
    if (cells[start]!.kind !== 'empty' || pathCells.has(start)) return null;
    cells[start] = { kind: 'emitter', color, dir: dir0! };
    let x = x0!, y = y0!, dir = dir0!;
    const turns = mirrorsPerBeam;
    for (let t = 0; t <= turns; t++) {
      const run = rng.int(1, Math.max(2, size - 2));
      let moved = 0;
      for (let s = 0; s < run; s++) {
        const nx = x + DX[dir]!, ny = y + DY[dir]!;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) break;
        if (cells[ny * size + nx]!.kind !== 'empty') break;
        x = nx; y = ny; moved++;
        pathCells.add(y * size + x);
      }
      if (moved === 0) return null;
      const i = y * size + x;
      if (t === turns) {
        cells[i] = { kind: 'target', color };
      } else {
        const slash = rng.chance(0.5);
        const useSplitter = colors > 1 && rng.chance(0.12);
        cells[i] = useSplitter ? { kind: 'splitter', slash } : { kind: 'mirror', slash, fixed: false };
        dir = reflect(dir, slash);
      }
    }
  }
  // Návnady a zdi mimo cesty paprsků.
  for (let d = 0; d < decoys; d++) {
    const i = rng.int(0, size * size);
    if (cells[i]!.kind !== 'empty' || pathCells.has(i)) continue;
    const r = rng.next();
    cells[i] = r < 0.55 ? { kind: 'mirror', slash: rng.chance(0.5), fixed: false } : r < 0.8 ? { kind: 'wall' } : { kind: 'filter', color: rng.int(0, colors) };
  }
  const level: PaprsekLevel = { size, cells, colors, solution: cells.map((p) => (p.kind === 'mirror' || p.kind === 'splitter') && p.slash) };
  if (!isSolved(level)) return null;
  // Zamíchat: každé zrcadlo s polovičním pravděpodobností otočit.
  let flipped = 0;
  for (const p of cells) if (p.kind === 'mirror' && rng.chance(0.6)) { p.slash = !p.slash; flipped++; }
  if (flipped === 0 || isSolved(level)) return null;
  return level;
}

export function generatePaprsek(seed: string, level: number): PaprsekLevel {
  const size = 6 + Math.min(3, Math.floor(level / 4));
  const colors = 1 + Math.min(2, Math.floor(level / 4));
  const mirrors = 2 + Math.min(2, Math.floor(level / 5));
  const decoys = 2 + level;
  for (let round = 0; round < 2000; round++) {
    const rng = createRng(`paprsek:${seed}:${level}:${round}`);
    const built = tryBuild(rng, size, colors, mirrors, decoys);
    if (built) return built;
  }
  throw new Error('Úroveň Paprsku se nepodařilo vygenerovat');
}

export const PAPRSEK_LEVELS = 24;

export interface PaprsekGame {
  readonly level: PaprsekLevel;
  clicks: number;
  /** Otočí zrcadlo / sklo na poli. */
  toggle(i: number): boolean;
  solved(): boolean;
  /** Nejmenší počet otočení do řešení podle vzoru. */
  minClicks(): number;
}

export function createPaprsek(seed: string, levelIndex: number): PaprsekGame {
  const level = generatePaprsek(seed, levelIndex);
  const min = level.cells.filter((p, i) => (p.kind === 'mirror' || p.kind === 'splitter') && p.slash !== level.solution[i]).length;
  const game: PaprsekGame = {
    level,
    clicks: 0,
    toggle(i) {
      const p = level.cells[i];
      if (!p || !((p.kind === 'mirror' && !p.fixed) || p.kind === 'splitter')) return false;
      p.slash = !p.slash;
      game.clicks++;
      return true;
    },
    solved: () => isSolved(level),
    minClicks: () => min,
  };
  return game;
}
