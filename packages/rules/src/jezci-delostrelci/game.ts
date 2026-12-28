/**
 * Ježčí dělostřelci — tahová dělostřelba na zničitelném terénu.
 *
 * Terén je výšková mapa (horní hrana země pro každý pixel). Výbuch
 * vykousne kruh. Každý hráč má jednoho ježka; na tahu se může kousek
 * posunout, zamíří a vystřelí jablko (letí po větru) nebo granát
 * (odráží se i od ježků, vybuchne po čase). Ježci padají, kloužou po
 * strmých svazích a tvrdý dopad bolí. Počítač míří simulací výstřelů.
 * Když se souboj vleče, začne stoupat voda, takže vždycky skončí.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import { finish } from '../ai/index.js';

export const JEZCI_DELOSTRELCI_RULES_VERSION = 2;
export const W = 720;
export const H = 520;
export const WATER = 500;
export const HOG_R = 10;
export const GRAVITY = 0.18;
export const MOVE_FUEL = 90;
/** Od jaké rychlosti dopad bolí a kolik ubere každý její díl navíc. */
export const SAFE_FALL = 5.2;
const FALL_DAMAGE = 7;
/** Strmější svah (výška na délku) ježka neudrží. */
export const SLIDE_SLOPE = 1.5;
/** Od kterého tahu stoupá voda a o kolik. */
export const TIDE_TURN = 24;
const TIDE_STEP = 16;
/** Nejdéle takhle dlouho se čeká, než se všichni uklidní. */
const SETTLE_CAP = 600;

export type Weapon = 'jablko' | 'granat';
export const WEAPONS: Record<Weapon, { radius: number; damage: number; wind: boolean; fuse: number; bounce: number }> = {
  jablko: { radius: 30, damage: 42, wind: true, fuse: 0, bounce: 0 },
  granat: { radius: 36, damage: 48, wind: false, fuse: 150, bounce: 0.45 },
};

export interface Hog { x: number; y: number; vx: number; vy: number; hp: number; angle: number; facing: 1 | -1; ai: number; team: number; alive: boolean }
export interface Projectile { x: number; y: number; vx: number; vy: number; weapon: Weapon; fuse: number; age: number }
export interface AiPlan { angle: number; power: number; facing: 1 | -1; weapon: Weapon }
export type Phase = 'mireni' | 'let' | 'pad' | 'konec';
export type Event =
  | { type: 'vybuch'; x: number; y: number; r: number }
  | { type: 'zasah'; hog: number; damage: number }
  | { type: 'pad'; hog: number; damage: number }
  | { type: 'padl'; hog: number }
  | { type: 'utonul'; hog: number }
  | { type: 'priliv' }
  | { type: 'cakl'; x: number }
  | { type: 'tah'; hog: number }
  | { type: 'odraz' }
  | { type: 'konec'; winner: number | null };

export interface State {
  top: Float32Array;
  hogs: Hog[];
  turn: number;
  wind: number;
  phase: Phase;
  projectile: Projectile | null;
  fuel: number;
  settle: number;
  /** Hladina; po dlouhém souboji stoupá. */
  water: number;
  /** Kolikrát se změnil terén — kresba podle toho překreslí zem. */
  terrainVersion: number;
  winner: number | null;
  turns: number;
}

export function generateTerrain(rng: Rng): Float32Array {
  const top = new Float32Array(W);
  const waves = Array.from({ length: 4 }, (_, i) => [rng.range(0.004, 0.012) * (i + 1), rng.range(0, 6.28), rng.range(18, 50) / (i + 1)] as const);
  for (let x = 0; x < W; x++) {
    let y = 320;
    for (const [f, p, a] of waves) y += Math.sin(x * f + p) * a;
    // Okraje níž, ať se dá spadnout do vody.
    const edge = Math.min(x, W - x);
    if (edge < 40) y += (40 - edge) * 1.3;
    top[x] = Math.max(140, Math.min(470, y));
  }
  return top;
}

