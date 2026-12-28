/** Kresba Dámy: dřevěná deska, kameny s hranou a let kamene při braní. */

import { backdrop, boardFrame, cached, ease, grain, groundShadow, herniPaleta, shade, stone, withAlpha } from '@vevit-games/engine';
import type { DamaMove } from '@vevit-games/rules/dama';

type C2D = CanvasRenderingContext2D;

export const VW = 520;
export const VH = 580;
export const BOARD = 480;
export const BX = 20;
export const BY = 72;
export const CELL = BOARD / 8;
const R = CELL * 0.37;
const WHITE = '#EADBBE';
const BLACK = '#2C2622';

export const center = (i: number): [number, number] => [BX + (i % 8 + 0.5) * CELL, BY + (Math.floor(i / 8) + 0.5) * CELL];

export function drawTable(c: C2D, w = VW, h = VH): void {
  backdrop(c, w, h, { top: '#2B211B', bottom: '#15100D', light: '#FFD9A0', pattern: 'sum', vignette: 0.5 });
}

export function drawBoard(c: C2D): void {
  boardFrame(c, BX, BY, BOARD, BOARD, 17, '#5B3721');
  cached(c, 'dama-pole', BX, BY, BOARD, BOARD, (g) => {
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * CELL, y = Math.floor(i / 8) * CELL;
      const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 1;
      const base = shade(dark ? '#7A4C2D' : '#DDBE8C', (grain(i, 3) - 0.5) * 0.12);
      g.save();
      g.beginPath(); g.rect(x, y, CELL, CELL); g.clip();
      const f = g.createLinearGradient(x, y, x + CELL, y + CELL);
      f.addColorStop(0, shade(base, 0.08)); f.addColorStop(1, shade(base, -0.1));
      g.fillStyle = f; g.fillRect(x, y, CELL, CELL);
      // Léta dřeva; sousední pole mají jiný směr, jako u vykládané desky.
      g.translate(x + CELL / 2, y + CELL / 2);
      if (dark) g.rotate(Math.PI / 2);
      for (let k = 0; k < 9; k++) {
        const yy = -CELL / 2 + (k + grain(i, k)) * (CELL / 9);
        g.strokeStyle = withAlpha(dark ? '#2A1408' : '#8A5A2A', 0.12 + grain(k, i) * 0.12);
        g.lineWidth = 0.6 + grain(i, k + 20) * 1.1;
        g.beginPath(); g.moveTo(-CELL / 2, yy);
        g.quadraticCurveTo(0, yy + (grain(i, k + 40) - 0.5) * 9, CELL / 2, yy); g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
    }
  });
  c.font = '600 10px Inter, system-ui, sans-serif';
  c.fillStyle = 'rgba(255,225,180,0.62)';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let k = 0; k < 8; k++) {
    c.fillText('abcdefgh'[k]!, BX + (k + 0.5) * CELL, BY + BOARD + 9);
    c.fillText(String(8 - k), BX - 9, BY + (k + 0.5) * CELL);
  }
}

/** Zlatá koruna kreslená tvarem, písmo ji má na každém telefonu jinou. */
function crown(c: C2D, x: number, y: number, s: number): void {
  c.save();
  c.translate(x, y); c.scale(s, s);
  const f = c.createLinearGradient(0, -9, 0, 9);
  f.addColorStop(0, '#FFF0A8'); f.addColorStop(0.5, herniPaleta.zluta); f.addColorStop(1, '#A66A08');
  c.fillStyle = f; c.strokeStyle = '#5C3A05'; c.lineWidth = 1; c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-10, 7); c.lineTo(-11, -5); c.lineTo(-5, 1); c.lineTo(0, -9); c.lineTo(5, 1); c.lineTo(11, -5); c.lineTo(10, 7);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#E2554F';
  c.beginPath(); c.arc(0, 4, 1.8, 0, Math.PI * 2); c.fill();
  c.restore();
}

/** Kámen ve výšce `lift` nad deskou; čím výš, tím dál a měkčí je jeho stín. */
export function drawPiece(c: C2D, piece: number, x: number, y: number, lift = 0, king = 1, alpha = 1): void {
  c.save();
  c.globalAlpha *= alpha;
  const h = lift * CELL * 0.4;
  if (lift > 0.02) groundShadow(c, x + h * 0.35, y + 6 + h * 0.3, R * 1.05, R * 0.95, lift, 0.6);
  const color = piece > 0 ? WHITE : BLACK;
  const s = 1 + lift * 0.1;
  c.translate(x, y - h); c.scale(s, s);
  stone(c, 0, -2, R, color, 6);
  if (Math.abs(piece) === 2 && king > 0) {
    const drop = (1 - king) * 26;
    c.globalAlpha *= Math.min(1, king * 2);
    stone(c, 0, -9 - drop, R, color, 6);
    crown(c, 0, -9 - drop, 1 + (1 - king) * 0.5);
  }
  c.restore();
}

export function glowSquare(c: C2D, i: number, color: string, alpha: number): void {
  const x = BX + (i % 8) * CELL, y = BY + Math.floor(i / 8) * CELL;
  c.fillStyle = withAlpha(color, alpha);
  c.fillRect(x, y, CELL, CELL);
}

export function target(c: C2D, i: number, color: string, time: number, hover: boolean): void {
  const [x, y] = center(i);
  const r = CELL * (0.17 + (hover ? 0.07 : 0.015 * Math.sin(time * 5)));
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath(); c.arc(x + 1, y + 2, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = withAlpha(color, hover ? 0.95 : 0.72);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 1.5; c.stroke();
}

export function ring(c: C2D, i: number, color: string, width: number, alpha: number): void {
  const [x, y] = center(i);
  c.strokeStyle = withAlpha(color, alpha); c.lineWidth = width;
  c.beginPath(); c.arc(x, y, CELL * 0.44, 0, Math.PI * 2); c.stroke();
}

/** Tečkovaná dráha tahu přes všechna mezipole. */
export function trail(c: C2D, m: DamaMove, color: string, time: number): void {
  c.strokeStyle = withAlpha(color, 0.85); c.lineWidth = 3; c.lineCap = 'round';
  c.setLineDash([2, 9]); c.lineDashOffset = -time * 22;
  c.beginPath();
  m.path.forEach((p, k) => { const [x, y] = center(p); if (k) c.lineTo(x, y); else c.moveTo(x, y); });
  c.stroke(); c.setLineDash([]);
}

export interface Flight { x: number; y: number; lift: number; leg: number; local: number }
/** Kde je táhnoucí kámen v čase `t` 0..1: posun klouže, braní skáče. */
export function flight(m: DamaMove, t: number): Flight {
  const legs = m.path.length - 1;
  const p = Math.min(legs - 0.0001, t * legs), leg = Math.floor(p), local = p - leg;
  const k = ease.inOut(local);
  const [x0, y0] = center(m.path[leg]!), [x1, y1] = center(m.path[leg + 1]!);
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, lift: m.captured.length ? Math.sin(Math.PI * local) : Math.sin(Math.PI * local) * 0.22, leg, local };
}
