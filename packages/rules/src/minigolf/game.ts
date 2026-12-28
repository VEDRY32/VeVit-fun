/**
 * Minigolf — fyzika kuličky na mřížce jamky.
 *
 * Jednotka = jedno pole. Krok logiky se dělí na 4 podkroky, aby rychlá
 * kulička neprolétla mantinelem. Valivý odpor je stálý (kulička dojede a
 * zastaví se jako doopravdy), svahy mají skutečnou výšku a do jamky se
 * padá: kdo ji přejede moc rychle, tomu kulička přes okraj vyskočí.
 * Voda / mimo hřiště vrací kuličku před úder a přičítá trestnou ránu.
 */

import { createField, slopeAt, type Field } from './field.js';
import { HOLES, type Hole } from './holes.js';

export const MINIGOLF_RULES_VERSION = 3;
export const BALL_R = 0.14;
export const MAX_POWER = 0.34;
export const MAX_STROKES = 8;
/** Poloměr jamky; nad ní kulička ztratí oporu a začne padat. */
export const HOLE_R = 0.25;
/** Jak hluboko je dno jamky. */
export const CUP_DEPTH = 0.42;
const SUB = 4;
/** Zpomalení za krok valením po trávě a po písku. */
const ROLL_GRASS = 0.0021;
const ROLL_SAND = 0.015;
/** Malý odpor vzduchu, brzdí hlavně prudké rány. */
const DRAG = 0.0022;
/** Zrychlení po svahu při sklonu 1. */
const GRAVITY = 0.034;
/** Volný pád do jamky za krok. */
const DROP = 0.022;
/** Mělký důlek kolem jamky kuličku lehce stáčí dovnitř. */
const DISH_R = 0.45;
const DISH = 0.0013;
/** Pružnost podle materiálu: dřevo, kámen, guma. */
const BOUNCE: Record<string, number> = { '#': 0.74, '=': 0.46, b: 1.04 };
export const BUMPER_R = 0.28;
/** Pojistka: rána vždycky někdy skončí. */
const ROLL_CAP = 1500;

/** `y` je hloubka pod okrajem jamky (0 na trávě, záporná v jamce). */
export interface Ball { x: number; z: number; vx: number; vz: number; y: number; vy: number }
export type GolfEvent = 'stena' | 'kamen' | 'sloupek' | 'okraj' | 'voda' | 'jamka' | 'stop';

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
  /** Kde kulička naposledy spadla do vody (pro kresbu). */
  splash: { x: number; z: number };
  field: Field;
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

const isWall = (ch: string | undefined): boolean => ch === '#' || ch === '=';

