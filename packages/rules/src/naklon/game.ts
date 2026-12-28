/**
 * Náklon — kulička na naklápěcí desce (3D).
 *
 * Fyzika běží v rovině desky a používá jen sčítání a násobení: náklon je
 * malý úhel, takže zrychlení je přímo úměrné náklonu (sin x ≈ x). Bez
 * goniometrie je výpočet stejný v každém prohlížeči.
 *
 * Souřadnice: x doprava, y „dolů" po desce (řádky úrovně), 1 = dlaždice.
 */

import { BIT } from '../input-bits.js';
import { LEVELS, type NaklonLevel } from './levels.js';

export const NAKLON_RULES_VERSION = 2;
export const BALL_R = 0.3;
/** Největší náklon desky (radiány). */
export const MAX_TILT = 0.14;
const TILT_SPEED = 0.012;
const GRAVITY = 0.0105; // zrychlení na radián náklonu za krok
const FRICTION = 0.985;
const BOUNCE = 0.45;
const EDGE_PULL = 0.006;
const FAN_FORCE = 0.004;
const MAX_SPEED = 0.22;
const FALL_TICKS = 40;

export interface NaklonState {
  level: number;
  rows: string[];
  width: number;
  height: number;
  ball: { x: number; y: number; vx: number; vy: number; z: number };
  /** Náklon kolem os: tiltX kladný = deska se sklání doprava, tiltY = dolů. */
  tiltX: number;
  tiltY: number;
  gems: Set<number>;
  gemsTaken: number;
  lives: number;
  score: number;
  /** Kroky strávené v aktuální úrovni. */
  levelTicks: number;
  tick: number;
  falling: number;
  levelDone: number;
  over: boolean;
  won: boolean;
}

export interface NaklonGame {
  readonly state: NaklonState;
  readonly levels: NaklonLevel[];
  step(mask: number): void;
  loadLevel(index: number): void;
  cell(x: number, y: number): string;
}

