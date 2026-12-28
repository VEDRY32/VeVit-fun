/** Kresba Kostky: šikmý pohled na dlaždice nad propastí a kvádr převalující se přes hranu. */

import { backdrop, cached, ease, grain, ridge, shade, withAlpha } from '@vevit-games/engine';
import type { Block, Dir, KostkaGame, Tile } from '@vevit-games/rules/kostka';

type C2D = CanvasRenderingContext2D;
type P3 = readonly [number, number, number];
export interface View { ox: number; oy: number; size: number }

const SKEW = 0.2, DEPTH = 0.8, RISE = 0.66, THICK = 0.3;
/** Směr k pozorovateli; stěna je vidět, když se k němu natáčí. */
const EYE: P3 = [SKEW, 1, DEPTH / RISE];
const LIGHT: P3 = [-0.36, 0.33, 0.87];

export const point = (v: View, x: number, y: number, z = 0): [number, number] => [v.ox + (x - y * SKEW) * v.size, v.oy + (y * DEPTH - z * RISE) * v.size];

/** Zvětšení a posun tak, aby se deska vešla do plochy. */
export function fitView(w: number, h: number, vw: number, vh: number, top: number): View {
  const size = Math.min(48, (vw - 50) / (w + h * SKEW), (vh - top - 60) / (h * DEPTH + 1));
  return { size, ox: (vw - (w - h * SKEW) * size) / 2, oy: top + (vh - top - h * DEPTH * size) / 2 + size * 0.35 };
}

function quad(c: C2D, pts: readonly (readonly [number, number])[], fill: string | CanvasGradient): void {
  c.fillStyle = fill; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
}

const COLORS: Record<Tile, string> = { prazdno: '#000000', pevna: '#8FA3BF', krehka: '#E0A84C', spinac: '#4FB3C8', most: '#9B7BE0', cil: '#3FA66B' };

function drawTile(c: C2D, v: View, x: number, y: number, tile: Tile, bridge: number, lift: number, time: number, broken: number): void {
  const k = tile === 'most' ? bridge : 1;
  const at = (dx: number, dy: number, z = 0): [number, number] => point(v, x + dx, y + dy, z + lift);
  if (tile === 'most' && k < 0.05) {
    c.strokeStyle = withAlpha(COLORS.most, 0.55); c.lineWidth = 1.5; c.setLineDash([5, 5]); c.beginPath();
    [at(0.08, 0.08), at(0.92, 0.08), at(0.92, 0.92), at(0.08, 0.92)].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.stroke(); c.setLineDash([]); return;
  }
  const a = 0.5 - 0.485 * k, b = 0.5 + 0.485 * k, color = shade(COLORS[tile], (grain(x, y) - 0.5) * 0.12), dz = -broken * 1.6;
  c.save(); c.globalAlpha *= 1 - broken;
  quad(c, [at(a, b, dz), at(b, b, dz), at(b, b, dz - THICK), at(a, b, dz - THICK)], shade(color, -0.42));
  quad(c, [at(b, a, dz), at(b, b, dz), at(b, b, dz - THICK), at(b, a, dz - THICK)], shade(color, -0.58));
  const [x0, y0] = at(a, a, dz), [x1, y1] = at(b, b, dz), g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, shade(color, 0.2)); g.addColorStop(1, shade(color, -0.14));
  quad(c, [at(a, a, dz), at(b, a, dz), at(b, b, dz), at(a, b, dz)], g);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(...at(a, b, dz)); c.lineTo(...at(a, a, dz)); c.lineTo(...at(b, a, dz)); c.stroke();
  const ring = (r: number, fill: string, z = 0): void => { const [cx, cy] = at(0.5, 0.5, dz + z); c.fillStyle = fill; c.beginPath(); c.ellipse(cx, cy, r * v.size, r * DEPTH * v.size, 0, 0, Math.PI * 2); c.fill(); };
  if (tile === 'cil') {
    quad(c, [at(0.1, 0.1), at(0.9, 0.1), at(0.9, 0.9), at(0.1, 0.9)], '#04070C');
    quad(c, [at(0.1, 0.1), at(0.9, 0.1), at(0.9, 0.1, -0.5), at(0.1, 0.1, -0.5)].map((p, i) => (i > 1 ? [p[0], Math.min(p[1], at(0.5, 0.9)[1])] as const : p)), '#1D5B3A');
    c.strokeStyle = withAlpha('#7CFFB2', 0.6 + 0.35 * Math.sin(time * 3)); c.lineWidth = 2.5; c.beginPath(); [at(0.1, 0.1), at(0.9, 0.1), at(0.9, 0.9), at(0.1, 0.9)].forEach(([p, q], i) => (i ? c.lineTo(p, q) : c.moveTo(p, q))); c.closePath(); c.stroke();
  } else if (tile === 'spinac') { ring(0.34, shade(color, -0.45)); ring(0.28, '#D9F7FF', 0.06); ring(0.2, '#33CFE8', 0.08); } else if (tile === 'krehka') {
    c.strokeStyle = 'rgba(60,32,4,0.6)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(...at(0.12, 0.3)); c.lineTo(...at(0.42, 0.45)); c.lineTo(...at(0.5, 0.85)); c.moveTo(...at(0.42, 0.45)); c.lineTo(...at(0.7, 0.2)); c.moveTo(...at(0.46, 0.62)); c.lineTo(...at(0.86, 0.7)); c.stroke();
  } else if (tile === 'most') { c.strokeStyle = 'rgba(30,10,70,0.4)'; c.lineWidth = 1.5; for (const q of [0.25, 0.5, 0.75]) { c.beginPath(); c.moveTo(...at(q, a, dz)); c.lineTo(...at(q, b, dz)); c.stroke(); } }
  c.restore();
}

