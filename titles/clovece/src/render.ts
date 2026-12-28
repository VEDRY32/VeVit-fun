/** Kresba Člověče: dřevěná deska s důlky, figurky a kostka, která se opravdu kutálí. */

import { backdrop, boardFrame, cached, ease, grain, groundShadow, herniPaleta, shade, withAlpha } from '@vevit-games/engine';
import { absolute, HOME_CELLS, TRACK_CELLS, YARD_CELLS } from '@vevit-games/rules/clovece';

type C2D = CanvasRenderingContext2D;
type V3 = [number, number, number];

export const VW = 540;
export const VH = 612;
export const CELL = 44;
const SIDE = CELL * 11;
export const BX = (VW - SIDE) / 2;
export const BY = 72;
export const MID: [number, number] = [VW / 2, BY + SIDE / 2];
export const COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta] as const;
const R = CELL * 0.38;

const center = ([x, y]: readonly [number, number]): [number, number] => [BX + (x + 0.5) * CELL, BY + (y + 0.5) * CELL];
export function piecePos(color: number, pos: number, k: number): [number, number] {
  if (pos === -1) return center(YARD_CELLS[color]![k]!);
  if (pos >= 40) return center(HOME_CELLS[color]![pos - 40]!);
  return center(TRACK_CELLS[absolute(color, pos)]!);
}
export const yardCenter = (color: number): [number, number] => { const [a, b] = piecePos(color, -1, 0), [d, e] = piecePos(color, -1, 3); return [(a + d) / 2, (b + e) / 2]; };

export function drawTable(c: C2D, w = VW, h = VH): void {
  backdrop(c, w, h, { top: '#23364A', bottom: '#101A26', light: '#FFE9C2', pattern: 'sum', vignette: 0.5 });
}

function hole(g: C2D, x: number, y: number, r: number, color: string): void {
  const f = g.createLinearGradient(x - r, y - r, x + r, y + r);
  f.addColorStop(0, shade(color, -0.3)); f.addColorStop(0.45, color); f.addColorStop(1, shade(color, 0.22));
  g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(60,35,12,0.6)'; g.lineWidth = 1.6; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r + 1.4, 0, Math.PI * 0.6); g.stroke();
}

