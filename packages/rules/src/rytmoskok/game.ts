/**
 * Rytmoskok — běžec skáče do rytmu. Překážky leží na půldobách, takže
 * skok odstartovaný přesně na dobu má vrchol nad překážkou. Přesnost
 * skoku se hodnotí a drží kombo. Čas se měří v dobách (beat).
 */

import { createRng } from '@vevit-games/engine/core';

export const RYTMOSKOK_RULES_VERSION = 1;
export const BPM = 128;
export const TICKS_PER_BEAT = (60 * 60) / BPM;
export const JUMP_H = 100;
export const SPIKE_H = 30;
export const LIVES = 3;
const HALF_OBS = 0.1;
const HALF_PLAYER = 0.08;

/** 0 nic, 1 osten, 2 díra, 3 nota. */
export type Cell = 0 | 1 | 2 | 3;
const PATTERNS: Cell[][][] = [
  [[1, 0, 0, 0], [0, 0, 1, 0], [3, 0, 1, 0], [1, 0, 3, 0]],
  [[1, 0, 1, 0], [2, 0, 1, 0], [1, 0, 0, 2], [3, 3, 1, 0]],
  [[1, 1, 0, 0], [0, 2, 1, 0], [1, 0, 2, 2], [3, 1, 3, 1]],
  [[1, 1, 1, 0], [2, 1, 0, 1], [1, 0, 1, 1], [2, 0, 2, 1]],
  [[1, 1, 1, 1], [2, 2, 1, 0], [1, 2, 1, 2], [1, 1, 0, 2]],
];

export type Judge = 'perfektne' | 'dobre' | 'mimo';
export type Event = { type: 'skok'; judge: Judge; off: number } | { type: 'naraz' } | { type: 'nota' } | { type: 'doba'; beat: number } | { type: 'konec' };

export interface Obstacle { beat: number; kind: 1 | 2 | 3; done: boolean }

export function barPattern(seed: string, bar: number): Cell[] {
  if (bar < 2) return [0, 0, 0, 0];
  const d = Math.min(PATTERNS.length - 1, Math.floor((bar - 2) / 6));
  const rng = createRng(`${seed}:${bar}`);
  // Občas i lehčí takt, ať je kde vydechnout.
  const level = rng.next() < 0.25 ? Math.max(0, d - 2) : d;
  return [...rng.pick(PATTERNS[level]!)];
}

/** `delay` = o kolik kroků hráč slyší hudbu později; posouvá jen hodnocení, ne překážky. */
export function createRytmoskok(seed: string, delay = 0) {
  const state = {
    tick: 0, height: 0, jumpStart: -10, buffered: -1, lives: LIVES, combo: 0, best: 0, score: 0,
    delay, invulnerable: 0, over: false, obstacles: [] as Obstacle[], generatedBars: 0, lastBeat: -1,
    perfect: 0, good: 0, miss: 0,
  };
  const beatNow = (): number => state.tick / TICKS_PER_BEAT;
  const ensure = (): void => {
    while (state.generatedBars * 4 < beatNow() + 24) {
      const bar = state.generatedBars++;
      barPattern(seed, bar).forEach((cell, j) => { if (cell) state.obstacles.push({ beat: bar * 4 + j + 0.5, kind: cell as 1 | 2 | 3, done: false }); });
    }
    state.obstacles = state.obstacles.filter((o) => o.beat > beatNow() - 4);
  };
  ensure();

  const airborne = (b: number): boolean => b - state.jumpStart < 1;
  /** `at` = kdy skok začne, `pressed` = kdy hráč zmáčkl (podle toho se hodnotí). */
  const startJump = (at: number, pressed: number, ev: Event[]): void => {
    state.jumpStart = at;
    const at0 = pressed - state.delay / TICKS_PER_BEAT;
    const signed = (at0 - Math.round(at0)) * TICKS_PER_BEAT;
    const off = Math.abs(signed);
    const judge: Judge = off <= 2.5 ? 'perfektne' : off <= 6 ? 'dobre' : 'mimo';
    if (judge === 'mimo') { state.combo = 0; state.miss++; }
    else {
      state.combo++;
      state.best = Math.max(state.best, state.combo);
      state.score += (judge === 'perfektne' ? 100 : 50) * (1 + Math.floor(state.combo / 8));
      if (judge === 'perfektne') state.perfect++; else state.good++;
    }
    ev.push({ type: 'skok', judge, off: signed });
  };

  return {
    state,
    beatNow,
    step(jump: boolean): Event[] {
      const ev: Event[] = [];
      if (state.over) return ev;
      state.tick++;
      const b = beatNow();
      ensure();
      const whole = Math.floor(b);
      if (whole !== state.lastBeat) { state.lastBeat = whole; ev.push({ type: 'doba', beat: whole }); }
      if (jump) {
        if (!airborne(b)) startJump(b, b, ev);
        else if (1 - (b - state.jumpStart) < 0.25) state.buffered = b;
      }
      // Skok zmáčknutý těsně před dopadem navazuje přesně na dopad.
      if (state.buffered >= 0 && !airborne(b)) { const pressed = state.buffered; state.buffered = -1; startJump(state.jumpStart + 1, pressed, ev); }
      const u = b - state.jumpStart;
      state.height = u < 1 ? 4 * JUMP_H * u * (1 - u) : 0;
      if (state.invulnerable > 0) state.invulnerable--;
      for (const o of state.obstacles) {
        if (o.done) continue;
        const d = Math.abs(b - o.beat);
        if (o.kind === 3) {
          if (d < 0.15 && state.height > 60) { o.done = true; state.score += 50; ev.push({ type: 'nota' }); }
          continue;
        }
        const hit = o.kind === 1 ? d < HALF_OBS + HALF_PLAYER && state.height < SPIKE_H : d < 0.2 - HALF_PLAYER && state.height === 0;
        if (hit && state.invulnerable === 0) {
          o.done = true;
          state.lives--;
          state.combo = 0;
          state.invulnerable = 60;
          ev.push({ type: 'naraz' });
          if (state.lives <= 0) { state.over = true; ev.push({ type: 'konec' }); }
        } else if (b > o.beat + 0.3) { o.done = true; state.score += 20; }
      }
      return ev;
    },
  };
}
