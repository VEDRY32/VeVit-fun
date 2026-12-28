/**
 * Ozvěna — časová smyčka. Každý pokus se nahraje a v dalším se přehraje
 * jako ozvěna; s minulými já spolupracuješ na tlačítkách a dveřích.
 *
 * Mapa: `#` zeď, `.` podlaha, `S` start, `E` východ, `a`–`d` tlačítka,
 * `A`–`D` dveře (otevřené, dokud na jejich tlačítku někdo stojí).
 * Tah = jeden krok času pro všechny. Stav dveří se počítá z poloh na
 * začátku tahu; dveře se nezavřou, dokud v nich někdo stojí.
 */

export const OZVENA_RULES_VERSION = 2;

export type Move = 'U' | 'D' | 'L' | 'R' | 'W';
export interface Level { name: string; rows: string[]; loop: number; echoes: number; hint: string }

export const LEVELS: Level[] = [
  { name: 'První ozvěna', loop: 16, echoes: 1, hint: 'Stoupni na tlačítko a ukonči smyčku. Tvoje ozvěna ho pak podrží.', rows: [
    '#########',
    '#S..a...#',
    '#######A#',
    '#E......#',
    '#########',
  ] },
  { name: 'Zpátky pro pomoc', loop: 10, echoes: 1, hint: 'Tlačítko je za tebou.', rows: [
    '############',
    '#a...S...AE#',
    '############',
  ] },
  { name: 'Dvě ruce', loop: 14, echoes: 2, hint: 'Dvoje dveře, dvě tlačítka.', rows: [
    '#############',
    '#S.a.b..AB.E#',
    '#############',
  ] },
  { name: 'Dlouhé čekání', loop: 10, echoes: 1, hint: 'Čas je přesně odměřený.', rows: [
    '################',
    '#a..S......A..E#',
    '################',
  ] },
  { name: 'Za dveřmi', loop: 18, echoes: 2, hint: 'Druhé tlačítko je až za prvními dveřmi.', rows: [
    '##########',
    '#S.a.A.b.#',
    '########B#',
    '#E.......#',
    '##########',
  ] },
  { name: 'Jedna ozvěna, dvě tlačítka', loop: 12, echoes: 1, hint: 'Ozvěna může podržet jedny dveře a pak doběhnout k dalším.', rows: [
    '############',
    '#S...A..B.E#',
    '#.##########',
    '#a...b######',
    '############',
  ] },
  { name: 'Křížení', loop: 8, echoes: 2, hint: 'Druhá ozvěna potřebuje, aby jí první otevřela.', rows: [
    '##########',
    '#S.A..B.E#',
    '#a##b#####',
    '##########',
  ] },
  { name: 'Trojí zámek', loop: 18, echoes: 3, hint: 'Tři tlačítka daleko od sebe.', rows: [
    '#############',
    '#c....S....a#',
    '#.#########.#',
    '#.....b.....#',
    '######A######',
    '######B######',
    '######C######',
    '######E######',
    '#############',
  ] },
];

interface Pos { x: number; y: number }
export interface Echo { moves: Move[]; pos: Pos }

export interface OzvenaState {
  level: number;
  rows: string[];
  tick: number;
  player: Pos;
  moves: Move[];
  echoes: Echo[];
  won: boolean;
  loopsUsed: number;
}

const DELTA: Record<Move, [number, number]> = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0], W: [0, 0] };

export function find(rows: string[], ch: string): Pos {
  for (let y = 0; y < rows.length; y++) { const x = rows[y]!.indexOf(ch); if (x >= 0) return { x, y }; }
  return { x: 1, y: 1 };
}

export const cell = (rows: string[], p: Pos): string => rows[p.y]?.[p.x] ?? '#';

/** Které dveře jsou otevřené při daných polohách. */
export function openDoors(rows: string[], positions: Pos[]): Set<string> {
  const open = new Set<string>();
  for (const p of positions) { const c = cell(rows, p); if (c >= 'a' && c <= 'd') open.add(c.toUpperCase()); }
  // Dveře, ve kterých někdo stojí, zůstávají otevřené.
  for (const p of positions) { const c = cell(rows, p); if (c >= 'A' && c <= 'D') open.add(c); }
  return open;
}

