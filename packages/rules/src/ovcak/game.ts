/**
 * Ovčák — pes nahání stádo do ohrady.
 *
 * Ovce jsou hejno: drží odstup, táhnou ke středu skupiny, srovnávají směr
 * a prchají před psem. Každý krok se počítá ze stavu před krokem, takže
 * nezáleží na pořadí ovcí. Ovce se neumí otočit na místě a strach (stres)
 * z ní vyprchá až po chvíli.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const OVCAK_RULES_VERSION = 2;
export const W = 760;
export const H = 520;
export const TOP = 44;

export interface Pen { x: number; y: number; w: number; h: number; gate: 'n' | 's' | 'e' | 'w' }
export interface Level { name: string; sheep: number; pen: Pen; trees: [number, number, number][]; pond?: [number, number, number, number]; par: number }

export const LEVELS: Level[] = [
  { name: 'Louka', sheep: 5, pen: { x: 600, y: 200, w: 120, h: 130, gate: 'w' }, trees: [], par: 30 },
  { name: 'Za stromem', sheep: 6, pen: { x: 610, y: 70, w: 120, h: 120, gate: 's' }, trees: [[450, 240, 40]], par: 35 },
  { name: 'Rybník', sheep: 7, pen: { x: 40, y: 360, w: 130, h: 120, gate: 'e' }, trees: [], pond: [300, 160, 180, 120], par: 45 },
  { name: 'Remízek', sheep: 8, pen: { x: 610, y: 360, w: 120, h: 120, gate: 'n' }, trees: [[300, 200, 34], [400, 330, 30], [520, 180, 36]], par: 50 },
  { name: 'Úzká brána', sheep: 9, pen: { x: 320, y: 70, w: 130, h: 110, gate: 's' }, trees: [[200, 300, 30], [560, 300, 30]], par: 55 },
  { name: 'Dlouhá cesta', sheep: 10, pen: { x: 30, y: 70, w: 120, h: 120, gate: 'e' }, trees: [[250, 260, 40], [420, 150, 32]], pond: [420, 320, 160, 110], par: 70 },
  { name: 'Hejno', sheep: 14, pen: { x: 600, y: 190, w: 130, h: 140, gate: 'w' }, trees: [[350, 120, 30], [350, 420, 30]], par: 65 },
  { name: 'Za vodou', sheep: 12, pen: { x: 610, y: 340, w: 120, h: 130, gate: 'w' }, trees: [[200, 140, 30]], pond: [400, 120, 120, 300], par: 75 },
  { name: 'Prostřed', sheep: 12, pen: { x: 315, y: 220, w: 130, h: 120, gate: 'n' }, trees: [[150, 140, 32], [620, 420, 32], [600, 130, 30]], par: 70 },
  { name: 'Velké stádo', sheep: 18, pen: { x: 30, y: 340, w: 130, h: 140, gate: 'e' }, trees: [[300, 300, 36], [480, 200, 34], [620, 380, 30]], pond: [520, 70, 160, 90], par: 90 },
];

export interface Sheep { id: number; x: number; y: number; vx: number; vy: number; a: number; panic: number; stress: number }
export interface Dog { x: number; y: number; vx: number; vy: number; a: number }

/** Stěny ohrady jako úsečky (brána = mezera uprostřed jedné strany). */
export function penWalls(p: Pen): [number, number, number, number][] {
  const g = 56;
  const { x, y, w, h } = p;
  const out: [number, number, number, number][] = [];
  const side = (x0: number, y0: number, x1: number, y1: number, gate: boolean): void => {
    if (!gate) { out.push([x0, y0, x1, y1]); return; }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    out.push([x0, y0, mx - (ux * g) / 2, my - (uy * g) / 2], [mx + (ux * g) / 2, my + (uy * g) / 2, x1, y1]);
  };
  side(x, y, x + w, y, p.gate === 'n');
  side(x + w, y, x + w, y + h, p.gate === 'e');
  side(x, y + h, x + w, y + h, p.gate === 's');
  side(x, y, x, y + h, p.gate === 'w');
  return out;
}

export const inPen = (p: Pen, s: { x: number; y: number }): boolean => s.x > p.x + 6 && s.x < p.x + p.w - 6 && s.y > p.y + 6 && s.y < p.y + p.h - 6;

