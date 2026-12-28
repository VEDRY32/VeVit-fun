/**
 * Minigolf — fyzika kuličky na mřížce jamky.
 *
 * Jednotka = jedno pole. Krok logiky se dělí na 4 podkroky, aby rychlá
 * kulička neprolétla mantinelem. Voda / mimo hřiště vrací kuličku na
 * místo před úderem a přičítá trestnou ránu.
 */

import { HOLES, type Hole } from './holes.js';

export const MINIGOLF_RULES_VERSION = 2;
export const BALL_R = 0.14;
export const MAX_POWER = 0.34;
export const MAX_STROKES = 8;
const SUB = 4;
const SLOPE = 0.0035;
const HOLE_R = 0.24;

export interface Ball { x: number; z: number; vx: number; vz: number }
export type GolfEvent = 'stena' | 'sloupek' | 'voda' | 'jamka' | 'stop';

export interface GolfState {
  hole: number;
  rows: string[];
  ball: Ball;
  strokes: number;
  /** Rány po jednotlivých jamkách. */
  card: number[];
  inHole: boolean;
  moving: boolean;
  rest: { x: number; z: number };
  tick: number;
}

export const cellAt = (rows: string[], x: number, z: number): string => rows[Math.floor(z)]?.[Math.floor(x)] ?? ' ';

export function find(rows: string[], ch: string): { x: number; z: number } {
  for (let z = 0; z < rows.length; z++) { const x = rows[z]!.indexOf(ch); if (x >= 0) return { x: x + 0.5, z: z + 0.5 }; }
  return { x: 1.5, z: 1.5 };
}

export interface Golf {
  readonly state: GolfState;
  readonly hole: Hole;
  shoot(angle: number, power: number): boolean;
  step(): GolfEvent[];
  /** Další jamka; vrací false, když bylo hřiště dohrané. */
  nextHole(): boolean;
}

