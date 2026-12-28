/** Kresba Obrany města: noční obloha, osvětlené čtvrti, plamen raket a výbuchy s rázovou vlnou. */

import { herniPaleta, withAlpha, shade, cached, stars, ridge, glow, block, grain, groundShadow } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;
export const VW = 720;
export const VH = 540;
export const GROUND = VH - 40;
export const TOWERS = [60, VW / 2, VW - 60];
export const CITIES = [140, 210, 280, 440, 510, 580];

export function drawScene(c: C2D, cities: boolean[], ammo: number[], aim: { x: number; y: number }, recoil: (i: number) => number, t: number): void {
  cached(c, 'obrana-nebe', 0, 0, VW, VH, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#060A1E'); sky.addColorStop(0.6, '#231A48'); sky.addColorStop(1, '#7A3B52');
    g.fillStyle = sky; g.fillRect(0, 0, VW, VH);
  });
  stars(c, VW, GROUND * 0.75, 0, 0, t, 100);
  glow(c, 610, 96, 90, '#E0E7FF', 0.5);
  c.fillStyle = '#EEF2FF'; c.beginPath(); c.arc(610, 96, 22, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(150,160,200,0.35)'; for (const [x, y, r] of [[603, 90, 5], [617, 101, 4], [612, 85, 3]] as const) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  ridge(c, VW, GROUND, 96, 0, '#33224F', 'hory', 5);
  ridge(c, VW, GROUND, 62, 30, '#231838', 'mesto', 2);
  // Světlomety hledají rakety.
  for (const [x, k] of [[175, 0], [545, 2]] as const) {
    const a = -Math.PI / 2 + Math.sin(t * 0.35 + k) * 0.5;
    c.save(); c.translate(x, GROUND); c.rotate(a);
    cached(c, 'obrana-kuzel', 0, -46, 480, 92, (g) => { const f = g.createLinearGradient(0, 0, 480, 0); f.addColorStop(0, 'rgba(191,219,254,0.2)'); f.addColorStop(1, 'rgba(191,219,254,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, 44); g.lineTo(480, 0); g.lineTo(480, 92); g.lineTo(0, 48); g.fill(); });
    c.restore();
  }
  cities.forEach((alive, i) => drawDistrict(c, CITIES[i]!, i, alive, t));
  cached(c, 'obrana-zem', 0, GROUND - 4, VW, VH - GROUND + 4, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 44); f.addColorStop(0, '#4E6B3C'); f.addColorStop(0.16, '#3B4A2C'); f.addColorStop(0.2, '#4A3526'); f.addColorStop(1, '#21160F');
    g.fillStyle = f; g.fillRect(0, 2, VW, 44);
    for (let k = 0; k < 90; k++) { g.fillStyle = withAlpha(k % 2 ? '#ffffff' : '#000000', 0.08); g.fillRect(grain(k, 1) * VW, 12 + grain(k, 2) * 30, 3 + grain(k, 3) * 7, 2); }
  });
  TOWERS.forEach((x, i) => {
    const n = ammo[i]!;
    const a = Math.atan2(Math.min(aim.y, GROUND - 40) - (GROUND - 26), aim.x - x), kick = recoil(i) * 6;
    groundShadow(c, x + 6, GROUND + 2, 40, 6);
    c.save(); c.translate(x, GROUND - 26); c.rotate(n > 0 ? a : 0.5);
    block(c, 4 - kick, -5, 26, 10, n > 0 ? '#94A3B8' : '#57534E', { radius: 3, shadow: false });
    c.fillStyle = '#1E293B'; c.fillRect(27 - kick, -6, 5, 12);
    c.restore();
    const f = c.createRadialGradient(x - 9, GROUND - 32, 2, x, GROUND - 20, 26); f.addColorStop(0, '#CBD5E1'); f.addColorStop(0.5, '#64748B'); f.addColorStop(1, '#1E293B');
    c.fillStyle = n > 0 ? f : '#44403C'; c.beginPath(); c.arc(x, GROUND - 20, 17, Math.PI, 0); c.fill();
    c.fillStyle = '#3F4A5E'; c.beginPath(); c.moveTo(x - 32, GROUND); c.lineTo(x - 20, GROUND - 20); c.lineTo(x + 20, GROUND - 20); c.lineTo(x + 32, GROUND); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x - 20, GROUND - 20, 40, 2);
    for (let k = 0; k < 10; k++) { c.fillStyle = k < n ? (n <= 3 ? herniPaleta.cervena : herniPaleta.zluta) : 'rgba(0,0,0,0.4)'; c.beginPath(); c.roundRect(x - 17 + (k % 5) * 7.4, GROUND - 15 + Math.floor(k / 5) * 7, 4.4, 5, 1.5); c.fill(); }
  });
}

