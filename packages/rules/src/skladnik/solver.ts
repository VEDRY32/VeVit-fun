/**
 * Řešič Skladníka — BFS přes posuny beden.
 *
 * Stav = pozice beden + nejmenší pole, kam se skladník dostane bez posunu
 * (normalizace: všechny polohy hráče v jedné oblasti jsou jeden stav).
 * Soubor je samostatný (žádné importy), aby ho uměl spustit i generátor.
 */

export interface ParsedLevel {
  width: number;
  height: number;
  walls: boolean[];
  goals: number[];
  boxes: number[];
  player: number;
}

export function parseLevel(rows: readonly string[]): ParsedLevel {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const walls: boolean[] = [];
  const goals: number[] = [];
  const boxes: number[] = [];
  let player = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = rows[y]![x] ?? ' ';
      const i = y * width + x;
      walls.push(ch === '#');
      if (ch === '.' || ch === '*' || ch === '+') goals.push(i);
      if (ch === '$' || ch === '*') boxes.push(i);
      if (ch === '@' || ch === '+') player = i;
    }
  }
  return { width, height, walls, goals, boxes, player };
}

/** Rohová mrtvá pole: bedna tam nejde vytlačit zpátky a není to cíl. */
export function deadCells(level: ParsedLevel): boolean[] {
  const { width, walls, goals } = level;
  const goal = new Set(goals);
  return walls.map((w, i) => {
    if (w || goal.has(i)) return false;
    const up = walls[i - width] ?? true, down = walls[i + width] ?? true;
    const left = walls[i - 1] ?? true, right = walls[i + 1] ?? true;
    return (up || down) && (left || right);
  });
}

/** Nejmenší počet posunů k vyřešení, nebo -1 (nebo -2 při překročení limitu stavů). */
export function solveSkladnik(level: ParsedLevel, maxStates = 400_000): number {
  const { width, walls, goals } = level;
  const dead = deadCells(level);
  const goalSet = new Set(goals);
  const DIRS = [1, -1, width, -width];

  const reach = (boxes: Set<number>, from: number): { min: number; seen: Uint8Array } => {
    const seen = new Uint8Array(walls.length);
    const stack = [from];
    seen[from] = 1;
    let min = from;
    while (stack.length) {
      const p = stack.pop()!;
      if (p < min) min = p;
      for (const d of DIRS) {
        const q = p + d;
        if (q < 0 || q >= walls.length || seen[q] || walls[q] || boxes.has(q)) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    return { min, seen };
  };

  const key = (boxes: number[], p: number): string => `${boxes.join(',')}|${p}`;
  const start = [...level.boxes].sort((a, b) => a - b);
  if (start.every((b) => goalSet.has(b))) return 0;
  const startReach = reach(new Set(start), level.player);
  let frontier: { boxes: number[]; player: number }[] = [{ boxes: start, player: level.player }];
  const visited = new Set<string>([key(start, startReach.min)]);
  let depth = 0;
  while (frontier.length) {
    depth++;
    const next: typeof frontier = [];
    for (const st of frontier) {
      const boxSet = new Set(st.boxes);
      const { seen } = reach(boxSet, st.player);
      for (const b of st.boxes) {
        for (const d of DIRS) {
          const from = b - d, to = b + d;
          if (from < 0 || to < 0 || to >= walls.length || !seen[from]) continue;
          if (walls[to] || boxSet.has(to) || dead[to]) continue;
          const boxes = st.boxes.map((x) => (x === b ? to : x)).sort((a, c) => a - c);
          if (boxes.every((x) => goalSet.has(x))) return depth;
          const r = reach(new Set(boxes), b);
          const k = key(boxes, r.min);
          if (visited.has(k)) continue;
          visited.add(k);
          if (visited.size > maxStates) return -2;
          next.push({ boxes, player: b });
        }
      }
    }
    frontier = next;
  }
  return -1;
}
