/**
 * Vlaštovka — let a svět.
 *
 * Klouzavý let: rychlost a výška se přelévají, odpor bere energii, při malé
 * rychlosti křídla ztratí vztlak. Vítr i překážky vznikají ze seedu, takže
 * stejný seed a stejné vstupy dají stejný let.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import { hitsGate } from './game.js';

export const CHUNK = 14;
export const XMAX = 6;
export const YMAX = 9;
const G = 0.0055;
const DRAG = 0.008;
export const MIN_SPEED = 0.1;
export const TOP_SPEED = 0.75;
export const STALL_SPEED = 0.17;
export const BALLOONS = 4;

export type Kind = 'kruh' | 'vez' | 'brana' | 'termika' | 'balon';
/** `color` je pořadí barvy balonku. */
export interface Obstacle { kind: Kind; x: number; y: number; z: number; h: number; done: boolean; color: number }
export interface World { obstacles: Obstacle[]; trees: number[]; generated: number; rng: Rng }
export interface Plane { x: number; y: number; z: number; speed: number; pitch: number; vx: number; roll: number }
/** `turn` −1..1, `pitch` cílový sklon v radiánech. */
export interface Controls { turn: number; pitch: number }
export type FlightEvent = { type: 'kruh'; streak: number; x: number; y: number; z: number } | { type: 'brana' } | { type: 'naraz' } | { type: 'pad' };

const item = (kind: Kind, x: number, y: number, z: number, h = 0, color = 0): Obstacle => ({ kind, x, y, z, h, done: false, color });

function genChunk(rng: Rng, index: number): Obstacle[] {
  const z = -(index * CHUNK + CHUNK);
  if (index < 2) return [item('kruh', 0, 3, z)];
  const out: Obstacle[] = [];
  const hard = Math.min(1, index / 60);
  const roll = rng.next();
  if (roll < 0.3) out.push(item('kruh', rng.range(-4, 4), rng.range(1.6, 6.5), z));
  else if (roll < 0.45) out.push(item('termika', rng.range(-4, 4), 0, z, YMAX));
  else if (roll < 0.7) {
    const n = 1 + Math.floor(rng.next() * (1 + hard * 2.5));
    for (let k = 0; k < n; k++) out.push(item('vez', rng.range(-5, 5), 0, z + rng.range(-3, 3), rng.range(2.5, 4.5 + hard * 3)));
    if (rng.chance(0.5)) out.push(item('kruh', rng.range(-4, 4), rng.range(2, 6), z - 6));
  } else if (roll < 0.85) {
    out.push(item('brana', 0, 0, z, rng.range(2.4, 5.2)));
  } else {
    const n = 2 + Math.floor(hard * 4);
    for (let k = 0; k < n; k++) out.push(item('balon', rng.range(-5, 5), rng.range(1.5, 7), z + rng.range(-5, 5), 0, rng.int(0, BALLOONS)));
  }
  return out;
}

export const createWorld = (seed: string): World => ({ obstacles: [], trees: [], generated: 0, rng: createRng(`${seed}:svet`) });

export function ensureWorld(world: World, z: number): void {
  while (-world.generated * CHUNK > z - 90) {
    world.obstacles.push(...genChunk(world.rng, world.generated));
    for (let k = 0; k < 5; k++) {
      const side = world.rng.chance(0.5) ? -1 : 1;
      world.trees.push(side * world.rng.range(XMAX + 1.5, XMAX + 11), -(world.generated * CHUNK + world.rng.range(0, CHUNK)), world.rng.range(0.7, 1.4));
    }
    world.generated++;
  }
  world.obstacles = world.obstacles.filter((o) => o.z < z + 12);
  while (world.trees.length && world.trees[1]! > z + 14) world.trees.splice(0, 3);
}