function pushOutOfSegment(o: { x: number; y: number; vx: number; vy: number }, s: [number, number, number, number], r: number): void {
  const [x0, y0, x1, y1] = s;
  const dx = x1 - x0, dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((o.x - x0) * dx + (o.y - y0) * dy) / (dx * dx + dy * dy)));
  const px = x0 + dx * t, py = y0 + dy * t;
  const ox = o.x - px, oy = o.y - py, d = Math.hypot(ox, oy);
  if (d < r && d > 1e-6) {
    o.x = px + (ox / d) * r; o.y = py + (oy / d) * r;
    const vn = o.vx * (ox / d) + o.vy * (oy / d);
    if (vn < 0) { o.vx -= vn * (ox / d); o.vy -= vn * (oy / d); }
  }
}


export function placeSheep(level: Level, rng: Rng): Sheep[] {
  const out: Sheep[] = [];
  const pen = level.pen;
  // Stádo začíná na opačné straně louky než ohrada.
  const cx = pen.x + pen.w / 2 > W / 2 ? 180 : W - 180;
  const cy = pen.y + pen.h / 2 > H / 2 ? 150 : H - 130;
  while (out.length < level.sheep) {
    const x = cx + rng.range(-70, 70), y = cy + rng.range(-60, 60);
    if (level.trees.some(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) < tr + 12)) continue;
    if (level.pond && x > level.pond[0] - 10 && x < level.pond[0] + level.pond[2] + 10 && y > level.pond[1] - 10 && y < level.pond[1] + level.pond[3] + 10) continue;
    out.push({ id: out.length, x, y, vx: 0, vy: 0, a: rng.range(-Math.PI, Math.PI), panic: 0, stress: 0 });
  }
  return out;
}

export interface Control { ax: number; ay: number; target: { x: number; y: number } | null; bark: boolean }
export type OvcakEvent = { type: 'stek' } | { type: 'dovnitr'; id: number } | { type: 'ven'; id: number } | { type: 'hotovo' };
export interface OvcakState { level: number; sheep: Sheep[]; dog: Dog; bark: number; cooldown: number; tick: number; done: boolean; inside: number }

const BARK_REST = 90;
const wrap = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** Síla na ovci spočítaná jen ze snímku stáda před krokem. */
function drive(s: Sheep, flock: readonly Sheep[], dog: Dog, pen: Pen, tick: number): { fx: number; fy: number; scare: number } {
  let fx = 0, fy = 0, cx = 0, cy = 0, vx = 0, vy = 0, n = 0, scare = 0;
  for (const o of flock) {
    if (o.id === s.id) continue;
    const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy);
    if (d > 70) continue;
    n++;
    cx += o.x; cy += o.y; vx += o.vx; vy += o.vy;
    if (d < 21 && d > 0) { const k = (21 - d) * 0.05; fx -= (dx / d) * k; fy -= (dy / d) * k; }
  }
  if (n) {
    fx += (cx / n - s.x) * 0.0018 + (vx / n - s.vx) * 0.035;
    fy += (cy / n - s.y) * 0.0018 + (vy / n - s.vy) * 0.035;
  }
  const dx = s.x - dog.x, dy = s.y - dog.y, d = Math.hypot(dx, dy);
  const penned = inPen(pen, s), fear = s.panic > 0 ? 170 : 115;
  if (d < fear && d > 0) {
    // Za plotem se ovce psa bojí míň.
    const near = ((fear - d) / fear) * (penned && !inPen(pen, dog) ? 0.4 : 1), k = near * (s.panic > 0 ? 0.42 : 0.3);
    fx += (dx / d) * k; fy += (dy / d) * k;
    scare = near;
  }
  if (penned) { fx += (pen.x + pen.w / 2 - s.x) * 0.0012; fy += (pen.y + pen.h / 2 - s.y) * 0.0012; }
  // Klidná ovce popojde za trávou; směr se mění pomalu a každá má vlastní.
  const calm = 0.02 * (1 - s.stress), w = tick * 0.021 + s.id * 2.399;
  return { fx: fx + Math.cos(w + Math.sin(tick * 0.007 + s.id)) * calm, fy: fy + Math.sin(w * 1.3 + s.id) * calm, scare };
}

export interface Ovcak { readonly state: OvcakState; readonly level: Level; readonly walls: [number, number, number, number][]; step(input: Control): OvcakEvent[] }

