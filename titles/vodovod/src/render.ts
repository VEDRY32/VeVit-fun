/** Kresba Vodovodu: kovové trubky s okénkem, tekoucí voda s čelem a bublinami, dílna v pozadí. */

import { backdrop, block, boardFrame, cached, ease, grain, shade, well, withAlpha, type Motion } from '@vevit-games/engine';
import { N, E, S, W, opposite, type VodovodGame } from '@vevit-games/rules/vodovod';

type C2D = CanvasRenderingContext2D;
export interface Layout { cell: number; ox: number; oy: number }
const WATER = '#38C6F4';

const END: Record<number, readonly [number, number]> = { [N]: [0, -0.5], [E]: [0.5, 0], [S]: [0, 0.5], [W]: [-0.5, 0] };

/** Osa trubky ze strany `from` na stranu `to` kolem středu dílku; koleno je čtvrtkruh. */
function axis(c: C2D, from: number, to: number, s: number): void {
  const [ax, ay] = END[from]!, [bx, by] = END[to]!;
  c.beginPath(); c.moveTo(ax * s, ay * s);
  if (to === opposite(from)) c.lineTo(bx * s, by * s); else c.arcTo(0, 0, bx * s, by * s, s * 0.5);
  c.lineTo(bx * s, by * s);
}
const sides = (mask: number): [number, number] => { const d = [N, E, S, W].filter((q) => mask & q); return [d[0] ?? N, d[1] ?? S]; };
const lengthOf = (from: number, to: number, s: number): number => (to === opposite(from) ? s : (Math.PI / 4) * s);

/** Dílek trubky v základní poloze; do mezipaměti jde jen rovinka a koleno. */
function drawPipe(c: C2D, mask: number, x: number, y: number, s: number, turn: number, wet: boolean): void {
  const [a, b] = sides(mask), w = s * 0.34;
  c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(turn);
  cached(c, `trubka:${mask}:${wet}`, -s / 2, -s / 2, s, s, (g) => {
    g.translate(s / 2, s / 2); g.save(); g.beginPath(); g.rect(-s / 2, -s / 2, s, s); g.clip(); g.lineCap = 'butt';
    const pass = (color: string, width: number, dx = 0, dy = 0): void => { g.save(); g.translate(dx, dy); g.strokeStyle = color; g.lineWidth = width; axis(g, a, b, s); g.stroke(); g.restore(); };
    pass('rgba(0,0,0,0.35)', w * 1.06, s * 0.035, s * 0.06); const base = wet ? '#7FA7BF' : '#8C97A8';
    pass(shade(base, -0.55), w); pass(shade(base, -0.15), w * 0.86); pass(shade(base, 0.16), w * 0.62, -s * 0.02, -s * 0.03); pass(shade(base, 0.5), w * 0.16, -s * 0.045, -s * 0.07);
    // Průhledné okénko, kterým je vidět proud.
    pass('#0E1722', w * 0.44); g.restore();
    for (const d of [a, b]) { const [ex, ey] = END[d]!, h = ex !== 0; const fw = h ? s * 0.1 : w * 1.24, fh = h ? w * 1.24 : s * 0.1, fx = ex * s - (h ? (ex > 0 ? fw : 0) : fw / 2), fy = ey * s - (h ? fh / 2 : ey > 0 ? fh : 0), f = h ? g.createLinearGradient(0, fy, 0, fy + fh) : g.createLinearGradient(fx, 0, fx + fw, 0); f.addColorStop(0, shade(base, 0.4)); f.addColorStop(0.5, base); f.addColorStop(1, shade(base, -0.5)); g.fillStyle = f; g.beginPath(); g.roundRect(fx, fy, fw, fh, 2); g.fill(); }
  });
  c.restore();
}

