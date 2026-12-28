/**
 * Kuličkodráha — kulička běžící po procedurálně generované dráze s mezerami.
 *
 * Dráha se skládá z vlastních úseků (rovinka, slalom, kameny, rozdvojení,
 * skok přes mezeru, šachovnice). Každý úsek navazuje na předchozí tak,
 * aby šel projet: přesun do strany stihne řízení a mezera nikdy není
 * delší, než kolik přeletí ťuknutý skok. Generátor i vykreslení jsou
 * vlastní (D-020 nahrazuje D-019).
 *
 * Vše jede ze seedu přes `createRng`, takže server umí běh přehrát (D-008).
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import { BIT, justPressed, isHeld } from '../input-bits.js';

export const KULICKODRAHA_RULES_VERSION = 3;

export const TRACK_COLS = 7;
/** Kolik řádků před hráčem je dlaždice, na kterou právě dopadá. */
export const CAMERA_LOOKAHEAD = 3;
/** Kolik řádků dráhy udržovat vygenerovaných dopředu — dost na vykreslení do dálky. */
export const ROWS_AHEAD = 45;
/** Pod touto výškou kulička spadla z dráhy — konec hry. */
export const DEATH_Y = -4;

const START_SPEED = 0.2;
const MAX_SPEED = 0.5;
const SPEED_GAIN_DIVISOR = 5000;
const SCORE_PER_Z = 10;

/**
 * Dráha je vycentrovaná na nule: dlaždice `j` zabírá herní x od `j-3.5` do
 * `j-2.5`, takže její střed leží na `j-3`. Vykreslování z toho vychází, a
 * kolize proto musí počítat stejně — jinak kulička propadne dlaždicí, na
 * které podle obrazovky stojí.
 */
const CENTER_OFFSET = (TRACK_COLS - 1) / 2;

/** Střed sloupce `j` v herních souřadnicích. */
export const columnCenterX = (j: number): number => j - CENTER_OFFSET;

/** Sloupec, nad kterým leží daná poloha. */
export const columnAtX = (x: number): number => Math.round(x + CENTER_OFFSET);

const STEER_SPEED = 0.1;
/** Jaký díl rozdílu k cílové rychlosti kulička dožene za krok — na dráze a ve vzduchu. */
const GRIP_GROUND = 0.35;
const GRIP_AIR = 0.25;
/** Kolik kroků po opuštění hrany jde ještě skočit. */
const COYOTE_TICKS = 5;
/** Jak dlouho před dopadem si hra pamatuje stisk skoku. */
const JUMP_BUFFER_TICKS = 6;
/**
 * Jak hluboko pod hranu smí kulička klesnout, aby se přes ni ještě
 * převalila. Pod touto hloubkou naráží do čela dlaždice a padá —
 * dřív ji z propasti vrátila na dráhu první dlaždice, která přijela.
 */
export const LIP = 0.13;
/** Dlaždice má tloušťku; hlouběji už kulička nic netrefí. */
const TILE_DEPTH = 0.65;
/** O jedno pole za hranu dráhy — dál už se jen padá. */
export const MIN_X = columnCenterX(0) - 1;
export const MAX_X = columnCenterX(TRACK_COLS - 1) + 1;

/**
 * Skok se měří v šířkách dlaždice — ta je široká 1. Ťuknutí vynese kuličku
 * něco přes jednu dlaždici, držení skoro dvě; víc by ji vystřelilo mimo
 * obraz, protože kamera je nízko nad dráhou.
 */
const JUMP_VELOCITY = 0.13;
const GRAVITY = 0.008;
const JUMP_HOLD_BOOST = 0.005;
const MAX_HOLD_TICKS = 12;

/** Pohyb kuličky bez generování dráhy — používá ho hra i ověřovač průchodnosti. */
export interface BallMotion {
  x: number;
  y: number;
  /** Rychlost do strany; kulička má setrvačnost. */
  vx: number;
  vy: number;
  onGround: boolean;
  jumpHoldTicks: number;
  /** Kroky od posledního dotyku s dráhou. */
  airTicks: number;
  /** Kolik kroků ještě platí dřívější stisk skoku. */
  jumpBuffer: number;
  /** Propadla pod hranu — na dráhu se už nevrátí. */
  falling: boolean;
  z: number;
  speed: number;
}

export const speedAt = (z: number): number => Math.min(MAX_SPEED, START_SPEED + z / SPEED_GAIN_DIVISOR);

