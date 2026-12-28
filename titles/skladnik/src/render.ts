/** Kresba Skladníka: hala s betonovou podlahou, cihlové zdi, okované bedny a skladník v kšiltovce. */

import { backdrop, cached, ease, grain, shade, withAlpha, type Motion } from '@vevit-games/engine';
import type { SkladnikGame } from '@vevit-games/rules/skladnik';

type C2D = CanvasRenderingContext2D;
export interface Hall { cell: number; ox: number; oy: number }
export interface HallLook extends Hall { time: number; motion: Motion; accent: string; walk: number; path: readonly number[]; stuck: ReadonlySet<number>; push: boolean }

export function drawRoom(c: C2D, w: number, h: number): void { backdrop(c, w, h, { top: '#2B2F38', bottom: '#12141A', light: '#FFDFA8', pattern: 'sum', vignette: 0.45 }); }

/** Pole, kam se dá z místa skladníka dojít; okolí haly se nekreslí jako podlaha. */
const insides = new Map<readonly boolean[], Set<number>>();
function inside(g: SkladnikGame): Set<number> {
  const { map } = g.state; let set = insides.get(map.walls); if (set) return set;
  set = new Set([map.player]); const queue = [map.player];
  while (queue.length) { const i = queue.pop()!; for (const d of [1, -1, map.width, -map.width]) { const j = i + d; if (map.walls[j] === false && !set.has(j)) { set.add(j); queue.push(j); } } }
  if (insides.size > 8) insides.clear(); insides.set(map.walls, set); return set;
}

