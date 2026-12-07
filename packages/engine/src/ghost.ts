/**
 * Duch nejlepšího běhu (S4).
 *
 * Neukládá vstupy, ale stopu polohy: hra každých `EVERY` kroků zapíše, kde
 * hráč je, a příště se stopa přehraje jako poloprůhledná postava. Proti
 * přehrávání vstupů to má dvě výhody — nemusí se znovu pouštět simulace
 * a stopa přežije i změnu pravidel, která by starý záznam rozbila.
 *
 * Uložená stopa je řetězec rozdílů mezi vzorky, takže typická úroveň
 * zabere jednotky kB a vejde se do limitu úložiště.
 */

import type { GameStorage } from './storage.js';

/** Po kolika krocích se bere vzorek; mezi vzorky se dopočítává. */
export const GHOST_EVERY = 3;
/** Delší stopy se neukládají — tolik by hráč nikdy nehonil. */
const MAX_SAMPLES = 6000;

export interface GhostTrack {
  /** Doba běhu v krocích (menší = lepší). */
  ticks: number;
  /** Vzorky [x0, y0, x1, y1, …] v celých pixelech. */
  points: number[];
}

export interface GhostRecorder {
  /** Volá se jednou za krok logiky. */
  sample(x: number, y: number): void;
  readonly ticks: number;
  finish(): GhostTrack;
  reset(): void;
}

export function createGhostRecorder(): GhostRecorder {
  let ticks = 0;
  let points: number[] = [];
  return {
    sample(x, y) {
      if (ticks % GHOST_EVERY === 0 && points.length < MAX_SAMPLES * 2) points.push(Math.round(x), Math.round(y));
      ticks++;
    },
    get ticks() { return ticks; },
    finish: () => ({ ticks, points: [...points] }),
    reset() { ticks = 0; points = []; },
  };
}

/** Poloha ducha v daném kroku; `null`, když už doběhl. */
export function ghostAt(track: GhostTrack, tick: number): { x: number; y: number } | null {
  const n = track.points.length / 2;
  if (n === 0 || tick < 0 || tick >= track.ticks) return null;
  const f = tick / GHOST_EVERY;
  const i = Math.min(n - 1, Math.floor(f));
  const j = Math.min(n - 1, i + 1);
  const t = f - i;
  const p = track.points;
  return { x: p[i * 2]! + (p[j * 2]! - p[i * 2]!) * t, y: p[i * 2 + 1]! + (p[j * 2 + 1]! - p[i * 2 + 1]!) * t };
}

export function encodeGhost(track: GhostTrack): string {
  const out: number[] = [];
  for (let i = 0; i < track.points.length; i++) {
    out.push(i < 2 ? track.points[i]! : track.points[i]! - track.points[i - 2]!);
  }
  return `${track.ticks}:${out.join(',')}`;
}

export function decodeGhost(text: string): GhostTrack | null {
  const [head, body = ''] = text.split(':');
  const ticks = Number(head);
  if (!Number.isFinite(ticks) || ticks <= 0) return null;
  const deltas = body ? body.split(',').map(Number) : [];
  if (deltas.some((d) => !Number.isFinite(d)) || deltas.length % 2 !== 0) return null;
  const points: number[] = [];
  for (let i = 0; i < deltas.length; i++) points.push(i < 2 ? deltas[i]! : points[i - 2]! + deltas[i]!);
  return { ticks, points };
}

export interface GhostStore {
  load(key: string): GhostTrack | null;
  /** Uloží stopu, je-li rychlejší než dosavadní. Vrací `true` při zlepšení. */
  offer(key: string, track: GhostTrack): boolean;
}

export function createGhostStore(storage: GameStorage): GhostStore {
  const k = (key: string): string => `ghost:${key}`;
  const load = (key: string): GhostTrack | null => {
    const raw = storage.get<string | null>(k(key), null);
    return typeof raw === 'string' ? decodeGhost(raw) : null;
  };
  return {
    load,
    offer(key, track) {
      if (track.points.length === 0) return false;
      const best = load(key);
      if (best && best.ticks <= track.ticks) return false;
      return storage.set(k(key), encodeGhost(track));
    },
  };
}
