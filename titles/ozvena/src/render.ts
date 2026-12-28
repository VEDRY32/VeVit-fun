/** Kresba Ozvěny: laboratoř času, posuvné dveře, světelné desky a průsvitné ozvěny. */

import { backdrop, block, cached, ease, grain, orb, shade, withAlpha, type Motion } from '@vevit-games/engine';
import { openDoors, type Move, type Ozvena } from '@vevit-games/rules/ozvena';

type C2D = CanvasRenderingContext2D;
export const DOOR_COLORS: Record<string, string> = { A: '#FFC93C', B: '#4DA3FF', C: '#B57BFF', D: '#2FD6C3' };
export const ECHO_COLORS = ['#8FA2FF', '#FF8FC8', '#79EBA0'];

export interface LabLook { cell: number; ox: number; oy: number; time: number; motion: Motion; trails: readonly (readonly { x: number; y: number }[])[]; hover: number; bump: { dx: number; dy: number } }

export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#2A2458', bottom: '#0D0A24', light: '#B7A8FF', pattern: 'mrizka', cell: 40, vignette: 0.5 }); }

/** Postavička badatele v kombinéze; ozvěna je stejná, jen průsvitná. */
function person(c: C2D, x: number, y: number, s: number, color: string, look: number, step: number, echo: boolean, time: number): void {
  const u = s / 100, bob = Math.abs(Math.sin(step * Math.PI)) * 6 * u, leg = Math.sin(step * Math.PI * 2) * 9; c.save(); if (!echo) { c.fillStyle = 'rgba(0,0,0,0.42)'; c.beginPath(); c.ellipse(x + 5 * u, y + 34 * u, 24 * u, 9 * u, 0, 0, 7); c.fill(); }
  c.translate(x, y - bob); if (echo) c.globalAlpha = 0.62 + 0.1 * Math.sin(time * 5 + x);
  const suit = echo ? color : '#E9EDF7'; c.fillStyle = shade(suit, -0.4); c.beginPath(); c.roundRect(-14 * u, (14 + leg * 0.4) * u, 11 * u, 18 * u, 4 * u); c.roundRect(3 * u, (14 - leg * 0.4) * u, 11 * u, 18 * u, 4 * u); c.fill();
  const g = c.createLinearGradient(-20 * u, 0, 20 * u, 0); g.addColorStop(0, shade(suit, 0.25)); g.addColorStop(1, shade(suit, -0.28)); c.fillStyle = g; c.beginPath(); c.roundRect(-19 * u, -10 * u, 38 * u, 32 * u, 12 * u); c.fill(); c.fillStyle = color; c.fillRect(-19 * u, 8 * u, 38 * u, 4 * u);
  c.fillStyle = shade(suit, -0.15); for (const k of [-1, 1]) { c.beginPath(); c.roundRect((k * 22 - 4.5) * u, (-5 + k * leg * 0.3) * u, 9 * u, 21 * u, 4.5 * u); c.fill(); }
  orb(c, 0, -23 * u, 20 * u, suit, 0.2); const vx = look * 6 * u; c.fillStyle = echo ? shade(color, -0.5) : '#1C2350'; c.beginPath(); c.roundRect(-13 * u + vx, -32 * u, 26 * u, 16 * u, 8 * u); c.fill(); c.fillStyle = echo ? '#FFFFFF' : '#7CE7FF'; c.beginPath(); c.roundRect(-9 * u + vx, -28 * u, 6 * u, 7 * u, 3 * u); c.roundRect(3 * u + vx, -28 * u, 6 * u, 7 * u, 3 * u); c.fill(); c.restore();
}