export function createNaklon(seed: string, startLevel = 0): NaklonGame {
  void seed;
  const state: NaklonState = {
    level: 0, rows: [], width: 0, height: 0,
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0 },
    tiltX: 0, tiltY: 0,
    gems: new Set(), gemsTaken: 0,
    lives: 3, score: 0, levelTicks: 0, tick: 0,
    falling: 0, levelDone: 0, over: false, won: false,
  };

  const cell = (x: number, y: number): string => {
    if (y < 0 || y >= state.height || x < 0 || x >= state.width) return '#';
    return state.rows[y]![x] ?? '#';
  };

  const placeBall = (): void => {
    state.rows.forEach((r, y) => {
      const x = r.indexOf('@');
      if (x >= 0) state.ball = { x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, z: 0 };
    });
    state.tiltX = 0;
    state.tiltY = 0;
  };

  const loadLevel = (index: number): void => {
    const spec = LEVELS[index];
    if (!spec) return;
    state.level = index;
    state.rows = [...spec.rows];
    state.height = spec.rows.length;
    state.width = spec.rows[0]?.length ?? 0;
    state.gems = new Set();
    spec.rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '*') state.gems.add(y * state.width + x); }));
    state.levelTicks = 0;
    state.falling = 0;
    state.levelDone = 0;
    placeBall();
  };

  /** Odraz od zdí: kruh proti čtvercům okolních dlaždic. */
  const collide = (): void => {
    const b = state.ball;
    const cx = Math.floor(b.x), cy = Math.floor(b.y);
    for (let ty = cy - 1; ty <= cy + 1; ty++) {
      for (let tx = cx - 1; tx <= cx + 1; tx++) {
        if (cell(tx, ty) !== '#') continue;
        const nx = Math.max(tx, Math.min(b.x, tx + 1));
        const ny = Math.max(ty, Math.min(b.y, ty + 1));
        const dx = b.x - nx, dy = b.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 >= BALL_R * BALL_R) continue;
        const d = Math.sqrt(d2) || 0.0001;
        const ux = d2 === 0 ? 0 : dx / d, uy = d2 === 0 ? -1 : dy / d;
        const push = BALL_R - d;
        b.x += ux * push;
        b.y += uy * push;
        const vn = b.vx * ux + b.vy * uy;
        if (vn < 0) {
          b.vx -= (1 + BOUNCE) * vn * ux;
          b.vy -= (1 + BOUNCE) * vn * uy;
        }
      }
    }
  };

  const step = (mask: number): void => {
    if (state.over || state.won) return;
    state.tick++;

    if (state.levelDone > 0) {
      state.levelDone--;
      if (state.levelDone === 0) {
        if (state.level + 1 >= LEVELS.length) state.won = true;
        else loadLevel(state.level + 1);
      }
      return;
    }

    if (state.falling > 0) {
      // Přes okraj se kulička skutálí ke středu díry a pak zrychluje dolů.
      state.falling--;
      const b = state.ball;
      b.x += (Math.floor(b.x) + 0.5 - b.x) * 0.22;
      b.y += (Math.floor(b.y) + 0.5 - b.y) * 0.22;
      state.ball.z -= 0.012 * (FALL_TICKS - state.falling);
      if (state.falling === 0) {
        state.lives--;
        if (state.lives <= 0) state.over = true;
        else placeBall();
      }
      return;
    }

    state.levelTicks++;

    // Náklon se dorovnává k cíli plynule — deska má setrvačnost.
    const targetX = (mask & BIT.right ? MAX_TILT : 0) - (mask & BIT.left ? MAX_TILT : 0);
    const targetY = (mask & BIT.down ? MAX_TILT : 0) - (mask & BIT.up ? MAX_TILT : 0);
    const approach = (v: number, t: number): number => (v < t ? Math.min(t, v + TILT_SPEED) : Math.max(t, v - TILT_SPEED));
    state.tiltX = approach(state.tiltX, targetX);
    state.tiltY = approach(state.tiltY, targetY);

    const b = state.ball;
    b.vx += state.tiltX * GRAVITY;
    b.vy += state.tiltY * GRAVITY;

    const under = cell(Math.floor(b.x), Math.floor(b.y));
    if (under === '>') b.vx += FAN_FORCE;
    if (under === '<') b.vx -= FAN_FORCE;
    if (under === 'v') b.vy += FAN_FORCE;
    if (under === '^') b.vy -= FAN_FORCE;

    // Nad okrajem díry i jamky už kulička přepadává ke středu.
    if (under === ' ' || under === 'o') {
      b.vx += (Math.floor(b.x) + 0.5 - b.x) * EDGE_PULL;
      b.vy += (Math.floor(b.y) + 0.5 - b.y) * EDGE_PULL;
    }

    b.vx *= FRICTION;
    b.vy *= FRICTION;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (speed > MAX_SPEED) {
      b.vx *= MAX_SPEED / speed;
      b.vy *= MAX_SPEED / speed;
    }
    // Po malých krocích, aby rychlá kulička neprolétla zdí.
    const sub = 3;
    for (let i = 0; i < sub; i++) {
      b.x += b.vx / sub;
      b.y += b.vy / sub;
      collide();
    }

    const tx = Math.floor(b.x), ty = Math.floor(b.y);
    const here = cell(tx, ty);
    const key = ty * state.width + tx;
    if (state.gems.has(key)) {
      state.gems.delete(key);
      state.gemsTaken++;
      state.score += 100;
    }
    // Do cíle i do díry se padá, až když je střed kuličky nad nimi
    // a kousek od okraje — jinak by šlo „zakopnout" jen o roh.
    const fx = b.x - tx, fy = b.y - ty;
    const centered = fx > 0.2 && fx < 0.8 && fy > 0.2 && fy < 0.8;
    if (here === 'o' && centered) {
      const seconds = state.levelTicks / 60;
      state.score += 500 + Math.max(0, Math.round((LEVELS[state.level]!.par * 2 - seconds) * 20));
      state.levelDone = 50;
      return;
    }
    if (here === ' ' && centered) {
      state.falling = FALL_TICKS;
      b.vx = 0;
      b.vy = 0;
    }
  };

  loadLevel(startLevel);
  return { state, levels: LEVELS, step, loadLevel, cell };
}