export function createOvcak(index: number, rng: Rng = createRng(`ovcak:${index}`)): Ovcak {
  const level = LEVELS[index]!;
  const walls = penWalls(level.pen);
  const right = level.pen.x + level.pen.w / 2 > W / 2;
  const state: OvcakState = { level: index, sheep: placeSheep(level, rng), dog: { x: W / 2 + (right ? 120 : -120), y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2 }, bark: 0, cooldown: 0, tick: 0, done: false, inside: 0 };
  const around = (o: { x: number; y: number; vx: number; vy: number }, r: number): void => {
    for (const [tx, ty, tr] of level.trees) {
      const dx = o.x - tx, dy = o.y - ty, d = Math.hypot(dx, dy);
      if (d >= tr + r || d === 0) continue;
      o.x = tx + (dx / d) * (tr + r); o.y = ty + (dy / d) * (tr + r);
      const vn = (o.vx * dx + o.vy * dy) / d;
      if (vn < 0) { o.vx -= (vn * dx) / d; o.vy -= (vn * dy) / d; }
    }
    for (const w of walls) pushOutOfSegment(o, w, r);
  };

  return {
    state, level, walls,
    step(input) {
      const ev: OvcakEvent[] = [];
      if (state.done) return ev;
      state.tick++;
      const { dog, sheep } = state;
      if (state.bark > 0) state.bark--;
      if (state.cooldown > 0) state.cooldown--;
      if (input.bark && state.cooldown === 0) {
        state.bark = 30; state.cooldown = BARK_REST;
        ev.push({ type: 'stek' });
        for (const s of sheep) if (Math.hypot(s.x - dog.x, s.y - dog.y) < 150) { s.panic = 40; s.stress = 1; }
      }
      if (input.ax || input.ay) { const k = input.ax && input.ay ? 0.45 : 0.6; dog.vx += input.ax * k; dog.vy += input.ay * k; }
      else if (input.target) {
        const dx = input.target.x - dog.x, dy = input.target.y - dog.y, d = Math.hypot(dx, dy);
        if (d > 4) { const k = Math.min(0.7, d * 0.02); dog.vx += (dx / d) * k; dog.vy += (dy / d) * k; }
      }
      const wet = level.pond && dog.x > level.pond[0] && dog.x < level.pond[0] + level.pond[2] && dog.y > level.pond[1] && dog.y < level.pond[1] + level.pond[3];
      const drag = wet ? 0.62 : 0.86;
      dog.vx *= drag; dog.vy *= drag;
      dog.x = Math.max(10, Math.min(W - 10, dog.x + dog.vx));
      dog.y = Math.max(TOP + 10, Math.min(H - 10, dog.y + dog.vy));
      if (Math.hypot(dog.vx, dog.vy) > 0.3) dog.a += wrap(Math.atan2(dog.vy, dog.vx) - dog.a) * 0.35;
      around(dog, 10);

      const forces = sheep.map((s) => drive(s, sheep, dog, level.pen, state.tick));
      sheep.forEach((s, i) => {
        const { fx, fy, scare } = forces[i]!, was = inPen(level.pen, s), drag2 = was ? 0.86 : 0.92;
        s.stress = Math.max(0, Math.min(1, s.stress + (scare > 0.05 ? scare * 0.09 : -0.008)));
        let vx = (s.vx + fx) * drag2, vy = (s.vy + fy) * drag2;
        const speed = Math.hypot(vx, vy), max = s.panic > 0 ? 2.6 : 1.45 + s.stress * 0.45;
        // Otáčí se nejvýš o daný úhel za krok, proto při prudkém obratu zpomalí.
        if (speed > 0.12) {
          const want = wrap(Math.atan2(vy, vx) - s.a), turn = s.panic > 0 ? 0.3 : 0.11 + s.stress * 0.09, step = Math.max(-turn, Math.min(turn, want));
          s.a = wrap(s.a + step);
          const v = Math.min(max, speed) * Math.max(0.35, Math.cos(want - step));
          vx = Math.cos(s.a) * v; vy = Math.sin(s.a) * v;
        }
        s.vx = vx; s.vy = vy;
        s.x = Math.max(12, Math.min(W - 12, s.x + vx));
        s.y = Math.max(TOP + 12, Math.min(H - 12, s.y + vy));
        if (s.panic > 0) s.panic--;
        if (level.pond) {
          const [px, py, pw, ph] = level.pond;
          if (s.x > px - 8 && s.x < px + pw + 8 && s.y > py - 8 && s.y < py + ph + 8) {
            const l = s.x - (px - 8), r = px + pw + 8 - s.x, t = s.y - (py - 8), b = py + ph + 8 - s.y, m = Math.min(l, r, t, b);
            if (m === l) s.x -= l; else if (m === r) s.x += r; else if (m === t) s.y -= t; else s.y += b;
          }
        }
        around(s, 9);
        const now = inPen(level.pen, s);
        if (now !== was) ev.push({ type: now ? 'dovnitr' : 'ven', id: s.id });
      });
      state.inside = sheep.filter((s) => inPen(level.pen, s)).length;
      if (state.inside === sheep.length) { state.done = true; ev.push({ type: 'hotovo' }); }
      return ev;
    },
  };
}