export function drawLab(c: C2D, g: Ozvena, o: LabLook): void {
  const { rows } = g.level, st = g.state, { cell: s, ox, oy, time: t, motion } = o, open = openDoors(rows, [st.player, ...st.echoes.map((e) => e.pos)]), wall = (x: number, y: number): boolean => (rows[y]?.[x] ?? '#') === '#', rise = s * 0.17;
  const find = (ch: string): [number, number] | null => { for (let y = 0; y < rows.length; y++) { const x = rows[y]!.indexOf(ch); if (x >= 0) return [ox + (x + 0.5) * s, oy + (y + 0.5) * s]; } return null; };
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y]!.length; x++) {
    if (wall(x, y)) continue; const px = ox + x * s, py = oy + y * s, ch = rows[y]![x]!, n = Math.round(grain(x, y) * 3);
    cached(c, `lab:${n}`, px, py, s, s, (q) => { const f = q.createLinearGradient(0, 0, s, s); f.addColorStop(0, shade('#565C94', 0.05 + n * 0.025)); f.addColorStop(1, shade('#454A7E', n * 0.02)); q.fillStyle = f; q.fillRect(0, 0, s, s); q.strokeStyle = 'rgba(10,8,40,0.5)'; q.strokeRect(0.5, 0.5, s - 1, s - 1); q.fillStyle = 'rgba(255,255,255,0.14)'; q.fillRect(1, 1, s - 2, 1); q.fillStyle = 'rgba(10,8,40,0.3)'; for (const [a, b] of [[5, 5], [s - 5, 5], [5, s - 5], [s - 5, s - 5]] as const) { q.beginPath(); q.arc(a, b, 1.3, 0, 7); q.fill(); } });
    if (wall(x, y - 1)) { const f = c.createLinearGradient(0, py, 0, py + s * 0.4); f.addColorStop(0, 'rgba(5,3,25,0.5)'); f.addColorStop(1, 'rgba(5,3,25,0)'); c.fillStyle = f; c.fillRect(px, py, s, s * 0.4); }
    if (wall(x - 1, y)) { const f = c.createLinearGradient(px, 0, px + s * 0.28, 0); f.addColorStop(0, 'rgba(5,3,25,0.4)'); f.addColorStop(1, 'rgba(5,3,25,0)'); c.fillStyle = f; c.fillRect(px, py, s * 0.28, s); }
    const mx = px + s / 2, my = py + s / 2;
    if (ch === 'S') { c.strokeStyle = 'rgba(200,210,255,0.45)'; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(mx, my, s * 0.36, 0, 7); c.stroke(); c.setLineDash([]); }
    else if (ch === 'E') { const f = c.createRadialGradient(mx, my, 1, mx, my, s * 1.1); f.addColorStop(0, 'rgba(110,255,170,0.75)'); f.addColorStop(1, 'rgba(110,255,170,0)'); c.fillStyle = f; c.fillRect(px - s * 0.6, py - s * 0.6, s * 2.2, s * 2.2); for (let k = 0; k < 3; k++) { c.strokeStyle = withAlpha('#A8FFCB', 0.9 - k * 0.22); c.lineWidth = 2.5; c.beginPath(); c.arc(mx, my, s * (0.4 - k * 0.11), t * (1.6 + k) + k, t * (1.6 + k) + k + 4.4); c.stroke(); } }
    else if (ch >= 'a' && ch <= 'd') { const id = ch.toUpperCase(), col = DOOR_COLORS[id]!, down = motion.to(`deska${ch}`, open.has(id) ? 1 : 0, 16); if (down > 0.05) { const f = c.createRadialGradient(mx, my, 2, mx, my, s); f.addColorStop(0, withAlpha(col, 0.6 * down)); f.addColorStop(1, withAlpha(col, 0)); c.fillStyle = f; c.fillRect(px - s / 2, py - s / 2, s * 2, s * 2); } c.fillStyle = '#1B1840'; c.beginPath(); c.roundRect(px + s * 0.12, py + s * 0.12, s * 0.76, s * 0.76, 6); c.fill(); block(c, px + s * 0.18, py + s * 0.16 + down * 3, s * 0.64, s * 0.6, shade(col, down > 0.5 ? 0.1 : -0.28), { radius: 5, depth: 5 - Math.round(down * 3) }); sign(c, id, mx, my - 1 + down * 3, s * 0.15, '#17133A'); }
  }
  // Svítící kabel od stlačené desky ke dveřím.
  for (const id of open) { const a = find(id.toLowerCase()), b = find(id); if (!a || !b) continue; c.strokeStyle = withAlpha(DOOR_COLORS[id]!, 0.55); c.lineWidth = 2; c.setLineDash([6, 8]); c.lineDashOffset = -t * 40; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]); }
  st.echoes.forEach((e, k) => { let { x, y } = e.pos; const col = ECHO_COLORS[k % 3]!; for (let i = st.tick; i < Math.min(e.moves.length, st.tick + 5); i++) { const m = e.moves[i]!; x += m === 'R' ? 1 : m === 'L' ? -1 : 0; y += m === 'D' ? 1 : m === 'U' ? -1 : 0; if (wall(x, y)) break; c.fillStyle = withAlpha(col, 0.75 - (i - st.tick) * 0.13); c.beginPath(); c.arc(ox + (x + 0.5) * s + (k - 1) * 4, oy + (y + 0.5) * s, 3.4, 0, 7); c.fill(); } });

  const ents = [st.player, ...st.echoes.map((e) => e.pos)].map((p, k) => ({ k, x: motion.to(`p${k}x`, p.x, 15), y: motion.to(`p${k}y`, p.y, 15) }));
  ents.sort((a, b) => a.y - b.y || b.k - a.k); let next = 0;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y]!.length; x++) {
      const ch = rows[y]![x]!, px = ox + x * s, py = oy + y * s;
      if (ch === '#') { const front = !wall(x, y + 1); cached(c, `labzed:${front}:${(x + y) % 2}`, px, py - rise, s, s + rise, (q) => { const top = front ? s : s + rise, f = q.createLinearGradient(0, 0, s, top); f.addColorStop(0, '#7D83C4'); f.addColorStop(1, '#5A5F9F'); q.fillStyle = f; q.fillRect(0, 0, s, top); q.fillStyle = 'rgba(255,255,255,0.3)'; q.fillRect(0, 0, s, 1.5); q.strokeStyle = 'rgba(25,20,70,0.3)'; q.strokeRect(s * 0.14, s * 0.14, s * 0.72, s * 0.72); if (front) { const d = q.createLinearGradient(0, s, 0, s + rise); d.addColorStop(0, '#3D3F78'); d.addColorStop(1, '#25264F'); q.fillStyle = d; q.fillRect(0, s, s, rise); q.fillStyle = 'rgba(140,220,255,0.65)'; q.fillRect(s * 0.2, s + rise * 0.42, s * 0.6, 1.5); } }); }
      else if (ch >= 'A' && ch <= 'D') { const col = DOOR_COLORS[ch]!, k = motion.to(`dvere${ch}`, open.has(ch) ? 1 : 0, 11), w = (s / 2) * (1 - k * 0.84); for (const side of [0, 1]) { const dx = side ? px + s - w : px; c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(dx + 3, py + 5, w, s); block(c, dx, py - rise * 0.6, w, s + rise * 0.1, shade(col, -0.12), { radius: 3, depth: rise * 0.5 }); } if (k < 0.4) { c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(px + s / 2, py + s * 0.3, s * 0.21, 0, 7); c.fill(); sign(c, ch, px + s / 2, py + s * 0.3, s * 0.13, '#17133A'); } }
    }
    while (next < ents.length && ents[next]!.y < y + 0.5) { const e = ents[next++]!; const col = e.k === 0 ? '#5B8CFF' : ECHO_COLORS[(e.k - 1) % 3]!, trail = o.trails[e.k] ?? []; trail.forEach((p, i) => { c.fillStyle = withAlpha(col, (0.24 * (i + 1)) / trail.length); c.beginPath(); c.arc(ox + (p.x + 0.5) * s, oy + (p.y + 0.6) * s, s * 0.2, 0, 7); c.fill(); }); const hit = e.k === 0 ? ease.pulse(motion.t('naraz')) * 0.16 : 0, target = e.k === 0 ? st.player : st.echoes[e.k - 1]!.pos; person(c, ox + (e.x + 0.5 + o.bump.dx * hit) * s + (e.k ? (e.k - 2) * 3 : 0), oy + (e.y + 0.42 + o.bump.dy * hit) * s, s, col, Math.max(-1, Math.min(1, (target.x - e.x) * 4)), e.x + e.y, e.k > 0, t); }
  }
}