export function createFlight(seed: string) {
  const world = createWorld(seed);
  const wind = createRng(`${seed}:vitr`);
  const plane: Plane = { x: 0, y: 3, z: 0, speed: 0.28, pitch: 0, vx: 0, roll: 0 };
  const state = { plane, world, rings: 0, bonus: 0, streak: 0, over: false, stall: false, tick: 0, lift: 0,
    /** Poryv: síla do strany právě teď a kam míří. */
    gust: 0, gustTarget: 0, gustTicks: 0 };
  ensureWorld(world, 0);

  return {
    state,
    score: (): number => Math.floor(-plane.z / 5) + state.rings * 25 + state.bonus,
    step(c: Controls): FlightEvent[] {
      const ev: FlightEvent[] = [];
      if (state.over) return ev;
      const p = plane;
      state.tick++;
      p.pitch += (c.pitch - p.pitch) * 0.08;
      p.roll += (c.turn * 0.6 - p.roll) * 0.1;
      // Poryvy začnou až po prvních dvou stech metrech a sílí se vzdáleností.
      if (--state.gustTicks <= 0) {
        const strength = Math.min(1, Math.max(0, (-p.z - 200) / 900));
        state.gustTarget = wind.chance(0.5) ? wind.range(-1, 1) * 0.035 * strength : 0;
        state.gustTicks = wind.int(70, 190);
      }
      state.gust += (state.gustTarget - state.gust) * 0.04;
      p.vx += (c.turn * 0.11 + state.gust - p.vx) * 0.1;

      const from = { x: p.x, y: p.y, z: p.z };
      // Energie: stoupání brzdí, klesání zrychluje, zatáčka a odpor vzduchu berou.
      p.speed += -G * Math.sin(p.pitch) * 4 - DRAG * p.speed * p.speed - Math.abs(p.roll) * 0.00035;
      p.speed = Math.max(MIN_SPEED, Math.min(TOP_SPEED, p.speed));
      // Vztlak roste s rychlostí: pod mezí křídlo nenese a nos sám padá.
      const carry = Math.max(0, 1 - p.speed / STALL_SPEED);
      state.stall = carry > 0;
      if (carry > 0) p.pitch -= carry * 0.03;
      p.y += p.speed * Math.sin(p.pitch) - (carry > 0 ? 0.012 + carry * 0.05 : 0) + state.lift;
      state.lift *= 0.94;
      p.z -= p.speed * Math.cos(p.pitch) + 0.06;
      p.x += p.vx;
      if (Math.abs(p.x) > XMAX) { p.x = Math.sign(p.x) * XMAX; p.vx = 0; }
      if (p.y > YMAX) { p.y = YMAX; p.pitch = Math.min(p.pitch, 0); }
      ensureWorld(world, p.z);

      if (p.y < 0.15) { p.y = 0.15; state.over = true; ev.push({ type: 'pad' }); return ev; }
      for (const o of world.obstacles) {
        // Kde během kroku byla vlaštovka překážce nejblíž.
        const dz = p.z - from.z;
        const t = Math.max(0, Math.min(1, (o.z - from.z) / (dz || -1e-9)));
        const x = from.x + (p.x - from.x) * t, y = from.y + (p.y - from.y) * t, z = from.z + dz * t;
        const near = Math.abs(o.z - z);
        const crash = (o.kind === 'vez' && near < 0.75 && Math.abs(o.x - x) < 0.8 && Math.min(from.y, p.y) < o.h + 0.1)
          || (o.kind === 'brana' && hitsGate(from, p, o.h, o.z))
          || (o.kind === 'balon' && !o.done && Math.hypot(o.x - x, o.y - y, o.z - z) < 0.7);
        if (crash) { o.done = o.kind === 'balon'; state.over = true; ev.push({ type: 'naraz' }); return ev; }
        if (o.kind === 'termika' && Math.hypot(o.x - p.x, o.z - p.z) < 1.1) state.lift = Math.max(state.lift, 0.11);
        if (o.kind === 'kruh' && !o.done) {
          if (near < 0.45 && Math.hypot(o.x - x, o.y - y) < 0.95) {
            o.done = true;
            state.rings++;
            state.streak++;
            state.bonus += Math.min(4, state.streak - 1) * 5;
            p.speed = Math.min(TOP_SPEED, p.speed + 0.09);
            ev.push({ type: 'kruh', streak: state.streak, x: o.x, y: o.y, z: o.z });
          } else if (p.z < o.z - 1) { o.done = true; state.streak = 0; }
        }
        if (o.kind === 'brana' && !o.done && o.z > p.z) { o.done = true; ev.push({ type: 'brana' }); }
      }
      return ev;
    },
  };
}
export type Flight = ReturnType<typeof createFlight>;