function drawDistrict(c: C2D, x: number, i: number, alive: boolean, t: number): void {
  if (!alive) {
    cached(c, `obrana-trosky${i}`, x - 30, GROUND - 22, 60, 24, (g) => {
      for (let k = 0; k < 9; k++) { const h = 5 + grain(k, i) * 13; g.fillStyle = shade('#57534E', grain(i, k) * 0.4 - 0.4); g.beginPath(); g.moveTo(3 + k * 6, 24); g.lineTo(4 + k * 6, 24 - h); g.lineTo(9 + k * 6, 24 - h * 0.6); g.lineTo(11 + k * 6, 24); g.fill(); }
    });
    // Doutnající trosky.
    glow(c, x, GROUND - 6, 26, herniPaleta.oranzova, 0.4 + 0.2 * Math.sin(t * 5 + i));
    for (let k = 0; k < 4; k++) { const p = (t * 0.25 + k / 4) % 1; c.fillStyle = `rgba(120,113,108,${0.3 * (1 - p)})`; c.beginPath(); c.arc(x + Math.sin(t + k * 2) * 5 + p * 14, GROUND - 12 - p * 64, 4 + p * 13, 0, Math.PI * 2); c.fill(); }
    return;
  }
  glow(c, x, GROUND - 12, 46, '#FDBA74', 0.25);
  cached(c, `obrana-ctvrt${i}`, x - 30, GROUND - 60, 62, 62, (g) => {
    const tones = ['#5B7FBF', '#7D93C8', '#4A6AA5', '#8AA3D4', '#5673AE'];
    for (let k = 0; k < 5; k++) {
      const h = 20 + grain(i + 3, k) * 34, bx = 3 + k * 11.2, w = 10;
      const f = g.createLinearGradient(bx, 0, bx + w, 0); f.addColorStop(0, shade(tones[(k + i) % 5]!, 0.15)); f.addColorStop(0.7, tones[(k + i) % 5]!); f.addColorStop(1, shade(tones[(k + i) % 5]!, -0.4));
      g.fillStyle = f; g.fillRect(bx, 62 - h, w, h);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(bx, 62 - h, w, 1.5);
      const roof = grain(k, i);
      if (roof > 0.66) { g.strokeStyle = '#CBD5E1'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx + 5, 62 - h); g.lineTo(bx + 5, 54 - h); g.stroke(); g.fillStyle = herniPaleta.cervena; g.fillRect(bx + 4, 53 - h, 2, 2); }
      else if (roof < 0.3) { g.fillStyle = '#9F4A4A'; g.beginPath(); g.moveTo(bx - 1, 62 - h); g.lineTo(bx + 5, 56 - h); g.lineTo(bx + 11, 62 - h); g.fill(); }
      for (let wy = 66 - h; wy < 58; wy += 5) for (let wx = 0; wx < 3; wx++) { g.fillStyle = grain(k * 3 + wx, wy + i * 9) > 0.35 ? '#FDE68A' : 'rgba(10,15,40,0.55)'; g.fillRect(bx + 1.6 + wx * 2.9, wy, 1.7, 2.6); }
    }
  });
}

/** Raketa s plamenem; dýmová stopa se směrem dozadu rozplývá. */
export function drawMissile(c: C2D, x0: number, y0: number, x: number, y: number, enemy: boolean, split: boolean, t: number): void {
  const d = Math.hypot(x - x0, y - y0) || 1, ux = (x - x0) / d, uy = (y - y0) / d;
  const color = enemy ? (split ? herniPaleta.ruzova : herniPaleta.cervena) : herniPaleta.tyrkys;
  const trail = c.createLinearGradient(x0, y0, x, y);
  trail.addColorStop(0, withAlpha(color, 0.05)); trail.addColorStop(0.7, withAlpha(color, 0.3)); trail.addColorStop(1, withAlpha('#FFE7B0', 0.95));
  c.strokeStyle = trail; c.lineCap = 'round';
  c.lineWidth = 5; c.globalAlpha = 0.35; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
  c.lineWidth = 1.8; c.globalAlpha = 1; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
  glow(c, x - ux * 7, y - uy * 7, 15 + Math.sin(t * 50) * 2, herniPaleta.oranzova, 1);
  c.save(); c.translate(x, y); c.rotate(Math.atan2(uy, ux));
  c.fillStyle = shade(color, -0.3); c.beginPath(); c.moveTo(-8, -5); c.lineTo(-3, -2); c.lineTo(-3, 2); c.lineTo(-8, 5); c.fill();
  c.fillStyle = '#F1F5F9'; c.beginPath(); c.moveTo(7, 0); c.quadraticCurveTo(3, -3, -6, -2.6); c.lineTo(-6, 2.6); c.quadraticCurveTo(3, 3, 7, 0); c.fill();
  c.fillStyle = color; c.beginPath(); c.moveTo(7, 0); c.quadraticCurveTo(4.6, -2.2, 2, -2.6); c.lineTo(2, 2.6); c.quadraticCurveTo(4.6, 2.2, 7, 0); c.fill();
  if (split) { c.fillStyle = '#ffffff'; c.fillRect(-3, -2.7, 2, 5.4); }
  c.restore();
}

export function drawBlast(c: C2D, x: number, y: number, r: number, age: number, max: number, enemy: boolean): void {
  if (r <= 0) return;
  glow(c, x, y, r * 2, enemy ? herniPaleta.oranzova : '#93C5FD', Math.max(0, 0.9 - age / 50));
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, enemy ? '#FDE68A' : '#BFDBFE'); g.addColorStop(0.8, enemy ? herniPaleta.oranzova : '#3B82F6'); g.addColorStop(1, 'rgba(60,20,80,0.1)');
  c.fillStyle = g; c.beginPath();
  for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI * 2, k = r * (0.9 + 0.12 * Math.sin(i * 5 + age * 0.4)); c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.fill();
  const w = Math.min(1, age / 26);
  c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - w)})`; c.lineWidth = 3 * (1 - w) + 0.4; c.beginPath(); c.arc(x, y, max * (0.4 + w * 1.25), 0, Math.PI * 2); c.stroke();
}

export function drawCross(c: C2D, x: number, y: number, color: string, t: number, ready: boolean): void {
  const r = 12 + Math.sin(t * 5) * 1.2;
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = ready ? color : herniPaleta.cervena; c.lineWidth = 2; c.beginPath();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t * 0.4; c.moveTo(x + Math.cos(a + 0.25) * r, y + Math.sin(a + 0.25) * r); c.arc(x, y, r, a + 0.25, a + 1.32); c.moveTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4)); c.lineTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5)); }
  c.stroke();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill();
}
