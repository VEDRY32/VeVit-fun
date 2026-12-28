/** Kresba Sopky: stínovaný terén s vrstevnicemi, žhavá láva s kůrou, vesnice a stromy. */

import { grain, shade, withAlpha } from '@vevit-games/engine';
import { GH, GW, type SopkaState } from '@vevit-games/rules/sopka';

type C2D = CanvasRenderingContext2D;
export const CELL = 18;
const K = 5;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

/** Hodnota pole mezi středy buněk. */
function sample(a: Float32Array, x: number, y: number): number {
  const gx = clamp(x, 0, GW - 1.001), gy = clamp(y, 0, GH - 1.001), x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, i = y0 * GW + x0;
  return (a[i]! * (1 - fx) + a[i + 1]! * fx) * (1 - fy) + (a[i + GW]! * (1 - fx) + a[i + GW + 1]! * fx) * fy;
}

const STOPS: [number, number, number, number][] = [[-1, 92, 150, 62], [2.5, 112, 164, 66], [5, 138, 150, 82], [7, 132, 116, 92], [10, 98, 86, 80], [14, 66, 58, 60]];
function tint(h: number): [number, number, number] { for (let k = 1; k < STOPS.length; k++) { const a = STOPS[k - 1]!, b = STOPS[k]!; if (h <= b[0]) { const t = clamp((h - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]; } } const e = STOPS[STOPS.length - 1]!; return [e[1], e[2], e[3]]; }

export interface Relief { draw(c: C2D, s: SopkaState, x: number, y: number, t: number): void; reset(): void }

/** Obrázky terénu a lávy; terén se přepočítá jen při změně výšek. */
export function createRelief(): Relief {
  const make = (): [HTMLCanvasElement, C2D, ImageData] => { const e = document.createElement('canvas'); e.width = GW * K; e.height = GH * K; const c = e.getContext('2d')!; return [e, c, c.createImageData(e.width, e.height)]; };
  const land = make(), fire = make(), first = new Float32Array(GW * GH); let seen: Float32Array | null = null, sum = NaN, wait = 0;
  const paintLand = (s: SopkaState): void => {
    const d = land[2].data, h = s.height; let p = 0;
    for (let y = 0; y < GH * K; y++) for (let x = 0; x < GW * K; x++, p += 4) {
      const gx = (x + 0.5) / K - 0.5, gy = (y + 0.5) / K - 0.5, v = sample(h, gx, gy), sx = sample(h, gx + 0.35, gy) - sample(h, gx - 0.35, gy), sy = sample(h, gx, gy + 0.35) - sample(h, gx, gy - 0.35), [r, g, b] = tint(v);
      // Světlo zleva shora: svah odvrácený doprava dolů tmavne.
      const light = clamp(1 + (sx + sy) * 0.42, 0.5, 1.5) * (0.96 + grain(x, y) * 0.08), slope = Math.hypot(sx, sy) + 0.02, near = Math.abs(v - Math.round(v)) / slope, line = near < 0.09 ? 0.84 : 1;
      // Ztuhlá láva a navezená hlína se od původního svahu liší barvou.
      const grown = clamp((v - sample(first, gx, gy)) * 1.6, -1, 1), m = grown > 0 ? grown * 0.75 : 0, dig = grown < 0 ? -grown * 0.5 : 0, k = light * line;
      d[p] = (r * (1 - m - dig) + 74 * m + 118 * dig) * k; d[p + 1] = (g * (1 - m - dig) + 64 * m + 82 * dig) * k; d[p + 2] = (b * (1 - m - dig) + 62 * m + 48 * dig) * k; d[p + 3] = 255;
    }
    land[1].putImageData(land[2], 0, 0);
  };
  const paintFire = (s: SopkaState, t: number): void => {
    const d = fire[2].data; let p = 0;
    for (let y = 0; y < GH * K; y++) for (let x = 0; x < GW * K; x++, p += 4) {
      const gx = (x + 0.5) / K - 0.5, gy = (y + 0.5) / K - 0.5, l = sample(s.lava, gx, gy); if (l < 0.012) { d[p + 3] = 0; continue; }
      const heat = sample(s.heat, gx, gy), wx = gx + Math.sin(gy * 0.9 + 1.3) * 1.4, wy = gy + Math.sin(gx * 0.7) * 1.4, flow = Math.sin(wx * 1.9 + wy * 0.6 - t * 1.1) * 0.6 + Math.sin(wy * 2.3 - wx * 1.1 - t * 1.6) * 0.5 + (grain(x >> 1, y >> 1) - 0.5) * 0.4, crust = clamp((0.6 - heat) * 1.9 + flow * 0.5), hot = clamp(heat * 0.85 + l * 0.05 - flow * 0.14);
      const r = 165 + 90 * hot, g = 24 + 165 * hot * hot, b = 6 + 44 * hot ** 5; d[p] = r * (1 - crust) + 46 * crust; d[p + 1] = g * (1 - crust) + 26 * crust; d[p + 2] = b * (1 - crust) + 26 * crust; d[p + 3] = 255 * clamp((l - 0.012) * 34);
    }
    fire[1].putImageData(fire[2], 0, 0);
  };
  return {
    reset() { seen = null; },
    draw(c, s, x, y, t) {
      if (seen !== s.height) { seen = s.height; first.set(s.height); sum = NaN; }
      let now = 0; for (let i = 0; i < s.height.length; i++) now += s.height[i]! * (1 + (i % 7) * 0.01);
      if (now !== sum && (s.phase === 'priprava' || Number.isNaN(sum) || ++wait > 8)) { sum = now; wait = 0; paintLand(s); }
      const w = GW * CELL, h = GH * CELL; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(land[0], x, y, w, h);
      if (s.phase === 'priprava') return; paintFire(s, t);
      // Záře lávy na okolní svah.
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.2 + 0.04 * Math.sin(t * 5); for (const q of [9, 18]) c.drawImage(fire[0], x - q, y - q, w + q * 2, h + q * 2); c.restore(); c.drawImage(fire[0], x, y, w, h);
    },
  };
}

function tree(c: C2D, x: number, y: number, r: number, burnt: boolean): void {
  c.fillStyle = 'rgba(20,30,10,0.35)'; c.beginPath(); c.ellipse(x + r * 0.7, y + r * 0.45, r * 1.05, r * 0.5, 0.4, 0, 7); c.fill();
  if (burnt) { c.strokeStyle = '#241D1A'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - r * 1.7); c.moveTo(x, y - r * 0.8); c.lineTo(x + r * 0.5, y - r * 1.4); c.moveTo(x, y - r); c.lineTo(x - r * 0.45, y - r * 1.5); c.stroke(); return; }
  c.fillStyle = '#5A3D22'; c.fillRect(x - 1, y - r * 0.5, 2, r * 0.6); for (let k = 0; k < 3; k++) { const w = r * (1 - k * 0.24), ty = y - r * (0.35 + k * 0.5); c.fillStyle = shade('#2F7A3B', k * 0.12); c.beginPath(); c.moveTo(x - w, ty); c.lineTo(x, ty - r * 0.95); c.lineTo(x + w, ty); c.fill(); c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.moveTo(x - w, ty); c.lineTo(x, ty - r * 0.95); c.lineTo(x - w * 0.15, ty); c.fill(); }
}

