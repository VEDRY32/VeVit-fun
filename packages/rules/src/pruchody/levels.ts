/**
 * Úrovně Průchodů.
 *
 * Legenda:
 *   `.` prázdno   `#` stěna (unese průchod)   `x` kov (průchod neunese)
 *   `^` nástrahy  `B` start kuličky           `C` cíl
 */

export interface LevelSpec {
  name: string;
  rows: string[];
  hint: string;
}

export const LEVELS: LevelSpec[] = [
  {
    name: 'První pád',
    hint: 'Polož oba průchody tak, aby kulička doletěla k cíli.',
    rows: [
      '####################',
      '#..B...............#',
      '#..................#',
      '#..................#',
      '#........C.........#',
      '#..................#',
      '####################',
    ],
  },
  {
    name: 'Přes kov',
    hint: 'Na kovovou stěnu průchod nejde. Obejdi ji.',
    rows: [
      '####################',
      '#..B...............#',
      '#....xxxxxx........#',
      '#..................#',
      '#........xxx.......#',
      '#..............C...#',
      '#..................#',
      '####################',
    ],
  },
  {
    name: 'Rozlet',
    hint: 'Pád zrychluje. Hybnost si vezmi s sebou.',
    rows: [
      '####################',
      '#..B...............#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#.....^^^^^^^^^^...#',
      '#.....xxxxxxxxxx.C.#',
      '####################',
    ],
  },
  {
    name: 'Past',
    hint: 'Nástrahy dole nepustí. Nahoře je volno.',
    rows: [
      '####################',
      '#..............C...#',
      '#........xxxxxxxx..#',
      '#..B...............#',
      '#..................#',
      '#....^^^^^^^^^^....#',
      '#..................#',
      '####################',
    ],
  },
  {
    name: 'Za zdí',
    hint: 'Cíl je ve vedlejší místnosti. Podlaha pod kuličkou je tvoje.',
    rows: [
      '####################',
      '#...........#......#',
      '#...........#......#',
      '#...........#...C..#',
      '#..B........#......#',
      '#...........#......#',
      '####################',
    ],
  },
  {
    name: 'Kovová podlaha',
    hint: 'Skoro všude je kov. Najdi poslední kousek obyčejné stěny.',
    rows: [
      '####################',
      '#..B...............#',
      '#..................#',
      '#..................#',
      '#.............xxxxx#',
      '#.............x..C.#',
      '#xx#xxxxxxxxxxxxxxx#',
      '####################',
    ],
  },
  {
    name: 'Komín',
    hint: 'Nahoru se dostaneš jen s rozběhem. Padej z výšky.',
    rows: [
      '####################',
      '#..B.........x.C.x.#',
      '#............x...x.#',
      '#............x...x.#',
      '#............x...x.#',
      '#............x...x.#',
      '#............xx#xx.#',
      '#..................#',
      '####################',
    ],
  },
  {
    name: 'Nad ostny',
    hint: 'Ostny jsou dlouhé. Vystřel se vodorovně.',
    rows: [
      '######################',
      '#..B.................#',
      '#....................#',
      '#....................#',
      '#....................#',
      '#..................C.#',
      '#....^^^^^^^^^^^^^^^^#',
      '######################',
    ],
  },
  {
    name: 'Kapsa',
    hint: 'Cíl visí ve stropní kapse. Kov tě nepustí shora ani zboku.',
    rows: [
      '####################',
      '#xxxxxxxxx.C.xxxxxx#',
      '#xxxxxxxxx...xxxxxx#',
      '#..................#',
      '#..B...............#',
      '#..................#',
      '#..................#',
      '####################',
    ],
  },
  {
    name: 'Dlouhá cesta',
    hint: 'Pád, průchod, pád. Hybnost se sčítá.',
    rows: [
      '######################',
      '#..B......x.........C#',
      '#.........x......xxxx#',
      '#.........x..........#',
      '#.........x..........#',
      '#.........x..........#',
      '#.........x^^^^^^^^^^#',
      '######################',
    ],
  },
];

export function validateLevel(level: LevelSpec): string[] {
  const problems: string[] = [];
  const width = level.rows[0]?.length ?? 0;
  level.rows.forEach((row, i) => {
    if (row.length !== width) problems.push(`Řádek ${i} má ${row.length} znaků místo ${width}.`);
    for (const char of row) {
      if (!'.#x^BC'.includes(char)) problems.push(`Neznámý znak „${char}" na řádku ${i}.`);
    }
  });
  const count = (char: string): number =>
    level.rows.reduce((sum, row) => sum + [...row].filter((c) => c === char).length, 0);
  if (count('B') !== 1) problems.push(`Startů je ${count('B')}, musí být právě jeden.`);
  if (count('C') !== 1) problems.push(`Cílů je ${count('C')}, musí být právě jeden.`);
  if (count('#') === 0) problems.push('Úroveň nemá stěnu, na kterou by šel položit průchod.');
  return problems;
}