/** Sklon terénu (kladný = doprava klesá), hlazený přes pár pixelů. */
export const slopeAt = (top: Float32Array, x: number): number => {
  const a = Math.max(0, Math.min(W - 1, Math.floor(x) - 4)), b = Math.max(0, Math.min(W - 1, Math.floor(x) + 4));
  return b > a ? (top[b]! - top[a]!) / (b - a) : 0;
};

export const groundAt = (top: Float32Array, x: number): number => (x < 0 || x >= W ? H + 100 : top[Math.floor(x)]!);

export function crater(top: Float32Array, cx: number, cy: number, r: number): void {
  for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
    const dy = Math.sqrt(Math.max(0, r * r - (x - cx) ** 2));
    const bottom = cy + dy;
    if (top[x]! < bottom && top[x]! > cy - dy - 400) top[x] = Math.max(top[x]!, Math.min(H + 50, bottom));
  }
}

export function createDelostrelci(seed: string, players: number, aiLevels: number[] = []) {
  const rng = createRng(seed);
  const top = generateTerrain(rng.fork('teren'));
  const hogs: Hog[] = [];
  for (let i = 0; i < players; i++) {
    const x = 150 + ((W - 300) * i) / Math.max(1, players - 1) + rng.range(-20, 20);
    // Rovný plácek pod nohama, ať nikdo nezačíná na skluzavce.
    const flat = top[Math.floor(x)]!;
    for (let d = -26; d <= 26; d++) {
      const k = Math.max(0, (Math.abs(d) - 14) / 12), at = Math.floor(x) + d;
      if (at >= 0 && at < W) top[at] = flat + (top[at]! - flat) * k;
    }
    hogs.push({ x, y: top[Math.floor(x)]! - HOG_R, vx: 0, vy: 0, hp: 100, angle: -Math.PI / 4, facing: x < W / 2 ? 1 : -1, ai: aiLevels[i] ?? 0, team: i, alive: true });
  }
  const state: State = { top, hogs, turn: 0, wind: 0, phase: 'mireni', projectile: null, fuel: MOVE_FUEL, settle: 0, water: WATER, terrainVersion: 0, winner: null, turns: 0 };
  const newWind = (): void => { state.wind = Math.round(rng.range(-1, 1) * 10) / 10; };
  newWind();

  let waited = 0;

  const current = (): Hog => state.hogs[state.turn]!;

  const explode = (x: number, y: number, weapon: Weapon, ev: Event[]): void => {
    const { radius, damage } = WEAPONS[weapon];
    crater(state.top, x, y, radius);
    state.terrainVersion++;
    ev.push({ type: 'vybuch', x, y, r: radius });
    state.hogs.forEach((h, i) => {
      if (!h.alive) return;
      const d = Math.hypot(h.x - x, h.y - y);
      if (d > radius + HOG_R) return;
      const dmg = Math.round(damage * (1 - d / (radius + HOG_R + 4)));
      h.hp -= dmg;
      const k = (1 - d / (radius + HOG_R)) * 2.8 + 0.6;
      h.vx += ((h.x - x) / (d || 1)) * k;
      h.vy -= 1.5 + k * 0.45;
      ev.push({ type: 'zasah', hog: i, damage: dmg });
    });
    state.projectile = null;
    state.phase = 'pad';
    state.settle = 0;
  };

  /** Ježci padají, odrážejí se a kloužou, dokud se neusadí. */
  const physicsHogs = (ev: Event[]): boolean => {
    let moving = false;
    state.hogs.forEach((h, i) => {
      if (!h.alive) return;
      h.vy += GRAVITY;
      const nx = Math.max(-40, Math.min(W + 40, h.x + h.vx));
      // Stěna kráteru nebo útesu: nevyskočí se na ni, odrazí ježka zpátky.
      if (h.vx !== 0 && h.y + HOG_R - groundAt(state.top, nx) > 9 + Math.abs(h.vx)) h.vx *= -0.35;
      else h.x = nx;
      h.y += h.vy;
      const g = groundAt(state.top, h.x);
      if (h.y + HOG_R >= g) {
        const hit = h.vy;
        h.y = g - HOG_R;
        if (hit > SAFE_FALL) {
          const dmg = Math.max(1, Math.round((hit - SAFE_FALL) * FALL_DAMAGE));
          h.hp -= dmg;
          ev.push({ type: 'pad', hog: i, damage: dmg });
        }
        // Tvrdý dopad kousek odskočí, slabý už ne.
        h.vy = hit > 2.2 ? -hit * 0.28 : 0;
        const slope = slopeAt(state.top, h.x);
        if (Math.abs(slope) > SLIDE_SLOPE) h.vx += Math.sign(slope) * GRAVITY * Math.min(1, Math.abs(slope) / 2);
        else h.vx *= 0.8;
        h.vx = Math.max(-7, Math.min(7, h.vx * 0.95));
        if (Math.abs(h.vx) < 0.12 && Math.abs(slope) <= SLIDE_SLOPE) h.vx = 0;
      }
      if (h.y > state.water || h.hp <= 0) {
        h.alive = false;
        ev.push({ type: h.y > state.water ? 'utonul' : 'padl', hog: i });
      }
      if (h.alive && (h.vx !== 0 || Math.abs(h.vy) > 0.3)) moving = true;
    });
    return moving;
  };

  /**
   * Půl kroku letu; mění jen střelu, takže jím počítač může i zkoušet.
   * Vrací, do čeho narazila. Granát se od země i ježků odráží.
   */
  const fly = (pr: Projectile, shooter: Hog): { what: 'leti' | 'voda' | 'zem' | 'jezek' | 'odraz'; hog?: Hog; vx?: number; vy?: number } => {
    const spec = WEAPONS[pr.weapon];
    pr.vy += GRAVITY / 2;
    if (spec.wind) pr.vx += (state.wind * 0.035) / 2;
    pr.x += pr.vx / 2;
    pr.y += pr.vy / 2;
    pr.age++;
    if (pr.y > state.water + 10 || pr.x < -100 || pr.x > W + 100) return { what: 'voda' };
    const g = groundAt(state.top, pr.x);
    // Vlastní ježek je první chvíli po výstřelu v bezpečí.
    const hog = state.hogs.find((h) => h.alive && (h !== shooter || pr.age > 30) && Math.hypot(h.x - pr.x, h.y - pr.y) < HOG_R + 3);
    if (hog) {
      if (!spec.fuse) { pr.y = Math.min(pr.y, g); return { what: 'jezek', hog }; }
      const d = Math.hypot(pr.x - hog.x, pr.y - hog.y) || 1, nx = (pr.x - hog.x) / d, ny = (pr.y - hog.y) / d;
      const vn = (pr.vx - hog.vx) * nx + (pr.vy - hog.vy) * ny;
      if (vn < 0) {
        const was = { vx: pr.vx, vy: pr.vy };
        pr.vx -= (1 + spec.bounce) * vn * nx;
        pr.vy -= (1 + spec.bounce) * vn * ny;
        return { what: 'jezek', hog, ...was };
      }
    }
    if (pr.y < g) return { what: 'leti' };
    if (!spec.fuse) { pr.y = g; return { what: 'zem' }; }
    const slope = slopeAt(state.top, pr.x), nl = Math.hypot(slope, 1), nx = slope / nl, ny = -1 / nl;
    const vn = pr.vx * nx + pr.vy * ny;
    // Do svislé stěny naráží ze strany, jinak ji položíme na povrch.
    if (pr.y - g > 12) { pr.x -= pr.vx; pr.vx *= -spec.bounce; return { what: 'odraz' }; }
    pr.y = g - 1;
    if (vn >= 0) return { what: 'leti' };
    pr.vx -= (1 + spec.bounce) * vn * nx;
    pr.vy -= (1 + spec.bounce) * vn * ny;
    // Tření po zemi, ať se granát časem dokutálí.
    pr.vx *= 0.94;
    return { what: vn < -1 ? 'odraz' : 'leti' };
  };

  const launch = (h: Hog, angle: number, power: number, facing: number, weapon: Weapon): Projectile => {
    const p = Math.max(0.1, Math.min(1, power)) * 11, dx = Math.cos(angle) * facing, dy = Math.sin(angle);
    return { x: h.x + dx * (HOG_R + 6), y: h.y + dy * (HOG_R + 6), vx: dx * p, vy: dy * p, weapon, fuse: WEAPONS[weapon].fuse, age: 0 };
  };

  const nextTurn = (ev: Event[]): void => {
    const alive = state.hogs.filter((h) => h.alive);
    if (alive.length <= 1) {
      state.phase = 'konec';
      state.winner = alive[0]?.team ?? null;
      ev.push({ type: 'konec', winner: state.winner });
      return;
    }
    do state.turn = (state.turn + 1) % state.hogs.length; while (!state.hogs[state.turn]!.alive);
    state.phase = 'mireni';
    state.fuel = MOVE_FUEL;
    state.turns++;
    if (state.turns >= TIDE_TURN) { state.water -= TIDE_STEP; ev.push({ type: 'priliv' }); }
    newWind();
    ev.push({ type: 'tah', hog: state.turn });
  };

  return {
    state,
    current,
    walk(dir: -1 | 1): void {
      if (state.phase !== 'mireni' || state.fuel <= 0) return;
      const h = current();
      h.facing = dir;
      const nx = h.x + dir * 1.2;
      const ng = groundAt(state.top, nx);
      // Do strmého kopce to nevyjde.
      if (h.y + HOG_R - ng > 8) return;
      h.x = nx;
      state.fuel -= 1.2;
    },
    aim(delta: number): void {
      if (state.phase !== 'mireni') return;
      const h = current();
      h.angle = Math.max(-Math.PI / 2 + 0.05, Math.min(0.35, h.angle + delta));
    },
    fire(power: number, weapon: Weapon): void {
      if (state.phase !== 'mireni') return;
      const h = current();
      state.projectile = launch(h, h.angle, power, h.facing, weapon);
      state.phase = 'let';
    },
    step(): Event[] {
      const ev: Event[] = [];
      if (state.phase === 'konec') return ev;
      const moving = physicsHogs(ev);
      if (state.phase === 'mireni') {
        if (!current().alive) nextTurn(ev);
        return ev;
      }
      if (state.phase === 'let') {
        const pr = state.projectile!;
        const spec = WEAPONS[pr.weapon];
        for (let k = 0; k < 2 && state.projectile; k++) {
          const hit = fly(pr, current());
          if (hit.what === 'voda') {
            if (pr.y > state.water) ev.push({ type: 'cakl', x: pr.x });
            state.projectile = null; state.phase = 'pad'; state.settle = 0;
          } else if (hit.what === 'odraz') ev.push({ type: 'odraz' });
          else if (hit.what === 'zem' || (hit.what === 'jezek' && !spec.fuse)) explode(pr.x, pr.y, pr.weapon, ev);
          else if (hit.what === 'jezek') {
            // Granát ježka praští a odskočí; hybnost si rozdělí.
            const h = hit.hog!, dvx = hit.vx! - pr.vx, dvy = hit.vy! - pr.vy, dmg = Math.min(8, Math.round(Math.hypot(dvx, dvy)));
            h.vx += dvx * 0.35;
            h.vy += Math.min(0, dvy * 0.35);
            if (dmg > 0) { h.hp -= dmg; ev.push({ type: 'zasah', hog: state.hogs.indexOf(h), damage: dmg }); }
            ev.push({ type: 'odraz' });
          }
        }
        if (state.projectile && spec.fuse && --pr.fuse <= 0) explode(pr.x, pr.y, pr.weapon, ev);
        return ev;
      }
      if (state.phase === 'pad') {
        // Čeká se na klid, ale ne věčně.
        if (moving && ++waited < SETTLE_CAP) state.settle = 0;
        else if (++state.settle > 30) { waited = 0; nextTurn(ev); }
      }
      return ev;
    },
    /** Kde by výstřel vybuchl; granát se u toho i odráží. */
    simulate(angle: number, power: number, facing: 1 | -1, weapon: Weapon = 'jablko'): [number, number] {
      const h = current(), pr = launch(h, angle, power, facing, weapon), fuse = WEAPONS[weapon].fuse;
      for (let t = 0; t < (fuse ? fuse * 2 : 1200); t++) {
        const { what } = fly(pr, h);
        if (what === 'voda') return [pr.x, H + 50];
        if (!fuse && (what === 'zem' || what === 'jezek')) break;
      }
      return [pr.x, pr.y];
    },
    /** Prvních pár poloh střely, pro tečky u míření. */
    preview(angle: number, power: number, facing: 1 | -1, weapon: Weapon, ticks: number): [number, number][] {
      const h = current(), pr = launch(h, angle, power, facing, weapon), out: [number, number][] = [];
      for (let t = 0; t < ticks * 2; t++) {
        if (fly(pr, h).what !== 'leti') break;
        if (t % 2) out.push([pr.x, pr.y]);
      }
      return out;
    },
    /**
     * Plán počítače s chybou podle úrovně (1 = slabý, 3 = silný). Zkouší
     * výstřely na všechny soupeře, hlídá si vlastní kožich a když jablko nikam
     * nedoletí, sáhne po granátu. Po každém úhlu dá obrazu chvíli.
     */
    *aiThink(level: number, aiRng: Rng): Generator<undefined, AiPlan, undefined> {
      const h = current();
      const targets = state.hogs.filter((o) => o.alive && o !== h);
      const near = targets.reduce((a, b) => (Math.abs(b.x - h.x) < Math.abs(a.x - h.x) ? b : a));
      const facing: 1 | -1 = near.x >= h.x ? 1 : -1;
      let best = { angle: -0.8, power: 0.7, facing, weapon: 'jablko' as Weapon, d: Infinity };
      const search = function* (self: { simulate: (a: number, p: number, f: 1 | -1, w: Weapon) => [number, number] }, weapon: Weapon, stepA: number, stepP: number): Generator<undefined, void, undefined> {
        const reach = WEAPONS[weapon].radius + HOG_R + 8;
        for (const f of level > 1 && targets.some((o) => (o.x - h.x) * facing < 0) ? [facing, -facing as 1 | -1] : [facing]) {
          for (let a = -1.45; a <= 0.2; a += stepA) {
            for (let p = 0.3; p <= 1; p += stepP) {
              const [x, y] = self.simulate(a, p, f, weapon);
              let d = Math.min(...targets.map((o) => Math.hypot(x - o.x, y - o.y)));
              if (Math.hypot(x - h.x, y - h.y) < reach) d += 200;
              if (d < best.d) best = { angle: a, power: p, facing: f, weapon, d };
            }
            yield;
          }
        }
      };
      yield* search(this, 'jablko', 0.05, 0.025);
      if (level > 1 && best.d > 26) { best.d -= 6; yield* search(this, 'granat', 0.1, 0.05); }
      const err = [0, 0.12, 0.06, 0.02][Math.max(1, Math.min(3, level))]!;
      return { angle: best.angle + aiRng.range(-err, err), power: Math.max(0.15, Math.min(1, best.power + aiRng.range(-err, err))), facing: best.facing, weapon: best.weapon };
    },
    aiPlan(level: number, aiRng: Rng): AiPlan {
      return finish(this.aiThink(level, aiRng));
    },
  };
}

export type Delostrelci = ReturnType<typeof createDelostrelci>;