export function passable(rows: string[], p: Pos, open: Set<string>): boolean {
  const c = cell(rows, p);
  if (c === '#') return false;
  if (c >= 'A' && c <= 'D') return open.has(c);
  return true;
}

export interface Ozvena {
  readonly state: OzvenaState;
  readonly level: Level;
  /** Jeden tah. Vrací 'vyhra', 'konec' (došel čas smyčky) nebo null. */
  act(m: Move): 'vyhra' | 'konec' | 'naraz' | null;
  /** Ukončí smyčku; s volnou ozvěnou se pokus nahraje. Vrací false, když už ozvěny došly. */
  endLoop(): boolean;
  /** Smaže poslední ozvěnu a začne smyčku znovu. */
  undoEcho(): void;
  restart(): void;
  /** Smaže ozvěnu s daným pořadím a začne smyčku znovu. */
  removeEcho(index: number): void;
  /** Vrátí poslední tah smyčky: přehraje ji od začátku o krok kratší. */
  rewind(): boolean;
}

export function createOzvena(levelIndex: number): Ozvena {
  const level = LEVELS[levelIndex]!;
  const start = find(level.rows, 'S');
  const state: OzvenaState = { level: levelIndex, rows: level.rows, tick: 0, player: { ...start }, moves: [], echoes: [], won: false, loopsUsed: 1 };

  const resetLoop = (): void => {
    state.tick = 0;
    state.player = { ...start };
    state.moves = [];
    for (const e of state.echoes) e.pos = { ...start };
  };

  const game: Ozvena = {
    state,
    level,
    act(m) {
      if (state.won) return null;
      if (state.tick >= level.loop) return 'konec';
      const open = openDoors(level.rows, [state.player, ...state.echoes.map((e) => e.pos)]);
      for (const e of state.echoes) {
        const em = e.moves[state.tick] ?? 'W';
        const [dx, dy] = DELTA[em];
        const np = { x: e.pos.x + dx, y: e.pos.y + dy };
        if (passable(level.rows, np, open)) e.pos = np;
      }
      const [dx, dy] = DELTA[m];
      const np = { x: state.player.x + dx, y: state.player.y + dy };
      let bumped = false;
      if (passable(level.rows, np, open)) state.player = np; else bumped = m !== 'W';
      state.moves.push(m);
      state.tick++;
      if (cell(level.rows, state.player) === 'E') { state.won = true; return 'vyhra'; }
      if (state.tick >= level.loop) return 'konec';
      return bumped ? 'naraz' : null;
    },
    endLoop() {
      if (state.echoes.length >= level.echoes) { resetLoop(); state.loopsUsed++; return false; }
      state.echoes.push({ moves: [...state.moves], pos: { ...start } });
      state.loopsUsed++;
      resetLoop();
      return true;
    },
    undoEcho() {
      state.echoes.pop();
      resetLoop();
    },
    removeEcho(index) {
      if (index < 0 || index >= state.echoes.length) return;
      state.echoes.splice(index, 1);
      resetLoop();
    },
    rewind() {
      if (state.won || state.moves.length === 0) return false;
      const moves = state.moves.slice(0, -1);
      resetLoop();
      for (const m of moves) game.act(m);
      return true;
    },
    restart() {
      state.echoes = [];
      state.loopsUsed = 1;
      state.won = false;
      resetLoop();
    },
  };
  return game;
}

/** Přehraje řešení zapsané jako „RRR|WRRRR" (| = konec smyčky). */
export function playSolution(levelIndex: number, solution: string): boolean {
  const g = createOzvena(levelIndex);
  for (const ch of solution) {
    if (ch === '|') g.endLoop();
    else if (g.act(ch as Move) === 'vyhra') return true;
  }
  return g.state.won;
}
