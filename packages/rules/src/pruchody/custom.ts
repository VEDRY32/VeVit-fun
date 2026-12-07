/**
 * Vlastní úrovně Průchodů: zakódování do odkazu a ověření řešitelnosti.
 *
 * Úroveň se sdílí jen odkazem — nic se neukládá na server, takže není co
 * moderovat. Kód je URL-bezpečný: znaky dlaždic se přemapují na písmena
 * a opakování se zkrátí na „počet + znak".
 */

import { createPruchody, TILE } from './game.js';
import { validateLevel, type LevelSpec } from './levels.js';

const TO_CODE: Record<string, string> = { '.': 'o', '#': 'w', x: 'm', '^': 's', B: 'b', C: 'c' };
const FROM_CODE: Record<string, string> = Object.fromEntries(Object.entries(TO_CODE).map(([k, v]) => [v, k]));

export const EDITOR_W = 20;
export const EDITOR_H = 8;
export const MAX_SIDE = 32;

export function encodeLevel(rows: string[]): string {
  return rows.map((row) => {
    let out = '';
    for (let i = 0; i < row.length;) {
      let j = i;
      while (j < row.length && row[j] === row[i]) j++;
      const code = TO_CODE[row[i]!] ?? 'o';
      out += j - i > 2 ? `${j - i}${code}` : code.repeat(j - i);
      i = j;
    }
    return out;
  }).join('_');
}

/** Rozbalí kód z odkazu; `null`, když je poškozený nebo úroveň neplatná. */
export function decodeLevel(code: string, name = 'Vlastní úroveň'): LevelSpec | null {
  if (!/^[0-9a-z_]{1,4000}$/.test(code)) return null;
  const rows: string[] = [];
  for (const part of code.split('_')) {
    let row = '';
    for (const m of part.matchAll(/(\d*)([a-z])/g)) {
      const char = FROM_CODE[m[2]!];
      const count = m[1] ? Number(m[1]) : 1;
      if (!char || count < 1 || count > MAX_SIDE) return null;
      row += char.repeat(count);
    }
    rows.push(row);
  }
  if (rows.length > MAX_SIDE || rows.some((r) => r.length > MAX_SIDE)) return null;
  const spec: LevelSpec = { name, hint: 'Úroveň ze sdíleného odkazu.', rows };
  return validateLevel(spec).length === 0 ? spec : null;
}

/** Prázdná místnost obehnaná zdí, s kuličkou vlevo nahoře a cílem vpravo dole. */
export function emptyLevel(w = EDITOR_W, h = EDITOR_H): string[] {
  return Array.from({ length: h }, (_, y) => {
    if (y === 0 || y === h - 1) return '#'.repeat(w);
    let row = '#' + '.'.repeat(w - 2) + '#';
    if (y === 1) row = row.slice(0, 2) + 'B' + row.slice(3);
    if (y === h - 2) row = row.slice(0, w - 3) + 'C' + row.slice(w - 2);
    return row;
  });
}

/** Body, kam jde průchod položit (střed hrany zdi nad volným polem). */
export function portalSpots(spec: LevelSpec): [number, number][] {
  const probe = createPruchody('overeni', 0, [spec]);
  const { width, height } = probe.state;
  const out: [number, number][] = [];
  for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) {
    if (probe.charAt(tx, ty) !== '#') continue;
    for (const [px, py] of [[TILE / 2, 1], [TILE / 2, TILE - 1], [1, TILE / 2], [TILE - 1, TILE / 2]] as const) {
      const g = createPruchody('overeni', 0, [spec]);
      if (g.place(0, tx * TILE + px, ty * TILE + py)) out.push([tx * TILE + px, ty * TILE + py]);
    }
  }
  return out;
}

const SIM_TICKS = 900;

/** Dojede kulička do cíle s danými průchody (nebo bez nich)? */
export function reachesGoal(spec: LevelSpec, a?: [number, number], b?: [number, number]): boolean {
  const g = createPruchody('overeni', 0, [spec]);
  if (a && !g.place(0, a[0], a[1])) return false;
  if (b && !g.place(1, b[0], b[1])) return false;
  g.release();
  for (let t = 0; t < SIM_TICKS && !g.state.levelDone && g.state.released; t++) g.step();
  return g.state.levelDone;
}

export type SolveResult =
  | { kind: 'reseni'; a: [number, number]; b: [number, number] }
  | { kind: 'bez-pruchodu' }
  | { kind: 'nic' };

/**
 * Hledá řešení postupně, aby editor nezamrzl: generátor po každé várce
 * dvojic vrátí podíl hotové práce (0–1) a nakonec výsledek.
 */
export function* solveSteps(spec: LevelSpec, batch = 40): Generator<number, SolveResult> {
  if (reachesGoal(spec)) return { kind: 'bez-pruchodu' };
  const spots = portalSpots(spec);
  const total = spots.length * spots.length;
  let done = 0;
  for (let i = 0; i < spots.length; i++) {
    for (let j = 0; j < spots.length; j++) {
      done++;
      if (i !== j && reachesGoal(spec, spots[i], spots[j])) return { kind: 'reseni', a: spots[i]!, b: spots[j]! };
      if (done % batch === 0) yield done / total;
    }
  }
  return { kind: 'nic' };
}

export function solve(spec: LevelSpec): SolveResult {
  const it = solveSteps(spec, Infinity);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}
