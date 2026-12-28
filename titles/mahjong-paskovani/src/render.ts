/** Kresba Mahjongu: herní plátno, slonovinové kameny s bambusovým hřbetem a rytými motivy. */

import { backdrop, cached, ease, grain, shade, withAlpha, type Motion } from '@vevit-games/engine';
import type { MahjongGame, Tile } from '@vevit-games/rules/mahjong-paskovani';

type C2D = CanvasRenderingContext2D;
export const HW = 20, HH = 26, OX = 40, OY = 72, DEPTH = 6;
const RED = '#C8322F', GREEN = '#1F8A4C', BLUE = '#2456B8', INK = '#26303F';

export function tileRect(t: Tile): [number, number, number, number] { return [OX + t.x * HW - t.z * DEPTH, OY + t.y * HH - t.z * DEPTH, HW * 2 - 2, HH * 2 - 2]; }
export function drawTable(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#1F6B4A', bottom: '#0A3324', light: '#D8FFE6', pattern: 'sum', vignette: 0.45 }); }

/** Kruhy: mince s prstencem. */
function coin(c: C2D, x: number, y: number, r: number, color: string): void { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = '#FFFBEF'; c.beginPath(); c.arc(x, y, r * 0.66, 0, 7); c.fill(); c.fillStyle = color; c.beginPath(); c.arc(x, y, r * 0.36, 0, 7); c.fill(); }
/** Bambusová hůlka s kolínky. */
function bamboo(c: C2D, x: number, y: number, w: number, h: number, color: string): void { c.fillStyle = color; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, w / 2); c.fill(); c.fillStyle = shade(color, 0.5); c.fillRect(x - w * 0.2, y - h * 0.36, w * 0.18, h * 0.72); c.fillStyle = shade(color, -0.35); c.fillRect(x - w * 0.62, y - 1, w * 1.24, 2); }