/** Jeden krok kuličky; mění jen ji, takže jím jde i předpovídat. */
function roll(b: Ball, rows: string[], field: Field, hole: { x: number; z: number }): GolfEvent[] {
  const events: GolfEvent[] = [];
  const say = (ev: GolfEvent): void => { if (!events.includes(ev)) events.push(ev); };
  for (let k = 0; k < SUB; k++) {
    const dh = Math.hypot(b.x - hole.x, b.z - hole.z), over = dh < HOLE_R;
    if (over || b.y < 0) {
      // Bez opory padá; stěna jamky ji uvnitř odráží.
      b.vy -= DROP / SUB;
      b.y += b.vy / SUB;
      if (b.y <= -CUP_DEPTH) { b.x = hole.x; b.z = hole.z; b.y = -CUP_DEPTH; b.vx = b.vz = b.vy = 0; say('jamka'); return events; }
    } else {
      const speed = Math.hypot(b.vx, b.vz);
      const [sx, sz] = slopeAt(field, b.x, b.z);
      let ax = -GRAVITY * sx, az = -GRAVITY * sz;
      if (dh < DISH_R) { ax -= ((b.x - hole.x) / dh) * DISH; az -= ((b.z - hole.z) / dh) * DISH; }
      b.vx += ax / SUB;
      b.vz += az / SUB;
      const brake = ((cellAt(rows, b.x, b.z) === ':' ? ROLL_SAND : ROLL_GRASS) + speed * DRAG) / SUB, now = Math.hypot(b.vx, b.vz);
      // Tření umí kuličku zastavit, ale nikdy ji neobrátí.
      const keep = now > brake ? 1 - brake / now : 0;
      b.vx *= keep;
      b.vz *= keep;
    }
    b.x += b.vx / SUB;
    b.z += b.vz / SUB;

    if (b.y < 0) {
      const d = Math.hypot(b.x - hole.x, b.z - hole.z), limit = HOLE_R - BALL_R * Math.min(1, -b.y / BALL_R);
      if (d > limit && d > 1e-9) {
        const nx = (b.x - hole.x) / d, nz = (b.z - hole.z) / d, vr = b.vx * nx + b.vz * nz, depth = Math.min(1, -b.y / BALL_R);
        if (vr > 0) {
          if (depth < 0.55 && vr > 0.02 + depth * 0.13) {
            // Okraj ji jen přibrzdí a vyhodí: tečnou rychlost si nechá, proto se stočí.
            b.vx -= vr * nx * depth * 1.1;
            b.vz -= vr * nz * depth * 1.1;
            b.y = 0;
            b.vy = 0;
            b.x = hole.x + nx * (HOLE_R + 1e-6);
            b.z = hole.z + nz * (HOLE_R + 1e-6);
            say('okraj');
          } else {
            b.vx -= 1.45 * vr * nx;
            b.vz -= 1.45 * vr * nz;
            b.x = hole.x + nx * limit;
            b.z = hole.z + nz * limit;
          }
        }
      }
      continue;
    }

    // Mantinely: kruh proti čtverci každého sousedního pole se zdí.
    const cx = Math.floor(b.x), cz = Math.floor(b.z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ch = rows[cz + dz]?.[cx + dx];
      let px: number, pz: number, reach: number;
      if (isWall(ch)) {
        px = Math.max(cx + dx, Math.min(b.x, cx + dx + 1));
        pz = Math.max(cz + dz, Math.min(b.z, cz + dz + 1));
        reach = BALL_R;
      } else if (ch === 'b') {
        px = cx + dx + 0.5; pz = cz + dz + 0.5; reach = BUMPER_R + BALL_R;
      } else continue;
      const ox = b.x - px, oz = b.z - pz, d = Math.hypot(ox, oz);
      if (d >= reach || d <= 1e-9) continue;
      const ux = ox / d, uz = oz / d;
      b.x = px + ux * reach;
      b.z = pz + uz * reach;
      const vn = b.vx * ux + b.vz * uz;
      if (vn >= 0) continue;
      const e = 1 + BOUNCE[ch!]!;
      b.vx -= e * vn * ux;
      b.vz -= e * vn * uz;
      say(ch === 'b' ? 'sloupek' : ch === '=' ? 'kamen' : 'stena');
    }
    const now = cellAt(rows, b.x, b.z);
    if (now === '~' || now === ' ') { say('voda'); return events; }
  }
  if (b.y === 0 && b.vx === 0 && b.vz === 0) say('stop');
  return events;
}

const fields = new Map<string[], Field>();
const fieldOf = (rows: string[]): Field => {
  let f = fields.get(rows);
  if (!f) fields.set(rows, f = createField(rows));
  return f;
};

/** Dráha úderu nanečisto, nejdál k odrazu číslo `bounces`. */
export function trace(state: GolfState, angle: number, power: number, bounces = 1, maxTicks = 240): { x: number; z: number }[] {
  const p = Math.max(0.05, Math.min(1, power)) * MAX_POWER, hole = find(state.rows, 'O');
  const b: Ball = { x: state.ball.x, z: state.ball.z, vx: Math.cos(angle) * p, vz: Math.sin(angle) * p, y: 0, vy: 0 };
  const out = [{ x: b.x, z: b.z }];
  let left = bounces;
  for (let t = 0; t < maxTicks; t++) {
    const ev = roll(b, state.rows, state.field, hole);
    out.push({ x: b.x, z: b.z });
    if (ev.some((e) => e === 'stop' || e === 'voda' || e === 'jamka')) break;
    if (ev.some((e) => e === 'stena' || e === 'kamen' || e === 'sloupek') && --left < 0) break;
  }
  return out;
}

export function createGolf(startHole = 0): Golf {
  const rows = HOLES[startHole]!.rows;
  const state: GolfState = { hole: startHole, rows, ball: { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 }, strokes: 0, card: [], inHole: false, moving: false, rest: { x: 0, z: 0 }, splash: { x: 0, z: 0 }, field: fieldOf(rows), tick: 0 };
  let rolling = 0;
  const reset = (): void => {
    state.rows = HOLES[state.hole]!.rows;
    state.field = fieldOf(state.rows);
    const s = find(state.rows, 'S');
    state.ball = { x: s.x, z: s.z, vx: 0, vz: 0, y: 0, vy: 0 };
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
      rolling = 0;
      return true;
    },
    step() {
      state.tick++;
      if (!state.moving) return [];
      const b = state.ball;
      const events = roll(b, state.rows, state.field, find(state.rows, 'O'));
      if (events.includes('jamka')) {
        state.inHole = true;
        state.moving = false;
        state.card[state.hole] = state.strokes;
        return events;
      }
      if (events.includes('voda')) {
        state.splash = { x: b.x, z: b.z };
        state.ball = { ...state.rest, vx: 0, vz: 0, y: 0, vy: 0 };
        state.moving = false;
        state.strokes++;
      } else if (events.includes('stop') || (++rolling > ROLL_CAP && b.y === 0)) {
        b.vx = b.vz = 0;
        state.moving = false;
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
