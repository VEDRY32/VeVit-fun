/**
 * Oheň a Voda — dvě postavy na jedné klávesnici, jedna úroveň.
 *
 * Každá projde jen svojí kaluží a má vlastní dveře. Úroveň je hotová, až
 * obě stojí ve svých dveřích — sólo se dohrát nedá, o to tu jde.
 *
 * Fyzika je sdílená (`../platform`), aby se skok choval stejně jako
 * v ostatních plošinovkách portálu.
 */

import { BIT, isHeld, justPressed } from '../input-bits.js';
import { createBody, stepBody, hitsSolid, overlaps, type Body, type TileGrid } from '../platform/index.js';
import { LEVELS, type LevelSpec } from './levels.js';

export const OHEN_VODA_RULES_VERSION = 2;

export const TILE = 26;
export const HERO_W = 16;
export const HERO_H = 22;

const RUN_ACCEL = 0.85;
const RUN_MAX = 3.9;
const FRICTION = 0.76;
const JUMP_VELOCITY = -9.6;
const COYOTE_TICKS = 6;
/** Skok zmáčknutý těsně před dopadem se neztratí. */
const BUFFER_TICKS = 7;
/** Puštění skoku rychlost nahoru zkrátí — krátký ťuk je malý skok. */
const JUMP_CUT = 0.45;

export const CRATE = 22;
/** Bedna je těžká: dohání rychlost postavy pomalu a po puštění ještě doklouže. */
const CRATE_GRIP = 0.16;
const CRATE_SPEED = 2.1;
const CRATE_DRAG = 0.86;

/** Rychlost brány: celá se vysune asi za třetinu vteřiny. */
const GATE_SPEED = 1 / 20;
/** Od jaké části vysunutí se dá pod bránou projít. */
export const GATE_PASS = 0.7;

export type HeroKind = 'ohen' | 'voda';

export interface Hero {
  kind: HeroKind;
  body: Body;
  facing: 1 | -1;
  coyote: number;
  buffer: number;
  /** Stojí postava ve svých dveřích? */
  atDoor: boolean;
  dead: boolean;
}

export interface Gem {
  kind: HeroKind;
  x: number;
  y: number;
  taken: boolean;
}

/** Bedna; `pushed` říká, že se do ní právě někdo opírá. */
export interface Crate {
  body: Body;
  pushed: boolean;
}

export interface OhenVodaState {
  level: number;
  width: number;
  height: number;
  rows: string[];
  ohen: Hero;
  voda: Hero;
  gems: Gem[];
  crates: Crate[];
  doors: Record<HeroKind, { x: number; y: number }>;
  /** Drží něco tlačítko? Brána se podle toho vysouvá nebo spouští. */
  gateOpen: boolean;
  /** Vysunutí brány: 0 zavřená, 1 otevřená. */
  gate: number;
  moves: number;
  ticks: number;
  score: number;
  levelDone: boolean;
  failed: boolean;
  won: boolean;
  previousMask: number;
}

export interface OhenVodaGame {
  readonly state: OhenVodaState;
  readonly rulesVersion: number;
  readonly levels: LevelSpec[];
  readonly grid: TileGrid;
  /** Dvě masky: první hráč (Oheň), druhý hráč (Voda). */
  step(maskOhen: number, maskVoda: number): void;
  loadLevel(index: number): void;
  charAt(tx: number, ty: number): string;
}

/** Kaluž, která postavu zabije. */
const DEADLY: Record<HeroKind, string> = {
  ohen: 'wx',
  voda: 'fx',
};

