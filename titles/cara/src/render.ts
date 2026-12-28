/** Kresba Čáry: stránka sešitu, tužkové tahy, dřevěná pravítka, připínáčky a drátěný košík. */

import { cached, createLayer, grain, groundShadow, orb, shade, withAlpha, type Layer } from '@vevit-games/engine';
import { BALL_R, goalSegments, W, H, type createCara, type Seg } from '@vevit-games/rules/cara';

type C2D = CanvasRenderingContext2D;
type Game = ReturnType<typeof createCara>;

function paper(c: C2D): void {
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#FFFDF4'); g.addColorStop(1, '#F1E8D2'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) { c.fillStyle = i % 2 ? 'rgba(120,90,40,0.05)' : 'rgba(255,255,255,0.5)'; c.fillRect(grain(i, 1) * W, grain(i, 2) * H, 2, 1); }
  c.strokeStyle = 'rgba(70,130,200,0.17)'; c.lineWidth = 1; c.beginPath(); for (let y = 20; y < H; y += 20) { c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); } for (let x = 20; x < W; x += 20) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); } c.stroke();
  c.strokeStyle = 'rgba(220,70,70,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(24, 0); c.lineTo(24, H); c.stroke();
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.65); v.addColorStop(0, 'rgba(90,60,20,0)'); v.addColorStop(1, 'rgba(90,60,20,0.16)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
}

/** Pomocník: kreslí v soustavě podél úsečky (x po délce, y kolmo). */
function onLine(c: C2D, s: Seg, draw: (len: number) => void): void { c.save(); c.translate(s[0], s[1]); c.rotate(Math.atan2(s[3] - s[1], s[2] - s[0])); draw(Math.hypot(s[2] - s[0], s[3] - s[1])); c.restore(); }

function ruler(c: C2D, s: Seg): void {
  c.fillStyle = 'rgba(80,50,10,0.25)'; c.save(); c.translate(4, 6); onLine(c, s, (l) => { c.beginPath(); c.roundRect(-4, -4, l + 8, 9, 4); c.fill(); }); c.restore();
  onLine(c, s, (l) => { const g = c.createLinearGradient(0, -5, 0, 5); g.addColorStop(0, '#F3C980'); g.addColorStop(0.5, '#D49A4C'); g.addColorStop(1, '#93602A'); c.fillStyle = g; c.beginPath(); c.roundRect(-4, -4.5, l + 8, 9, 4); c.fill(); c.strokeStyle = 'rgba(70,40,10,0.65)'; c.lineWidth = 1; c.beginPath(); for (let x = 4; x < l; x += 8) { c.moveTo(x, -4); c.lineTo(x, x % 40 < 8 ? 2 : -1); } c.stroke(); });
}

/** Tah tužkou: víc tenkých čar s kolísavou šířkou a zrnem grafitu. */
export function pencil(c: C2D, pts: readonly (readonly [number, number])[], seed: number, alpha = 1): void {
  if (pts.length < 2) return; c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = `rgba(60,40,10,${0.16 * alpha})`; c.lineWidth = 6; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + 2, y + 3) : c.moveTo(x + 2, y + 3))); c.stroke();
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!, edge = Math.min(1, i / 3, (pts.length - i) / 2); c.strokeStyle = `rgba(44,62,120,${alpha})`; c.lineWidth = (4.6 + grain(i, seed) * 1.8) * (0.55 + 0.45 * edge); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!; c.strokeStyle = `rgba(150,170,225,${0.55 * alpha})`; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x0 + grain(i, 5) * 2 - 1.8, y0 - 1.4); c.lineTo(x1 + grain(i, 6) * 2 - 1.8, y1 - 1.4); c.stroke(); }
}