/** Značka dveří: tvar i písmeno, ať se dají poznat bez barev. */
function sign(c: C2D, id: string, x: number, y: number, r: number, color: string): void { c.fillStyle = color; c.font = `800 ${Math.round(r * 2)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(id, x, y + 1); }

export interface Row { x: number; y: number; w: number; h: number; index: number }
/** Časová osa: řádek pro hráče a pro každou ozvěnu, křížek ozvěnu smaže. */
export function drawTimeline(c: C2D, g: Ozvena, x: number, y: number, w: number, rowH: number, time: number, hover: number): Row[] {
  const st = g.state, { loop, echoes } = g.level, tw = (w - 118) / loop, out: Row[] = [], arrow: Record<Move, number> = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2, W: 9 };
  c.fillStyle = 'rgba(8,6,30,0.6)'; c.beginPath(); c.roundRect(x - 8, y - 6, w + 16, rowH * (echoes + 1) + 10, 10); c.fill();
  for (let r = 0; r <= echoes; r++) {
    const echo = r > 0 ? st.echoes[r - 1] : null, moves = r === 0 ? st.moves : echo?.moves ?? [], col = r === 0 ? '#DDE6FF' : ECHO_COLORS[(r - 1) % 3]!, ry = y + r * rowH, on = r === 0 || echo; c.font = '600 12px Inter, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = on ? col : 'rgba(200,205,240,0.35)'; c.fillText(r === 0 ? 'Ty' : `Ozvěna ${r}`, x, ry + rowH / 2);
    for (let i = 0; i < loop; i++) { const bx = x + 78 + i * tw, by = ry + 2, bh = rowH - 4, m = moves[i]; c.fillStyle = m ? withAlpha(col, i < st.tick ? 0.95 : 0.5) : 'rgba(255,255,255,0.08)'; c.beginPath(); c.roundRect(bx + 1, by, tw - 2, bh, 3); c.fill(); if (!m) continue; c.save(); c.translate(bx + tw / 2, by + bh / 2); c.fillStyle = '#17133A'; if (m === 'W') { c.beginPath(); c.arc(0, 0, 2, 0, 7); c.fill(); } else { c.rotate(arrow[m]); c.beginPath(); c.moveTo(4, 0); c.lineTo(-3, -3.6); c.lineTo(-3, 3.6); c.fill(); } c.restore(); }
    if (echo) { const row = { x: x + w - 32, y: ry, w: 34, h: rowH, index: r - 1 }; out.push(row); c.strokeStyle = hover === r - 1 ? '#FF7A8A' : 'rgba(255,255,255,0.6)'; c.lineWidth = 2; const q = 4, cx = row.x + 17, cy = ry + rowH / 2; c.beginPath(); c.moveTo(cx - q, cy - q); c.lineTo(cx + q, cy + q); c.moveTo(cx + q, cy - q); c.lineTo(cx - q, cy + q); c.stroke(); }
  }
  const hx = x + 78 + st.tick * tw, hot = st.tick > loop - 3; c.strokeStyle = hot ? `rgba(255,110,120,${0.7 + 0.3 * Math.sin(time * 10)})` : '#FFFFFF'; c.lineWidth = 2; c.beginPath(); c.moveTo(hx, y - 4); c.lineTo(hx, y + rowH * (echoes + 1) + 2); c.stroke(); return out;
}