function house(c: C2D, x: number, y: number, seed: number, alive: boolean, danger: number, t: number): void {
  const s = CELL * 1.25, x0 = x - s / 2, y0 = y - s * 0.52; c.fillStyle = 'rgba(20,20,10,0.4)'; c.beginPath(); c.moveTo(x0 + 2, y0 + s); c.lineTo(x0 + s, y0 + s); c.lineTo(x0 + s * 1.45, y0 + s * 0.72); c.lineTo(x0 + s * 1.3, y0 + s * 0.5); c.lineTo(x0 + s * 0.6, y0 + s * 0.5); c.fill();
  if (!alive) { c.fillStyle = '#2B2422'; c.fillRect(x0 + 2, y0 + s * 0.62, s - 4, s * 0.38); c.fillStyle = '#4A403C'; c.beginPath(); c.moveTo(x0 + 2, y0 + s * 0.62); c.lineTo(x0 + s * 0.25, y0 + s * 0.35); c.lineTo(x0 + s * 0.4, y0 + s * 0.62); c.lineTo(x0 + s * 0.7, y0 + s * 0.45); c.lineTo(x0 + s - 2, y0 + s * 0.62); c.fill(); for (let k = 0; k < 3; k++) { const p = (t * 0.5 + k / 3) % 1; c.fillStyle = `rgba(70,64,62,${0.5 * (1 - p)})`; c.beginPath(); c.arc(x + Math.sin(p * 5 + k) * 4, y0 + s * 0.4 - p * 26, 3 + p * 6, 0, 7); c.fill(); } return; }
  const roof = ['#C2452D', '#A8552A', '#3E6FA8', '#8A3F58'][seed % 4]!; c.fillStyle = '#F2E4C6'; c.fillRect(x0 + 2, y0 + s * 0.5, s - 4, s * 0.5); c.fillStyle = 'rgba(90,60,30,0.25)'; c.fillRect(x0 + s * 0.68, y0 + s * 0.5, s * 0.32 - 2, s * 0.5);
  c.fillStyle = '#6B4A34'; c.fillRect(x0 + s * 0.7, y0 + s * 0.04, s * 0.13, s * 0.3); c.fillStyle = roof; c.beginPath(); c.moveTo(x0 - 2, y0 + s * 0.54); c.lineTo(x0 + s * 0.25, y0 + s * 0.12); c.lineTo(x0 + s * 0.75, y0 + s * 0.12); c.lineTo(x0 + s + 2, y0 + s * 0.54); c.fill(); c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.moveTo(x0 - 2, y0 + s * 0.54); c.lineTo(x0 + s * 0.25, y0 + s * 0.12); c.lineTo(x0 + s * 0.5, y0 + s * 0.12); c.lineTo(x0 + s * 0.35, y0 + s * 0.54); c.fill();
  c.fillStyle = '#5B3A22'; c.fillRect(x0 + s * 0.2, y0 + s * 0.68, s * 0.18, s * 0.32); c.fillStyle = '#FFD978'; c.fillRect(x0 + s * 0.55, y0 + s * 0.65, s * 0.2, s * 0.18); const p = (t * 0.35 + grain(seed, 3)) % 1; c.fillStyle = `rgba(240,240,240,${0.4 * (1 - p)})`; c.beginPath(); c.arc(x0 + s * 0.77 + p * 5, y0 - p * 14, 2 + p * 3, 0, 7); c.fill();
  if (danger > 0) { const by = y0 - 8 + Math.sin(t * 8) * 2; c.fillStyle = '#FFD23F'; c.strokeStyle = '#7A1418'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, by - 9); c.lineTo(x + 7, by + 3); c.lineTo(x - 7, by + 3); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#7A1418'; c.fillRect(x - 1, by - 5, 2, 4); c.fillRect(x - 1, by, 2, 1.6); }
}