export interface Pose { from: Block; dir: Dir | null; /** Převalení 0..1. */ roll: number; /** Pád 0..1. */ fall: number; sink: boolean; /** Výška nad deskou při příletu. */ up?: number }

function corners(p: Pose): { pts: P3[]; low: number } {
  const { x, y, orientation } = p.from, sx = orientation === 'lezici-x' ? 2 : 1, sy = orientation === 'lezici-y' ? 2 : 1, sz = orientation === 'stojici' ? 2 : 1, g = 0.06;
  const a = p.dir ? (p.roll + (p.sink ? 0 : p.fall * 0.75)) * (Math.PI / 2) : 0, sin = Math.sin(a), cos = Math.cos(a), drop = p.fall * p.fall * (p.sink ? 2.6 : 7);
  const pts: P3[] = [];
  for (const cz of [0, 1]) for (const cy of [0, 1]) for (const cx of [0, 1]) {
    let px = x + (cx ? sx - g : g), py = y + (cy ? sy - g : g), pz = cz ? sz - g * 2 : 0;
    if (p.dir) {
      const horizontal = p.dir === 'left' || p.dir === 'right', sign = p.dir === 'right' || p.dir === 'down' ? 1 : -1, pivot = p.dir === 'right' ? x + sx : p.dir === 'left' ? x : p.dir === 'down' ? y + sy : y;
      const r = ((horizontal ? px : py) - pivot) * sign, along = r * cos + pz * sin, up = -r * sin + pz * cos;
      if (horizontal) px = pivot + along * sign; else py = pivot + along * sign;
      pz = up;
    }
    pts.push([px, py, pz - drop + (p.up ?? 0)]);
  }
  return { pts, low: Math.min(...pts.map((q) => q[2])) };
}

const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] as const;