export function createGolf(startHole = 0): Golf {
  const state: GolfState = { hole: startHole, rows: HOLES[startHole]!.rows, ball: { x: 0, z: 0, vx: 0, vz: 0 }, strokes: 0, card: [], inHole: false, moving: false, rest: { x: 0, z: 0 }, tick: 0 };
  const reset = (): void => {
    state.rows = HOLES[state.hole]!.rows;
    const s = find(state.rows, 'S');
    state.ball = { x: s.x, z: s.z, vx: 0, vz: 0 };
    state.rest = { ...s };
    state.strokes = 0;
    state.inHole = false;
    state.moving = false;
  };
  reset();

  /** Po vyčerpání ran jamka končí — i když poslední rána skončila ve vodě. */
  const capStrokes = (): void => {
    if (state.moving || state.inHole || state.strokes < MAX_STROKES) return;
    state.inHole = true;
    state.card[state.hole] = MAX_STROKES + 1;
  };

  const golf: Golf = {
    state,
    get hole() { return HOLES[state.hole]!; },
    shoot(angle, power) {
      if (state.moving || state.inHole) return false;
      const p = Math.max(0.05, Math.min(1, power)) * MAX_POWER;
      state.ball.vx = Math.cos(angle) * p;
      state.ball.vz = Math.sin(angle) * p;
      state.rest = { x: state.ball.x, z: state.ball.z };
      state.strokes++;
      state.moving = true;
      return true;
    },
    step() {
      state.tick++;
      const events: GolfEvent[] = [];
      if (!state.moving) return events;
      const b = state.ball;
      const rows = state.rows;
      const hole = find(rows, 'O');
      for (let k = 0; k < SUB; k++) {
        const here = cellAt(rows, b.x, b.z);
        const friction = here === ':' ? 0.955 : 0.9965;
        b.vx *= friction;
        b.vz *= friction;
        if (here === '>') b.vx += SLOPE / SUB;
        if (here === '<') b.vx -= SLOPE / SUB;
        if (here === 'v') b.vz += SLOPE / SUB;
        if (here === '^') b.vz -= SLOPE / SUB;
        b.x += b.vx / SUB;
        b.z += b.vz / SUB;
        // Mantinely: kruh proti čtverci každého sousedního pole s `#`.
        const cx = Math.floor(b.x), cz = Math.floor(b.z);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const ch = rows[cz + dz]?.[cx + dx];
          if (ch === '#') {
            const nx = Math.max(cx + dx, Math.min(b.x, cx + dx + 1));
            const nz = Math.max(cz + dz, Math.min(b.z, cz + dz + 1));
            const ox = b.x - nx, oz = b.z - nz, d = Math.hypot(ox, oz);
            if (d < BALL_R && d > 1e-9) {
              const ux = ox / d, uz = oz / d;
              b.x = nx + ux * BALL_R;
              b.z = nz + uz * BALL_R;
              const vn = b.vx * ux + b.vz * uz;
              if (vn < 0) { b.vx -= 1.75 * vn * ux; b.vz -= 1.75 * vn * uz; if (!events.includes('stena')) events.push('stena'); }
            }
          } else if (ch === 'b') {
            const px = cx + dx + 0.5, pz = cz + dz + 0.5;
            const ox = b.x - px, oz = b.z - pz, d = Math.hypot(ox, oz);
            const R = 0.28 + BALL_R;
            if (d < R && d > 1e-9) {
              const ux = ox / d, uz = oz / d;
              b.x = px + ux * R;
              b.z = pz + uz * R;
              const vn = b.vx * ux + b.vz * uz;
              if (vn < 0) { b.vx -= 2.05 * vn * ux; b.vz -= 2.05 * vn * uz; if (!events.includes('sloupek')) events.push('sloupek'); }
            }
          }
        }
        // Jamka chytí jen dost pomalou kuličku.
        const dh = Math.hypot(b.x - hole.x, b.z - hole.z);
        const speed = Math.hypot(b.vx, b.vz);
        if (dh < HOLE_R && speed < 0.2) {
          state.inHole = true;
          state.moving = false;
          b.x = hole.x; b.z = hole.z; b.vx = b.vz = 0;
          state.card[state.hole] = state.strokes;
          events.push('jamka');
          return events;
        }
        // Okraj jamky kuličku trochu stočí dovnitř.
        if (dh < 0.45 && dh > 1e-6) { b.vx -= ((b.x - hole.x) / dh) * 0.0006; b.vz -= ((b.z - hole.z) / dh) * 0.0006; }
        const now = cellAt(rows, b.x, b.z);
        if (now === '~' || now === ' ') {
          b.x = state.rest.x; b.z = state.rest.z; b.vx = b.vz = 0;
          state.moving = false;
          state.strokes++;
          events.push('voda');
          capStrokes();
          return events;
        }
      }
      const slope = '<>^v'.includes(cellAt(rows, b.x, b.z));
      if (Math.hypot(b.vx, b.vz) < (slope ? 0.0012 : 0.0025)) {
        if (!slope || Math.hypot(b.vx, b.vz) < 0.0004) {
          b.vx = b.vz = 0;
          state.moving = false;
          events.push('stop');
        }
      }
      capStrokes();
      return events;
    },
    nextHole() {
      if (state.hole + 1 >= HOLES.length) return false;
      state.hole++;
      reset();
      return true;
    },
  };
  return golf;
}

/** Simulace úderu až do zastavení (pro testy a nápovědu). */
export function simulate(golf: Golf, angle: number, power: number, maxTicks = 900): GolfEvent[] {
  const out: GolfEvent[] = [];
  if (!golf.shoot(angle, power)) return out;
  for (let t = 0; t < maxTicks && golf.state.moving; t++) out.push(...golf.step());
  if (golf.state.moving) { golf.state.moving = false; golf.state.ball.vx = golf.state.ball.vz = 0; }
  return out;
}