/** Jeden krok pohybu. `tileAt(řádek, sloupec)` říká, kde je dlaždice. */
export function moveBall(
  s: BallMotion,
  mask: number,
  previous: number,
  tileAt: (row: number, col: number) => boolean,
): void {
  // --- Řízení se setrvačností ---
  const steer = s.falling ? 0 : (isHeld(mask, BIT.right) ? 1 : 0) - (isHeld(mask, BIT.left) ? 1 : 0);
  s.vx += (steer * STEER_SPEED - s.vx) * (s.onGround ? GRIP_GROUND : GRIP_AIR);
  if (steer === 0 && Math.abs(s.vx) < 0.002) s.vx = 0;
  s.x += s.vx;
  if (s.x < MIN_X) { s.x = MIN_X; s.vx = 0; }
  if (s.x > MAX_X) { s.x = MAX_X; s.vx = 0; }

  // --- Skok: impuls ze země, držení přidává výšku ---
  if (justPressed(mask, previous, BIT.a)) s.jumpBuffer = JUMP_BUFFER_TICKS;
  const canJump = s.onGround || (s.airTicks <= COYOTE_TICKS && s.vy <= 0 && !s.falling);
  if (s.jumpBuffer > 0 && canJump) {
    s.vy = JUMP_VELOCITY;
    s.onGround = false;
    s.airTicks = COYOTE_TICKS + 1;
    s.jumpBuffer = 0;
    s.jumpHoldTicks = 0;
  }
  if (s.jumpBuffer > 0) s.jumpBuffer--;
  if (!s.onGround && isHeld(mask, BIT.a) && s.jumpHoldTicks < MAX_HOLD_TICKS && s.vy > 0) {
    s.vy += JUMP_HOLD_BOOST;
    s.jumpHoldTicks++;
  }

  // --- Gravitace a dopad ---
  const before = s.y;
  s.vy -= GRAVITY;
  s.y += s.vy;
  const row = Math.floor(s.z) + CAMERA_LOOKAHEAD;
  const col = columnAtX(s.x);
  if (!s.falling && s.vy <= 0 && s.y <= 0 && before >= -LIP && tileAt(row, col)) {
    s.y = 0;
    s.vy = 0;
    s.onGround = true;
    s.airTicks = 0;
  } else {
    s.onGround = false;
    s.airTicks++;
    if (s.y < -LIP) s.falling = true;
  }

  // --- Postup dráhy; propadlá kulička se o čelo dlaždice zastaví ---
  if (s.falling && s.speed === 0) return;
  s.speed = speedAt(s.z);
  const blocked = s.falling && s.y > -TILE_DEPTH
    && tileAt(Math.floor(s.z + s.speed) + CAMERA_LOOKAHEAD, col);
  if (blocked) s.speed = 0;
  s.z += s.speed;
}

export interface KulickodrahaState extends BallMotion {
  /** Vygenerované řádky dráhy; `rows[i][j]` = dlaždice na řádku `i`, sloupci `j`. */
  rows: boolean[][];
  score: number;
  tick: number;
  over: boolean;
  previousMask: number;
}

export interface KulickodrahaGame {
  readonly state: KulickodrahaState;
  readonly rulesVersion: number;
  step(mask: number): void;
}