export function drawBlock(c: C2D, v: View, pose: Pose, color: string, clipBelow: number | null = null): void {
  const { pts } = corners(pose);
  c.save();
  if (clipBelow !== null) { c.beginPath(); c.rect(-2000, -2000, 6000, clipBelow + 2000); c.clip(); }
  c.globalAlpha *= pose.sink ? 1 : 1 - Math.max(0, pose.fall - 0.6) * 2.5;
  const cen = [0, 1, 2].map((k) => pts.reduce((s, q) => s + q[k]!, 0) / 8);
  for (const face of FACES) {
    const [a, b, d] = [pts[face[0]]!, pts[face[1]]!, pts[face[3]]!], u = [0, 1, 2].map((k) => b[k]! - a[k]!), w = [0, 1, 2].map((k) => d[k]! - a[k]!);
    let n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]; const len = Math.hypot(...n) || 1; n = n.map((q) => q / len);
    const mid = [0, 1, 2].map((k) => face.reduce<number>((s, i) => s + pts[i]![k]!, 0) / 4 - cen[k]!); if (mid[0]! * n[0]! + mid[1]! * n[1]! + mid[2]! * n[2]! < 0) n = n.map((q) => -q);
    if (n[0]! * EYE[0] + n[1]! * EYE[1] + n[2]! * EYE[2] <= 0.001) continue;
    const lit = Math.max(0, n[0]! * LIGHT[0] + n[1]! * LIGHT[1] + n[2]! * LIGHT[2]), base = shade(color, -0.5 + lit * 0.72), s = face.map((i) => point(v, ...pts[i]!));
    const g = c.createLinearGradient(s[0]![0], Math.min(...s.map((q) => q[1])), s[2]![0], Math.max(...s.map((q) => q[1]))); g.addColorStop(0, shade(base, 0.14)); g.addColorStop(1, shade(base, -0.12)); quad(c, s, g);
    // Zapuštěný rámeček na každé stěně.
    const mx = s.reduce((t, q) => t + q[0], 0) / 4, my = s.reduce((t, q) => t + q[1], 0) / 4; c.lineWidth = 1.6; c.strokeStyle = withAlpha('#04121A', 0.35); c.beginPath(); s.forEach(([px, py], i) => { const qx = mx + (px - mx) * 0.74, qy = my + (py - my) * 0.74; if (i) c.lineTo(qx, qy); else c.moveTo(qx, qy); }); c.closePath(); c.stroke();
    c.strokeStyle = withAlpha('#ffffff', 0.3); c.lineWidth = 1.2; c.beginPath(); s.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.stroke();
  }
  c.restore();
}

/** Stín kvádru na dlaždicích: rohy posunuté po směru světla, obrys přes konvexní obal. */
function drawShadow(c: C2D, v: View, pose: Pose): void {
  if (pose.fall > 0 || (pose.up ?? 0) > 1.5) return;
  const g = corners(pose).pts.map(([x, y, z]) => point(v, x + z * 0.36, y - z * 0.12)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]): [number, number][] => { const out: [number, number][] = []; for (const p of list) { while (out.length > 1) { const [a, b] = [out[out.length - 2]!, out[out.length - 1]!]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } return out.slice(0, -1); };
  quad(c, [...half(g), ...half([...g].reverse())], 'rgba(3,6,14,0.42)');
}

export function drawAbyss(c: C2D, w: number, h: number, time: number): void {
  backdrop(c, w, h, { top: '#26365A', bottom: '#0A1020', light: '#A9C8FF', pattern: 'zadny', vignette: 0.4 });
  cached(c, 'propast', 0, 0, w, h, (g) => { ridge(g, w, h, h * 0.34, 0, 'rgba(38,56,92,0.55)', 'hory', 3); ridge(g, w, h, h * 0.2, 60, 'rgba(24,36,64,0.75)', 'hory', 8); });
  c.save(); for (let i = 0; i < 6; i++) { const x = ((grain(i, 1) * (w + 300) + time * (5 + i * 1.6)) % (w + 300)) - 150, y = h * (0.5 + grain(i, 2) * 0.48), r = 60 + grain(i, 3) * 70, f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(190,210,245,0.12)'); f.addColorStop(1, 'rgba(190,210,245,0)'); c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); } c.restore();
}

export interface Extra { bridge(i: number): number; lift(i: number): number; broken(i: number): number }

export function drawBoard(c: C2D, v: View, game: KostkaGame, pose: Pose, color: string, time: number, extra: Extra): void {
  const s = game.state, falling = pose.fall > 0, cell = game.blockCells()[0]!, row = falling ? cell.y : 99;
  const tiles = (from: number, to: number): void => { for (let y = Math.max(0, from); y < Math.min(s.height, to); y++) for (let x = 0; x < s.width; x++) { const i = game.index(x, y), tile = s.tiles[i]!; if (tile !== 'prazdno') drawTile(c, v, x, y, tile, extra.bridge(i), extra.lift(i), time, extra.broken(i)); } };
  tiles(0, row + 1);
  if (!falling) drawShadow(c, v, pose);
  // Do cíle se kvádr zasouvá; pod přední hranou otvoru už není vidět.
  drawBlock(c, v, pose, color, pose.sink && falling ? point(v, 0, cell.y + 0.9)[1] : null);
  if (falling) tiles(row + 1, s.height);
}

export const smooth = ease.inOut;
