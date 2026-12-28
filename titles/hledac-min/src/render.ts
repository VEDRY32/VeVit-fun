/** Kresba Hledače min: kamenné dlaždice, dolíky s čísly, vlajky na stožáru a miny s bodlinami. */

import { block, boardFrame, cached, ease, grain, herniPaleta, orb, shade, well, withAlpha } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;

/** Sousední čísla se liší odstínem i světlostí, takže jsou rozlišitelná i při poruše barvocitu. */
export const NUMBER_COLORS = ['', '#7EA8FF', '#4ADE80', '#FF8A3D', '#C79BFF', '#FF6FA5', '#2DD4D4', '#F8FAFC', '#A7B0BF'];
const TILE = '#4E6E8E';
const DUG = '#1B2531';

export function drawTile(c: C2D, x: number, y: number, s: number, hover = 0, tone = 0): void {
  const g = Math.max(0.6, s * 0.035);
  block(c, x + g, y + g, s - g * 2, s - g * 2 - s * 0.05, tone > 0.5 ? TILE : shade(TILE, -0.07), { radius: s * 0.14, depth: s * 0.06, shadow: false, gloss: 0.2 });
  if (hover > 0) { c.fillStyle = withAlpha('#ffffff', 0.16 * hover); c.beginPath(); c.roundRect(x + g, y + g, s - g * 2, s - g * 2, s * 0.14); c.fill(); }
}

export function drawDug(c: C2D, x: number, y: number, s: number, hot = false): void {
  well(c, x + 0.5, y + 0.5, s - 1, s - 1, hot ? '#7F1D1D' : DUG, s * 0.1);
}

export function drawNumber(c: C2D, n: number, x: number, y: number, s: number): void {
  if (n <= 0) return;
  cached(c, `cislo:${n}`, x, y, s, s, (g) => {
    g.font = `800 ${Math.round(s * 0.58)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(String(n), s / 2 + s * 0.03, s / 2 + s * 0.07);
    g.fillStyle = NUMBER_COLORS[n]!; g.fillText(String(n), s / 2, s / 2 + s * 0.03);
  });
}

/** Vlajka se zapíchne (`t` 0..1) a pak se vlní; `wrong` ji přeškrtne. */
export function drawFlag(c: C2D, x: number, y: number, s: number, t: number, time: number, wrong = false): void {
  const drop = (1 - ease.bounce(t)) * s * 0.8, bx = x + s * 0.36, foot = y + s * 0.8 - drop, top = foot - s * 0.62;
  c.save(); c.globalAlpha *= Math.min(1, t * 4);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(bx + s * 0.08, y + s * 0.81, s * 0.2, s * 0.06, 0, 0, 7); c.fill();
  c.strokeStyle = '#E7EDF5'; c.lineWidth = Math.max(1.2, s * 0.06); c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, foot); c.lineTo(bx, top); c.stroke();
  c.fillStyle = wrong ? '#7C8796' : herniPaleta.cervena;
  const wave = (k: number): number => Math.sin(time * 5 + k * 5 + x * 0.1) * s * 0.035 * k;
  c.beginPath(); c.moveTo(bx, top); for (let k = 1; k <= 4; k++) c.lineTo(bx + (k / 4) * s * 0.42, top + wave(k / 4) + (k / 4) * s * 0.05);
  for (let k = 4; k >= 0; k--) c.lineTo(bx + (k / 4) * s * 0.42, top + s * 0.31 + wave(k / 4) - (k / 4) * s * 0.05); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(bx, top + s * 0.02, s * 0.14, s * 0.26);
  if (wrong) { c.strokeStyle = '#FF5A5A'; c.lineWidth = s * 0.09; c.beginPath(); c.moveTo(x + s * 0.2, y + s * 0.2); c.lineTo(x + s * 0.8, y + s * 0.8); c.moveTo(x + s * 0.8, y + s * 0.2); c.lineTo(x + s * 0.2, y + s * 0.8); c.stroke(); }
  c.restore();
}

export function drawMine(c: C2D, x: number, y: number, s: number, k = 1): void {
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.24 * k; if (r < 1) return;
  c.strokeStyle = '#0B0F16'; c.lineWidth = Math.max(1.2, s * 0.07); c.lineCap = 'round'; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r * 1.5); } c.stroke();
  orb(c, cx, cy, r, '#3B4454'); c.fillStyle = '#FF5A5A'; c.beginPath(); c.arc(cx + r * 0.25, cy + r * 0.2, r * 0.22, 0, 7); c.fill();
}

export function drawQuestion(c: C2D, x: number, y: number, s: number): void {
  c.font = `800 ${Math.round(s * 0.55)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#E7EDF5'; c.fillText('?', x + s / 2, y + s / 2 + s * 0.03);
}

export function drawBoard(c: C2D, x: number, y: number, w: number, h: number): void {
  boardFrame(c, x, y, w, h, 9, '#3C4A5C'); c.fillStyle = '#121A24'; c.fillRect(x, y, w, h);
}

export const toneOf = (x: number, y: number): number => ((x + y) % 2 ? 0.9 : 0.1) * 0.5 + grain(x, y) * 0.5;
