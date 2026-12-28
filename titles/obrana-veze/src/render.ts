/** Kresba Obrany věže: louka s cestou, otočné věže, příšerky, letící střely. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, orb, grain, block } from '@vevit-games/engine';
import { ENEMIES, GH, GW, pathCells, TOWERS, type EnemyKind, type MapDef, type Shot, type Tower, type TowerKind } from '@vevit-games/rules/obrana-veze';

type C2D = CanvasRenderingContext2D;
export const T = 44;
export const OX = 8;
export const OY = 44;
export const ENEMY_COLOR: Record<EnemyKind, string> = { slizak: '#7CC02E', bezec: '#F59E0B', stit: '#7487A3', obr: '#C2412F', kral: '#7C3AED' };
const THEMES = [['#5C8F2E', '#D8B87C'], ['#8A8F3A', '#C79A62'], ['#3F7F55', '#BFA98A'], ['#5A6F86', '#C9C3B4']] as const;
const pt = (p: readonly [number, number]): [number, number] => [OX + (p[0] + 0.5) * T, OY + (p[1] + 0.5) * T];

export function drawMap(c: C2D, map: MapDef, index: number, t: number): void {
  const [grass, dirt] = THEMES[index % THEMES.length]!;
  cached(c, `obrana-mapa${index}`, 0, 0, OX * 2 + GW * T, OY + GH * T + 8, (g) => {
    const f = g.createLinearGradient(OX, OY, OX + GW * T, OY + GH * T); f.addColorStop(0, shade(grass, 0.14)); f.addColorStop(1, shade(grass, -0.2)); g.fillStyle = f; g.fillRect(OX, OY, GW * T, GH * T);
    g.save(); g.beginPath(); g.rect(OX, OY, GW * T, GH * T); g.clip();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if ((x + y) % 2) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(OX + x * T, OY + y * T, T, T); }
    for (let i = 0; i < 620; i++) { const x = OX + grain(i, 1) * GW * T, y = OY + grain(i, 2) * GH * T; g.strokeStyle = withAlpha(grain(i, 3) > 0.5 ? shade(grass, 0.35) : shade(grass, -0.4), 0.42); g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1.5, y - 5); g.moveTo(x, y); g.lineTo(x - 1.5, y - 4); g.stroke(); }
    // Cesta zapuštěná do trávy.
    const road = (width: number, color: string, dx = 0, dy = 0): void => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); map.path.forEach((p, i) => { const [x, y] = pt(p); if (i) g.lineTo(x + dx, y + dy); else g.moveTo(x + dx, y + dy); }); g.stroke(); };
    road(T * 0.98, shade(grass, 0.32), 1, 1.5); road(T * 0.96, shade(dirt, -0.5), -1, -1.5); road(T * 0.88, dirt, 0.6, 1); road(T * 0.5, withAlpha(shade(dirt, 0.2), 0.45));
    const cells = pathCells(map.path);
    for (const cell of cells) for (let k = 0; k < 5; k++) { const x = OX + ((cell % GW) + 0.2 + grain(cell, k) * 0.6) * T, y = OY + (Math.floor(cell / GW) + 0.2 + grain(k, cell) * 0.6) * T; g.fillStyle = withAlpha(shade(dirt, grain(cell, k + 9) > 0.5 ? 0.3 : -0.35), 0.6); g.beginPath(); g.ellipse(x, y, 1.6 + grain(k, 3) * 1.6, 1.4, 0, 0, Math.PI * 2); g.fill(); }
    // Drobnosti v trávě jsou nízké, stavět se přes ně dá.
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (cells.has(y * GW + x)) continue; const r = grain(x + 3, y + 7), px = OX + (x + 0.3 + grain(x, y) * 0.4) * T, py = OY + (y + 0.35 + grain(y, x) * 0.4) * T;
      if (r < 0.13) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(px + 3, py + 3, 8, 5, 0, 0, Math.PI * 2); g.fill(); for (const [dx, dy, q] of [[-4, 1, 5], [4, 0, 5.5], [0, -4, 6]] as const) { g.fillStyle = shade(grass, -0.32 + q * 0.03); g.beginPath(); g.arc(px + dx, py + dy, q, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(px + dx - 1.5, py + dy - 1.8, q * 0.5, 0, Math.PI * 2); g.fill(); } }
      else if (r < 0.22) { for (let k = 0; k < 4; k++) { const fx = px + grain(k, x) * 18 - 9, fy = py + grain(k, y) * 14 - 7; g.fillStyle = ['#ffffff', '#FDE68A', '#F9A8D4'][(x + k) % 3]!; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(fx + Math.cos(a * 1.257) * 1.7, fy + Math.sin(a * 1.257) * 1.7, 1.2, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#F59E0B'; g.fillRect(fx - 0.7, fy - 0.7, 1.4, 1.4); } }
      else if (r < 0.27) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(px + 2, py + 3, 8, 4, 0, 0, Math.PI * 2); g.fill(); const s = g.createLinearGradient(px, py - 6, px, py + 5); s.addColorStop(0, '#C9CED6'); s.addColorStop(1, '#6E7683'); g.fillStyle = s; g.beginPath(); g.ellipse(px, py, 7, 5, 0.2, 0, Math.PI * 2); g.fill(); }
    }
    const v = g.createRadialGradient(OX + GW * T / 2, OY + GH * T / 2, 200, OX + GW * T / 2, OY + GH * T / 2, 470); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.3)'); g.fillStyle = v; g.fillRect(OX, OY, GW * T, GH * T); g.restore();
  });
  // Vchod příšer.
  const s0 = map.path[0]!, sx = OX + (Math.max(0, Math.min(GW - 1, s0[0])) + 0.5) * T, sy = OY + (Math.max(0, Math.min(GH - 1, s0[1])) + 0.5) * T;
  glow(c, sx, sy, 34, '#A855F7', 0.35 + 0.12 * Math.sin(t * 3)); c.strokeStyle = 'rgba(196,140,255,0.55)'; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(sx, sy, 5 + k * 5, t * 2 + k, t * 2 + k + 4); c.stroke(); }
  // Hrad na konci cesty.
  const end = map.path[map.path.length - 1]!, hx = OX + Math.max(0, Math.min(GW - 1, end[0])) * T, hy = OY + Math.max(0, Math.min(GH - 1, end[1])) * T;
  groundShadow(c, hx + T / 2 + 5, hy + T - 2, 24, 8);
  cached(c, 'obrana-hrad', hx - 3, hy - 12, T + 6, T + 14, (g) => {
    g.translate(3, 12); const w = (x: number, y: number, ww: number, h: number): void => { const f = g.createLinearGradient(x, 0, x + ww, 0); f.addColorStop(0, '#F3F0EA'); f.addColorStop(1, '#928C8A'); g.fillStyle = f; g.fillRect(x, y, ww, h); };
    w(8, 16, T - 16, T - 18); w(1, 6, 12, T - 8); w(T - 13, 6, 12, T - 8);
    for (const x of [1, T - 13]) { const f = g.createLinearGradient(x, 0, x + 12, 0); f.addColorStop(0, '#E8574D'); f.addColorStop(1, '#8F1D1D'); g.fillStyle = f; g.beginPath(); g.moveTo(x - 2, 7); g.lineTo(x + 6, -9); g.lineTo(x + 14, 7); g.fill(); g.fillStyle = '#3A3036'; g.fillRect(x + 4.5, 13, 3, 6); }
    for (let k = 0; k < 3; k++) { g.fillStyle = '#C9C4C0'; g.fillRect(14 + k * 6.4, 12, 4, 5); } g.fillStyle = '#4A2E1E'; g.beginPath(); g.moveTo(16, T - 2); g.lineTo(16, 30); g.arc(T / 2, 30, 6, Math.PI, 0); g.lineTo(28, T - 2); g.fill();
  });
  c.strokeStyle = '#5A4632'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(hx + T / 2, hy + 13); c.lineTo(hx + T / 2, hy - 7); c.stroke(); c.fillStyle = herniPaleta.zluta; c.beginPath(); c.moveTo(hx + T / 2, hy - 7); c.lineTo(hx + T / 2 + 12, hy - 4 + Math.sin(t * 5) * 1.5); c.lineTo(hx + T / 2, hy); c.fill();
}

const BASE: Record<TowerKind, string> = { sip: '#A9774A', kanon: '#6B7484', mraz: '#5FA9CE', blesk: '#7E5BB8' };

export function drawTower(c: C2D, kind: TowerKind, cx: number, cy: number, level: number, aim: number, recoil: number, t: number): void {
  groundShadow(c, cx + 6, cy + 13, 20, 8);
  const col = BASE[kind];
  // Kamenný podstavec a dřík.
  block(c, cx - 17, cy - 2, 34, 18, '#8C8880', { radius: 5, shadow: false }); block(c, cx - 13, cy - 13, 26, 24, col, { radius: 6, shadow: false });
  c.fillStyle = 'rgba(0,0,0,0.18)'; for (let k = 0; k < 3; k++) c.fillRect(cx - 12, cy - 5 + k * 5, 24, 1);
  for (let k = 0; k < level; k++) { const x = cx - (level - 1) * 4 + k * 8, y = cy + 11.5; c.fillStyle = herniPaleta.zluta; c.beginPath(); for (let a = 0; a < 10; a++) { const r = a % 2 ? 1.5 : 3.4, b = (a / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); } c.fill(); }
  const top = cy - 13;
  c.fillStyle = shade(col, -0.35); c.beginPath(); c.ellipse(cx, top + 1, 14, 9, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = shade(col, 0.2); c.beginPath(); c.ellipse(cx, top - 1, 13, 8, 0, 0, Math.PI * 2); c.fill();
  c.save(); c.translate(cx, top - 4); c.lineCap = 'round';
  if (kind === 'sip') { c.rotate(aim); c.translate(-recoil * 3, 0); c.fillStyle = '#5B3A20'; c.beginPath(); c.roundRect(-9, -2.6, 20, 5.2, 2); c.fill(); c.strokeStyle = '#8B5A2B'; c.lineWidth = 3; c.beginPath(); c.arc(-3, 0, 12, -1.15, 1.15); c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1; const s = recoil > 0.3 ? 2 : -7; c.beginPath(); c.moveTo(2, -11); c.lineTo(s, 0); c.lineTo(2, 11); c.stroke(); if (recoil < 0.3) { c.strokeStyle = '#EAD9B5'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-7, 0); c.lineTo(13, 0); c.stroke(); c.fillStyle = '#E2E8F0'; c.beginPath(); c.moveTo(17, 0); c.lineTo(12, -2.6); c.lineTo(12, 2.6); c.fill(); } }
  else if (kind === 'kanon') { c.rotate(aim); c.translate(-recoil * 6, 0); const f = c.createLinearGradient(0, -7, 0, 7); f.addColorStop(0, '#8F9BAD'); f.addColorStop(0.35, '#4A5365'); f.addColorStop(1, '#1A1F2A'); c.fillStyle = f; c.beginPath(); c.roundRect(-9, -7, 26, 14, 5); c.fill(); c.fillStyle = '#2B3240'; c.beginPath(); c.roundRect(14, -8, 5, 16, 2); c.fill(); c.fillStyle = '#C48A3A'; c.fillRect(-2, -7, 3, 14); if (recoil > 0.6) { glow(c, 25, 0, 24, herniPaleta.oranzova, recoil); c.fillStyle = '#FFF1C2'; c.beginPath(); c.arc(22, 0, 5 * recoil, 0, Math.PI * 2); c.fill(); } }
  else if (kind === 'mraz') { glow(c, 0, -5, 25, '#7DD3FC', 0.45 + recoil * 0.5); c.translate(0, -5 + Math.sin(t * 2.4 + cx) * 1.6); for (let k = 0; k < 5; k++) { const a = t * 0.8 + k * 1.257; c.fillStyle = k % 2 ? '#BAE6FD' : '#7CC8F0'; c.beginPath(); c.moveTo(Math.cos(a) * 3, Math.sin(a) * 2); c.lineTo(Math.cos(a) * 11 * (1 + recoil * 0.3), Math.sin(a) * 6 - 4); c.lineTo(Math.cos(a + 0.7) * 3, Math.sin(a + 0.7) * 2); c.fill(); } const f = c.createLinearGradient(-4, -13, 5, 6); f.addColorStop(0, '#ffffff'); f.addColorStop(1, '#38A8DE'); c.fillStyle = f; c.beginPath(); c.moveTo(0, -15); c.lineTo(5, -3); c.lineTo(0, 6); c.lineTo(-5, -3); c.fill(); }
  else { c.strokeStyle = '#C9A24A'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 2); c.lineTo(0, -9); c.stroke(); for (let k = 0; k < 3; k++) { c.strokeStyle = '#E3BD62'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -1 - k * 3, 7 - k * 1.5, 2.6, 0, 0, Math.PI * 2); c.stroke(); } glow(c, 0, -14, 23, '#C084FC', 0.6 + recoil * 0.4); orb(c, 0, -14, 5.6, '#D8B4FE'); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1; for (let k = 0; k < 2; k++) { const a = Math.floor(t * 12 + k * 5) * 2.4; c.beginPath(); c.moveTo(0, -14); c.lineTo(Math.cos(a) * 6 + 1, -14 + Math.sin(a) * 5); c.lineTo(Math.cos(a) * 11, -14 + Math.sin(a) * 9); c.stroke(); } }
  c.restore();
}

export function drawTowerFor(c: C2D, tw: Tower, recoil: number, t: number): void { drawTower(c, tw.kind, OX + (tw.x + 0.5) * T, OY + (tw.y + 0.5) * T, tw.level, tw.aim, recoil, t); }

export function drawEnemy(c: C2D, kind: EnemyKind, x: number, y: number, id: number, slow: boolean, hurt: number, dir: number, t: number): void {
  const r = ENEMIES[kind].size * T, color = slow ? '#8FD6F5' : ENEMY_COLOR[kind], sp = kind === 'bezec' ? 15 : kind === 'obr' || kind === 'kral' ? 5 : 9, w = Math.sin(t * sp + id), hop = Math.abs(w) * r * 0.22;
  groundShadow(c, x + 3, y + r * 0.85, r, r * 0.38, hop / 30);
  c.save(); c.translate(x, y - hop); c.scale(dir, 1);
  c.fillStyle = shade(color, -0.45); c.beginPath(); c.ellipse(-r * 0.4, r * 0.8 + hop * (w > 0 ? 0.4 : 1), r * 0.3, r * 0.2, 0, 0, Math.PI * 2); c.ellipse(r * 0.4, r * 0.8 + hop * (w > 0 ? 1 : 0.4), r * 0.3, r * 0.2, 0, 0, Math.PI * 2); c.fill();
  if (kind === 'bezec') { c.fillStyle = shade(color, -0.2); for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * r * 0.2, -r * 0.6); c.lineTo(k * r * 0.95, -r * 1.55 + w * 2); c.lineTo(k * r * 0.75, -r * 0.4); c.fill(); } }
  if (kind === 'obr') { c.fillStyle = '#F2E6C9'; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * r * 0.35, -r * 0.75); c.quadraticCurveTo(k * r * 1.1, -r * 0.8, k * r * 0.95, -r * 1.45); c.quadraticCurveTo(k * r * 0.75, -r * 1.05, k * r * 0.1, -r * 0.9); c.fill(); } }
  const f = c.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.15); f.addColorStop(0, shade(color, 0.5)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.45)); c.fillStyle = f; c.beginPath(); c.ellipse(0, 0, r * (1 + Math.abs(w) * 0.05), r * (1 - Math.abs(w) * 0.05), 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.32)'; c.beginPath(); c.ellipse(-r * 0.35, -r * 0.5, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2); c.fill();
  if (kind === 'stit') { const m = c.createLinearGradient(-r, -r, r, 0); m.addColorStop(0, '#F1F5F9'); m.addColorStop(1, '#64748B'); c.fillStyle = m; c.beginPath(); c.arc(0, -r * 0.12, r * 1.06, Math.PI, 0); c.fill(); c.fillStyle = '#334155'; c.fillRect(-r * 1.06, -r * 0.2, r * 2.12, r * 0.14); }
  if (kind === 'kral') { c.fillStyle = '#FACC15'; c.beginPath(); c.moveTo(-r * 0.7, -r * 0.65); c.lineTo(-r * 0.8, -r * 1.45); c.lineTo(-r * 0.35, -r * 1.05); c.lineTo(0, -r * 1.6); c.lineTo(r * 0.35, -r * 1.05); c.lineTo(r * 0.8, -r * 1.45); c.lineTo(r * 0.7, -r * 0.65); c.fill(); orb(c, 0, -r * 0.95, 3, '#EF4444'); }
  for (const k of [-0.05, 0.55]) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(r * k, -r * 0.02, r * 0.23, 0, Math.PI * 2); c.fill(); c.fillStyle = '#151019'; c.beginPath(); c.arc(r * (k + 0.08), 0, r * 0.12, 0, Math.PI * 2); c.fill(); }
  if (kind === 'obr' || kind === 'kral') { c.strokeStyle = '#1A1216'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 0.3, -r * 0.36); c.lineTo(r * 0.15, -r * 0.2); c.moveTo(r * 0.8, -r * 0.36); c.lineTo(r * 0.4, -r * 0.2); c.stroke(); }
  c.strokeStyle = '#1A1216'; c.lineWidth = 1.6; c.beginPath(); c.arc(r * 0.25, r * 0.36, r * 0.24, 0.2, Math.PI - 0.2); c.stroke();
  if (hurt > 0) { c.fillStyle = `rgba(255,255,255,${hurt * 0.7})`; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); }
  c.restore();
  if (slow) for (let k = 0; k < 3; k++) { const a = t * 2 + k * 2.1; c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(x + Math.cos(a) * r - 1, y - r * 0.3 + Math.sin(a) * r * 0.4, 2.2, 2.2); }
}

export function drawShot(c: C2D, s: Shot, k: number): void {
  const px = OX + (s.x + (s.toX - s.x) * k) * T, py = OY + (s.y + (s.toY - s.y) * k) * T, full = Math.hypot(s.toX - s.fromX, s.toY - s.fromY) || 1, done = Math.min(1, Math.hypot(s.x - s.fromX, s.y - s.fromY) / full), a = Math.atan2(s.toY - s.fromY, s.toX - s.fromX);
  const lift = s.kind === 'kanon' ? Math.sin(done * Math.PI) * 34 : 0, y = py - 13 * (1 - done) - lift;
  groundShadow(c, px + 3, py + 4, 5, 2.6, lift / 60);
  if (s.kind === 'sip') { c.save(); c.translate(px, y); c.rotate(a); c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-20, 0); c.lineTo(-6, 0); c.stroke(); c.strokeStyle = '#7A5230'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, 0); c.lineTo(6, 0); c.stroke(); c.fillStyle = '#F1F5F9'; c.beginPath(); c.moveTo(11, 0); c.lineTo(5, -3); c.lineTo(5, 3); c.fill(); c.restore(); }
  else if (s.kind === 'kanon') orb(c, px, y, 5.4, '#3B4252');
  else { glow(c, px, y, 17, '#7DD3FC', 0.8); c.fillStyle = '#E0F6FF'; c.save(); c.translate(px, y); c.rotate(done * 9); for (let q = 0; q < 3; q++) { c.rotate(Math.PI / 3); c.fillRect(-6, -1, 12, 2); } c.restore(); }
}

/** Lomený blesk mezi body. */
export function drawBolt(c: C2D, pts: [number, number][], life: number, seed: number): void {
  for (const [w, color] of [[7, 'rgba(192,132,252,0.35)'], [2.4, '#F5E9FF']] as const) {
    c.strokeStyle = color; c.lineWidth = w; c.globalAlpha = life; c.lineJoin = 'round'; c.beginPath(); let [lx, ly] = pts[0]!; c.moveTo(lx, ly);
    pts.slice(1).forEach(([x, y], i) => { for (let k = 1; k <= 5; k++) { const j = k === 5 ? 0 : (grain(seed + i, k) - 0.5) * 16; c.lineTo(lx + ((x - lx) * k) / 5 + j, ly + ((y - ly) * k) / 5 + j * 0.8); } lx = x; ly = y; }); c.stroke();
  }
  c.globalAlpha = 1; for (const [x, y] of pts.slice(1)) glow(c, x, y, 22, '#C084FC', life);
}
export const towerRange = (kind: TowerKind): number => TOWERS[kind].range * T;
