import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLoop } from '../loop.js';
import { createJuice } from '../render/juice.js';
import { between, follow } from '../render/interpolace.js';

/** Falešný displej: `advance` přehraje snímky s danou frekvencí. */
let now = 0;
let next: ((t: number) => void) | null = null;
const advance = (seconds: number, hz: number): void => {
  const frames = Math.round(seconds * hz);
  const start = now;
  for (let i = 1; i <= frames; i++) {
    now = start + (i * 1000) / hz;
    const cb = next!;
    next = null;
    cb(now);
  }
};

beforeEach(() => {
  now = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { next = cb; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { next = null; });
  vi.stubGlobal('performance', { now: () => now });
});
afterEach(() => vi.unstubAllGlobals());

describe('smyčka na různých displejích', () => {
  it.each([60, 90, 120, 144, 240])('při %i Hz běží logika i animace stejně rychle', (hz) => {
    let ticks = 0;
    let time = 0;
    let speed = 0;
    const loop = createLoop({
      update: () => { ticks++; },
      render: (alpha, dt) => {
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThanOrEqual(1);
        time += dt;
        speed += (1 - speed) * follow(2, dt);
      },
    }, { autoPause: false });
    loop.start();
    advance(1, hz);
    expect(speed).toBeCloseTo(1 - Math.exp(-2), 3);
    advance(9, hz);
    expect(Math.abs(ticks - 600)).toBeLessThanOrEqual(1);
    expect(time).toBeCloseTo(10, 3);
  });

  it('při pauze animace stojí', () => {
    let time = 0;
    const loop = createLoop({ update: () => {}, render: (_a, dt) => { time += dt; } }, { autoPause: false });
    loop.start();
    loop.pause();
    advance(1, 60);
    expect(time).toBe(0);
  });

  it('zastavení při zásahu logiku jen pozdrží, žádný krok nepřeskočí', () => {
    const juice = createJuice();
    const seen: number[] = [];
    const loop = createLoop({
      update: (tick) => { seen.push(tick); },
      frozen: juice.frozen,
      render: (_a, dt) => juice.update(dt),
    }, { autoPause: false });
    loop.start();
    advance(1, 60);
    const before = seen.length;
    juice.freeze(0.05);
    advance(0.05, 60);
    expect(seen.length).toBe(before);
    advance(1, 60);
    expect(seen.length).toBeGreaterThan(before + 55);
    expect(seen).toEqual(seen.map((_, i) => i));
  });

  it('omezený pohyb zastavení vypne', () => {
    const juice = createJuice({ reducedMotion: true });
    juice.freeze(0.05);
    expect(juice.frozen()).toBe(false);
  });
});

describe('interpolace', () => {
  it('prolíná polohu, ale přes přesun neprolétne', () => {
    expect(between(10, 20, 0.25)).toBe(12.5);
    expect(between(10, 600, 0.25, 100)).toBe(600);
  });
});
