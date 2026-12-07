/**
 * Úrovně Náklonu — vlastní bludiště na naklápěcí desce.
 *
 * Legenda:
 *   `#` zeď   `.` podlaha   ` ` díra (kulička propadne)
 *   `@` start `o` cíl       `*` drahokam (bonus)
 *   `>` `<` `^` `v` ventilátor, který kuličku tlačí daným směrem
 */

export interface NaklonLevel {
  name: string;
  rows: string[];
  /** Čas na tři hvězdičky (s). */
  par: number;
}

export const LEVELS: NaklonLevel[] = [
  {
    name: 'Rozjezd', par: 10,
    rows: [
      '#########',
      '#@......#',
      '#.......#',
      '#..*....#',
      '#.......#',
      '#......o#',
      '#########',
    ],
  },
  {
    name: 'Zatáčka', par: 14,
    rows: [
      '###########',
      '#@........#',
      '#######...#',
      '#*....#...#',
      '#.....#...#',
      '#.........#',
      '#o#########',
      '###########',
    ],
  },
  {
    name: 'První díra', par: 16,
    rows: [
      '###########',
      '#@...#....#',
      '#....#.*..#',
      '#.  .#....#',
      '#.  ...  .#',
      '#.......  #',
      '#*..#....o#',
      '###########',
    ],
  },
  {
    name: 'Had', par: 22,
    rows: [
      '#############',
      '#@..........#',
      '##########..#',
      '#*..........#',
      '#..##########',
      '#..........*#',
      '##########..#',
      '#o..........#',
      '#############',
    ],
  },
  {
    name: 'Ostrůvky', par: 20,
    rows: [
      '#############',
      '#@..   ...*.#',
      '#...   .....#',
      '#...........#',
      '#   ...   ..#',
      '#.*.... ....#',
      '#....    ...#',
      '#.........o.#',
      '#############',
    ],
  },
  {
    name: 'Větrný tunel', par: 18,
    rows: [
      '#############',
      '#@..........#',
      '#.>>>>>>>>..#',
      '#..........*#',
      '#  ######  .#',
      '#.....*.....#',
      '#..<<<<<<<..#',
      '#o..........#',
      '#############',
    ],
  },
  {
    name: 'Lávka', par: 18,
    rows: [
      '#############',
      '#@.........*#',
      '#.          #',
      '#........   #',
      '#       ..  #',
      '#*......... #',
      '#.        ..#',
      '#..........o#',
      '#############',
    ],
  },
  {
    name: 'Bludiště', par: 30,
    rows: [
      '###############',
      '#@..#.....#..*#',
      '#.#.#.###.#.#.#',
      '#.#...#...#.#.#',
      '#.#####.###.#.#',
      '#...#...#...#.#',
      '###.#.###.###.#',
      '#*..#.....#...#',
      '#.#######.#.###',
      '#.........#..o#',
      '###############',
    ],
  },
  {
    name: 'Kotel', par: 24,
    rows: [
      '#############',
      '#@....v.....#',
      '#.....v..*..#',
      '#..   v   ..#',
      '#..  ...  ..#',
      '#..   ^   ..#',
      '#*....^.....#',
      '#.....^....o#',
      '#############',
    ],
  },
  {
    name: 'Klikatice', par: 28,
    rows: [
      '###############',
      '#@.  .....  ..#',
      '#..  ..*..  ..#',
      '#..  .. ..  ..#',
      '#..  .. ..  ..#',
      '#..... ...... #',
      '#  ..  ..  .. #',
      '#*.... ......o#',
      '###############',
    ],
  },
  {
    name: 'Proud', par: 26,
    rows: [
      '###############',
      '#@>>>>>>>>>>..#',
      '#           v.#',
      '#.*.........v.#',
      '#.<<<<<<<<<<<.#',
      '#.            #',
      '#..>>>>>>>>>..#',
      '#*...........o#',
      '###############',
    ],
  },
  {
    name: 'Mistrovská', par: 40,
    rows: [
      '#################',
      '#@..#.......#..*#',
      '#.  #.  .   #.  #',
      '#.  #.#...#.#.  #',
      '#...#.#. .#...  #',
      '###.#.#####.#####',
      '#*......  ......#',
      '#.  ######  ###.#',
      '#.>>>>>>.......v#',
      '#.  ..  ..  .*.v#',
      '#.............o.#',
      '#################',
    ],
  },
];

export function validateLevel(level: NaklonLevel): string[] {
  const problems: string[] = [];
  const w = level.rows[0]?.length ?? 0;
  level.rows.forEach((r, i) => {
    if (r.length !== w) problems.push(`Řádek ${i} má ${r.length} znaků místo ${w}.`);
    for (const ch of r) if (!'#. @o*><^v'.includes(ch)) problems.push(`Neznámý znak „${ch}" na řádku ${i}.`);
  });
  const count = (c: string): number => level.rows.join('').split(c).length - 1;
  if (count('@') !== 1) problems.push('Musí být právě jeden start.');
  if (count('o') !== 1) problems.push('Musí být právě jeden cíl.');
  return problems;
}

/**
 * Dosažitelnost cíle po pevné zemi (4-sousedství, mimo zdi a díry).
 * Ventilátory se berou jako podlaha — tlačí, ale kulička jimi projede.
 */
export function goalReachable(level: NaklonLevel): boolean {
  const rows = level.rows;
  let start: [number, number] = [0, 0];
  rows.forEach((r, y) => { const x = r.indexOf('@'); if (x >= 0) start = [x, y]; });
  const seen = new Set<string>([start.join(',')]);
  const queue = [start];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    if (rows[y]![x] === 'o') return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      const c = rows[ny]?.[nx];
      if (c == null || c === '#' || c === ' ') continue;
      const k = `${nx},${ny}`;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return false;
}