export function createKulickodraha(seed: string): KulickodrahaGame {
  const rng: Rng = createRng(seed);

  const state: KulickodrahaState = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    onGround: true,
    jumpHoldTicks: 0,
    airTicks: 0,
    jumpBuffer: 0,
    falling: false,
    z: 0,
    speed: START_SPEED,
    rows: [],
    score: 0,
    tick: 0,
    over: false,
    previousMask: 0,
  };

  /**
   * Fronta řádků z rozpracovaného úseku. Úseky se vybírají podle toho,
   * jak daleko hráč je — první stovky řádků jsou klidné.
   */
  let pending: boolean[][] = [];
  /** Sloupec, kterým poslední úsek skončil — další na něj musí navázat. */
  let lane = 3;

  const empty = (): boolean[] => Array<boolean>(TRACK_COLS).fill(false);
  const span = (from: number, width: number): boolean[] => {
    const r = empty();
    for (let j = Math.max(0, from); j < Math.min(TRACK_COLS, from + width); j++) r[j] = true;
    return r;
  };
  const clampLane = (c: number): number => Math.max(0, Math.min(TRACK_COLS - 1, c));

  const makeSegment = (i: number): boolean[][] => {
    const level = Math.min(1, i / 1500);
    const out: boolean[][] = [];
    if (i < 35) {
      for (let k = 0; k < 35 - i; k++) out.push(span(0, TRACK_COLS));
      return out;
    }
    const kinds = ['rovinka', 'slalom', 'kameny', 'rozdvojeni', 'skok', 'sachovnice', 'zuzeni'] as const;
    const weights = [3, 2 + level * 2, 1 + level * 3, 1 + level, 1 + level * 3, level * 2, 1 + level * 2];
    let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
    let kind: (typeof kinds)[number] = 'rovinka';
    for (let k = 0; k < kinds.length; k++) {
      roll -= weights[k]!;
      if (roll <= 0) { kind = kinds[k]!; break; }
    }

    switch (kind) {
      case 'rovinka': {
        const width = 3 - Math.round(level) + rng.int(0, 3);
        const from = clampLane(lane - rng.int(0, width));
        for (let k = 0; k < 12 + rng.int(0, 10); k++) out.push(span(from, width));
        lane = clampLane(from + Math.floor(width / 2));
        break;
      }
      case 'slalom': {
        // Dvoupruhová cesta, která se po pár řádcích posouvá o jeden sloupec.
        let c = lane;
        for (let k = 0; k < 24; k++) {
          if (k % 6 === 5) c = clampLane(c + (rng.chance(0.5) ? 1 : -1));
          out.push(span(c - 1 + (c === 0 ? 1 : 0), 2));
        }
        lane = c;
        break;
      }
      case 'kameny': {
        // Jednotlivé kameny s krátkými mezerami — rytmus skoků.
        let c = lane;
        for (let k = 0; k < 5 + Math.round(level * 4); k++) {
          for (let t = 0; t < 3; t++) out.push(span(c, 1));
          for (let t = 0; t < 2 + Math.round(level); t++) out.push(empty());
          c = clampLane(c + rng.int(-1, 2));
        }
        out.push(span(c - 1, 3));
        lane = c;
        break;
      }
      case 'rozdvojeni': {
        const left = clampLane(lane - 2);
        const right = clampLane(lane + 2);
        for (let k = 0; k < 3; k++) out.push(span(left, right - left + 1));
        for (let k = 0; k < 16; k++) {
          const r = empty();
          r[left] = true;
          r[right] = true;
          if (k % 5 === 2 && rng.chance(0.5)) r[rng.chance(0.5) ? left : right] = false;
          out.push(r);
        }
        for (let k = 0; k < 3; k++) out.push(span(left, right - left + 1));
        lane = rng.chance(0.5) ? left : right;
        break;
      }
      case 'skok': {
        const width = 2 + rng.int(0, 3);
        const from = clampLane(lane - 1);
        for (let k = 0; k < 6; k++) out.push(span(from, width));
        // Ťuknutý skok přeletí nejméně šest řádků i při nejnižší rychlosti.
        const gap = 2 + Math.round(level * 3);
        for (let k = 0; k < gap; k++) out.push(empty());
        const landing = clampLane(from + rng.int(-1, 2));
        for (let k = 0; k < 6; k++) out.push(span(landing, width));
        lane = clampLane(landing + 1);
        break;
      }
      case 'sachovnice': {
        for (let k = 0; k < 16; k++) {
          const r = empty();
          for (let j = 0; j < TRACK_COLS; j++) r[j] = (j + Math.floor(k / 2)) % 2 === 0;
          out.push(r);
        }
        lane = 2;
        out.push(span(1, 5));
        break;
      }
      case 'zuzeni': {
        let width = TRACK_COLS;
        for (let k = 0; k < 18; k++) {
          if (k % 4 === 3 && width > 1) width--;
          out.push(span(clampLane(lane - Math.floor(width / 2)), width));
        }
        break;
      }
    }
    // Sloupky mimo dráhu jako ozdoba — jen vedle dlaždic, nikdy v mezeře,
    // aby skok přes mezeru zůstal čitelný.
    for (const r of out) if (r.some(Boolean) && rng.chance(0.04)) r[rng.int(0, TRACK_COLS)] = true;
    return out;
  };

  /** Doplní řádky dráhy až po zadaný index — generuje se jen dopředu, nikdy zpětně. */
  const ensureRowsUpTo = (target: number): void => {
    while (state.rows.length <= target) {
      if (pending.length === 0) pending = makeSegment(state.rows.length);
      state.rows.push(pending.shift()!);
    }
  };

  ensureRowsUpTo(ROWS_AHEAD);

  const tileAt = (row: number, col: number): boolean => state.rows[row]?.[col] === true;

  return {
    state,
    rulesVersion: KULICKODRAHA_RULES_VERSION,

    step(mask) {
      if (state.over) return;
      const previous = state.previousMask;
      state.previousMask = mask;
      state.tick++;

      moveBall(state, mask, previous, tileAt);
      if (state.y < DEATH_Y) {
        state.over = true;
        return;
      }
      state.score = Math.floor(state.z * SCORE_PER_Z);
      ensureRowsUpTo(Math.floor(state.z) + ROWS_AHEAD);
    },
  };
}
