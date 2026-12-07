/**
 * Ježčí dělostřelci — tahová dělostřelba na zničitelném terénu.
 *
 * Terén je výšková mapa (horní hrana země pro každý pixel). Výbuch
 * vykousne kruh. Každý hráč má jednoho ježka; na tahu se může kousek
 * posunout, zamíří a vystřelí jablko (letí po větru) nebo granát
 * (odráží se, vybuchne po čase). Počítač míří simulací výstřelů.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const JEZCI_DELOSTRELCI_RULES_VERSION = 1;
export const W = 720;
export const H = 520;
export const WATER = 500;
export const HOG_R = 10;
export const GRAVITY = 0.18;
export const MOVE_FUEL = 90;

export type Weapon = 'jablko' | 'granat';
export const WEAPONS: Record<Weapon, { radius: number; damage: number; wind: boolean; fuse: number; bounce: number }> = {
  jablko: { radius: 30, damage: 42, wind: true, fuse: 0, bounce: 0 },
  granat: { radius: 36, damage: 48, wind: false, fuse: 150, bounce: 0.45 },
};

export interface Hog { x: number; y: number; vx: number; vy: number; hp: number; angle: number; facing: 1 | -1; ai: number; team: number; alive: boolean }
export interface Projectile { x: number; y: number; vx: number; vy: number; weapon: Weapon; fuse: number }
export type Phase = 'mireni' | 'let' | 'pad' | 'konec';
export type Event =
  | { type: 'vybuch'; x: number; y: number; r: number }
  | { type: 'zasah'; hog: number; damage: number }
  | { type: 'utonul'; hog: number }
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
    if (edge < 50) y += (50 - edge) * 2.2;
    top[x] = Math.max(140, Math.min(470, y));
  }
  return top;
}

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
    const x = 90 + ((W - 180) * i) / Math.max(1, players - 1) + rng.range(-20, 20);
    hogs.push({ x, y: top[Math.floor(x)]! - HOG_R, vx: 0, vy: 0, hp: 100, angle: -Math.PI / 4, facing: x < W / 2 ? 1 : -1, ai: aiLevels[i] ?? 0, team: i, alive: true });
  }
  const state: State = { top, hogs, turn: 0, wind: 0, phase: 'mireni', projectile: null, fuel: MOVE_FUEL, settle: 0, winner: null, turns: 0 };
  const newWind = (): void => { state.wind = Math.round(rng.range(-1, 1) * 10) / 10; };
  newWind();

  const current = (): Hog => state.hogs[state.turn]!;

  const explode = (x: number, y: number, weapon: Weapon, ev: Event[]): void => {
    const { radius, damage } = WEAPONS[weapon];
    crater(state.top, x, y, radius);
    ev.push({ type: 'vybuch', x, y, r: radius });
    state.hogs.forEach((h, i) => {
      if (!h.alive) return;
      const d = Math.hypot(h.x - x, h.y - y);
      if (d > radius + HOG_R) return;
      const dmg = Math.round(damage * (1 - d / (radius + HOG_R + 4)));
      h.hp -= dmg;
      const k = (1 - d / (radius + HOG_R)) * 5 + 1;
      h.vx += ((h.x - x) / (d || 1)) * k;
      h.vy -= 2.5 + k * 0.5;
      ev.push({ type: 'zasah', hog: i, damage: dmg });
    });
    state.projectile = null;
    state.phase = 'pad';
    state.settle = 0;
  };

  /** Ježci padají a kloužou, dokud se neusadí. */
  const physicsHogs = (ev: Event[]): boolean => {
    let moving = false;
    state.hogs.forEach((h, i) => {
      if (!h.alive) return;
      h.vy += GRAVITY;
      h.x += h.vx;
      h.y += h.vy;
      h.x = Math.max(-40, Math.min(W + 40, h.x));
      const g = groundAt(state.top, h.x);
      if (h.y + HOG_R >= g) {
        h.y = g - HOG_R;
        h.vy = 0;
        h.vx *= 0.7;
        if (Math.abs(h.vx) < 0.05) h.vx = 0;
      }
      if (h.y > WATER || h.hp <= 0) {
        h.alive = false;
        if (h.y > WATER) ev.push({ type: 'utonul', hog: i });
      }
      if (h.alive && (Math.abs(h.vx) > 0.05 || Math.abs(h.vy) > 0.3)) moving = true;
    });
    return moving;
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
      const p = Math.max(0.1, Math.min(1, power)) * 11;
      const a = h.angle;
      const dx = Math.cos(a) * h.facing, dy = Math.sin(a);
      state.projectile = { x: h.x + dx * (HOG_R + 6), y: h.y + dy * (HOG_R + 6), vx: dx * p, vy: dy * p, weapon, fuse: WEAPONS[weapon].fuse };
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
          pr.vy += GRAVITY / 2;
          if (spec.wind) pr.vx += (state.wind * 0.035) / 2;
          pr.x += pr.vx / 2;
          pr.y += pr.vy / 2;
          if (pr.y > WATER + 10 || pr.x < -100 || pr.x > W + 100) { state.projectile = null; state.phase = 'pad'; state.settle = 0; break; }
          const hitHog = state.hogs.some((h) => h.alive && Math.hypot(h.x - pr.x, h.y - pr.y) < HOG_R + 3 && h !== current());
          const g = groundAt(state.top, pr.x);
          if (pr.y >= g || (hitHog && !spec.fuse)) {
            if (!spec.fuse) { explode(pr.x, Math.min(pr.y, g), pr.weapon, ev); break; }
            // Granát: odraz podle sklonu terénu.
            const slope = (groundAt(state.top, pr.x + 3) - groundAt(state.top, pr.x - 3)) / 6;
            const nl = Math.hypot(slope, 1), nx = slope / nl, ny = -1 / nl;
            const vn = pr.vx * nx + pr.vy * ny;
            if (vn < 0) { pr.vx -= (1 + spec.bounce) * vn * nx; pr.vy -= (1 + spec.bounce) * vn * ny; pr.vx *= 0.85; ev.push({ type: 'odraz' }); }
            pr.y = g - 1;
          }
        }
        if (state.projectile && spec.fuse && --pr.fuse <= 0) explode(pr.x, pr.y, pr.weapon, ev);
        return ev;
      }
      if (state.phase === 'pad') {
        if (moving) state.settle = 0;
        else if (++state.settle > 30) nextTurn(ev);
      }
      return ev;
    },
    /** Kde dopadne jablko (bez terénních odrazů), pro mířidlo počítače. */
    simulate(angle: number, power: number, facing: 1 | -1, weapon: Weapon = 'jablko'): [number, number] {
      const h = current();
      const p = Math.max(0.1, Math.min(1, power)) * 11;
      let x = h.x + Math.cos(angle) * facing * (HOG_R + 6), y = h.y + Math.sin(angle) * (HOG_R + 6);
      let vx = Math.cos(angle) * facing * p, vy = Math.sin(angle) * p;
      for (let t = 0; t < 1200; t++) {
        vy += GRAVITY / 2;
        if (WEAPONS[weapon].wind) vx += (state.wind * 0.035) / 2;
        x += vx / 2; y += vy / 2;
        if (y > WATER + 10 || x < -100 || x > W + 100) return [x, H + 50];
        if (state.hogs.some((o) => o.alive && o !== h && Math.hypot(o.x - x, o.y - y) < HOG_R + 3)) return [x, y];
        if (y >= groundAt(state.top, x)) return [x, y];
      }
      return [x, y];
    },
    /** Plán počítače: nejlepší výstřel na nejbližšího soupeře, s chybou podle úrovně (1 = slabý, 3 = silný). */
    aiPlan(level: number, aiRng: Rng): { angle: number; power: number; facing: 1 | -1 } {
      const h = current();
      const targets = state.hogs.filter((o) => o.alive && o !== h);
      const target = targets.reduce((a, b) => (Math.abs(b.x - h.x) < Math.abs(a.x - h.x) ? b : a));
      const facing: 1 | -1 = target.x >= h.x ? 1 : -1;
      let best = { angle: -0.8, power: 0.7, d: Infinity };
      for (let a = -1.45; a <= 0.2; a += 0.05) for (let p = 0.3; p <= 1; p += 0.025) {
        const [x, y] = this.simulate(a, p, facing);
        const d = Math.hypot(x - target.x, y - target.y);
        if (d < best.d) best = { angle: a, power: p, d };
      }
      const err = [0, 0.12, 0.06, 0.02][Math.max(1, Math.min(3, level))]!;
      return { angle: best.angle + aiRng.range(-err, err), power: Math.max(0.15, Math.min(1, best.power + aiRng.range(-err, err))), facing };
    },
  };
}

export type Delostrelci = ReturnType<typeof createDelostrelci>;