export function drawThings(c: C2D, s: SopkaState, ox: number, oy: number, t: number, burnt: Set<number>): void {
  const items: { y: number; draw: () => void }[] = [], [sx, sy] = s.source;
  for (let y = 1; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (grain(x * 3 + s.level, y * 5) < 0.86 || Math.hypot(x - sx, y - sy) < 7 || s.houses.some((h) => Math.abs(h.x - x) + Math.abs(h.y - y) < 2)) continue; const i = y * GW + x; if (s.lava[i]! > 0.03) burnt.add(i);
    const px = ox + (x + 0.2 + grain(x, y) * 0.6) * CELL, py = oy + (y + 0.8) * CELL; items.push({ y: y + 0.5, draw: () => tree(c, px, py, 6 + grain(y, x) * 4, burnt.has(i)) });
  }
  s.houses.forEach((h, k) => { let near = 0; if (h.alive && s.phase !== 'priprava') for (let dy = -3; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) if ((s.lava[(h.y + dy) * GW + h.x + dx] ?? 0) > 0.03) near = 1; items.push({ y: h.y + 0.6, draw: () => house(c, ox + (h.x + 0.5) * CELL, oy + (h.y + 0.5) * CELL, k + s.level, h.alive, near, t) }); });
  items.sort((a, b) => a.y - b.y).forEach((q) => q.draw());
  const x = ox + (sx + 0.5) * CELL, y = oy + (sy + 0.5) * CELL, live = s.phase === 'erupce', r = CELL * 1.25; c.fillStyle = '#2A2220'; c.beginPath(); c.ellipse(x, y, r * 1.12, r * 0.9, 0, 0, 7); c.fill(); const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, live ? '#FFF3B0' : '#7A2A14'); g.addColorStop(0.55, live ? '#FF8A1F' : '#3C1A12'); g.addColorStop(1, '#1D1614'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y + 1, r * 0.88, r * 0.68, 0, 0, 7); c.fill();
  if (live) { c.save(); c.globalCompositeOperation = 'lighter'; const R = 90 + Math.sin(t * 9) * 8, q = c.createRadialGradient(x, y, 4, x, y, R); q.addColorStop(0, 'rgba(255,150,50,0.6)'); q.addColorStop(1, 'rgba(255,90,20,0)'); c.fillStyle = q; c.fillRect(x - R, y - R, R * 2, R * 2); c.restore(); }
}

/** Animované šipky ze svahu dolů, ať je vidět, kudy láva poteče. */
export function drawSlope(c: C2D, s: SopkaState, ox: number, oy: number, t: number): void {
  const h = s.height; c.lineCap = 'round';
  for (let y = 1; y < GH - 1; y += 2) for (let x = 1; x < GW - 1; x += 2) {
    const i = y * GW + x, dx = h[i - 1]! - h[i + 1]!, dy = h[i - GW]! - h[i + GW]!, d = Math.hypot(dx, dy); if (d < 0.12) continue;
    const ux = dx / d, uy = dy / d, p = (t * 0.7 + grain(x, y)) % 1, cx = ox + (x + 0.5) * CELL + ux * (p - 0.5) * 14, cy = oy + (y + 0.5) * CELL + uy * (p - 0.5) * 14; c.strokeStyle = withAlpha('#FFFFFF', 0.55 * Math.sin(p * Math.PI)); c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx - ux * 4, cy - uy * 4); c.lineTo(cx + ux * 4, cy + uy * 4); c.lineTo(cx + ux - uy * 3, cy + uy + ux * 3); c.moveTo(cx + ux * 4, cy + uy * 4); c.lineTo(cx + ux + uy * 3, cy + uy - ux * 3); c.stroke();
  }
}