export function drawBoard(c: C2D): void {
  boardFrame(c, BX, BY, SIDE, SIDE, 13, '#6B4226');
  cached(c, 'clovece-deska', BX, BY, SIDE, SIDE, (g) => {
    const f = g.createLinearGradient(0, 0, SIDE, SIDE);
    f.addColorStop(0, '#F3E2BB'); f.addColorStop(0.55, '#E6CD9B'); f.addColorStop(1, '#D0B07A');
    g.fillStyle = f; g.fillRect(0, 0, SIDE, SIDE);
    for (let k = 0; k < 90; k++) {
      const y = grain(k, 1) * SIDE, bend = (grain(k, 2) - 0.5) * 16;
      g.strokeStyle = `rgba(140,95,40,${0.05 + grain(k, 3) * 0.09})`; g.lineWidth = 0.6 + grain(k, 4) * 1.2;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(SIDE * 0.3, y + bend, SIDE * 0.7, y - bend, SIDE, y); g.stroke();
    }
    g.translate(-BX, -BY);
    // Domečky.
    COLORS.forEach((color, i) => {
      const [x, y] = yardCenter(i), s = CELL * 1.94;
      g.fillStyle = withAlpha(color, 0.3); g.beginPath(); g.roundRect(x - s / 2, y - s / 2, s, s, 16); g.fill();
      g.strokeStyle = shade(color, -0.15); g.lineWidth = 2.5; g.stroke();
    });
    // Cesta mezi důlky.
    g.strokeStyle = 'rgba(90,55,20,0.35)'; g.lineWidth = 9; g.lineJoin = 'round';
    g.beginPath(); TRACK_CELLS.forEach((p, i) => { const [x, y] = center(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.stroke();
    g.strokeStyle = 'rgba(255,248,225,0.75)'; g.lineWidth = 5; g.stroke();
    HOME_CELLS.forEach((cells, i) => {
      const [x0, y0] = center(cells[0]!), [x1, y1] = center(cells[3]!);
      g.strokeStyle = withAlpha(COLORS[i]!, 0.5); g.lineWidth = CELL * 0.9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.lineCap = 'butt';
    });
    TRACK_CELLS.forEach((p, i) => {
      const [x, y] = center(p), start = i % 10 === 0 ? i / 10 : -1;
      hole(g, x, y, R, start >= 0 ? COLORS[start]! : '#FFF7E4');
      if (start < 0) return;
      // Šipka na startu ukazuje směr hry.
      const [nx, ny] = center(TRACK_CELLS[i + 1]!);
      g.save(); g.translate(x, y); g.rotate(Math.atan2(ny - y, nx - x));
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-6, 0); g.lineTo(7, 0); g.moveTo(1, -6); g.lineTo(7, 0); g.lineTo(1, 6); g.stroke(); g.restore();
    });
    HOME_CELLS.forEach((cells, i) => cells.forEach((p) => { const [x, y] = center(p); hole(g, x, y, R * 0.92, shade(COLORS[i]!, 0.35)); }));
    YARD_CELLS.forEach((cells, i) => cells.forEach((p) => { const [x, y] = center(p); hole(g, x, y, R * 0.86, shade(COLORS[i]!, 0.45)); }));
  });
}

/** Figurka ve výšce `lift` nad deskou; `squash` ji při dopadu trochu zmáčkne. */
export function drawPawn(c: C2D, color: number, x: number, y: number, lift = 0, squash = 0): void {
  const tone = COLORS[color]!;
  const h = lift * CELL * 0.8;
  groundShadow(c, x + 5 + h * 0.3, y + 7 + h * 0.2, 15, 8, Math.min(1, lift), 0.7);
  c.save();
  c.translate(x, y + 8 - h);
  c.scale(1 + squash * 0.18, 1 - squash * 0.2);
  cached(c, `clovece-figurka:${color}`, -16, -38, 32, 46, (g) => {
    g.translate(16, 38);
    const body = g.createLinearGradient(-13, 0, 13, 0);
    body.addColorStop(0, shade(tone, 0.25)); body.addColorStop(0.35, tone); body.addColorStop(1, shade(tone, -0.45));
    g.fillStyle = shade(tone, -0.5); g.beginPath(); g.ellipse(0, 1.5, 13.5, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = body;
    g.beginPath(); g.ellipse(0, -1, 13.5, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-11, -2); g.quadraticCurveTo(-4.5, -9, -4.4, -19); g.lineTo(4.4, -19); g.quadraticCurveTo(4.5, -9, 11, -2); g.quadraticCurveTo(0, 4, -11, -2); g.fill();
    g.fillStyle = shade(tone, -0.18); g.beginPath(); g.ellipse(0, -18.5, 6.8, 2.7, 0, 0, Math.PI * 2); g.fill();
    const head = g.createRadialGradient(-3, -29, 1, 0, -26, 9.5);
    head.addColorStop(0, shade(tone, 0.65)); head.addColorStop(0.4, tone); head.addColorStop(1, shade(tone, -0.42));
    g.fillStyle = head; g.beginPath(); g.arc(0, -26, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(-3.2, -29.6, 2.6, 1.7, -0.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-7.5, -5); g.quadraticCurveTo(-3, -11, -2.8, -17); g.stroke();
  }, 1);
  c.restore();
}

export function halo(c: C2D, x: number, y: number, color: string, k: number): void {
  c.strokeStyle = withAlpha(color, 0.9); c.lineWidth = 3;
  c.beginPath(); c.ellipse(x, y + 6, 17 + k * 3, 11 + k * 2, 0, 0, Math.PI * 2); c.stroke();
}

export function goal(c: C2D, x: number, y: number, color: string, time: number): void {
  c.save(); c.strokeStyle = shade(color, -0.35); c.lineWidth = 3; c.setLineDash([6, 5]); c.lineDashOffset = -time * 18;
  c.beginPath(); c.arc(x, y, R + 1, 0, Math.PI * 2); c.stroke(); c.restore();
}

// ---- kostka jako skutečné těleso -------------------------------------------

type M3 = [V3, V3, V3];
const mul = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
function spin(axis: V3, a: number): M3 {
  const l = Math.hypot(...axis), [x, y, z] = [axis[0] / l, axis[1] / l, axis[2] / l], c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
}
/** Stěny: číslo, normála a dvě osy v ploše. Protilehlé dávají dohromady sedm. */
const FACES: [number, V3, V3, V3][] = [
  [1, [0, 0, 1], [1, 0, 0], [0, 1, 0]], [6, [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  [2, [1, 0, 0], [0, 0, -1], [0, 1, 0]], [5, [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [3, [0, 1, 0], [1, 0, 0], [0, 0, -1]], [4, [0, -1, 0], [1, 0, 0], [0, 0, 1]],
];
/** Natočení, po kterém stěna s číslem míří k hráči. */
const REST: Record<number, [V3, number]> = { 1: [[1, 0, 0], 0], 6: [[1, 0, 0], Math.PI], 2: [[0, 1, 0], -Math.PI / 2], 5: [[0, 1, 0], Math.PI / 2], 3: [[1, 0, 0], Math.PI / 2], 4: [[1, 0, 0], -Math.PI / 2] };
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/**
 * Kostka s výsledkem `value`; `t` 0..1 je průběh hodu. Číslo je dané dřív,
 * než se kostka pohne: animace ho jen odkryje.
 */
export function drawDie(c: C2D, value: number, t: number, from: readonly [number, number], salt: number, accent: string, ready: number): void {
  const k = ease.out(t), rest = 1 - k;
  // Tři odskoky, každý nižší.
  const hop = t >= 1 ? 0 : Math.abs(Math.sin(Math.PI * Math.min(1, t * 1.08) * 3)) * (1 - t) ** 1.4 * 74;
  const x = MID[0] + (from[0] - MID[0]) * rest, y = MID[1] + (from[1] - MID[1]) * rest;
  const half = 17 * (1 + hop * 0.003);
  groundShadow(c, x + 7 + hop * 0.35, y + 12 + hop * 0.2, 25, 18, Math.min(1, hop / 80), 0.75);
  if (ready > 0) {
    c.strokeStyle = withAlpha(accent, 0.9); c.lineWidth = 3.5;
    c.beginPath(); c.roundRect(x - 27 - ready * 2, y - 25 - ready * 2, 54 + ready * 4, 54 + ready * 4, 14); c.stroke();
  }
  const [axis, angle] = REST[value] ?? REST[6]!;
  const roll = spin([grain(salt, 1) - 0.5, grain(salt, 2) - 0.5, 0.35], rest * (9 + grain(salt, 3) * 5));
  // Pohled šikmo shora: hozené číslo leží nahoře, pod ním je vidět bok.
  const view = spin([1, 0, 0], 0.42), yaw = spin([0, 0, 1], (grain(salt, 4) - 0.5) * 0.7), base = spin(axis, angle);
  const turn = (v: V3): V3 => mul(view, mul(yaw, mul(roll, mul(base, v))));
  c.save();
  c.translate(x, y - hop);
  for (const [n, normal, u, v] of FACES) {
    const N = turn(normal);
    if (N[2] <= 0.02) continue;
    const U = turn(u), V = turn(v);
    // Světlo zleva shora.
    const light = Math.max(0, -N[0] * 0.38 - N[1] * 0.5 + N[2] * 0.78);
    c.save();
    c.transform(U[0] * half, U[1] * half, V[0] * half, V[1] * half, N[0] * half, N[1] * half);
    c.fillStyle = shade('#F4EFE3', -0.55 + light * 0.55); c.fillRect(-1, -1, 2, 2);
    c.fillStyle = shade('#FBF7EC', -0.42 + light * 0.45); c.beginPath(); c.roundRect(-0.97, -0.97, 1.94, 1.94, 0.3); c.fill();
    for (const [px, py] of PIPS[n]!) {
      c.fillStyle = n === 1 ? '#C2332D' : '#23222B'; c.beginPath(); c.arc(px * 0.52, py * 0.52, n === 1 ? 0.27 : 0.185, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.arc(px * 0.52 + 0.06, py * 0.52 + 0.07, 0.07, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  c.restore();
}