export function createOhenVoda(seed: string, startLevel = 0): OhenVodaGame {
  void seed; // hra nemá náhodu

  const state: OhenVodaState = {
    level: 0,
    width: 0,
    height: 0,
    rows: [],
    ohen: { kind: 'ohen', body: createBody(0, 0, HERO_W, HERO_H), facing: 1, coyote: 0, buffer: 0, atDoor: false, dead: false },
    voda: { kind: 'voda', body: createBody(0, 0, HERO_W, HERO_H), facing: -1, coyote: 0, buffer: 0, atDoor: false, dead: false },
    gems: [],
    crates: [],
    doors: { ohen: { x: 0, y: 0 }, voda: { x: 0, y: 0 } },
    gateOpen: false,
    gate: 0,
    moves: 0,
    ticks: 0,
    score: 0,
    levelDone: false,
    failed: false,
    won: false,
    previousMask: 0,
  };

  const charAt = (tx: number, ty: number): string => {
    if (tx < 0 || ty < 0 || tx >= state.width || ty >= state.height) return '#';
    return state.rows[ty]![tx] ?? '.';
  };

  const grid: TileGrid = {
    get width() { return state.width; },
    get height() { return state.height; },
    tile: TILE,
    solid(tx, ty) {
      const char = charAt(tx, ty);
      if (char === '#' || char === '=') return true;
      if (char === 'G') return state.gate < GATE_PASS;
      return false;
    },
  };

  const placeHero = (hero: Hero, tx: number, ty: number): void => {
    hero.body = createBody(tx * TILE + (TILE - HERO_W) / 2, ty * TILE + TILE - HERO_H, HERO_W, HERO_H);
    hero.coyote = 0;
    hero.buffer = 0;
    hero.atDoor = false;
    hero.dead = false;
  };

  const loadLevel = (index: number): void => {
    const spec = LEVELS[index];
    if (!spec) return;

    state.level = index;
    state.rows = [...spec.rows];
    state.width = spec.rows[0]?.length ?? 0;
    state.height = spec.rows.length;
    state.gems = [];
    state.crates = [];
    state.gateOpen = false;
    state.gate = 0;
    state.levelDone = false;
    state.failed = false;
    state.ticks = 0;

    spec.rows.forEach((row, ty) => {
      [...row].forEach((char, tx) => {
        if (char === 'F') placeHero(state.ohen, tx, ty);
        else if (char === 'W') placeHero(state.voda, tx, ty);
        else if (char === 'D') state.doors.ohen = { x: tx * TILE, y: ty * TILE };
        else if (char === 'E') state.doors.voda = { x: tx * TILE, y: ty * TILE };
        else if (char === 'K') state.crates.push({ body: createBody(tx * TILE + (TILE - CRATE) / 2, ty * TILE + TILE - CRATE, CRATE, CRATE), pushed: false });
        else if (char === 'r') state.gems.push({ kind: 'ohen', x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, taken: false });
        else if (char === 'm') state.gems.push({ kind: 'voda', x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, taken: false });
      });
    });
  };

  /** Které znaky se dotýkají spodní poloviny postavy nebo bedny. */
  const charsUnder = ({ body: b }: { body: Body }): string[] => {
    const out: string[] = [];
    const top = Math.floor((b.y + b.h * 0.55) / TILE);
    const bottom = Math.floor((b.y + b.h - 1) / TILE);
    const left = Math.floor((b.x + 3) / TILE);
    const right = Math.floor((b.x + b.w - 4) / TILE);
    for (let ty = top; ty <= bottom; ty++) {
      for (let tx = left; tx <= right; tx++) out.push(charAt(tx, ty));
    }
    return out;
  };

  const controlHero = (hero: Hero, mask: number, previous: number): void => {
    const b = hero.body;
    const left = isHeld(mask, BIT.left);
    const right = isHeld(mask, BIT.right);
    if (justPressed(mask, previous, BIT.up) || justPressed(mask, previous, BIT.a)) hero.buffer = BUFFER_TICKS;
    else if (hero.buffer > 0) hero.buffer--;
    const held = isHeld(mask, BIT.up) || isHeld(mask, BIT.a);

    if (left && !right) {
      b.vx = Math.max(-RUN_MAX, b.vx - RUN_ACCEL);
      hero.facing = -1;
    } else if (right && !left) {
      b.vx = Math.min(RUN_MAX, b.vx + RUN_ACCEL);
      hero.facing = 1;
    } else {
      b.vx *= FRICTION;
      if (Math.abs(b.vx) < 0.08) b.vx = 0;
    }

    if (b.onGround) hero.coyote = COYOTE_TICKS;
    else if (hero.coyote > 0) hero.coyote--;
    if (hero.buffer > 0 && hero.coyote > 0) {
      b.vy = JUMP_VELOCITY;
      hero.coyote = 0;
      hero.buffer = 0;
    } else if (!held && b.vy < JUMP_VELOCITY * JUMP_CUT) {
      b.vy = JUMP_VELOCITY * JUMP_CUT;
    }

    const bottom = b.y + b.h;
    stepBody(b, grid);
    for (const crate of state.crates) meetCrate(b, bottom, crate);
  };

  /** Posune bednu vodorovně, dokud nenarazí do zdi, jiné bedny nebo postavy z druhé strany. */
  const slideCrate = (crate: Crate, dx: number, pusher: Body | null): void => {
    const b = crate.body;
    const x = b.x + dx;
    const blocked = hitsSolid(grid, x, b.y, b.w, b.h)
      || state.crates.some((o) => o !== crate && overlaps({ ...b, x }, o.body))
      || [state.ohen.body, state.voda.body].some((h) => h !== pusher && overlaps({ ...b, x }, h) && !overlaps(b, h));
    if (blocked) b.vx = 0;
    else b.x = x;
  };

  /** Postava potkala bednu: shora na ni stoupne, ze strany ji tlačí. */
  const meetCrate = (b: Body, bottomBefore: number, crate: Crate): void => {
    const k = crate.body;
    if (!overlaps(b, k)) return;
    if (b.vy >= 0 && bottomBefore <= k.y + 1) {
      b.y = k.y - b.h;
      b.vy = 0;
      b.onGround = true;
      return;
    }
    const side = b.x + b.w / 2 < k.x + k.w / 2 ? 1 : -1;
    // Bedna, která klouže rychleji než postava, jede dál sama.
    if (b.vx * side > 0 && b.vx * side >= k.vx * side) {
      crate.pushed = true;
      k.vx += (Math.min(CRATE_SPEED, Math.abs(b.vx)) * side - k.vx) * CRATE_GRIP;
      slideCrate(crate, k.vx, b);
      b.vx = k.vx;
    }
    const x = side > 0 ? k.x - b.w : k.x + k.w;
    if (!hitsSolid(grid, x, b.y, b.w, b.h)) b.x = x;
  };

  /** Bedny padají, dokluzují a na hlavě postavy se zastaví, nikoho nerozdrtí. */
  const stepCrates = (): void => {
    for (const crate of state.crates) {
      const b = crate.body;
      if (!crate.pushed) {
        b.vx *= CRATE_DRAG;
        if (Math.abs(b.vx) < 0.05) b.vx = 0;
        else slideCrate(crate, b.vx, null);
      }
      crate.pushed = false;
      const vx = b.vx, y = b.y;
      b.vx = 0;
      stepBody(b, grid);
      b.vx = vx;
      for (const other of [state.ohen.body, state.voda.body, ...state.crates.filter((o) => o !== crate).map((o) => o.body)]) {
        if (overlaps(b, other) && y + b.h <= other.y + 1) { b.y = other.y - b.h; b.vy = 0; b.onGround = true; }
      }
    }
  };

  /** Stojí v bráně něco, co by ji nemělo dostat na hlavu? */
  const gateBusy = (): boolean => [state.ohen, state.voda, ...state.crates].some(({ body: b }) => {
    for (let ty = Math.floor(b.y / TILE); ty <= Math.floor((b.y + b.h - 0.001) / TILE); ty++) {
      for (let tx = Math.floor(b.x / TILE); tx <= Math.floor((b.x + b.w - 0.001) / TILE); tx++) if (charAt(tx, ty) === 'G') return true;
    }
    return false;
  });

  /** Stojí někdo (nebo bedna) na tlačítku? */
  const buttonPressed = (): boolean => {
    return [state.ohen, state.voda, ...state.crates].some((thing) => charsUnder(thing).includes('B'));
  };

  const atOwnDoor = (hero: Hero): boolean => {
    const door = state.doors[hero.kind];
    const b = hero.body;
    return b.x + b.w > door.x && b.x < door.x + TILE
      && b.y + b.h > door.y && b.y < door.y + TILE;
  };

  loadLevel(startLevel);

  return {
    state,
    rulesVersion: OHEN_VODA_RULES_VERSION,
    levels: LEVELS,
    grid,
    loadLevel,
    charAt,

    step(maskOhen, maskVoda) {
      if (state.won) return;
      const previousOhen = state.previousMask & 0xffff;
      const previousVoda = (state.previousMask >> 16) & 0xffff;
      state.previousMask = (maskOhen & 0xffff) | ((maskVoda & 0xffff) << 16);

      if (state.failed) {
        // Po neúspěchu se úroveň za chvíli postaví znovu.
        if (++state.ticks % 70 === 0) loadLevel(state.level);
        return;
      }

      if (state.levelDone) {
        if (++state.ticks % 80 === 0) {
          if (state.level + 1 >= LEVELS.length) state.won = true;
          else loadLevel(state.level + 1);
        }
        return;
      }

      state.ticks++;
      // Brána jezdí plynule a nesjede, dokud pod ní někdo stojí.
      state.gateOpen = buttonPressed();
      if (state.gateOpen) state.gate = Math.min(1, state.gate + GATE_SPEED);
      else if (!gateBusy()) state.gate = Math.max(0, state.gate - GATE_SPEED);

      stepCrates();

      controlHero(state.ohen, maskOhen, previousOhen);
      controlHero(state.voda, maskVoda, previousVoda);

      for (const hero of [state.ohen, state.voda]) {
        const chars = charsUnder(hero);
        if (chars.some((c) => DEADLY[hero.kind].includes(c))) {
          hero.dead = true;
          state.failed = true;
          state.ticks = 0;
          return;
        }
      }

      for (const gem of state.gems) {
        if (gem.taken) continue;
        const hero = gem.kind === 'ohen' ? state.ohen : state.voda;
        const b = hero.body;
        if (gem.x > b.x - 6 && gem.x < b.x + b.w + 6 && gem.y > b.y - 6 && gem.y < b.y + b.h + 6) {
          gem.taken = true;
          state.score += 100;
        }
      }

      state.ohen.atDoor = atOwnDoor(state.ohen);
      state.voda.atDoor = atOwnDoor(state.voda);
      if (state.ohen.atDoor && state.voda.atDoor) {
        state.levelDone = true;
        state.ticks = 0;
        state.score += 500;
        if (state.gems.every((g) => g.taken)) state.score += 300;
      }
    },
  };
}

/** Pomůcka pro testy i vykreslení: je dlaždice pevná i bez brány? */
export function isWall(char: string): boolean {
  return char === '#' || char === '=';
}

export { hitsSolid };
