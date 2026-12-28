/** Kresba Pouliční bitky: déšť, neony odražené v kalužích a kloubové postavy s pózami úderů. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, ridge, grain } from '@vevit-games/engine';
import { FIGHTER_W, STREET_TOP, WORLD_H, WORLD_W, type AttackKind } from '@vevit-games/rules/poulicni-bitka';

type C2D = CanvasRenderingContext2D;
const SIGNS = [{ x: 82, text: 'KINO', color: herniPaleta.ruzova }, { x: 330, text: 'BISTRO', color: herniPaleta.tyrkys }, { x: 590, text: 'BAR', color: herniPaleta.oranzova }];
const flicker = (i: number, t: number): number => (i === 1 && Math.sin(t * 13) + Math.sin(t * 7.3) > 1.75 ? 0.25 : 1);

export function drawStreet(c: C2D, time: number): void {
  const base = STREET_TOP - 20;
  cached(c, 'bitka-ulice', 0, 0, WORLD_W, WORLD_H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, base); sky.addColorStop(0, '#0B0A1F'); sky.addColorStop(1, '#3A1F4A'); g.fillStyle = sky; g.fillRect(0, 0, WORLD_W, base);
    ridge(g, WORLD_W, base, 190, 40, '#171230', 'mesto', 6);
    const houses: [number, number, string][] = [[0, 178, '#3B2A45'], [178, 150, '#2A3350'], [328, 172, '#4A2F3A'], [500, 220, '#2C2F4A']];
    houses.forEach(([x, w, tone], i) => {
      const top = 26 + grain(i, 3) * 26, f = g.createLinearGradient(x, top, x + w, base); f.addColorStop(0, shade(tone, 0.12)); f.addColorStop(1, shade(tone, -0.45)); g.fillStyle = f; g.fillRect(x, top, w, base - top);
      g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = top; y < base; y += 9) for (let k = 0; k < w; k += 18) g.fillRect(x + k + ((y / 9) % 2 ? 9 : 0), y, 17, 1);
      g.fillStyle = shade(tone, 0.25); g.fillRect(x - 2, top - 5, w + 4, 7);
      for (let wy = top + 16; wy < base - 96; wy += 46) for (let wx = x + 14; wx < x + w - 26; wx += 38) {
        const lit = grain(wx, wy) > 0.62; g.fillStyle = '#120E1E'; g.fillRect(wx - 2, wy - 2, 26, 34); g.fillStyle = lit ? '#F6C667' : '#26304A'; g.fillRect(wx, wy, 22, 30);
        g.fillStyle = lit ? 'rgba(255,255,255,0.3)' : 'rgba(160,190,240,0.13)'; g.fillRect(wx, wy, 10, 14); g.fillStyle = '#120E1E'; g.fillRect(wx + 10, wy, 2, 30); g.fillRect(wx, wy + 14, 22, 2); g.fillStyle = shade(tone, 0.3); g.fillRect(wx - 4, wy + 31, 30, 4);
      }
      // Přízemí s výlohou nebo roletou.
      const sx = x + 16, sw = w - 32; g.fillStyle = '#100C1A'; g.fillRect(sx, base - 68, sw, 68);
      if (i === 3) for (let y = base - 64; y < base; y += 6) { g.fillStyle = y % 12 ? '#5A6070' : '#454B5A'; g.fillRect(sx + 4, y, sw - 8, 5); }
      else { const v = g.createLinearGradient(0, base - 64, 0, base); v.addColorStop(0, '#F7B955'); v.addColorStop(1, '#6E3A20'); g.fillStyle = v; g.fillRect(sx + 4, base - 62, sw * 0.62, 54); g.fillStyle = '#3A2418'; g.fillRect(sx + sw * 0.7, base - 60, sw * 0.24, 60); g.fillStyle = 'rgba(0,0,0,0.45)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(sx + 20 + k * sw * 0.14, base - 22 - grain(k, i) * 9, 7, Math.PI, 0); g.fill(); g.fillRect(sx + 13 + k * sw * 0.14, base - 22, 14, 14); } }
    });
    const walk = g.createLinearGradient(0, base, 0, STREET_TOP + 8); walk.addColorStop(0, '#6A6880'); walk.addColorStop(1, '#4A4860'); g.fillStyle = walk; g.fillRect(0, base, WORLD_W, 24); g.fillStyle = 'rgba(0,0,0,0.3)'; for (let x = 0; x < WORLD_W; x += 44) g.fillRect(x, base, 1.5, 22);
    g.fillStyle = '#9492A8'; g.fillRect(0, STREET_TOP + 2, WORLD_W, 3); g.fillStyle = '#23212F'; g.fillRect(0, STREET_TOP + 5, WORLD_W, 5);
    const road = g.createLinearGradient(0, STREET_TOP + 8, 0, WORLD_H); road.addColorStop(0, '#25243A'); road.addColorStop(1, '#15141F'); g.fillStyle = road; g.fillRect(0, STREET_TOP + 10, WORLD_W, WORLD_H);
    for (let i = 0; i < 500; i++) { g.fillStyle = withAlpha(grain(i, 5) > 0.5 ? '#ffffff' : '#000000', 0.07); g.fillRect(grain(i, 6) * WORLD_W, STREET_TOP + 12 + grain(i, 7) * 140, 2.4, 1.2); }
    g.fillStyle = 'rgba(230,225,190,0.35)'; for (let x = 10; x < WORLD_W; x += 108) { g.beginPath(); g.moveTo(x + 6, 322); g.lineTo(x + 62, 322); g.lineTo(x + 58, 327); g.lineTo(x, 327); g.fill(); }
  });
  // Neony a jejich odraz na mokré vozovce.
  SIGNS.forEach((s, i) => {
    const k = flicker(i, time), y = base - 88;
    glow(c, s.x + 26, y, 74, s.color, 0.55 * k);
    c.font = '800 21px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(8,6,16,0.8)'; c.beginPath(); c.roundRect(s.x + 26 - s.text.length * 9 - 6, y - 15, s.text.length * 18 + 12, 30, 5); c.fill();
    c.strokeStyle = withAlpha(s.color, 0.9 * k); c.lineWidth = 2; c.stroke(); c.fillStyle = shade(s.color, 0.55); c.globalAlpha = k; c.fillText(s.text, s.x + 26, y + 1); c.globalAlpha = 1;
    for (let b = 0; b < 9; b++) { const w = 74 - b * 3 + Math.sin(time * 2.6 + b * 1.7 + i) * 9; c.fillStyle = withAlpha(s.color, 0.17 * k * (1 - b / 10)); c.beginPath(); c.ellipse(s.x + 26 + Math.sin(time * 1.7 + b) * 4, STREET_TOP + 18 + b * 13, w * 0.5, 3.6, 0, 0, Math.PI * 2); c.fill(); }
  });
  for (let i = 0; i < 4; i++) { const px = [150, 430, 640, 280][i]!, py = [345, 300, 372, 388][i]!; c.fillStyle = 'rgba(120,150,210,0.16)'; c.beginPath(); c.ellipse(px, py, 62, 9, 0, 0, Math.PI * 2); c.fill(); const p = (time * 0.9 + i * 0.27) % 1; c.strokeStyle = `rgba(200,220,255,${0.35 * (1 - p)})`; c.lineWidth = 1; c.beginPath(); c.ellipse(px + Math.sin(i * 7 + Math.floor(time * 0.9 + i * 0.27)) * 34, py, p * 17, p * 3.6, 0, 0, Math.PI * 2); c.stroke(); }
}

export function drawRain(c: C2D, time: number): void {
  c.strokeStyle = 'rgba(190,210,255,0.2)'; c.lineWidth = 1.1; c.beginPath();
  for (let i = 0; i < 70; i++) { const p = (grain(i, 1) + time * (1.5 + grain(i, 2))) % 1, x = ((grain(i, 3) * 800 - p * 60) % 780), y = p * (WORLD_H + 30) - 20; c.moveTo(x, y); c.lineTo(x - 3, y + 14); }
  c.stroke();
}

export interface Pose { walk: number; attack: AttackKind | null; phase: number; hurt: number; down: number; facing: number; step: number }
export interface Look { skin: string; top: string; pants: string; big: boolean; hero: boolean }
export const LOOKS: Record<'hrac' | 'rvac' | 'hromotluk', Look> = {
  hrac: { skin: '#F0BE92', top: '#F2B632', pants: '#2F4B8F', big: false, hero: true },
  rvac: { skin: '#DDA277', top: '#C93A48', pants: '#2D2D3C', big: false, hero: false },
  hromotluk: { skin: '#C98F68', top: '#7A4FC4', pants: '#26304A', big: true, hero: false },
};

/** `x` je levý okraj těla, `y` místo, kde stojí nohy. */
export function drawFighter(c: C2D, x: number, y: number, look: Look, pose: Pose, time: number): void {
  const cx = x + FIGHTER_W / 2, k = look.big ? 1.24 : 1;
  // Odraz na mokré zemi.
  c.save(); c.globalAlpha = 0.13; c.translate(cx, y + 2); c.scale(k, -0.55 * k); c.fillStyle = look.top; c.beginPath(); c.roundRect(-9, -46, 18, 46, 6); c.fill(); c.restore();
  groundShadow(c, cx + 6, y, 22 * k, 6);
  c.save(); c.translate(cx - pose.hurt * pose.facing * 4, y); c.scale(pose.facing * k, k);
  if (pose.down > 0) { c.translate(-6 * pose.down, -6 * pose.down); c.rotate(-Math.PI / 2 * pose.down); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  const w = Math.sin(pose.step), idle = Math.sin(time * 4 + x) * 0.8, act = pose.attack ? Math.sin(pose.phase * Math.PI) : 0;
  const kick = pose.attack === 'kop' ? act : 0, punch = pose.attack === 'pesti' ? act : 0, lean = -pose.hurt * 0.35 + punch * 0.2 - kick * 0.35;
  const limb = (pts: [number, number][], color: string, width: number): void => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); };
  const s = pose.walk * w;
  limb([[-2, -24], [-5 - s * 5, -13], [-7 - s * 9, -2 - Math.max(0, -Math.cos(pose.step)) * 4 * pose.walk]], shade(look.pants, -0.3), 6.4);
  c.fillStyle = '#14121C'; c.beginPath(); c.ellipse(-5 - s * 9, -1.5, 5.5, 2.8, 0, 0, Math.PI * 2); c.fill();
  c.save(); c.translate(0, -24); c.rotate(lean);
  limb([[-3, -17 + idle], [-9, -9 + idle], [0 - punch * 6, -13 + idle]], shade(look.skin, -0.25), 5);
  c.restore();
  if (kick > 0) { limb([[2, -24], [10 + kick * 6, -25 - kick * 5], [12 + kick * 24, -24 - kick * 7]], look.pants, 7); c.fillStyle = '#14121C'; c.save(); c.translate(15 + kick * 24, -25 - kick * 7); c.rotate(-1.1); c.beginPath(); c.ellipse(0, 0, 6, 3.2, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
  else { limb([[2, -24], [6 + s * 6, -13], [6 + s * 9, -2 - Math.max(0, Math.cos(pose.step)) * 4 * pose.walk]], look.pants, 6.8); c.fillStyle = '#14121C'; c.beginPath(); c.ellipse(8 + s * 9, -1.5, 5.8, 2.9, 0, 0, Math.PI * 2); c.fill(); }
  c.translate(0, -24); c.rotate(lean);
  const f = c.createLinearGradient(-9, -22, 9, 0); f.addColorStop(0, shade(look.top, 0.25)); f.addColorStop(0.5, look.top); f.addColorStop(1, shade(look.top, -0.45)); c.fillStyle = f; c.beginPath(); c.moveTo(-9, -21 + idle); c.quadraticCurveTo(0, -24 + idle, 9, -21 + idle); c.lineTo(7, 2); c.lineTo(-7, 2); c.closePath(); c.fill();
  c.fillStyle = '#17131F'; c.fillRect(-7, -1, 14, 3); if (look.hero) { c.fillStyle = '#ffffff'; c.fillRect(-1.4, -21 + idle, 2.8, 19); }
  // Hlava.
  c.fillStyle = look.skin; c.fillRect(-2, -26 + idle, 5, 6); c.beginPath(); c.ellipse(1, -31 + idle, 7.4, 8, 0, 0, Math.PI * 2); c.fill();
  if (look.big) { c.fillStyle = '#3A2B22'; c.beginPath(); c.ellipse(3, -26 + idle, 5.6, 4, 0, 0, Math.PI); c.fill(); c.strokeStyle = shade(look.skin, 0.4); c.lineWidth = 1.5; c.beginPath(); c.arc(-1, -33 + idle, 5, 3.6, 4.6); c.stroke(); }
  else if (look.hero) { c.fillStyle = '#2B1B14'; c.beginPath(); c.arc(0.4, -33 + idle, 7.8, Math.PI * 0.9, Math.PI * 1.95); c.fill(); c.fillStyle = '#E23B3B'; c.fillRect(-7, -35 + idle, 15, 3); limb([[-7, -33.5 + idle], [-13, -32 + Math.sin(time * 9) * 2 + idle], [-18, -34 + Math.sin(time * 9 - 1) * 3 + idle]], '#E23B3B', 2.2); }
  else { c.fillStyle = '#2A2A3A'; c.beginPath(); c.arc(1, -33 + idle, 7.8, Math.PI, 0); c.fill(); c.fillRect(-7, -33.5 + idle, 16, 2.6); }
  c.fillStyle = '#111018'; c.beginPath(); c.ellipse(5, -31 + idle, 1.3, pose.hurt > 0.2 ? 0.5 : 1.8, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#111018'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(2.4, -34.6 + idle); c.lineTo(7.4, -33.4 + idle); c.stroke();
  // Přední ruka: kryt, nebo úder.
  const hx = 9 + punch * 23, hy = -17 + idle - punch * 1.5; limb([[4, -17 + idle], [8 + punch * 6, -10 + idle - punch * 6], [hx, hy]], look.skin, 5.4); c.fillStyle = look.hero ? '#E23B3B' : shade(look.skin, -0.1); c.beginPath(); c.arc(hx + 1, hy, 4.4, 0, Math.PI * 2); c.fill();
  c.restore();
  if (punch > 0.5 || kick > 0.5) { const reach = (pose.attack === 'kop' ? 38 : 33) * k, ry = y - (pose.attack === 'kop' ? 32 : 42) * k; c.strokeStyle = withAlpha('#ffffff', 0.5 * act); c.lineWidth = 3; c.beginPath(); c.arc(cx, ry, reach, pose.facing > 0 ? -0.7 : Math.PI - 0.3, pose.facing > 0 ? 0.3 : Math.PI + 0.7); c.stroke(); }
}

/** Točící se hvězdy nad sraženým. */
export function drawDaze(c: C2D, x: number, y: number, time: number): void {
  for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; c.fillStyle = herniPaleta.zluta; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.6 : 4, b = (k / 10) * Math.PI * 2; c.lineTo(x + Math.cos(a) * 15 + Math.cos(b) * r, y - 20 + Math.sin(a) * 4 + Math.sin(b) * r); } c.fill(); }
}
