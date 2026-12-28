/** Kresba Paprsku: optický stůl, zrcadla v rámech, hranoly a paprsky se září a prachem. */

import { backdrop, block, boardFrame, cached, ease, grain, shade, well, withAlpha, type Motion } from '@vevit-games/engine';
import { trace, DX, DY, type BeamSegment, type PaprsekGame } from '@vevit-games/rules/paprsek';

type C2D = CanvasRenderingContext2D;
export interface TableLook { bx: number; by: number; board: number; beam: readonly string[]; time: number; motion: Motion; hover: number; letters: boolean; preview: readonly BeamSegment[] }

export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#1B2033', bottom: '#090B13', light: '#8FA8FF', pattern: 'sum', vignette: 0.5 }); }

export function drawLevel(c: C2D, g: PaprsekGame, o: TableLook): void {
  const { size, cells } = g.level, { bx, by, board, time, motion } = o, cell = board / size, at = (x: number, y: number): [number, number] => [bx + (x + 0.5) * cell, by + (y + 0.5) * cell];
  boardFrame(c, bx, by, board, board, 10, '#3A4358'); c.fillStyle = '#0D1119'; c.fillRect(bx, by, board, board);
  for (let i = 0; i < cells.length; i++) { const x = bx + (i % size) * cell, y = by + Math.floor(i / size) * cell; well(c, x + 1, y + 1, cell - 2, cell - 2, '#181D29', 5); c.fillStyle = 'rgba(150,170,210,0.16)'; for (const [a, b] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]] as const) { c.beginPath(); c.arc(x + cell * a, y + cell * b, 1.6, 0, 7); c.fill(); } }
  const { segments, lit } = trace(g.level), grow = motion.t('svetlo');

  // Podstavce a stíny pod paprsky.
  cells.forEach((p, i) => { const [x, y] = at(i % size, Math.floor(i / size)); if (p.kind === 'empty') return; c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(x + cell * 0.06, y + cell * 0.1, cell * 0.36, cell * 0.33, 0, 0, 7); c.fill(); if (p.kind === 'mirror' || p.kind === 'splitter') cached(c, 'podstavec', x - cell / 2, y - cell / 2, cell, cell, (q) => { q.translate(cell / 2, cell / 2); const f = q.createLinearGradient(-cell * 0.3, -cell * 0.3, cell * 0.3, cell * 0.3); f.addColorStop(0, '#56617A'); f.addColorStop(1, '#232A3A'); q.fillStyle = f; q.beginPath(); q.arc(0, 0, cell * 0.36, 0, 7); q.fill(); q.fillStyle = '#1C2230'; q.beginPath(); q.arc(0, 0, cell * 0.3, 0, 7); q.fill(); q.strokeStyle = 'rgba(200,215,245,0.35)'; q.lineWidth = 1; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; q.beginPath(); q.moveTo(Math.cos(a) * cell * 0.31, Math.sin(a) * cell * 0.31); q.lineTo(Math.cos(a) * cell * 0.345, Math.sin(a) * cell * 0.345); q.stroke(); } }); });

  if (o.preview.length) { c.save(); c.setLineDash([5, 7]); c.lineDashOffset = -time * 24; c.lineWidth = 2; for (const s of o.preview) { c.strokeStyle = withAlpha(o.beam[s.color]!, 0.42); const [x0, y0] = at(s.x0, s.y0), [x1, y1] = at(s.x1, s.y1); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); } c.restore(); }

  c.save(); c.beginPath(); c.rect(bx, by, board, board); c.clip(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  // Po otočení se světlo znovu rozběhne od zdroje.
  segments.forEach((s, n) => {
    const k = Math.max(0, Math.min(1, ease.out(grow) * (segments.length + 1) - n)); if (k <= 0) return; const [x0, y0] = at(s.x0, s.y0), [ex, ey] = at(s.x1, s.y1), x1 = x0 + (ex - x0) * k, y1 = y0 + (ey - y0) * k, col = o.beam[s.color]!, breath = 1 + Math.sin(time * 7 + n) * 0.06;
    for (const [w, a] of [[0.62, 0.07], [0.32, 0.16], [0.14, 0.5], [0.055, 1]] as const) { c.strokeStyle = w < 0.1 ? shade(col, 0.72) : withAlpha(col, a); c.lineWidth = cell * w * breath; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    // Prach ve světle.
    const len = Math.hypot(x1 - x0, y1 - y0); for (let q = 0; q < len / 16; q++) { const p = (grain(q, n) + time * (0.03 + 0.04 * grain(q, n + 5))) % 1, off = (grain(q, n + 9) - 0.5) * cell * 0.3 + Math.sin(time + q) * 2, a = 0.5 * Math.sin(p * Math.PI); c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.arc(x0 + (x1 - x0) * p + (s.y0 !== s.y1 ? off : 0), y0 + (y1 - y0) * p + (s.x0 !== s.x1 ? off : 0), 1.1, 0, 7); c.fill(); }
  });
  c.restore();

  const hit = new Set(segments.map((s) => (Number.isInteger(s.x1) && Number.isInteger(s.y1) ? s.y1 * size + s.x1 : -1)));
  cells.forEach((p, i) => {
    const gx = i % size, gy = Math.floor(i / size), [x, y] = at(gx, gy);
    if (p.kind === 'wall') { block(c, x - cell * 0.42, y - cell * 0.44, cell * 0.84, cell * 0.76, '#566072', { radius: 5, depth: cell * 0.1 }); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - cell * 0.24, y - cell * 0.28); c.lineTo(x + cell * 0.24, y + cell * 0.18); c.moveTo(x + cell * 0.24, y - cell * 0.28); c.lineTo(x - cell * 0.24, y + cell * 0.18); c.stroke(); }
    else if (p.kind === 'emitter') {
      const col = o.beam[p.color]!; c.save(); c.translate(x, y); c.rotate(Math.atan2(DY[p.dir]!, DX[p.dir]!)); block(c, -cell * 0.38, -cell * 0.27, cell * 0.6, cell * 0.5, '#5C6780', { radius: 6, depth: cell * 0.06 }); c.fillStyle = '#2A3142'; c.fillRect(cell * 0.2, -cell * 0.16, cell * 0.14, cell * 0.32); c.fillStyle = col; c.beginPath(); c.arc(-cell * 0.14, 0, cell * 0.11, 0, 7); c.fill(); const q = c.createRadialGradient(cell * 0.34, 0, 0, cell * 0.34, 0, cell * 0.3); q.addColorStop(0, '#FFFFFF'); q.addColorStop(0.3, withAlpha(col, 0.8)); q.addColorStop(1, withAlpha(col, 0)); c.fillStyle = q; c.fillRect(0, -cell * 0.4, cell * 0.7, cell * 0.8); c.restore();
      if (o.letters) label(c, x - (DX[p.dir]! * cell) * 0.14, y - (DY[p.dir]! * cell) * 0.14, cell, p.color);
    } else if (p.kind === 'target') {
      const got = lit.get(i), good = grow >= 1 && got?.has(p.color) === true && got.size === 1, wrong = grow >= 1 && got != null && !good, k = motion.to(`cil${i}`, good ? 1 : 0, 8), col = o.beam[p.color]!, r = cell * 0.27;
      if (k > 0.02) { const R = cell * (0.75 + 0.1 * Math.sin(time * 5)), q = c.createRadialGradient(x, y, 2, x, y, R); q.addColorStop(0, withAlpha(col, 0.85 * k)); q.addColorStop(1, withAlpha(col, 0)); c.fillStyle = q; c.fillRect(x - R, y - R, R * 2, R * 2); }
      c.strokeStyle = '#7B869E'; c.lineWidth = cell * 0.07; c.beginPath(); c.arc(x, y, cell * 0.36, 0, 7); c.stroke();
      // Krystal: šest plošek s různou světlostí.
      for (let n = 0; n < 6; n++) { const a = (n * Math.PI) / 3 - Math.PI / 6 + time * 0.25 * k; c.fillStyle = shade(col, -0.55 + 0.62 * k + 0.22 * Math.cos(a + 2.3)); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(a + Math.PI / 3) * r, y + Math.sin(a + Math.PI / 3) * r); c.fill(); }
      c.fillStyle = `rgba(255,255,255,${0.25 + k * 0.6})`; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.35, r * 0.16, 0, 7); c.fill();
      if (wrong) { c.strokeStyle = '#FF6B6B'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - r * 0.5, y - r * 0.5); c.lineTo(x + r * 0.5, y + r * 0.5); c.moveTo(x + r * 0.5, y - r * 0.5); c.lineTo(x - r * 0.5, y + r * 0.5); c.stroke(); } if (o.letters) label(c, x, y, cell, p.color);
    } else if (p.kind === 'mirror' || p.kind === 'splitter') {
      const glass = p.kind === 'splitter', turn = motion.t(`zrc${i}`), a = (p.slash ? -Math.PI / 4 : Math.PI / 4) - (1 - ease.back(turn)) * (Math.PI / 2), r = cell * 0.35;
      if (i === o.hover) { c.strokeStyle = '#FFE27A'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, cell * 0.42, 0, 7); c.stroke(); }
      c.save(); c.translate(x, y); c.rotate(a); const h = cell * (glass ? 0.15 : 0.1), f = c.createLinearGradient(-r, -h, r, h);
      if (glass) { f.addColorStop(0, 'rgba(200,240,255,0.75)'); f.addColorStop(0.5, 'rgba(120,200,240,0.35)'); f.addColorStop(1, 'rgba(210,245,255,0.7)'); } else { f.addColorStop(0, '#8E9DB8'); f.addColorStop(0.35, '#FFFFFF'); f.addColorStop(0.6, '#AFC0DA'); f.addColorStop(1, '#6E7C97'); }
      c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(-r + 2, -h / 2 + 4, r * 2, h); c.fillStyle = f; c.beginPath(); c.roundRect(-r, -h / 2, r * 2, h, 3); c.fill(); c.strokeStyle = glass ? 'rgba(220,245,255,0.9)' : '#3B4559'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#C98B3C'; for (const s of [-1, 1]) { c.beginPath(); c.roundRect(s * r - cell * 0.045, -h * 0.9, cell * 0.09, h * 1.8, 2); c.fill(); }
      const shine = (time * 0.25 + grain(i, 3)) % 1; if (!glass && shine < 0.25) { c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(-r + shine * 4 * r * 1.8, -h / 2, cell * 0.06, h); } c.restore();
      if (hit.has(i) && grow >= 1) { const q = c.createRadialGradient(x, y, 0, x, y, cell * 0.26); q.addColorStop(0, 'rgba(255,255,255,0.95)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(x - cell * 0.26, y - cell * 0.26, cell * 0.52, cell * 0.52); }
    } else if (p.kind === 'filter') {
      const col = o.beam[p.color]!, r = cell * 0.3, f = c.createLinearGradient(x - r, y - r, x + r, y + r); f.addColorStop(0, withAlpha(shade(col, 0.4), 0.6)); f.addColorStop(1, withAlpha(col, 0.28)); c.fillStyle = f; c.beginPath(); c.roundRect(x - r, y - r, r * 2, r * 2, 7); c.fill(); c.strokeStyle = shade(col, 0.2); c.lineWidth = 3; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(x - r * 0.8, y - r * 0.2); c.lineTo(x - r * 0.2, y - r * 0.8); c.lineTo(x + r * 0.1, y - r * 0.8); c.lineTo(x - r * 0.8, y + r * 0.1); c.fill(); if (o.letters) label(c, x, y, cell, p.color);
    }
  });
}

function label(c: C2D, x: number, y: number, cell: number, color: number): void { c.font = `800 ${Math.round(cell * 0.28)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = '#0B0F17'; c.strokeText('ČZM'[color]!, x, y + 1); c.fillStyle = '#FFFFFF'; c.fillText('ČZM'[color]!, x, y + 1); }
