/** Kresba Mostů: moře s vlnkami, ostrovy s pláží a prkenné mosty. */

import { backdrop, boardFrame, cached, createLayer, ease, grain, shade, withAlpha, type Layer, type Motion } from '@vevit-games/engine';
import type { MostyGame } from '@vevit-games/rules/mosty';

type C2D = CanvasRenderingContext2D;
export interface SeaLook { bx: number; by: number; board: number; time: number; motion: Motion; from: number; to: number; blocked: number; hover: number; accent: string }

export function geometry(g: MostyGame, o: { bx: number; by: number; board: number }): { cell: number; pos: (i: number) => [number, number] } {
  const cell = o.board / g.puzzle.width; return { cell, pos: (i) => [o.bx + (g.puzzle.islands[i]!.x + 0.5) * cell, o.by + (g.puzzle.islands[i]!.y + 0.5) * cell] };
}
export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#1F4F6B', bottom: '#0B2436', light: '#CDEFFF', vignette: 0.35 }); }

/** Obrys ostrova: kruh lehce rozhozený podle čísla ostrova. */
function blob(c: C2D, r: number, seed: number): void { c.beginPath(); for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, q = r * (1 + 0.045 * Math.sin(a * 3 + seed) + 0.03 * Math.sin(a * 5 + seed * 2)); if (k === 0) c.moveTo(Math.cos(a) * q, Math.sin(a) * q); else c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }

function island(c: C2D, x: number, y: number, cell: number, seed: number): void {
  const s = cell * 1.1;
  cached(c, `ostrov:${seed}`, x - s / 2, y - s / 2, s, s, (g) => {
    g.translate(s / 2, s / 2); g.fillStyle = 'rgba(150,230,235,0.35)'; blob(g, cell * 0.49, seed); g.fill(); g.fillStyle = 'rgba(0,20,35,0.35)'; g.save(); g.translate(cell * 0.03, cell * 0.06); blob(g, cell * 0.43, seed); g.fill(); g.restore();
    const sand = g.createLinearGradient(-cell * 0.3, -cell * 0.4, cell * 0.3, cell * 0.4); sand.addColorStop(0, '#FFEFC2'); sand.addColorStop(1, '#D3AC67'); g.fillStyle = sand; blob(g, cell * 0.42, seed); g.fill();
    const grass = g.createRadialGradient(-cell * 0.1, -cell * 0.13, 1, 0, 0, cell * 0.36); grass.addColorStop(0, '#A4DB6C'); grass.addColorStop(1, '#4E9A46'); g.fillStyle = grass; blob(g, cell * 0.335, seed + 1); g.fill();
    // Keř a kámen na okraji.
    const a = seed * 2.4; for (const [d, r, color] of [[0, 0.075, '#2F7A3A'], [0.42, 0.055, '#3B8F45'], [2.9, 0.045, '#9AA3A8']] as const) { const px = Math.cos(a + d) * cell * 0.31, py = Math.sin(a + d) * cell * 0.31; g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(px + 1.5, py + 2, cell * r, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(px, py, cell * r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(px - cell * r * 0.3, py - cell * r * 0.35, cell * r * 0.45, 0, 7); g.fill(); }
  });
}

/** Jeden most: prkna napříč, trámy po stranách, dole tmavý odraz ve vodě. */
function bridge(c: C2D, x0: number, y0: number, x1: number, y1: number, w: number, k: number, ghost: string | null): void {
  const len = Math.hypot(x1 - x0, y1 - y0) * k; c.save(); c.translate(x0, y0); c.rotate(Math.atan2(y1 - y0, x1 - x0));
  if (ghost) { c.fillStyle = withAlpha(ghost, 0.45); c.beginPath(); c.roundRect(0, -w / 2, len, w, 3); c.fill(); c.strokeStyle = ghost; c.lineWidth = 1.5; c.setLineDash([5, 4]); c.stroke(); c.restore(); return; }
  const plank = Math.max(4, w * 0.42), n = Math.max(1, Math.round(len / plank)), step = len / n;
  for (let i = 0; i < n; i++) { c.fillStyle = shade('#B9834B', (grain(i, 3) - 0.5) * 0.25); c.fillRect(i * step, -w / 2, step - 1, w); c.fillStyle = 'rgba(255,240,205,0.35)'; c.fillRect(i * step, -w / 2, 1, w); }
  c.fillStyle = '#7A4F28'; c.fillRect(0, -w / 2 - 1.5, len, 2.5); c.fillRect(0, w / 2 - 1, len, 2.5); c.fillStyle = '#5B3A1C'; for (let i = 0; i <= n; i += 4) { c.beginPath(); c.arc(i * step, -w / 2, 2.2, 0, 7); c.arc(i * step, w / 2, 2.2, 0, 7); c.fill(); }
  c.restore();
}

let sea: { size: number; layer: Layer } | null = null;

export function drawBoard(c: C2D, g: MostyGame, o: SeaLook): void {
  const { cell, pos } = geometry(g, o), { bx, by, board, time, motion } = o;
  boardFrame(c, bx, by, board, board, 10, '#7A5636');
  if (!sea || sea.size !== board) sea = { size: board, layer: createLayer(board, board) };
  sea.layer.draw(c, 'more', (q) => { const f = q.createRadialGradient(board * 0.35, board * 0.3, 10, board / 2, board / 2, board * 0.8); f.addColorStop(0, '#38A3C4'); f.addColorStop(0.6, '#1F7DA6'); f.addColorStop(1, '#135A80'); q.fillStyle = f; q.fillRect(0, 0, board, board); for (let i = 0; i < 26; i++) { q.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,30,60,0.06)'; q.beginPath(); q.ellipse(grain(i, 1) * board, grain(i, 2) * board, 30 + grain(i, 3) * 70, 12 + grain(i, 4) * 26, 0, 0, 7); q.fill(); } }, bx, by);
  c.save(); c.beginPath(); c.rect(bx, by, board, board); c.clip();
  // Vlnky pomalu plynou, na okrajích mizí.
  c.lineWidth = 1.6; c.lineCap = 'round'; for (let i = 0; i < 46; i++) { const p = (time * 0.12 + grain(i, 9)) % 1, x = bx + grain(i, 5) * board + p * 26, y = by + grain(i, 6) * board; c.strokeStyle = `rgba(225,248,255,${0.34 * Math.sin(p * Math.PI)})`; c.beginPath(); c.arc(x, y + 6, 8, Math.PI * 1.22, Math.PI * 1.78); c.arc(x + 11, y + 6, 8, Math.PI * 1.22, Math.PI * 1.78); c.stroke(); }
  // Pěna u břehu.
  g.puzzle.islands.forEach((_, i) => { const [x, y] = pos(i), p = (time * 0.35 + grain(i, 8)) % 1; c.save(); c.translate(x, y); c.strokeStyle = `rgba(255,255,255,${0.5 * (1 - p)})`; c.lineWidth = 2; blob(c, cell * (0.43 + p * 0.11), i % 12); c.stroke(); c.restore(); });
  const ends = (k: number): [number, number, number, number] => { const e = g.puzzle.edges[k]!, [ax, ay] = pos(e.a), [px, py] = pos(e.b), r = cell * 0.3; return e.horizontal ? [ax + r, ay, px - r, py] : [ax, ay + r, px, py - r]; };
  const lanes = (n: number): number[] => (n === 2 ? [-cell * 0.12, cell * 0.12] : n === 1 ? [0] : []);
  const each = (k: number, n: number, draw: (x0: number, y0: number, x1: number, y1: number, lane: number) => void): void => { const [x0, y0, x1, y1] = ends(k), h = g.puzzle.edges[k]!.horizontal; lanes(n).forEach((d, i) => { draw(x0 + (h ? 0 : d), y0 + (h ? d : 0), x1 + (h ? 0 : d), y1 + (h ? d : 0), i); }); };
  const w = cell * 0.17;
  g.puzzle.edges.forEach((_, k) => each(k, g.counts[k]!, (x0, y0, x1, y1) => { const s = 3 + cell * 0.07, wob = Math.sin(time * 2 + k) * 1.2; c.strokeStyle = 'rgba(4,34,54,0.42)'; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x0 + s, y0 + s + wob); c.lineTo(x1 + s, y1 + s + wob); c.stroke(); }));
  g.puzzle.edges.forEach((e, k) => { const t = motion.t(`most${k}`); if (k === o.blocked && t < 1) { c.save(); c.translate(e.horizontal ? 0 : Math.sin(t * 30) * 3 * (1 - t), e.horizontal ? Math.sin(t * 30) * 3 * (1 - t) : 0); } each(k, g.counts[k]!, (x0, y0, x1, y1, i) => bridge(c, x0, y0, x1, y1, w, i === g.counts[k]! - 1 && k !== o.blocked ? ease.out(t) : 1, null)); if (k === o.blocked && t < 1) { each(k, g.counts[k]!, (x0, y0, x1, y1) => { c.strokeStyle = `rgba(255,70,70,${0.8 * (1 - t)})`; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }); c.restore(); } });
  // Náhled mostu, který by tah postavil.
  if (o.from >= 0 && o.to >= 0) { const k = g.puzzle.edges.findIndex((e) => (e.a === o.from && e.b === o.to) || (e.b === o.from && e.a === o.to)); if (k >= 0) { const n = (g.counts[k]! + 1) % 3; if (n === 0) each(k, 2, (x0, y0, x1, y1) => bridge(c, x0, y0, x1, y1, w, 1, '#FF6B6B')); else each(k, n, (x0, y0, x1, y1) => bridge(c, x0, y0, x1, y1, w, 1, g.blocker(o.from, o.to) >= 0 ? '#FF6B6B' : '#FFF3C4')); } }
  g.puzzle.islands.forEach((p, i) => {
    const [x, y] = pos(i), have = g.bridgesAt(i), full = have === p.need, over = have > p.need, pop = ease.pulse(motion.t(`hotovo${i}`));
    island(c, x, y, cell, i % 12); const r = cell * 0.215 * (1 + pop * 0.25), color = full ? '#2FA85A' : over ? '#E5484D' : '#FFF7E2';
    if (i === o.from || i === o.to || i === o.hover) { c.strokeStyle = i === o.hover ? 'rgba(255,255,255,0.7)' : '#FFE27A'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, cell * 0.41, 0, 7); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 1.5, y + 2.5, r, 0, 7); c.fill(); c.fillStyle = color;
    // Přebytek má i jiný tvar, ne jen barvu.
    c.beginPath(); if (over) { for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; c.lineTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12); } c.closePath(); } else c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = shade(color, -0.35); c.lineWidth = 1.5; c.stroke();
    c.fillStyle = full || over ? '#FFFFFF' : '#3B2A12'; c.font = `800 ${Math.round(cell * 0.3)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(p.need), x, y + 1);
    if (over) { c.font = `800 ${Math.round(cell * 0.17)}px Inter, system-ui, sans-serif`; c.fillStyle = '#FFE1E1'; c.strokeStyle = '#7A1418'; c.lineWidth = 3; c.strokeText(`+${have - p.need}`, x + cell * 0.3, y - cell * 0.27); c.fillText(`+${have - p.need}`, x + cell * 0.3, y - cell * 0.27); }
    // Hotový ostrov vztyčí vlajku.
    const up = motion.to(`vlajka${i}`, full ? 1 : 0, 9); if (up > 0.05) { const fx = x + cell * 0.2, fy = y - cell * 0.1, h = cell * 0.34 * up; c.strokeStyle = '#F4F1E6'; c.lineWidth = 2; c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy - h); c.stroke(); c.fillStyle = '#FFCE3A'; c.beginPath(); c.moveTo(fx, fy - h); c.quadraticCurveTo(fx + cell * 0.1, fy - h - 2 + Math.sin(time * 5 + i) * 2, fx + cell * 0.2, fy - h + cell * 0.06); c.lineTo(fx, fy - h + cell * 0.13); c.fill(); }
  });
  c.restore();
}
