import { describe, expect, it } from 'vitest';
import { createRng } from '@vevit-games/engine/core';
import { createSemafor, DIR, exitDir, pointAt, touch, type Semafor, type Turn } from '../index.js';

/** Odehraje křižovatku s bezpečným přehazováním; vrátí průměrné čekání na auto. */
function play(seed: string, ticks: number, when: (g: Semafor, since: number) => boolean): { wait: number; passed: number; overlaps: string[]; over: string | null } {
  const g = createSemafor(createRng(seed));
  let since = 0, wait = 0, n = 0;
  const overlaps: string[] = [];
  for (let t = 0; t < ticks && !g.state.over; t++) {
    since++;
    if (when(g, since)) { g.swap(); since = 0; }
    g.step();
    const { cars } = g.state;
    for (const c of cars) if (!c.entered) { n++; if (c.speed < 0.2) wait++; }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]!, b = cars[j]!;
      if (DIR[a.dir]!.axis === DIR[b.dir]!.axis && touch(a, b)) overlaps.push(`${t}:${a.dir}${a.turn}${a.pos.toFixed()}/${b.dir}${b.turn}${b.pos.toFixed()}`);
    }
  }
  return { wait: wait / n, passed: g.state.passed, overlaps, over: g.state.over };
}

/** Přepíná, když na červené čeká víc aut, než kolik jich má zelenou. */
const wise = (g: Semafor, since: number): boolean => {
  if (since < 200) return false;
  const green = g.state.lights.indexOf('zelena');
  if (green < 0) return false;
  const load = (axis: number): number => g.state.cars.filter((c) => DIR[c.dir]!.axis === axis && !c.entered && c.pos > -200).length;
  return load(1 - green) > load(green) || since > 600;
};

describe('Semafor', () => {
  it('dráhy odbočení navazují a končí ve správném směru', () => {
    for (let dir = 0; dir < 4; dir++) for (const turn of ['rovne', 'vpravo', 'vlevo'] as Turn[]) {
      for (let s = -50; s < 300; s++) {
        const a = pointAt(dir, turn, s), b = pointAt(dir, turn, s + 1);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.95);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1.01);
      }
      const a = pointAt(dir, turn, 250), b = pointAt(dir, turn, 251), e = DIR[exitDir(dir, turn)]!;
      expect(b.x - a.x).toBeCloseTo(e.dx);
      expect(b.y - a.y).toBeCloseTo(e.dy);
    }
  });

  it('auta ve stejném směru a protijedoucí se nikdy nepřekryjí', () => {
    for (let seed = 0; seed < 12; seed++) {
      const r = play(`plynule${seed}`, 9000, wise);
      expect(r.overlaps.slice(0, 3)).toEqual([]);
      expect(r.passed).toBeGreaterThan(40);
    }
  }, 60_000);

  it('bezpečné prohození světel skoro nikdy neskončí bouračkou', () => {
    let crashes = 0;
    for (let seed = 0; seed < 20; seed++) if (play(`prohodit${seed}`, 6000, wise).over === 'bouracka') crashes++;
    expect(crashes).toBeLessThanOrEqual(1);
  }, 60_000);

  it('rozumné přepínání zkrátí čekání proti náhodnému', () => {
    let good = 0, random = 0;
    for (let seed = 0; seed < 10; seed++) {
      const rng = createRng(`nahoda${seed}`);
      good += play(`vlna${seed}`, 4500, wise).wait;
      random += play(`vlna${seed}`, 4500, () => rng.chance(1 / 260)).wait;
    }
    expect(good).toBeLessThan(random * 0.9);
  }, 60_000);

  it('okamžitá zelená napříč skončí bouračkou', () => {
    let crashes = 0;
    for (let seed = 0; seed < 10; seed++) {
      const g = createSemafor(createRng(`srazka${seed}`));
      for (let t = 0; t < 2400 && !g.state.over; t++) { if (t === 600) g.toggle(1); g.step(); }
      if (g.state.over === 'bouracka') crashes++;
    }
    expect(crashes).toBeGreaterThan(2);
  });
});
