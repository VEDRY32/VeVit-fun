/** Kresba Spojovačky: rozvodná deska, svítící kabely a zdířky. */

import { backdrop, boardFrame, cached, ease, grain, orb, shade, well, withAlpha, type Motion } from '@vevit-games/engine';
import type { SpojovackaGame } from '@vevit-games/rules/spojovacka';

type C2D = CanvasRenderingContext2D;

export interface BoardLook {
  bx: number; by: number; board: number; colors: readonly string[];
  time: number; motion: Motion; active: number; hover: number; letters: boolean; done: number;
}

export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#2A3140', bottom: '#11151E', light: '#A9C4FF', pattern: 'sum', vignette: 0.4 }); }

export function drawBoard(c: C2D, g: SpojovackaGame, o: BoardLook): void {
  const { size } = g.puzzle, cell = o.board / size, { bx, by } = o;
  const ctr = (i: number): [number, number] => [bx + (i % size + 0.5) * cell, by + (Math.floor(i / size) + 0.5) * cell];
  boardFrame(c, bx, by, o.board, o.board, 10, '#4A5262'); c.fillStyle = '#171C26'; c.fillRect(bx, by, o.board, o.board);
  for (let i = 0; i < size * size; i++) well(c, bx + (i % size) * cell + 1.5, by + Math.floor(i / size) * cell + 1.5, cell - 3, cell - 3, grain(i, size) > 0.5 ? '#232A38' : '#262E3D', 7);
  g.paths.forEach((p, col) => { const lit = o.motion.to(`plocha${col}`, g.connected(col) ? 0.32 : 0.15, 6); c.fillStyle = withAlpha(o.colors[col]!, lit); for (const i of p) { c.beginPath(); c.roundRect(bx + (i % size) * cell + 2.5, by + Math.floor(i / size) * cell + 2.5, cell - 5, cell - 5, 7); c.fill(); } });
  if (o.hover >= 0) { const [x, y] = ctr(o.hover); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.roundRect(x - cell / 2 + 3, y - cell / 2 + 3, cell - 6, cell - 6, 7); c.stroke(); }
  // Zdířky pod kabely.
  g.puzzle.pairs.forEach((pair) => { for (const i of pair) { const [x, y] = ctr(i); cached(c, 'zdirka', x - cell / 2, y - cell / 2, cell, cell, (q) => { const r = cell * 0.42; q.translate(cell / 2, cell / 2); q.fillStyle = 'rgba(0,0,0,0.4)'; q.beginPath(); q.arc(2, 3, r, 0, 7); q.fill(); const f = q.createLinearGradient(-r, -r, r, r); f.addColorStop(0, '#C9D2E0'); f.addColorStop(1, '#4B5567'); q.fillStyle = f; q.beginPath(); q.arc(0, 0, r, 0, 7); q.fill(); q.fillStyle = '#10141C'; q.beginPath(); q.arc(0, 0, r * 0.86, 0, 7); q.fill(); }); } });
  c.lineCap = 'round'; c.lineJoin = 'round';
  const trace = (p: readonly number[], dx = 0, dy = 0): void => { c.beginPath(); p.forEach((i, k) => { const [x, y] = ctr(i); if (k === 0) c.moveTo(x + dx, y + dy); else c.lineTo(x + dx, y + dy); }); };
  g.paths.forEach((p, col) => {
    if (p.length < 2) return; const color = o.colors[col]!, on = g.connected(col), w = cell * 0.27;
    c.strokeStyle = 'rgba(0,0,0,0.42)'; c.lineWidth = w; trace(p, cell * 0.05, cell * 0.08); c.stroke();
    if (on || o.done > 0) { c.strokeStyle = withAlpha(color, 0.24 + 0.08 * Math.sin(o.time * 4 + col)); c.lineWidth = w * 1.9; trace(p); c.stroke(); }
    c.strokeStyle = shade(color, -0.42); c.lineWidth = w; trace(p); c.stroke();
    c.strokeStyle = color; c.lineWidth = w * 0.72; trace(p); c.stroke();
    c.strokeStyle = shade(color, 0.55); c.lineWidth = w * 0.16; trace(p, -w * 0.13, -w * 0.17); c.stroke();
    // Energie teče od začátku tahu, u hotového spoje rychleji.
    c.strokeStyle = withAlpha('#FFFFFF', on ? 0.9 : 0.4); c.lineWidth = w * 0.24; c.setLineDash([cell * 0.12, cell * 0.6]); c.lineDashOffset = -o.time * cell * (on ? 1.5 : 0.5); trace(p); c.stroke(); c.setLineDash([]);
  });
  g.puzzle.pairs.forEach((pair, col) => {
    const on = g.connected(col), color = o.colors[col]!, pop = o.motion.t(`spoj${col}`), r = cell * (0.27 + 0.06 * ease.pulse(pop) + (o.active === col ? 0.025 * Math.sin(o.time * 9) : 0));
    for (const i of pair) {
      const [x, y] = ctr(i);
      if (on) { const q = c.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1); q.addColorStop(0, withAlpha(color, 0.55)); q.addColorStop(1, withAlpha(color, 0)); c.fillStyle = q; c.fillRect(x - r * 2.1, y - r * 2.1, r * 4.2, r * 4.2); }
      orb(c, x, y, r, color); if (pop < 1) { c.strokeStyle = withAlpha('#FFFFFF', 1 - pop); c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * (1 + pop * 1.6), 0, 7); c.stroke(); }
      if (o.letters) { c.fillStyle = '#0B0F17'; c.font = `800 ${Math.round(cell * 0.32)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String.fromCharCode(65 + col), x, y + 1); }
      else if (on) { c.strokeStyle = '#FFFFFF'; c.lineWidth = Math.max(2, cell * 0.05); c.beginPath(); c.moveTo(x - r * 0.4, y); c.lineTo(x - r * 0.08, y + r * 0.32); c.lineTo(x + r * 0.45, y - r * 0.32); c.stroke(); }
    }
  });
}

/** Ukazatel zaplnění pod deskou. */
export function drawFill(c: C2D, x: number, y: number, w: number, part: number, color: string): void { well(c, x, y, w, 12, '#1B2130', 6); if (part > 0.02) { const f = c.createLinearGradient(0, y, 0, y + 12); f.addColorStop(0, shade(color, 0.35)); f.addColorStop(1, shade(color, -0.2)); c.fillStyle = f; c.beginPath(); c.roundRect(x + 2, y + 2, (w - 4) * part, 8, 4); c.fill(); } }