function fixed(c: C2D, g: Game): void {
  const L = g.level;
  for (const [x, y, w, h] of L.noDraw ?? []) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = 'rgba(225,70,70,0.07)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(215,60,60,0.22)'; c.lineWidth = 2; c.beginPath(); for (let k = -h; k < w; k += 16) { c.moveTo(x + k, y + h); c.lineTo(x + k + h, y); } c.stroke(); c.restore(); c.strokeStyle = 'rgba(200,50,50,0.55)'; c.lineWidth = 1.5; c.setLineDash([7, 5]); c.strokeRect(x, y, w, h); c.setLineDash([]); c.fillStyle = 'rgba(180,40,40,0.75)'; c.font = '600 12px Inter, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('tady nekresli', x + 8, y + 17); }
  for (const s of L.walls) ruler(c, s);
  for (const s of L.spikes ?? []) { c.fillStyle = 'rgba(80,50,10,0.2)'; c.save(); c.translate(3, 5); onLine(c, s, (l) => c.fillRect(0, -3, l, 6)); c.restore(); onLine(c, s, (l) => { c.fillStyle = '#7C2430'; c.beginPath(); c.roundRect(-3, -3, l + 6, 7, 3); c.fill(); const n = Math.floor(l / 13); for (let k = 0; k < n; k++) { const x = ((k + 0.5) * l) / n, f = c.createLinearGradient(x - 5, 0, x + 5, 0); f.addColorStop(0, '#FFFFFF'); f.addColorStop(0.45, '#C6CEDA'); f.addColorStop(1, '#69758A'); c.fillStyle = f; c.beginPath(); c.moveTo(x - 5, -2); c.lineTo(x, -15); c.lineTo(x + 5, -2); c.fill(); c.fillStyle = '#E03E4C'; c.beginPath(); c.moveTo(x - 1.6, -10.8); c.lineTo(x, -15); c.lineTo(x + 1.6, -10.8); c.fill(); } }); }
}

/** Odrazník: guma napnutá mezi dvěma špendlíky, po nárazu se rozkmitá. */
function band(c: C2D, s: Seg, kick: number, time: number): void {
  onLine(c, s, (l) => { const q = Math.sin(time * 55) * 9 * kick; for (const [w, color, dy] of [[11, 'rgba(80,50,10,0.2)', 5], [10, '#6D3FB8', 0], [6, '#A277EE', -1], [1.6, '#E6D8FF', -3]] as const) { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, dy); c.quadraticCurveTo(l / 2, dy + q, l, dy); c.stroke(); } for (const x of [0, l]) orb(c, x, 0, 8, '#F4B63D'); });
}

/** Zadní, nebo přední stěna drátěného košíku. */
function basket(c: C2D, goal: Game['level']['goal'], front: boolean, glow: number): void {
  const [x, y, w] = goal, top = y - 44;
  if (!front) { groundShadow(c, x + w / 2 + 5, y + 6, w * 0.55, 7); const g = c.createRadialGradient(x + w / 2, y - 20, 4, x + w / 2, y - 20, w * 0.8); g.addColorStop(0, withAlpha('#4ADE80', 0.3 + glow * 0.4)); g.addColorStop(1, withAlpha('#4ADE80', 0)); c.fillStyle = g; c.fillRect(x - w * 0.4, y - w, w * 1.8, w * 1.4); c.fillStyle = 'rgba(21,110,60,0.22)'; c.fillRect(x, top, w, 44); }
  c.strokeStyle = front ? 'rgba(28,140,78,0.75)' : 'rgba(20,90,52,0.5)'; c.lineWidth = 1.6; c.beginPath(); const n = Math.round(w / 12); for (let k = -3; k <= n; k++) { const q = x + (k * w) / n, d = front ? 26 : -26; const x0 = Math.max(x, Math.min(x + w, q)), x1 = Math.max(x, Math.min(x + w, q + d)); c.moveTo(x0, top); c.lineTo(x1, y); } c.stroke();
  if (front) { c.lineCap = 'round'; for (const [lw, color] of [[8, '#0F6B3A'], [5, '#2FB56C'], [1.5, '#B7F3CF']] as const) { c.strokeStyle = color; c.lineWidth = lw; for (const s of goalSegments(goal)) { c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke(); } } for (const q of [x, x + w]) orb(c, q, top, 5, '#2FB56C'); }
}

