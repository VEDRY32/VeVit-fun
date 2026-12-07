import { describe, expect, it } from 'vitest';
import { createGhostRecorder, createGhostStore, decodeGhost, encodeGhost, ghostAt, GHOST_EVERY } from '../ghost.js';
import { createMemoryStorage } from '../storage.js';

function run(len: number, f: (t: number) => [number, number]) {
  const r = createGhostRecorder();
  for (let t = 0; t < len; t++) r.sample(...f(t));
  return r.finish();
}

describe('duch', () => {
  it('mezi vzorky dopočítá polohu', () => {
    const track = run(30, (t) => [t * 2, 100 - t]);
    expect(ghostAt(track, 0)).toEqual({ x: 0, y: 100 });
    const mid = ghostAt(track, GHOST_EVERY + 1)!;
    expect(mid.x).toBeCloseTo((GHOST_EVERY + 1) * 2);
    expect(ghostAt(track, 30)).toBeNull();
  });

  it('kódování je bezztrátové', () => {
    const track = run(100, (t) => [Math.round(Math.sin(t) * 50), t * 3]);
    expect(decodeGhost(encodeGhost(track))).toEqual(track);
    expect(decodeGhost('nesmysl')).toBeNull();
    expect(decodeGhost('10:1,2,3')).toBeNull();
  });

  it('úložiště drží jen rychlejší běh', () => {
    const store = createGhostStore(createMemoryStorage());
    expect(store.offer('0', run(90, (t) => [t, 0]))).toBe(true);
    expect(store.offer('0', run(120, (t) => [t, 0]))).toBe(false);
    expect(store.offer('0', run(60, (t) => [t, 5]))).toBe(true);
    expect(store.load('0')?.ticks).toBe(60);
    expect(store.load('1')).toBeNull();
  });
});