function face(c: C2D, type: number, w: number, h: number): void {
  const cx = w / 2, cy = h / 2;
  if (type < 18) {
    const n = (type % 9) + 1, cols = n === 1 ? 1 : n <= 4 || n === 6 || n === 8 ? 2 : 3, rows: Record<number, number[]> = { 1: [1], 2: [1, 1], 3: [1, 1, 1], 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2], 8: [2, 2, 2, 2], 9: [3, 3, 3] }, list = rows[n]!;
    list.forEach((count, r) => { for (let k = 0; k < count; k++) { const x = cx + (k - (count - 1) / 2) * (count === 3 || cols === 3 ? w * 0.27 : w * 0.38), y = cy + (r - (list.length - 1) / 2) * h * (list.length === 4 ? 0.215 : 0.28), color = [RED, GREEN, BLUE][(r + (type < 9 ? k : 1)) % 3]!; if (type < 9) coin(c, x, y, n === 1 ? w * 0.3 : w * (n > 6 ? 0.115 : 0.14), n === 1 ? RED : color); else bamboo(c, x, y, w * (n === 1 ? 0.2 : 0.11), h * (n === 1 ? 0.62 : list.length === 4 ? 0.19 : 0.25), n === 1 ? GREEN : color === RED ? RED : GREEN); } });
  } else if (type < 27) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${Math.round(h * 0.46)}px Georgia, serif`; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText(String(type - 17), cx + 0.8, h * 0.39 + 0.8); c.fillStyle = BLUE; c.fillText(String(type - 17), cx, h * 0.39);
    c.strokeStyle = RED; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.24, h * 0.76); c.quadraticCurveTo(cx, h * 0.66, w * 0.76, h * 0.76); c.moveTo(w * 0.34, h * 0.85); c.quadraticCurveTo(cx, h * 0.78, w * 0.66, h * 0.85); c.stroke();
  } else {
    const k = type - 27, r = w * 0.29; c.save(); c.translate(cx, cy);
    if (k === 0) { c.strokeStyle = '#D98A12'; c.lineWidth = 2.5; for (let n = 0; n < 8; n++) { const a = (n * Math.PI) / 4; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); c.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); c.stroke(); } c.fillStyle = '#F2B12B'; c.beginPath(); c.arc(0, 0, r * 0.65, 0, 7); c.fill(); c.stroke(); }
    else if (k === 1) { c.fillStyle = '#5B46B5'; c.beginPath(); c.arc(0, 0, r, 0.6, 5.2); c.arc(r * 0.42, -r * 0.1, r * 0.78, 4.9, 0.9, true); c.fill(); }
    else if (k === 2) { c.fillStyle = '#C98A00'; c.beginPath(); for (let n = 0; n < 10; n++) { const a = -Math.PI / 2 + (n * Math.PI) / 5, q = n % 2 ? r * 0.48 : r * 1.15; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); }
    else if (k === 3) { c.fillStyle = GREEN; for (const [x, y] of [[0, -0.5], [-0.5, 0.15], [0.5, 0.15]] as const) { c.beginPath(); c.arc(x * r, y * r, r * 0.48, 0, 7); c.fill(); } c.fillRect(-1.5, 0, 3, r * 1.1); }
    else if (k === 4) { c.fillStyle = RED; c.beginPath(); c.moveTo(0, -r * 1.25); c.lineTo(r * 0.85, 0); c.lineTo(0, r * 1.25); c.lineTo(-r * 0.85, 0); c.fill(); }
    else if (k === 5) { c.fillStyle = '#D6336C'; for (let n = 0; n < 5; n++) { const a = -Math.PI / 2 + (n * Math.PI * 2) / 5; c.beginPath(); c.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.42, 0, 7); c.fill(); } c.fillStyle = '#FFD23F'; c.beginPath(); c.arc(0, 0, r * 0.3, 0, 7); c.fill(); }
    else { c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-r * 0.8, -r * 1.15, r * 1.6, r * 2.3); c.lineWidth = 1.2; c.strokeRect(-r * 0.5, -r * 0.85, r, r * 1.7); }
    c.restore();
  }
}

/** Kámen o dvou vrstvách: bambusový spodek a slonovinový vršek. */
function tile(c: C2D, type: number, x: number, y: number, w: number, h: number, state: 'volny' | 'kryty' | 'vybrany'): void {
  cached(c, `mj:${type}:${state}`, x, y, w + DEPTH, h + DEPTH, (g) => {
    const dim = state === 'kryty' ? -0.2 : 0; for (let d = DEPTH; d > 0; d--) { g.fillStyle = d > DEPTH / 2 ? shade('#3E9A5B', dim - 0.15 + (DEPTH - d) * 0.03) : shade('#D9CDAF', dim - 0.06 * d); g.beginPath(); g.roundRect(d, d, w, h, 6); g.fill(); }
    const f = g.createLinearGradient(0, 0, w, h), base = state === 'vybrany' ? '#FFE9A3' : '#FBF6E6'; f.addColorStop(0, shade(base, dim + 0.3)); f.addColorStop(0.5, shade(base, dim)); f.addColorStop(1, shade(base, dim - 0.1)); g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, w, h, 6); g.fill();
    g.save(); if (state === 'kryty') g.globalAlpha = 0.72; face(g, type, w, h); g.restore(); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1, h - 6); g.lineTo(1, 6); g.quadraticCurveTo(1, 1, 6, 1); g.lineTo(w - 6, 1); g.stroke(); g.strokeStyle = 'rgba(70,55,25,0.35)'; g.lineWidth = 1; g.beginPath(); g.roundRect(0.5, 0.5, w - 1, h - 1, 6); g.stroke();
  });
}

export interface PileLook { selected: number; hover: number; hint: readonly number[]; time: number; motion: Motion; gone: readonly { tile: Tile; at: number }[] }

export function drawPile(c: C2D, g: MahjongGame, o: PileLook): void {
  const { motion, time } = o, order = g.tiles.map((_, i) => i).filter((i) => !g.tiles[i]!.removed).sort((a, b) => g.tiles[a]!.z - g.tiles[b]!.z || g.tiles[a]!.y - g.tiles[b]!.y || g.tiles[a]!.x - g.tiles[b]!.x), mix = motion.t('michani');
  let level = -1;
  for (const i of order) {
    const t = g.tiles[i]!, [x, y, w, h] = tileRect(t);
    // Stín celé vrstvy se kreslí před jejími kameny, takže padá jen na nižší patro.
    if (t.z !== level) { level = t.z; c.fillStyle = `rgba(0,20,10,${level === 0 ? 0.42 : 0.34})`; for (const j of order) { const q = g.tiles[j]!; if (q.z !== level) continue; const [a, b, qw, qh] = tileRect(q), s = level === 0 ? 14 : 11; c.beginPath(); c.roundRect(a + s, b + s, qw, qh, 7); c.fill(); } }
    const free = g.free(i), lift = motion.to(`zdvih${i}`, i === o.selected ? 7 : i === o.hover && free ? 3 : 0, 16), hop = mix < 1 ? Math.sin(Math.min(1, Math.max(0, mix * 1.6 - grain(i, 4) * 0.6)) * Math.PI) : 0, dx = x - lift * 0.5 + hop * (grain(i, 1) - 0.5) * 60, dy = y - lift - hop * (18 + grain(i, 2) * 40);
    if (lift > 1) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.roundRect(x + 5 + lift, y + 5 + lift, w, h, 6); c.fill(); }
    tile(c, t.type, dx, dy, w, h, i === o.selected ? 'vybrany' : free ? 'volny' : 'kryty');
    if (o.hint.includes(i) || i === o.selected || (i === o.hover && free)) { const color = o.hint.includes(i) ? '#35E07F' : '#FFC53D'; c.strokeStyle = withAlpha(color, i === o.hover && i !== o.selected && !o.hint.includes(i) ? 0.7 : 0.75 + 0.25 * Math.sin(time * 7)); c.lineWidth = 3; c.beginPath(); c.roundRect(dx, dy, w, h, 6); c.stroke(); }
  }
  // Odebrané kameny se zvednou a zmizí.
  for (const { tile: t, at } of o.gone) { const k = Math.min(1, (time - at) / 0.42), [x, y, w, h] = tileRect(t); if (k >= 1) continue; const e = ease.out(k); c.save(); c.globalAlpha = 1 - k * k; c.translate(x + w / 2, y + h / 2 - e * 46); c.scale(1 + e * 0.25, 1 + e * 0.25); tile(c, t.type, -w / 2, -h / 2, w, h, 'vybrany'); c.restore(); }
}
