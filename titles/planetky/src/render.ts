/** Kresba Planetek: vesmír s mlhovinou, kameny s krátery, plamen, střely a rázové vlny. */

import { herniPaleta, withAlpha, shade, backdrop, cached, stars, glow, orb } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;
export interface Rock { x: number; y: number; vx: number; vy: number; size: number; spin: number; angle: number; tone: number; shape: number[]; craters: [number, number, number][] }
export interface Shot { x: number; y: number; vx: number; vy: number; life: number; enemy: boolean }
export interface Saucer { x: number; y: number; dir: number; time: number }
export const RADII = [0, 12, 22, 38];
export const TONES = ['#8B8178', '#9A7B62', '#77808F'];

export function drawSpace(c: C2D, w: number, h: number, sx: number, sy: number, time: number): void {
  backdrop(c, w, h, { top: '#0B1030', bottom: '#05060F', light: '#7C3AED', vignette: 0.5 });
  cached(c, 'planetky-mlhovina', 0, 0, w, h, (g) => {
    for (const [x, y, r, color] of [[0.2, 0.7, 0.4, '#4F46E5'], [0.8, 0.3, 0.36, '#DB2777'], [0.62, 0.86, 0.3, '#0891B2']] as const) {
      const f = g.createRadialGradient(w * x, h * y, 0, w * x, h * y, w * r);
      f.addColorStop(0, withAlpha(color, 0.17)); f.addColorStop(1, withAlpha(color, 0));
      g.fillStyle = f; g.fillRect(0, 0, w, h);
    }
  });
  stars(c, w, h, sx, sy, time, 110);
  // Planeta v dálce s prstencem.
  const px = w * 0.85 - sx * 0.02, py = h * 0.8;
  cached(c, 'planetky-planeta', px - 70, py - 50, 140, 100, (g) => {
    const f = g.createRadialGradient(52, 32, 4, 70, 50, 40); f.addColorStop(0, '#C4A7E7'); f.addColorStop(0.6, '#5B4B8A'); f.addColorStop(1, '#151026');
    g.fillStyle = f; g.beginPath(); g.arc(70, 50, 34, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(226,205,255,0.5)'; g.lineWidth = 4; g.beginPath(); g.ellipse(70, 50, 60, 13, -0.3, -0.35, Math.PI + 0.35); g.stroke();
  });
}

/** Světlo jde vždy zleva shora, i když se kámen točí: tvar se otáčí, stínování ne. */
export function drawRock(c: C2D, r: Rock, x: number, y: number, angle: number): void {
  const R = RADII[r.size]!;
  const base = TONES[r.tone]!;
  c.save();
  c.translate(x, y);
  c.beginPath();
  const n = r.shape.length;
  for (let i = 0; i <= n; i++) {
    const p = (k: number): [number, number] => { const a = (k / n) * Math.PI * 2 + angle, d = R * r.shape[((k % n) + n) % n]!; return [Math.cos(a) * d, Math.sin(a) * d]; };
    const [ax, ay] = p(i), [bx, by] = p(i + 1);
    if (i === 0) c.moveTo((ax + bx) / 2, (ay + by) / 2); else c.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
  }
  c.closePath();
  const f = c.createRadialGradient(-R * 0.45, -R * 0.5, R * 0.1, 0, 0, R * 1.15);
  f.addColorStop(0, shade(base, 0.45)); f.addColorStop(0.5, base); f.addColorStop(1, shade(base, -0.72));
  c.fillStyle = f; c.fill();
  c.save(); c.clip();
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (const [u, v, s] of r.craters) {
    const kx = (u * cos - v * sin) * R, ky = (u * sin + v * cos) * R, kr = s * R;
    c.fillStyle = 'rgba(0,0,0,0.34)'; c.beginPath(); c.arc(kx, ky, kr, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = Math.max(0.8, R * 0.035); c.beginPath(); c.arc(kx, ky, kr, 0.1, Math.PI * 0.75); c.stroke();
  }
  c.restore();
  c.strokeStyle = withAlpha('#ffffff', 0.2); c.lineWidth = 1.2; c.stroke();
  c.restore();
}

export function drawShip(c: C2D, x: number, y: number, a: number, flame: number, color: string, time: number, scale = 1): void {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(scale, scale);
  if (flame > 0.05) {
    const l = (17 + Math.sin(time * 60) * 4) * flame;
    glow(c, -16, 0, 22, herniPaleta.oranzova, flame);
    for (const [w, k, tone] of [[5.5, 1, herniPaleta.oranzova], [3.4, 0.7, herniPaleta.zluta], [1.8, 0.42, '#ffffff']] as const) { c.fillStyle = tone; c.beginPath(); c.moveTo(-8, -w); c.quadraticCurveTo(-8 - l * k * 0.6, -w, -8 - l * k, 0); c.quadraticCurveTo(-8 - l * k * 0.6, w, -8, w); c.fill(); }
  }
  // Křídla, trup a kabina.
  c.fillStyle = shade(color, -0.45); c.beginPath(); c.moveTo(4, 0); c.lineTo(-13, -12); c.lineTo(-9, 0); c.lineTo(-13, 12); c.fill();
  c.fillStyle = shade(color, 0.05); c.beginPath(); c.moveTo(4, -2); c.lineTo(-13, -12); c.lineTo(-10, -5); c.fill();
  const f = c.createLinearGradient(0, -6, 0, 6); f.addColorStop(0, '#F8FAFC'); f.addColorStop(0.55, '#CBD5E1'); f.addColorStop(1, '#64748B');
  c.fillStyle = f; c.beginPath(); c.moveTo(17, 0); c.quadraticCurveTo(6, -6.5, -9, -5); c.lineTo(-9, 5); c.quadraticCurveTo(6, 6.5, 17, 0); c.fill();
  c.fillStyle = '#0EA5E9'; c.beginPath(); c.ellipse(4, 0, 4.6, 2.7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(5, -1, 2, 0.8, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

export function drawShield(c: C2D, x: number, y: number, k: number, time: number): void {
  const f = c.createRadialGradient(x, y, 14, x, y, 25); f.addColorStop(0, 'rgba(125,211,252,0)'); f.addColorStop(1, withAlpha('#7DD3FC', 0.35 * k));
  c.fillStyle = f; c.beginPath(); c.arc(x, y, 25, 0, Math.PI * 2); c.fill();
  c.strokeStyle = withAlpha('#BAE6FD', (0.55 + 0.3 * Math.sin(time * 9)) * k); c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 25, 0, Math.PI * 2); c.stroke();
}

export function drawShot(c: C2D, x: number, y: number, vx: number, vy: number, enemy: boolean): void {
  const color = enemy ? herniPaleta.zelena : herniPaleta.zluta, d = Math.hypot(vx, vy) || 1;
  glow(c, x, y, 13, color, 0.9);
  c.lineCap = 'round'; c.strokeStyle = withAlpha(color, 0.6); c.lineWidth = 4; c.beginPath(); c.moveTo(x - (vx / d) * 13, y - (vy / d) * 13); c.lineTo(x, y); c.stroke();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - (vx / d) * 5, y - (vy / d) * 5); c.lineTo(x, y); c.stroke();
}

export function drawSaucer(c: C2D, x: number, y: number, time: number): void {
  glow(c, x, y, 44, herniPaleta.zelena, 0.5);
  c.fillStyle = 'rgba(167,243,208,0.75)'; c.beginPath(); c.ellipse(x, y - 5, 11, 10, 0, Math.PI, 0); c.fill();
  c.fillStyle = '#065F46'; c.beginPath(); c.arc(x, y - 8, 3.6, 0, Math.PI * 2); c.fill();
  const f = c.createLinearGradient(0, y - 7, 0, y + 8); f.addColorStop(0, '#E2E8F0'); f.addColorStop(0.5, '#94A3B8'); f.addColorStop(1, '#334155');
  c.fillStyle = f; c.beginPath(); c.ellipse(x, y, 25, 7.5, 0, 0, Math.PI * 2); c.fill();
  for (let i = -2; i <= 2; i++) orb(c, x + i * 9, y + 1.5 - Math.abs(i) * 0.8, 2.3, Math.floor(time * 7 + i + 5) % 3 === 0 ? herniPaleta.zluta : herniPaleta.cervena);
}

export function drawShock(c: C2D, x: number, y: number, t: number, size: number, color: string): void {
  c.strokeStyle = withAlpha(color, (1 - t) * 0.7); c.lineWidth = 5 * (1 - t) + 0.5;
  c.beginPath(); c.arc(x, y, size * (0.3 + 1.1 * (1 - (1 - t) ** 3)), 0, Math.PI * 2); c.stroke();
  if (t < 0.4) glow(c, x, y, size * 1.2, '#FFE7B0', 1 - t * 2.5);
}
