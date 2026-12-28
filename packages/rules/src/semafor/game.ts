/**
 * Semafor — křižovatka, kterou řídí hráč.
 *
 * Auto jede po své dráze (rovně, vpravo, vlevo); `pos` je dráha předku od
 * stopčáry. Auta drží odstup, vlevo dávají přednost protijedoucím, všichni
 * pustí chodce na přechodu. Bourá se jen napříč: když má zelenou druhý
 * směr a první ještě křižovatku nevyklidil.
 */

import type { Rng } from '@vevit-games/engine/core';

export const SEMAFOR_RULES_VERSION = 2;
export const W = 720;
export const H = 540;
export const CX = W / 2;
export const CY = H / 2 + 14;
export const ROAD = 84;
export const HALF = ROAD / 2;
export const STOP = HALF + 14;
const LANE = 20;
const YELLOW = 60;
const CLEAR = 50;
/** Kde čeká auto odbočující vlevo a kde stojí auto před přechodem za křižovatkou. */
const HOLD_LEFT = STOP - 37;
const HOLD_CROSS = 38;
const GAP = 10;

export type Turn = 'rovne' | 'vpravo' | 'vlevo';
export type Light = 'zelena' | 'zluta' | 'cervena';
export type CarKind = 'auto' | 'nakladak' | 'motorka' | 'sanitka';
/** Směry: 0 = jede na jih, 1 = na sever, 2 = na východ, 3 = na západ. */
export const DIR: { dx: number; dy: number; axis: 0 | 1 }[] = [
  { dx: 0, dy: 1, axis: 0 }, { dx: 0, dy: -1, axis: 0 }, { dx: 1, dy: 0, axis: 1 }, { dx: -1, dy: 0, axis: 1 },
];

export interface Car {
  id: number; dir: number; turn: Turn; pos: number; speed: number; max: number; len: number; half: number;
  color: number; wait: number; done: boolean; kind: CarKind; brake: boolean; entered: boolean;
}
export interface Walker { id: number; arm: number; side: 1 | -1; k: number; walking: boolean; wait: number; look: number }
export interface SemaforState {
  tick: number; lights: [Light, Light]; yellow: [number, number]; red: [number, number]; queued: 0 | 1 | -1;
  cars: Car[]; walkers: Walker[]; passed: number; anger: number; spawn: number; walkSpawn: number; over: null | 'bouracka' | 'nervy'; crash: { x: number; y: number } | null;
}
export type SemaforEvent = { type: 'projel'; car: Car } | { type: 'bouracka'; x: number; y: number } | { type: 'nervy' } | { type: 'zelena'; axis: 0 | 1 } | { type: 'troubi'; car: Car };

/** Kam auto po odbočení míří. */
export function exitDir(dir: number, turn: Turn): number {
  if (turn === 'rovne') return dir;
  const { dx, dy } = DIR[dir]!, s = turn === 'vpravo' ? 1 : -1, ex = -dy * s, ey = dx * s;
  return DIR.findIndex((d) => d.dx === ex && d.dy === ey);
}

const R_RIGHT = 16, R_LEFT = 34, ARC_R = STOP - LANE - R_RIGHT, ARC_L = STOP + LANE - R_LEFT;
const LEN_R = (R_RIGHT * Math.PI) / 2, LEN_L = (R_LEFT * Math.PI) / 2;

/** Bod na dráze: poloha a směr jízdy. */
export function pointAt(dir: number, turn: Turn, s: number): { x: number; y: number; a: number } {
  const { dx, dy } = DIR[dir]!, base = Math.atan2(dy, dx);
  let f = s - STOP, r = LANE, a = 0;
  if (turn === 'vpravo' && s > ARC_R) {
    if (s < ARC_R + LEN_R) { const q = (s - ARC_R) / R_RIGHT; f = -LANE - R_RIGHT + Math.sin(q) * R_RIGHT; r = LANE + R_RIGHT - Math.cos(q) * R_RIGHT; a = q; }
    else { f = -LANE; r = LANE + R_RIGHT + (s - ARC_R - LEN_R); a = Math.PI / 2; }
  } else if (turn === 'vlevo' && s > ARC_L) {
    if (s < ARC_L + LEN_L) { const q = (s - ARC_L) / R_LEFT; f = LANE - R_LEFT + Math.sin(q) * R_LEFT; r = LANE - R_LEFT + Math.cos(q) * R_LEFT; a = -q; }
    else { f = LANE; r = LANE - R_LEFT - (s - ARC_L - LEN_L); a = -Math.PI / 2; }
  }
  return { x: CX + dx * f - dy * r, y: CY + dy * f + dx * r, a: base + a };
}

