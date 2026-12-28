import { describe, expect, it } from 'vitest';
import { createOvcak, inPen, LEVELS, type Ovcak, type Sheep } from '../index.js';

/** Místo před bránou, odkud stádo nabíhá dovnitř. */
function gate(g: Ovcak): { x: number; y: number; ox: number; oy: number } {
  const p = g.level.pen, ox = p.gate === 'e' ? 1 : p.gate === 'w' ? -1 : 0, oy = p.gate === 's' ? 1 : p.gate === 'n' ? -1 : 0;
  return { x: p.x + p.w / 2 + (ox * p.w) / 2, y: p.y + p.h / 2 + (oy * p.h) / 2, ox, oy };
}

/** Jednoduchý ovčák: drží stádo pohromadě a tlačí ho zezadu k bráně. */
function herd(index: number, limit: number): number {
  const g = createOvcak(index);
  const q = gate(g);
  let still = 0, detour = 0, side = 1;
  for (let t = 0; t < limit; t++) {
    let out = g.state.sheep.filter((s) => !inPen(g.level.pen, s));
    // Poslední opozdilce žene po jednom.
    if (out.length > 0 && out.length <= 3) out = [[...out].sort((a, b) => Math.hypot(b.x - q.x, b.y - q.y) - Math.hypot(a.x - q.x, a.y - q.y))[0]!];
    if (!out.length) return t;
    const cx = out.reduce((n, s) => n + s.x, 0) / out.length, cy = out.reduce((n, s) => n + s.y, 0) / out.length;
    let far: Sheep = out[0]!, best = -1;
    for (const s of out) { const d = Math.hypot(s.x - cx, s.y - cy); if (d > best) { best = d; far = s; } }
    // Ovce mimo osu brány se nejdřív navedou před ni.
    const ahead = (s: { x: number; y: number }): number => (s.x - q.x) * q.ox + (s.y - q.y) * q.oy;
    const off = Math.abs((cx - q.x) * q.oy) + Math.abs((cy - q.y) * q.ox);
    const aim = off > 45 || ahead({ x: cx, y: cy }) < 0 ? { x: q.x + q.ox * 85, y: q.y + q.oy * 85 } : { x: q.x - q.ox * 40, y: q.y - q.oy * 40 };
    const target = best > 60 + out.length * 3 ? { from: far, to: { x: cx, y: cy }, gap: 45 } : { from: { x: cx, y: cy }, to: aim, gap: 50 + Math.sqrt(out.length) * 9 };
    const dx = target.from.x - target.to.x, dy = target.from.y - target.to.y, d = Math.hypot(dx, dy) || 1;
    let want = { x: target.from.x + (dx / d) * target.gap, y: target.from.y + (dy / d) * target.gap };
    // Obejít stádo, když pes stojí na špatné straně.
    const { dog } = g.state, px = dog.x - target.from.x, py = dog.y - target.from.y;
    if ((px * dx + py * dy) / d < target.gap * 0.3) {
      const s = px * dy - py * dx > 0 ? 1 : -1;
      want = { x: target.from.x + (dx / d) * target.gap + ((dy * s) / d) * 135, y: target.from.y + (dy / d) * target.gap - ((dx * s) / d) * 135 };
    }
    // Když se nic nehýbe, oběhne to z druhé strany.
    still = Math.hypot(dog.vx, dog.vy) < 0.25 ? still + 1 : 0;
    if (still > 90) { still = 0; detour = 110; side = -side; }
    if (detour > 0) {
      detour--;
      const p = g.level.pen, mx = p.x + p.w / 2, my = p.y + p.h / 2, a = Math.atan2(dog.y - my, dog.x - mx) + side * 0.5;
      want = { x: mx + Math.cos(a) * 190, y: my + Math.sin(a) * 190 };
    }
    g.step({ ax: 0, ay: 0, target: { x: Math.max(12, Math.min(748, want.x)), y: Math.max(56, Math.min(508, want.y)) }, bark: false });
    if (g.state.done) return t;
  }
  return -1;
}

describe('Ovčák', () => {
  it('výsledek nezáleží na pořadí ovcí', () => {
    const a = createOvcak(6), b = createOvcak(6);
    b.state.sheep.reverse();
    for (let t = 0; t < 300; t++) {
      const input = { ax: 0, ay: 0, target: { x: 200 + t, y: 300 - t / 2 }, bark: t === 120 };
      a.step(input); b.step(input);
    }
    for (const s of a.state.sheep) {
      const o = b.state.sheep.find((q) => q.id === s.id)!;
      expect(o.x).toBeCloseTo(s.x, 6);
      expect(o.y).toBeCloseTo(s.y, 6);
    }
  });

  it('ovce se neotočí rychleji, než smí', () => {
    const g = createOvcak(2);
    let last = g.state.sheep.map((s) => s.a);
    for (let t = 0; t < 600; t++) {
      g.step({ ax: 0, ay: 0, target: { x: 380 + Math.cos(t / 20) * 250, y: 280 + Math.sin(t / 20) * 180 }, bark: t % 100 === 0 });
      g.state.sheep.forEach((s, i) => { const d = Math.abs(Math.atan2(Math.sin(s.a - last[i]!), Math.cos(s.a - last[i]!))); expect(d).toBeLessThan(0.301); });
      last = g.state.sheep.map((s) => s.a);
    }
  });

  it.each(LEVELS.map((l, i) => [l.name, i] as const))('pastvinu %s jde dohrát', (_, i) => {
    const ticks = herd(i, 60 * 240);
    expect(ticks).toBeGreaterThan(0);
  });
});