function crate(c: C2D, x: number, y: number, s: number, ok: boolean): void {
  const lift = s * 0.16;
  cached(c, `bedna:${ok}`, x, y - lift, s, s + lift, (g) => {
    const m = s * 0.07, w = s - m * 2, base = ok ? '#C99B4E' : '#A9713C', iron = ok ? '#F2C94C' : '#59616E';
    g.fillStyle = shade(base, -0.5); g.beginPath(); g.roundRect(m, m + lift, w, w, s * 0.06); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = shade(base, (i % 2 ? 0.02 : 0.12) - 0.02 * i); g.fillRect(m, m + (i * w) / 4, w, w / 4 - 1); g.strokeStyle = 'rgba(60,30,10,0.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(m + w * 0.15, m + (i + 0.4) * (w / 4)); g.bezierCurveTo(m + w * 0.4, m + (i + 0.2) * (w / 4), m + w * 0.6, m + (i + 0.7) * (w / 4), m + w * 0.9, m + (i + 0.45) * (w / 4)); g.stroke(); }
    g.save(); g.translate(s / 2, m + w / 2); g.rotate(Math.PI / 4); g.fillStyle = shade(base, -0.18); g.fillRect(-w * 0.6, -w * 0.075, w * 1.2, w * 0.15); g.fillStyle = 'rgba(255,240,210,0.25)'; g.fillRect(-w * 0.6, -w * 0.075, w * 1.2, 1.5); g.restore();
    g.strokeStyle = shade(base, -0.3); g.lineWidth = s * 0.07; g.strokeRect(m + s * 0.035, m + s * 0.035, w - s * 0.07, w - s * 0.07);
    const q = w * 0.24; for (const [cx, cy, dx, dy] of [[m, m, 1, 1], [m + w, m, -1, 1], [m, m + w, 1, -1], [m + w, m + w, -1, -1]] as const) { g.fillStyle = iron; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + dx * q, cy); g.lineTo(cx + dx * q, cy + dy * q * 0.4); g.lineTo(cx + dx * q * 0.4, cy + dy * q * 0.4); g.lineTo(cx + dx * q * 0.4, cy + dy * q); g.lineTo(cx, cy + dy * q); g.fill(); g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(cx + dx * q * 0.23, cy + dy * q * 0.23, 1.5, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(m, m, w, 1.5);
  });
}

/** Skladník shora: boty se střídají podle ujité dráhy, při tlačení má ruce vpředu. */
function worker(c: C2D, x: number, y: number, s: number, angle: number, step: number, accent: string, push: boolean, time: number): void {
  c.fillStyle = 'rgba(0,0,0,0.38)'; c.beginPath(); c.ellipse(x + s * 0.06, y + s * 0.1, s * 0.33, s * 0.28, 0, 0, 7); c.fill();
  c.save(); c.translate(x, y); c.rotate(angle); const u = s / 100, w = Math.sin(step * Math.PI * 2);
  const oval = (px: number, py: number, rx: number, ry: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.ellipse(px * u, py * u, rx * u, ry * u, 0, 0, 7); c.fill(); };
  oval(4 + w * 15, -13, 13, 7, '#23262E'); oval(4 - w * 15, 13, 13, 7, '#23262E');
  oval(0, 0, 17, 31, shade(accent, -0.3)); oval(-1, -1, 15, 28, accent); c.fillStyle = '#FFD23F'; c.fillRect(-14 * u, -13 * u, 26 * u, 5 * u); c.fillRect(-14 * u, 8 * u, 26 * u, 5 * u);
  const reach = push ? 34 : 14 + w * 5, back = push ? 34 : 14 - w * 5; c.strokeStyle = shade(accent, -0.12); c.lineWidth = 11 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(2 * u, -26 * u); c.lineTo(reach * u, -24 * u); c.moveTo(2 * u, 26 * u); c.lineTo(back * u, 24 * u); c.stroke(); oval(reach + 5, -24, 7, 7, '#F2C7A0'); oval(back + 5, 24, 7, 7, '#F2C7A0');
  const b = 1 + Math.sin(time * 2.4) * 0.015; oval(3, 0, 19 * b, 18 * b, '#8A2F2F'); oval(20, 0, 11, 13, '#6E2323'); oval(1, -2, 15 * b, 14 * b, '#C24141'); oval(-3, -6, 6, 5, 'rgba(255,255,255,0.35)'); c.restore();
}

export function drawLevel(c: C2D, g: SkladnikGame, o: HallLook): void {
  const { map, boxes, player, facing } = g.state, { cell, ox, oy, time, motion } = o, floor = inside(g), at = (i: number): [number, number] => [ox + (i % map.width) * cell, oy + Math.floor(i / map.width) * cell], wall = (i: number): boolean => map.walls[i] === true;
  for (const i of floor) {
    const [x, y] = at(i), n = grain(i, 2); cached(c, `beton:${Math.round(n * 3)}`, x, y, cell, cell, (q) => { q.fillStyle = shade('#7C828C', (Math.round(n * 3) - 1.5) * 0.045); q.fillRect(0, 0, cell, cell); for (let k = 0; k < 16; k++) { q.fillStyle = k % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; q.fillRect(grain(k, n * 9) * cell, grain(k, n * 7 + 1) * cell, 2, 2); } q.strokeStyle = 'rgba(0,0,0,0.2)'; q.strokeRect(0.5, 0.5, cell - 1, cell - 1); q.fillStyle = 'rgba(255,255,255,0.1)'; q.fillRect(1, 1, cell - 2, 1); });
    if (wall(i - map.width)) { const f = c.createLinearGradient(0, y, 0, y + cell * 0.45); f.addColorStop(0, 'rgba(0,0,0,0.42)'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(x, y, cell, cell * 0.45); }
    if (wall(i - 1)) { const f = c.createLinearGradient(x, 0, x + cell * 0.3, 0); f.addColorStop(0, 'rgba(0,0,0,0.35)'); f.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = f; c.fillRect(x, y, cell * 0.3, cell); }
    if (g.isGoal(i)) {
      const on = boxes.includes(i), color = on ? '#5BE08A' : '#FFC83D', p = 0.5 + 0.5 * Math.sin(time * 2.6 + i), mx = x + cell / 2, my = y + cell / 2, q = c.createRadialGradient(mx, my, 2, mx, my, cell * (on ? 1.15 : 0.62)); q.addColorStop(0, withAlpha(color, on ? 0.6 : 0.28 + p * 0.16)); q.addColorStop(1, withAlpha(color, 0)); c.fillStyle = q; c.fillRect(x - cell * 0.65, y - cell * 0.65, cell * 2.3, cell * 2.3);
      c.strokeStyle = withAlpha(color, 0.9); c.lineWidth = Math.max(2, cell * 0.06); const a = cell * 0.13, b = cell * 0.32; c.beginPath(); for (const [cx, cy, dx, dy] of [[x + a, y + a, 1, 1], [x + cell - a, y + a, -1, 1], [x + a, y + cell - a, 1, -1], [x + cell - a, y + cell - a, -1, -1]] as const) { c.moveTo(cx + dx * (b - a), cy); c.lineTo(cx, cy); c.lineTo(cx, cy + dy * (b - a)); } c.stroke();
      c.fillStyle = withAlpha(color, 0.75); c.beginPath(); c.arc(mx, my, cell * 0.07, 0, 7); c.fill();
    }
  }
  o.path.forEach((i, k) => { const [x, y] = at(i); c.fillStyle = withAlpha('#FFFFFF', 0.45); c.beginPath(); c.arc(x + cell / 2, y + cell / 2, k === o.path.length - 1 ? cell * 0.13 : cell * 0.06, 0, 7); c.fill(); });

  // Zdi, bedny a postava po řadách, ať bližší překrývá vzdálenější.
  const px = motion.to('hracX', player % map.width, 17), py = motion.to('hracY', Math.floor(player / map.width), 17), sprites: { y: number; draw: () => void }[] = [];
  boxes.forEach((b, i) => { const x = motion.to(`bx${i}`, b % map.width, 17), y = motion.to(`by${i}`, Math.floor(b / map.width), 17), ok = g.isGoal(b); sprites.push({ y, draw: () => { const sx = ox + x * cell, sy = oy + y * cell, hop = ease.pulse(motion.t(`cil${i}`)) * cell * 0.08; c.fillStyle = 'rgba(0,0,0,0.36)'; c.beginPath(); c.roundRect(sx + cell * 0.14, sy + cell * 0.16, cell * 0.9, cell * 0.88, 4); c.fill(); crate(c, sx, sy - hop, cell, ok); if (o.stuck.has(b)) { c.fillStyle = '#E5484D'; c.strokeStyle = '#FFFFFF'; c.lineWidth = 2; c.beginPath(); c.arc(sx + cell * 0.82, sy + cell * 0.06, cell * 0.16, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#FFFFFF'; c.font = `800 ${Math.round(cell * 0.22)}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', sx + cell * 0.82, sy + cell * 0.07); } } }); });
  const want = [0, Math.PI / 2, Math.PI, -Math.PI / 2][facing]!, was = motion.to('uhel', want, 60); let turn = want; if (Math.abs(was - want) < 3) turn = was; sprites.push({ y: py + 0.01, draw: () => worker(c, ox + (px + 0.5) * cell, oy + (py + 0.42) * cell, cell, turn, (px + py) * 0.75, o.accent, o.push, time) });
  sprites.sort((a, b) => a.y - b.y);
  const rise = cell * 0.24; let next = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x; if (!wall(i)) continue;
      if (![-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => x + dx >= 0 && x + dx < map.width && floor.has(i + dy * map.width + dx)))) continue;
      const front = !wall(i + map.width);
      cached(c, `zed:${front}:${i % 3}`, ox + x * cell, oy + y * cell - rise, cell, cell + rise, (q) => {
        const top = front ? cell : cell + rise; q.fillStyle = shade('#6B4A3C', (i % 3) * 0.03); q.fillRect(0, 0, cell, top); q.fillStyle = 'rgba(255,225,190,0.22)'; q.fillRect(0, 0, cell, 2); q.fillStyle = 'rgba(0,0,0,0.16)'; q.fillRect(cell * 0.08, cell * 0.08, cell * 0.84, cell * 0.84); q.fillStyle = shade('#7A5646', 0.04); q.fillRect(cell * 0.12, cell * 0.12, cell * 0.76, cell * 0.76);
        if (front) { const h = rise / 2; for (let r = 0; r < 2; r++) for (let k = -1; k < 3; k++) { q.fillStyle = shade('#A3553D', (grain(k + 3, r + i) - 0.5) * 0.22 - r * 0.08); q.fillRect(k * (cell / 2) + (r ? cell / 4 : 0) + 0.7, cell + r * h + 0.7, cell / 2 - 1.4, h - 1.4); } }
      });
    }
    while (next < sprites.length && sprites[next]!.y < y + 0.5) sprites[next++]!.draw();
  }
  while (next < sprites.length) sprites[next++]!.draw();
}
