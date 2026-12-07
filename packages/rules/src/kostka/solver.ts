/**
 * Řešič Kostky — nejkratší řešení prohledáváním do šířky.
 *
 * Soubor je záměrně bez importů: používá ho generátor úrovní
 * (`scripts/gen-kostka.mjs`, běží v Node přímo nad TypeScriptem)
 * i testy. Pravidla musí přesně odpovídat `game.ts`:
 * - cíl `o` se splní jen nastojato, naležato se přes něj přejde,
 * - křehká `k` nesnese stojící kostku,
 * - spínač `s` přepne všechny mosty, když na něj dosedne kterákoliv část,
 * - mosty `m` (vypnutý) a `M` (zapnutý).
 */

type Orient = 0 | 1 | 2; // 0 stojí, 1 leží podél x, 2 leží podél y

export interface SolveResult {
  /** Nejmenší počet tahů, nebo `null`, když úroveň nejde dohrát. */
  moves: number | null;
  /** Kolik stavů řešič prošel — hrubé měřítko obtížnosti. */
  explored: number;
  /** Tahy řešení (u = nahoru, d, l, r). */
  path: string;
}

const DIRS: Array<[string, number, number]> = [['u', 0, -1], ['d', 0, 1], ['l', -1, 0], ['r', 1, 0]];

export function solveKostka(rows: string[], limit = 200000, touched?: Set<number>): SolveResult {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= w || y >= h ? ' ' : rows[y]![x] ?? ' ');

  let sx = 0;
  let sy = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (at(x, y) === '@') { sx = x; sy = y; }
  }

  const solid = (x: number, y: number, flip: number): boolean => {
    const c = at(x, y);
    if (c === ' ') return false;
    if (c === 'm') return flip === 1;
    if (c === 'M') return flip === 0;
    return true;
  };

  const roll = (x: number, y: number, o: Orient, dx: number, dy: number): [number, number, Orient] => {
    if (dx === 1) {
      if (o === 0) return [x + 1, y, 1];
      if (o === 1) return [x + 2, y, 0];
      return [x + 1, y, 2];
    }
    if (dx === -1) {
      if (o === 0) return [x - 2, y, 1];
      if (o === 1) return [x - 1, y, 0];
      return [x - 1, y, 2];
    }
    if (dy === 1) {
      if (o === 0) return [x, y + 1, 2];
      if (o === 2) return [x, y + 2, 0];
      return [x, y + 1, 1];
    }
    if (o === 0) return [x, y - 2, 2];
    if (o === 2) return [x, y - 1, 0];
    return [x, y - 1, 1];
  };

  const key = (x: number, y: number, o: number, f: number): number => ((y * w + x) * 3 + o) * 2 + f;
  const seen = new Map<number, number>(); // stav → předchůdce
  const how = new Map<number, string>();
  const start = key(sx, sy, 0, 0);
  seen.set(start, -1);
  let frontier: Array<[number, number, Orient, number]> = [[sx, sy, 0, 0]];
  let depth = 0;
  let explored = 0;

  while (frontier.length > 0 && explored < limit) {
    depth++;
    const next: Array<[number, number, Orient, number]> = [];
    for (const [x, y, o, f] of frontier) {
      const from = key(x, y, o, f);
      for (const [name, dx, dy] of DIRS) {
        explored++;
        const [nx, ny, no] = roll(x, y, o, dx, dy);
        const cells: Array<[number, number]> = no === 0 ? [[nx, ny]] : no === 1 ? [[nx, ny], [nx + 1, ny]] : [[nx, ny], [nx, ny + 1]];
        if (no === 0 && at(nx, ny) === 'o' && !touched) {
          let path = name;
          let cur = from;
          while (cur !== start) {
            path = how.get(cur)! + path;
            cur = seen.get(cur)!;
          }
          return { moves: depth, explored, path };
        }
        if (cells.some(([cx, cy]) => !solid(cx, cy, f))) continue;
        if (no === 0 && at(nx, ny) === 'k') continue;
        if (touched) for (const [cx, cy] of cells) touched.add(cy * w + cx);
        let nf = f;
        if (cells.some(([cx, cy]) => at(cx, cy) === 's')) nf = 1 - f;
        const k = key(nx, ny, no, nf);
        if (seen.has(k)) continue;
        seen.set(k, from);
        how.set(k, name);
        next.push([nx, ny, no, nf]);
      }
    }
    frontier = next;
  }
  return { moves: null, explored, path: '' };
}

/** Buňky, na které kostka může vůbec dosednout (pro úklid nepoužitých dlaždic). */
export function reachableCells(rows: string[]): Set<number> {
  const touched = new Set<number>();
  solveKostka(rows, 400000, touched);
  return touched;
}
