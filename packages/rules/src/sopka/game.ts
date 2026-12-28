/**
 * Sopka — láva teče po výškové mapě, hráč kope koryta a staví hráze.
 *
 * Simulace je mřížka výšek a vrstvy lávy. Láva teče k nižší hladině
 * (terén + láva) sousedů, pomalu chladne a tuhne v kámen (zvedá terén).
 * Domy, na které nateče, shoří. Vše deterministické ze seedu úrovně.
 */

import { createRng } from '@vevit-games/engine/core';

export const SOPKA_RULES_VERSION = 2;
export const GW = 40;
export const GH = 26;
export const LEVEL_COUNT = 12;

export interface House { x: number; y: number; alive: boolean }
export interface SopkaState {
  height: Float32Array;
  lava: Float32Array;
  /** Teplota lávy 0..1. */
  heat: Float32Array;
  houses: House[];
  source: [number, number];
  tick: number;
  phase: 'priprava' | 'erupce' | 'dohasinani' | 'konec';
  prepTicks: number;
  eruptTicks: number;
  rate: number;
  budget: number;
  level: number;
  eruptStart: number;
}

export type SopkaEvent = { type: 'dum'; index: number } | { type: 'erupce' } | { type: 'konec' };

const idx = (x: number, y: number): number => y * GW + x;

/** Pracovní pole se vyrobí jednou, krok simulace už nic nového nezakládá. */
export interface Flow { delta: Float32Array; carried: Float32Array; heat: Float32Array; drained: number }
export const createFlow = (): Flow => ({ delta: new Float32Array(GW * GH), carried: new Float32Array(GW * GH), heat: new Float32Array(GW * GH), drained: 0 });

const NX = [1, -1, 0, 0], NY = [0, 0, 1, -1];
const drop = new Float64Array(4);

/**
 * Jeden krok lávy. Dělí se mezi sousedy podle toho, o kolik jsou níž.
 * Žhavá láva je řídká a teče rychle, chladnoucí houstne a tuhne v kámen.
 */
export function flowStep(h: Float32Array, l: Float32Array, f: Flow): void {
  const { delta, carried, heat } = f;
  delta.fill(0);
  carried.fill(0);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = idx(x, y);
    const amount = l[i]!;
    if (amount <= 0.001) continue;
    const s = h[i]! + amount;
    let total = 0;
    for (let k = 0; k < 4; k++) {
      const nx = x + NX[k]!, ny = y + NY[k]!;
      drop[k] = 0;
      if (nx < 0 || nx >= GW || ny < 0) continue;
      // Spodním okrajem láva odtéká z mapy.
      const d = ny >= GH ? 0.5 : s - (h[idx(nx, ny)]! + l[idx(nx, ny)]!);
      if (d > 0) { drop[k] = d; total += d; }
    }
    if (!total) continue;
    const move = Math.min(amount * 0.9, total * (0.1 + 0.22 * heat[i]!));
    for (let k = 0; k < 4; k++) {
      if (!drop[k]) continue;
      const m = move * (drop[k]! / total);
      delta[i]! -= m;
      carried[i]! -= m * heat[i]!;
      const ny = y + NY[k]!;
      if (ny >= GH) { f.drained += m; continue; }
      const j = idx(x + NX[k]!, ny);
      delta[j]! += m;
      carried[j]! += m * heat[i]!;
    }
  }
  for (let i = 0; i < l.length; i++) {
    const was = l[i]!, now = Math.max(0, was + delta[i]!);
    if (now <= 0) { l[i] = 0; heat[i] = 0; continue; }
    const mixed = Math.max(0, Math.min(1, (was * heat[i]! + carried[i]!) / now));
    // Tenká vrstva chladne i tuhne rychleji než tlustá.
    heat[i] = mixed * (1 - 0.0012 - 0.0016 / (0.25 + now));
    const cool = Math.min(now, (now * 0.0016 + 0.00025) * (1.5 - 0.7 * heat[i]!));
    l[i] = now - cool;
    h[i]! += cool;
  }
}

/** Erupce bez zásahu hráče — kam všude láva doteče. */
function dryRun(height: Float32Array, source: [number, number], rate: number, erupt: number): Uint8Array {
  const h = new Float32Array(height);
  const l = new Float32Array(GW * GH);
  const touched = new Uint8Array(GW * GH);
  const f = createFlow();
  const at = idx(source[0], source[1]);
  for (let t = 0; t < erupt + 1200; t++) {
    if (t < erupt) { l[at]! += rate; f.heat[at] = 1; }
    flowStep(h, l, f);
    for (let i = 0; i < l.length; i++) if (l[i]! > 0.06) touched[i] = 1;
  }
  return touched;
}