/** Vzdálenost předku od středu křižovatky podél výjezdu. */
const beyond = (turn: Turn, s: number): number => (turn === 'rovne' ? s - STOP : turn === 'vpravo' ? s - ARC_R - LEN_R + LANE + R_RIGHT : s - ARC_L - LEN_L + R_LEFT - LANE);
const along = (turn: Turn, e: number): number => (turn === 'rovne' ? e + STOP : turn === 'vpravo' ? e + ARC_R + LEN_R - LANE - R_RIGHT : e + ARC_L + LEN_L - R_LEFT + LANE);

/** Kruhy pokrývající karoserii. */
export function bodyOf(car: Car): { x: number; y: number; r: number }[] {
  const n = Math.max(1, Math.ceil(car.len / (car.half * 1.6)));
  return Array.from({ length: n }, (_, i) => { const p = pointAt(car.dir, car.turn, car.pos - car.half - (n === 1 ? 0 : (i * (car.len - car.half * 2)) / (n - 1))); return { x: p.x, y: p.y, r: car.half }; });
}
export function touch(a: Car, b: Car): boolean { const p = bodyOf(a), q = bodyOf(b); return p.some((u) => q.some((v) => Math.hypot(u.x - v.x, u.y - v.y) < u.r + v.r - 1)); }

/** Kde na silnici je chodec (k = 0..1 napříč). */
export function walkerAt(w: Walker): { x: number; y: number } {
  const { dx, dy } = DIR[w.arm]!, across = (HALF + 14) * (w.k * 2 - 1) * w.side, d = HALF + 6;
  return { x: CX + dx * d - dy * across, y: CY + dy * d + dx * across };
}

export interface Semafor {
  readonly state: SemaforState;
  toggle(axis: 0 | 1): void;
  /** Prohodí směry bezpečně: žlutá, chvíle na vyklizení a pak zelená druhému směru. */
  swap(): void;
  step(): SemaforEvent[];
}