let base: Layer | null = null, ink: Layer | null = null;

export interface PageLook { ball?: { x: number; y: number; rot: number }; trail?: readonly { x: number; y: number }[]; last?: readonly { x: number; y: number }[]; kick?: number; glow?: number }

export function drawPage(c: C2D, g: Game, t: number, o: PageLook = {}): void {
  base ??= createLayer(W, H); ink ??= createLayer(W, H); const s = g.state;
  base.draw(c, `list${s.level}`, (q) => { paper(q); fixed(q, g); });
  if (o.last && !s.running) { c.fillStyle = 'rgba(120,110,90,0.4)'; for (let i = 0; i < o.last.length; i += 4) { c.beginPath(); c.arc(o.last[i]!.x, o.last[i]!.y, 2, 0, 7); c.fill(); } }
  basket(c, g.level.goal, false, o.glow ?? 0);
  ink.draw(c, `${s.level}:${s.lines.length}:${s.ink}`, (q) => s.lines.forEach((line, n) => { let pts: [number, number][] = []; line.forEach((e, i) => { const p = line[i - 1]; if (!p || p[2] !== e[0] || p[3] !== e[1]) { pencil(q, pts, n); pts = [[e[0], e[1]]]; } pts.push([e[2], e[3]]); }); pencil(q, pts, n); }));
  for (const b of g.level.bumpers ?? []) band(c, b, o.kick ?? 0, t);
  o.trail?.forEach((p, i, all) => { const k = (i + 1) / all.length; c.fillStyle = withAlpha('#F08A2B', 0.24 * k); c.beginPath(); c.arc(p.x, p.y, BALL_R * k * 0.85, 0, 7); c.fill(); });
  const b = o.ball ?? s.ball; c.fillStyle = 'rgba(80,50,10,0.24)'; c.beginPath(); c.ellipse(b.x + 5, b.y + 8, BALL_R, BALL_R * 0.92, 0, 0, 7); c.fill();
  orb(c, b.x, b.y, BALL_R, '#F28A2C', 0.3); c.save(); c.translate(b.x, b.y); c.beginPath(); c.arc(0, 0, BALL_R - 0.8, 0, 7); c.clip(); c.rotate(b.rot); c.strokeStyle = 'rgba(110,45,5,0.75)'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(-BALL_R, 0); c.lineTo(BALL_R, 0); c.moveTo(0, -BALL_R); c.lineTo(0, BALL_R); c.stroke(); c.beginPath(); c.arc(-BALL_R * 1.15, 0, BALL_R * 0.8, -1, 1); c.stroke(); c.beginPath(); c.arc(BALL_R * 1.15, 0, BALL_R * 0.8, Math.PI - 1, Math.PI + 1); c.stroke(); c.restore();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(b.x - 4, b.y - 5, 3, 2, -0.7, 0, 7); c.fill();
  basket(c, g.level.goal, true, o.glow ?? 0);
}

/** Tužka, která jede za kurzorem. */
export function drawPencil(c: C2D, x: number, y: number, down: boolean): void {
  c.save(); c.translate(x, y - (down ? 0 : 5)); c.rotate(-0.85); cached(c, 'tuzka', 0, -7, 92, 14, (g) => { g.translate(0, 7); g.fillStyle = '#EBCB9A'; g.beginPath(); g.moveTo(0, 0); g.lineTo(16, -6); g.lineTo(16, 6); g.fill(); g.fillStyle = '#2C3E78'; g.beginPath(); g.moveTo(0, 0); g.lineTo(6, -2.3); g.lineTo(6, 2.3); g.fill(); for (const [k, q] of [[0, 0.3], [1, 0], [2, -0.35]] as const) { g.fillStyle = shade('#F2B62C', q); g.fillRect(16, -6 + k * 4, 56, 4); } g.fillStyle = '#B8C0CC'; g.fillRect(72, -6, 8, 12); g.fillStyle = '#E98A98'; g.beginPath(); g.roundRect(80, -6, 11, 12, 4); g.fill(); }); c.restore();
}