export function levelSpec(level: number): { houses: number; rate: number; erupt: number; budget: number; prep: number } {
  return { houses: 4 + Math.min(6, Math.floor(level / 2)), rate: 0.3 + level * 0.025, erupt: 540 + level * 30, budget: 64 + level * 4, prep: 600 };
}

export function createSopka(level: number, seed = 'sopka'): { state: SopkaState; step(): SopkaEvent[]; dig(x: number, y: number): boolean; build(x: number, y: number): boolean; start(): void } {
  const rng = createRng(`${seed}:${level}`);
  const spec = levelSpec(level);
  const height = new Float32Array(GW * GH);
  const sx = rng.int(8, GW - 8);
  const sy = 3;
  const waves = Array.from({ length: 4 }, () => [rng.range(0.15, 0.45), rng.range(0.15, 0.45), rng.range(0, 6.28), rng.range(0.4, 1.1)] as const);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const d = Math.hypot(x - sx, (y - sy) * 1.2);
    let h = (GH - y) * 0.32 + Math.max(0, 7 - d * 0.75);
    for (const [fx, fy, ph, amp] of waves) h += Math.sin(x * fx + ph) * Math.cos(y * fy - ph) * amp;
    // Kráter: malá prohlubeň na vrcholu.
    if (d < 1.6) h -= 1.2;
    height[idx(x, y)] = h;
  }
  // Domy stojí hlavně tam, kudy by láva bez zásahu tekla — jinak by nebylo co hájit.
  const touched = dryRun(height, [sx, sy], spec.rate, spec.erupt);
  const houses: House[] = [];
  const threatened: [number, number][] = [];
  const safe: [number, number][] = [];
  for (let y = GH - 10; y < GH - 1; y++) for (let x = 2; x < GW - 2; x++) (touched[idx(x, y)] ? threatened : safe).push([x, y]);
  const place = (pool: [number, number][], count: number): void => {
    for (const [x, y] of rng.shuffle(pool)) {
      if (houses.length >= count) return;
      if (houses.some((h) => Math.abs(h.x - x) + Math.abs(h.y - y) < 3)) continue;
      houses.push({ x, y, alive: true });
    }
  };
  place(threatened, Math.ceil(spec.houses * 0.7));
  place(safe, spec.houses);
  const work = createFlow();
  const state: SopkaState = { height, lava: new Float32Array(GW * GH), heat: work.heat, houses, source: [sx, sy], tick: 0, phase: 'priprava', prepTicks: spec.prep, eruptTicks: spec.erupt, rate: spec.rate, budget: spec.budget, level, eruptStart: 0 };

  const flow = (): void => flowStep(state.height, state.lava, work);
  const api = {
    state,
    start() { if (state.phase === 'priprava') state.prepTicks = 0; },
    step(): SopkaEvent[] {
      const ev: SopkaEvent[] = [];
      if (state.phase === 'konec') return ev;
      state.tick++;
      if (state.phase === 'priprava') {
        if (--state.prepTicks <= 0) { state.phase = 'erupce'; state.eruptStart = state.tick; ev.push({ type: 'erupce' }); }
        return ev;
      }
      if (state.phase === 'erupce') {
        state.lava[idx(state.source[0], state.source[1])]! += state.rate;
        state.heat[idx(state.source[0], state.source[1])] = 1;
        if (--state.eruptTicks <= 0) state.phase = 'dohasinani';
      }
      flow();
      state.houses.forEach((house, k) => {
        if (house.alive && state.lava[idx(house.x, house.y)]! > 0.06) { house.alive = false; ev.push({ type: 'dum', index: k }); }
      });
      if (state.phase === 'dohasinani') {
        let moving = 0;
        for (let i = 0; i < state.lava.length; i++) moving += state.lava[i]!;
        if (moving < 0.5 || state.tick > state.eruptStart + 3600) { state.phase = 'konec'; ev.push({ type: 'konec' }); }
      }
      return ev;
    },
    dig(x: number, y: number): boolean {
      if (state.budget <= 0 || x < 0 || y < 0 || x >= GW || y >= GH) return false;
      if (Math.hypot(x - state.source[0], y - state.source[1]) < 2.5) return false;
      state.height[idx(x, y)]! -= 1;
      state.budget--;
      return true;
    },
    build(x: number, y: number): boolean {
      if (state.budget <= 0 || x < 0 || y < 0 || x >= GW || y >= GH) return false;
      if (state.houses.some((h) => h.x === x && h.y === y) || Math.hypot(x - state.source[0], y - state.source[1]) < 2.5) return false;
      state.height[idx(x, y)]! += 1;
      state.budget--;
      return true;
    },
  };
  return api;
}

export const housesAlive = (s: SopkaState): number => s.houses.filter((h) => h.alive).length;