/** Voda v dílku: `from` je vtok, `k` kolik už je zaplněno. */
function drawWater(c: C2D, mask: number, from: number, x: number, y: number, s: number, k: number, time: number, seed: number): void {
  if (k <= 0) return; let to = mask & ~from; if (to === 0 || !(mask & from)) { [from, to] = sides(mask); } const len = lengthOf(from, to, s);
  c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip(); c.translate(x + s / 2, y + s / 2); c.lineCap = 'butt';
  c.setLineDash([len * k, len * 2]); c.strokeStyle = WATER; c.lineWidth = s * 0.15; axis(c, from, to, s); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = s * 0.04; c.save(); c.translate(-s * 0.02, -s * 0.03); axis(c, from, to, s); c.stroke(); c.restore();
  // Bubliny plavou s proudem.
  c.setLineDash([2.5, len * 0.45 - 2.5]); c.lineDashOffset = -(time * s * 0.9 + seed * 7) % len; c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = s * 0.05; if (k >= 1) { axis(c, from, to, s); c.stroke(); } c.setLineDash([]); c.restore();
}

function valve(c: C2D, x: number, y: number, s: number, left: boolean, time: number, flow: boolean): void {
  block(c, left ? x - 40 : x, y - s * 0.32, 40, s * 0.64, left ? '#2F7FB3' : '#3FA66B', { radius: 6, depth: 4 });
  const cx = left ? x - 24 : x + 20; c.save(); c.translate(cx, y); c.rotate(flow ? time * 1.5 : 0.3); c.strokeStyle = left ? '#EF4444' : '#D9F7E5'; c.lineWidth = 3.5; c.beginPath(); c.arc(0, 0, 10, 0, 7); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); c.lineTo(-Math.cos(a) * 10, -Math.sin(a) * 10); } c.stroke(); c.restore();
}

export interface Look { cursor: number; time: number; motion: Motion; entered: ReadonlyMap<number, number>; danger: number }

export function drawBoard(c: C2D, game: VodovodGame, { cell, ox, oy }: Layout, o: Look): void {
  const s = game.state, w = s.width * cell, h = s.height * cell, t = o.time;
  boardFrame(c, ox, oy, w, h, 9, '#5A4636'); c.fillStyle = '#1A2330'; c.fillRect(ox, oy, w, h);
  valve(c, ox - 9, oy + (s.sourceRow + 0.5) * cell, cell, true, t, s.countdown === 0); valve(c, ox + w + 9, oy + (s.drainRow + 0.5) * cell, cell, false, t, s.levelDone > 0);
  for (let i = 0; i < s.tiles.length; i++) {
    const x = ox + (i % s.width) * cell, y = oy + Math.floor(i / s.width) * cell, mask = s.tiles[i]!, wet = s.fill[i]! > 0;
    well(c, x + 1, y + 1, cell - 2, cell - 2, grain(i, s.width) > 0.5 ? '#26313F' : '#222C39', 6);
    if (i === s.head || wet) { c.fillStyle = withAlpha(WATER, 0.12); c.fillRect(x + 2, y + 2, cell - 4, cell - 4); }
    const spin = -(1 - ease.out(o.motion.t(`otoc${i}`))) * (Math.PI / 2);
    drawPipe(c, mask, x, y, cell, spin, wet);
    if (wet) drawWater(c, mask, o.entered.get(i) ?? sides(mask)[0], x, y, cell, 1, t, i); else if (i === s.head) drawWater(c, mask, s.headFrom, x, y, cell, s.headProgress, t, i);
    // Dílek, do kterého voda přiteče a neprojde.
    if (i === o.danger) { c.strokeStyle = withAlpha('#FF5A5A', 0.6 + 0.4 * Math.sin(t * 12)); c.lineWidth = 3.5; c.beginPath(); c.roundRect(x + 3, y + 3, cell - 6, cell - 6, 7); c.stroke(); }
    if (i === o.cursor) { c.strokeStyle = '#FFD75E'; c.lineWidth = 3; c.beginPath(); c.roundRect(x + 2, y + 2, cell - 4, cell - 4, 8); c.stroke(); }
  }
}

export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#39495C', bottom: '#151C26', light: '#BFE6FF', pattern: 'dlazdice', cell: 40, vignette: 0.45 }); }
export { WATER };