export function createSemafor(rng: Rng): Semafor {
  const state: SemaforState = { tick: 0, lights: ['zelena', 'cervena'], yellow: [0, 0], red: [0, 600], queued: -1, cars: [], walkers: [], passed: 0, anger: 0, spawn: 60, walkSpawn: 900, over: null, crash: null };
  let ids = 0;

  const toggle = (axis: 0 | 1): void => {
    if (state.lights[axis] === 'zelena') { state.lights[axis] = 'zluta'; state.yellow[axis] = YELLOW; }
    else if (state.lights[axis] === 'cervena') state.lights[axis] = 'zelena';
  };

  const spawnCar = (): void => {
    const dir = rng.int(0, 4), roll = rng.next();
    const kind: CarKind = roll < 0.12 ? 'nakladak' : roll < 0.24 ? 'motorka' : roll < 0.28 ? 'sanitka' : 'auto';
    const len = kind === 'nakladak' ? 60 : kind === 'motorka' ? 20 : kind === 'sanitka' ? 44 : 38;
    const max = (kind === 'nakladak' ? 1.5 : kind === 'motorka' ? 2.6 : kind === 'sanitka' ? 2.7 : 2) + rng.range(0, 0.35);
    // Odbočování přibývá, jakmile se hráč rozkouká.
    const t = rng.next(), more = Math.min(1, state.tick / 3600);
    const turn: Turn = t < 0.1 + 0.12 * more ? 'vpravo' : t < 0.1 + 0.3 * more ? 'vlevo' : 'rovne';
    const start = -(dir < 2 ? H : W) / 2 - 20;
    const last = state.cars.filter((c) => c.dir === dir).reduce((m, c) => Math.min(m, c.pos - c.len), Infinity);
    const color = rng.int(0, 7);
    if (last < start + len + GAP) { state.anger += 8; return; }
    state.cars.push({ id: ++ids, dir, turn, pos: start, speed: Math.min(max, Math.max(0, (last - start) * 0.03)), max, len, half: kind === 'motorka' ? 5 : 12, color, wait: 0, done: false, kind, brake: false, entered: false });
  };

  /** Kam nejdál smí předek auta v tomto kroku. */
  const limitFor = (car: Car, crossing: ReadonlySet<number>): number => {
    const { axis } = DIR[car.dir]!, exit = exitDir(car.dir, car.turn), light = state.lights[axis];
    let limit = Infinity;
    if (car.pos <= 0) {
      const toLine = -car.pos, braking = (car.speed * car.speed) / 0.24 + 4;
      if (light === 'cervena' || (light === 'zluta' && toLine > braking)) limit = Math.min(limit, 0);
      if (crossing.has(car.dir ^ 1)) limit = Math.min(limit, 0);
      // Kdo se teprve rozjíždí, rozhlédne se. Za jízdy si všimne jen auta, které v křižovatce stojí nebo se sotva hýbe.
      if ((car.speed < 0.9 || toLine > braking) && state.cars.some((o) => (car.speed < 0.9 || o.speed < 0.9) && DIR[o.dir]!.axis !== axis && o.pos > HOLD_LEFT + 0.5 && beyond(o.turn, o.pos) - o.len < HALF - 6)) limit = Math.min(limit, 0);
    }
    if (crossing.has(exit)) limit = Math.min(limit, along(car.turn, HOLD_CROSS));
    for (const o of state.cars) {
      if (o === car) continue;
      const rear = o.pos - o.len;
      if (o.dir === car.dir && (o.pos > car.pos || (o.pos === car.pos && o.id < car.id))) {
        if (o.turn === car.turn || rear < STOP - 8) limit = Math.min(limit, rear - GAP);
      }
      // Stejný výjezd: zařadit se za toho, kdo už v něm je.
      if (exitDir(o.dir, o.turn) === exit && o.dir !== car.dir && o.entered && car.pos > -60) {
        const mine = beyond(car.turn, car.pos), his = beyond(o.turn, o.pos);
        if (his > mine || (his === mine && o.id < car.id)) limit = Math.min(limit, along(car.turn, his - o.len - GAP));
      }
      // Kdo už vlevo odbočuje, toho protijedoucí nechá dojet.
      if (o.dir === (car.dir ^ 1) && o.turn === 'vlevo' && o.pos > HOLD_LEFT + 0.5 && car.turn !== 'vlevo' && car.pos <= 22 && beyond(o.turn, o.pos) - o.len < 38) limit = Math.min(limit, car.pos <= 0 ? 0 : 22);
      // Kdo nestihl odbočit, počká na kraji, dokud napříč někdo jede.
      if (car.turn === 'vlevo' && car.entered && car.pos <= HOLD_LEFT + 0.5 && light === 'cervena' && DIR[o.dir]!.axis !== axis && o.entered && beyond(o.turn, o.pos) - o.len < HALF) limit = Math.min(limit, HOLD_LEFT);
      // Vlevo až po protijedoucích.
      if (car.turn === 'vlevo' && car.pos <= HOLD_LEFT + 0.5 && o.dir === (car.dir ^ 1)) {
        const going = o.entered || state.lights[axis] !== 'cervena';
        const clear = beyond(o.turn, o.pos) - o.len > (o.turn === 'vpravo' ? 40 : 38);
        const soon = o.pos > -Math.max(70, o.max * 85);
        const first = o.turn !== 'vlevo' || (o.entered && o.pos > HOLD_LEFT + 0.5) || (o.entered && car.entered ? o.dir < car.dir : o.entered);
        if (going && soon && !clear && first) limit = Math.min(limit, HOLD_LEFT);
      }
    }
    return limit;
  };

  const step = (): SemaforEvent[] => {
    const ev: SemaforEvent[] = [];
    if (state.over) return ev;
    state.tick++;
    for (const a of [0, 1] as const) {
      if (state.lights[a] === 'zluta' && --state.yellow[a] <= 0) { state.lights[a] = 'cervena'; state.red[a] = 0; }
      if (state.lights[a] === 'cervena') state.red[a]++;
    }
    if (state.queued >= 0) {
      const a = state.queued as 0 | 1;
      if (state.lights[1 - a] === 'cervena' && state.red[1 - a]! >= CLEAR) { if (state.lights[a] === 'cervena') { state.lights[a] = 'zelena'; ev.push({ type: 'zelena', axis: a }); } state.queued = -1; }
    }
    const seconds = state.tick / 60;
    if (--state.spawn <= 0) { spawnCar(); state.spawn = Math.max(22, 85 - seconds * 0.45) + rng.int(0, 30); }
    if (--state.walkSpawn <= 0) {
      if (state.walkers.length < 6) state.walkers.push({ id: ++ids, arm: rng.int(0, 4), side: rng.chance(0.5) ? 1 : -1, k: 0, walking: false, wait: 0, look: rng.int(0, 5) });
      state.walkSpawn = Math.max(200, 520 - seconds * 1.5) + rng.int(0, 160);
    }

    // Chodci: vyrazí na červenou pro auta v tomhle rameni, když do něj nikdo nevjíždí.
    for (const w of state.walkers) {
      if (w.walking) { w.k += 0.0072; continue; }
      const { axis } = DIR[w.arm]!, busy = state.cars.some((c) => (exitDir(c.dir, c.turn) === w.arm && c.entered && beyond(c.turn, c.pos) - c.len < HALF + 14) || (c.dir === (w.arm ^ 1) && c.pos > -6 && c.pos - c.len < 16));
      if (state.lights[axis] === 'cervena' && state.red[axis]! > 20 && state.queued !== axis && !busy) w.walking = true; else w.wait++;
    }
    state.walkers = state.walkers.filter((w) => w.k < 1);
    const crossing = new Set(state.walkers.filter((w) => w.walking).map((w) => w.arm));

    const limits = state.cars.map((car) => limitFor(car, crossing));
    state.cars.forEach((car, i) => {
      const room = limits[i]! - car.pos;
      // Rychlost, ze které auto do volného místa ještě pohodlně zastaví.
      const target = Math.min(car.pos > 10 && beyond(car.turn, car.pos) < HALF && car.turn !== 'rovne' ? Math.min(car.max, 1.45) : car.max, Math.sqrt(Math.max(0, room - 1) * 0.2));
      const before = car.speed;
      car.speed += Math.max(-0.22, Math.min(car.kind === 'nakladak' ? 0.03 : 0.05, target - car.speed));
      car.speed = Math.max(0, Math.min(car.speed, Math.max(0, room)));
      car.brake = car.speed < before - 0.005 || car.speed < 0.05;
      car.pos += car.speed;
      if (car.pos > 0.5) car.entered = true;
      if (car.speed < 0.2) car.wait += car.kind === 'sanitka' && car.wait > 60 ? 3 : 1; else car.wait = Math.max(0, car.wait - 2);
      if (car.wait === 420) ev.push({ type: 'troubi', car });
      if (!car.done && beyond(car.turn, car.pos) - car.len > HALF) { car.done = true; state.passed++; ev.push({ type: 'projel', car }); }
    });
    state.cars = state.cars.filter((c) => c.pos < Math.max(W, H) / 2 + 150);

    const waiting = state.cars.filter((c) => c.wait > 120).length + state.walkers.filter((w) => !w.walking && w.wait > 900).length;
    state.anger = Math.max(0, state.anger + waiting * 0.012 - 0.05 + state.cars.filter((c) => c.wait > 600).length * 0.2);
    if (state.anger >= 100) { state.over = 'nervy'; ev.push({ type: 'nervy' }); return ev; }

    const inside = state.cars.filter((c) => c.entered && !c.done);
    for (const a of inside) for (const b of inside) {
      if (DIR[a.dir]!.axis !== 0 || DIR[b.dir]!.axis !== 1 || !touch(a, b)) continue;
      const p = pointAt(a.dir, a.turn, a.pos - 8), q = pointAt(b.dir, b.turn, b.pos - 8);
      state.crash = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      state.over = 'bouracka';
      ev.push({ type: 'bouracka', ...state.crash });
      return ev;
    }
    return ev;
  };

  return {
    state,
    toggle(axis) { state.queued = -1; toggle(axis); },
    swap() {
      const green = state.lights.findIndex((l) => l === 'zelena');
      if (green >= 0) { const other = (1 - green) as 0 | 1; if (state.lights[other] === 'zelena') { toggle(1); state.queued = -1; return; } toggle(green as 0 | 1); state.queued = other; }
      else if (state.queued < 0) state.queued = state.red[0] >= state.red[1] ? 0 : 1;
    },
    step,
  };
}
