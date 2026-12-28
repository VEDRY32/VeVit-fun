/** Kresba Ovčáka: louka s ohýbající se trávou, vlněné ovce, pes v běhu a dřevěná ohrada. */

import { cached, createLayer, grain, shade, withAlpha, type Layer } from '@vevit-games/engine';
import { H, penWalls, TOP, W, type Dog, type Level, type Sheep } from '@vevit-games/rules/ovcak';

type C2D = CanvasRenderingContext2D;
export type Pose = Pick<Sheep, 'id' | 'x' | 'y' | 'a' | 'stress' | 'panic'> & { speed: number; walk: number };

function meadow(c: C2D, L: Level): void {
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#9CCB55'); g.addColorStop(0.5, '#7DB544'); g.addColorStop(1, '#5D9638'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 34; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,190,0.07)' : 'rgba(20,70,20,0.07)'; c.beginPath(); c.ellipse(grain(i, 1) * W, grain(i, 2) * H, 40 + grain(i, 3) * 90, 20 + grain(i, 4) * 40, grain(i, 5) * 3, 0, 7); c.fill(); }
  for (let i = 0; i < 900; i++) { const x = grain(i, 6) * W, y = grain(i, 7) * H; c.strokeStyle = i % 3 ? 'rgba(45,100,30,0.35)' : 'rgba(210,235,130,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1.5, y - 4); c.stroke(); }
  for (let i = 0; i < 70; i++) { const x = grain(i, 8) * W, y = TOP + grain(i, 9) * (H - TOP); c.fillStyle = 'rgba(20,60,20,0.3)'; c.fillRect(x, y + 2, 3, 2); c.fillStyle = ['#FFFFFF', '#FFE15A', '#F7A6C8'][i % 3]!; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.26) * 2, y + Math.sin(k * 1.26) * 2, 1.4, 0, 7); c.fill(); } c.fillStyle = '#E8931E'; c.beginPath(); c.arc(x, y, 1.1, 0, 7); c.fill(); }
  // Vyšlapaná hlína v ohradě a před branou.
  const p = L.pen, ox = p.gate === 'e' ? 1 : p.gate === 'w' ? -1 : 0, oy = p.gate === 's' ? 1 : p.gate === 'n' ? -1 : 0; c.fillStyle = 'rgba(176,136,82,0.55)'; c.beginPath(); c.roundRect(p.x, p.y, p.w, p.h, 6); c.fill(); for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(176,136,82,${0.3 - k * 0.05})`; c.beginPath(); c.ellipse(p.x + p.w / 2 + ox * (p.w / 2 + k * 11), p.y + p.h / 2 + oy * (p.h / 2 + k * 11), 30 + k * 3, 30 + k * 3, 0, 0, 7); c.fill(); }
  for (let i = 0; i < 26; i++) { c.strokeStyle = i % 2 ? '#D9B75E' : '#B08D3E'; c.lineWidth = 1.2; const x = p.x + 10 + grain(i, 11) * (p.w - 20), y = p.y + 10 + grain(i, 12) * (p.h - 20), a = grain(i, 13) * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); c.stroke(); }
  if (L.pond) { const [x, y, w, h] = L.pond; c.fillStyle = '#8B7A4C'; c.beginPath(); c.roundRect(x - 7, y - 6, w + 14, h + 13, 36); c.fill(); const q = c.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, '#6FC3E4'); q.addColorStop(1, '#246D9C'); c.fillStyle = q; c.beginPath(); c.roundRect(x, y, w, h, 30); c.fill(); c.strokeStyle = 'rgba(10,50,80,0.45)'; c.lineWidth = 4; c.beginPath(); c.roundRect(x + 2, y + 3, w, h, 30); c.stroke(); }
}

let ground: Layer | null = null;
const TUFTS = Array.from({ length: 170 }, (_, i) => ({ x: grain(i, 21) * W, y: TOP + 8 + grain(i, 22) * (H - TOP - 12), s: 0.7 + grain(i, 23) * 0.7 }));

export function drawGround(c: C2D, L: Level, key: number, t: number, flock: readonly Pose[]): void {
  ground ??= createLayer(W, H); ground.draw(c, `louka${key}`, (g) => meadow(g, L));
  if (L.pond) { const [x, y, w, h] = L.pond; c.save(); c.beginPath(); c.roundRect(x, y, w, h, 30); c.clip(); for (let k = 0; k < 12; k++) { const p = (t * 0.16 + grain(k, 1)) % 1; c.strokeStyle = `rgba(255,255,255,${0.42 * Math.sin(p * Math.PI)})`; c.lineWidth = 1.5; const px = x + grain(k, 2) * w + p * 18, py = y + grain(k, 3) * h; c.beginPath(); c.moveTo(px - 9, py); c.quadraticCurveTo(px, py - 3, px + 9, py); c.stroke(); } c.restore(); for (let k = 0; k < 9; k++) { const px = x + 12 + grain(k, 4) * (w - 24), py = y + (k % 2 ? h - 2 : 4), sway = Math.sin(t * 1.5 + k) * 2; c.strokeStyle = '#4C7A2E'; c.lineWidth = 2; c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px, py - 9, px + sway, py - 17); c.stroke(); c.fillStyle = '#7A4B25'; c.beginPath(); c.ellipse(px + sway, py - 18, 2, 5, 0, 0, 7); c.fill(); } }
  // Tráva se vyhýbá stádu a vlní se ve větru.
  c.lineCap = 'round'; for (const q of TUFTS) { if (L.pond && q.x > L.pond[0] - 10 && q.x < L.pond[0] + L.pond[2] + 10 && q.y > L.pond[1] - 6 && q.y < L.pond[1] + L.pond[3] + 14) continue; let push = Math.sin(t * 1.7 + q.x * 0.02) * 1.6, flat = 1; for (const s of flock) { const dx = q.x - s.x, dy = q.y - s.y, d = dx * dx + dy * dy; if (d < 420) { const k = 1 - d / 420; push += Math.sign(dx || 1) * k * 8; flat = Math.min(flat, 1 - k * 0.6); } } for (let k = -2; k <= 2; k++) { c.strokeStyle = k % 2 ? '#5E9A35' : '#86BE4B'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(q.x + k * 1.8, q.y); c.quadraticCurveTo(q.x + k * 2.4, q.y - 5 * q.s * flat, q.x + k * 3.4 + push, q.y - 10 * q.s * flat); c.stroke(); } }
}

function drawSheep(c: C2D, s: Pose, t: number): void {
  const hop = Math.min(1, s.speed), leg = Math.sin(s.walk * 0.42) * 4 * hop, bob = Math.abs(Math.sin(s.walk * 0.42)) * 1.6 * hop, eat = s.speed < 0.18 && s.stress < 0.15 ? Math.sin(t * 2.5 + s.id * 2) * 0.5 + 0.5 : 0;
  c.save(); c.translate(s.x + 9, s.y + 8); c.rotate(s.a); c.fillStyle = 'rgba(20,50,15,0.32)'; c.beginPath(); c.ellipse(0, 0, 15, 9, 0, 0, 7); c.fill(); c.restore();
  c.save(); c.translate(s.x, s.y - bob); c.rotate(s.a + Math.sin(s.walk * 0.42) * 0.05 * hop); c.fillStyle = '#3A312E'; for (const [x, y, k] of [[6, -6, 1], [6, 6, -1], [-6, -6, -1], [-6, 6, 1]] as const) { c.beginPath(); c.ellipse(x + leg * k, y * 1.15, 2.6, 2, 0, 0, 7); c.fill(); }
  cached(c, `vlna:${s.id % 3}`, -15, -13, 30, 26, (g) => { g.translate(15, 13); const base = ['#F4F0E6', '#EDE6D6', '#FAF8F2'][s.id % 3]!; for (const [layer, color, r] of [[0, shade(base, -0.24), 4.6], [1, base, 4.1], [2, shade(base, 0.6), 2.3]] as const) { g.fillStyle = color; for (let k = 0; k < 11; k++) { const a = (k / 11) * 6.283, q = layer === 2 ? 0.55 : 1; g.beginPath(); g.arc(Math.cos(a) * 8.4 * q - layer * 0.9, Math.sin(a) * 5.6 * q - layer * 0.9, r, 0, 7); g.fill(); } if (layer < 2) { g.beginPath(); g.ellipse(-layer * 0.7, -layer * 0.7, 9, 6.5, 0, 0, 7); g.fill(); } } });
  const hx = 12 + eat * 3; c.fillStyle = '#2E2725'; c.beginPath(); c.ellipse(hx - 2, -5, 3.4, 1.8, -0.7, 0, 7); c.ellipse(hx - 2, 5, 3.4, 1.8, 0.7, 0, 7); c.fill(); c.fillStyle = '#463B37'; c.beginPath(); c.ellipse(hx, 0, 5.8, 4.2, 0, 0, 7); c.fill(); c.fillStyle = '#F7F4EC'; c.beginPath(); c.arc(hx - 4, 0, 3, 0, 7); c.fill(); c.fillStyle = '#FFFFFF'; for (const y of [-2.4, 2.4]) { c.beginPath(); c.arc(hx + 1.6, y, s.panic > 0 ? 1.8 : 1.2, 0, 7); c.fill(); } c.restore();
  if (s.panic > 0) { c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(s.x + k * 6, s.y - 17); c.lineTo(s.x + k * 9, s.y - 22); c.stroke(); } }
}

export function drawDog(c: C2D, d: Pick<Dog, 'x' | 'y' | 'a'>, run: number, speed: number, bark: number, t: number): void {
  const k = Math.min(1, speed / 3), stretch = 1 + Math.sin(run * 0.16) * 0.1 * k, leg = Math.sin(run * 0.16) * 8 * k; c.save(); c.translate(d.x + 9, d.y + 8); c.rotate(d.a); c.fillStyle = 'rgba(20,50,15,0.34)'; c.beginPath(); c.ellipse(0, 0, 18 * stretch, 7, 0, 0, 7); c.fill(); c.restore();
  c.save(); c.translate(d.x, d.y); c.rotate(d.a); c.lineCap = 'round'; c.strokeStyle = '#1B1816'; c.lineWidth = 3.6; for (const [x, y, q] of [[8, -5, 1], [8, 5, 0.7], [-9, -5, -1], [-9, 5, -0.7]] as const) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + leg * q, y * 1.35); c.stroke(); } c.fillStyle = '#FFFFFF'; for (const [x, y, q] of [[8, -5, 1], [8, 5, 0.7]] as const) { c.beginPath(); c.arc(x + leg * q, y * 1.35, 2, 0, 7); c.fill(); }
  const wag = Math.sin(t * (6 + k * 8)) * 0.5; c.strokeStyle = '#241F1C'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(-19, wag * 5, -24, wag * 11); c.stroke(); c.strokeStyle = '#FFFFFF'; c.lineWidth = 3; c.beginPath(); c.moveTo(-23, wag * 10); c.lineTo(-25, wag * 12); c.stroke();
  const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, '#4B433E'); g.addColorStop(1, '#191614'); c.fillStyle = g; c.beginPath(); c.ellipse(-1, 0, 14.5 * stretch, 7.4, 0, 0, 7); c.fill(); c.fillStyle = '#F6F2EA'; c.beginPath(); c.ellipse(8 * stretch, 0, 5, 6.6, 0, 0, 7); c.fill(); c.fillStyle = '#E04848'; c.fillRect(11 * stretch, -5, 2.4, 10);
  const hx = 17 * stretch; c.fillStyle = '#1B1816'; c.beginPath(); c.ellipse(hx - 3, -5.4, 4, 2.4, -0.5, 0, 7); c.ellipse(hx - 3, 5.4, 4, 2.4, 0.5, 0, 7); c.fill(); c.fillStyle = '#2A2522'; c.beginPath(); c.ellipse(hx, 0, 6.2, 5.2, 0, 0, 7); c.fill(); c.fillStyle = '#F6F2EA'; c.beginPath(); c.ellipse(hx + 2.5, 0, 5.4, 2, 0, 0, 7); c.fill(); c.fillStyle = '#0E0C0B'; c.beginPath(); c.arc(hx + 7.6, 0, 1.8, 0, 7); c.fill(); if (bark > 14) { c.fillStyle = '#F07A86'; c.beginPath(); c.arc(hx + 5, 0, 2.2, 0, 7); c.fill(); } c.restore();
  if (bark > 0) { const q = 1 - bark / 30; for (const n of [0, 0.25]) { const p = q - n; if (p <= 0) continue; c.strokeStyle = `rgba(255,255,255,${0.85 * (1 - p)})`; c.lineWidth = 4 * (1 - p) + 1; c.beginPath(); c.arc(d.x, d.y, 20 + p * 130, 0, 7); c.stroke(); } }
}

/** Plot z kůlů a dvou břeven, u brány otevřená vrátka. */
function fence(c: C2D, L: Level): void {
  const walls = penWalls(L.pen); for (const [x0, y0, x1, y1] of walls) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 24)); c.strokeStyle = 'rgba(20,45,10,0.3)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0 + 7, y0 + 6); c.lineTo(x1 + 7, y1 + 6); c.stroke(); for (const [dy, color, w] of [[-3, '#7A4E28', 4], [-4, '#B98145', 2.6], [-11, '#7A4E28', 4], [-12, '#C9924F', 2.6]] as const) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0 + dy); c.lineTo(x1, y1 + dy); c.stroke(); } for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; cached(c, 'kul', x - 4, y - 19, 8, 23, (g) => { const f = g.createLinearGradient(0, 0, 8, 0); f.addColorStop(0, '#D9A562'); f.addColorStop(1, '#6E4521'); g.fillStyle = f; g.beginPath(); g.moveTo(1, 5); g.lineTo(4, 0); g.lineTo(7, 5); g.lineTo(7, 22); g.lineTo(1, 22); g.fill(); }); } }
}

export function drawStock(c: C2D, L: Level, flock: readonly Pose[], dog: () => void, dogY: number, t: number): void {
  const items: { y: number; draw: () => void }[] = flock.map((s) => ({ y: s.y, draw: () => drawSheep(c, s, t) })); items.push({ y: dogY, draw: dog }); items.sort((a, b) => a.y - b.y).forEach((q) => q.draw()); fence(c, L);
  for (const [x, y, r] of L.trees) { c.fillStyle = 'rgba(20,50,15,0.34)'; c.beginPath(); c.ellipse(x + r * 0.45, y + r * 0.42, r * 1.12, r * 0.9, 0.5, 0, 7); c.fill(); for (let q = 0; q < 3; q++) { const sway = Math.sin(t * 0.9 + x) * q * 0.8; c.fillStyle = shade('#3E8A3A', -0.22 + q * 0.2); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283 + q, R = r * (0.62 - q * 0.2); c.beginPath(); c.arc(x + Math.cos(a) * R - q * r * 0.1 + sway, y + Math.sin(a) * R - q * r * 0.12, r * (0.42 - q * 0.08), 0, 7); c.fill(); } c.beginPath(); c.arc(x - q * r * 0.1 + sway, y - q * r * 0.12, r * (0.6 - q * 0.16), 0, 7); c.fill(); } }
  // Stíny mraků přes celou louku.
  for (let k = 0; k < 2; k++) { const x = ((t * 9 + k * 520) % (W + 460)) - 230, y = 150 + k * 210; c.fillStyle = 'rgba(20,50,40,0.07)'; for (const [dx, dy, r] of [[-60, 0, 60], [0, -18, 84], [70, 8, 62]] as const) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.55, 0, 0, 7); c.fill(); } }
}

/** Ukazatel, kolik ovcí je v ohradě. */
export function drawCount(c: C2D, L: Level, inside: number, total: number): void { const p = L.pen, x = p.x + p.w / 2, y = p.y + p.h / 2; c.fillStyle = withAlpha('#FFFFFF', 0.3); c.font = '800 46px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${inside}/${total}`, x, y); }
