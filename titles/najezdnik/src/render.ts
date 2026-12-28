/** Kresba Nájezdníka: vrstvená základna, kovové dlaždice podle sousedů, roboti a záblesky střel. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, orb, block, grain } from '@vevit-games/engine';
import { TILE, type Enemy } from '@vevit-games/rules/najezdnik';

type C2D = CanvasRenderingContext2D;
const TONES = [['#101A33', '#2B4C7E', '#4A5A78'], ['#2A1230', '#7A3560', '#6B4A66'], ['#0E2A2C', '#2C6E6A', '#44665F'], ['#2B1A10', '#8A5230', '#6E5644']] as const;
export const toneFor = (level: number): readonly [string, string, string] => TONES[Math.floor(level / 3) % TONES.length]!;

export function drawBase(c: C2D, w: number, h: number, camera: number, level: number, time: number): void {
  const [dark, mid] = toneFor(level);
  cached(c, `najezd-stena${dark}`, 0, 0, w, h, (g) => { const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, shade(dark, -0.3)); f.addColorStop(0.6, dark); f.addColorStop(1, shade(mid, -0.35)); g.fillStyle = f; g.fillRect(0, 0, w, h); });
  // Vzdálená hala s okny, potrubí a blízké nosníky.
  for (let i = Math.floor((camera * 0.15) / 150) - 1; i * 150 - camera * 0.15 < w; i++) {
    const x = i * 150 - camera * 0.15;
    c.fillStyle = withAlpha(shade(mid, -0.2), 0.5); c.beginPath(); c.roundRect(x + 18, 34, 112, h - 80, 10); c.fill();
    const f = c.createLinearGradient(0, 48, 0, 130); f.addColorStop(0, withAlpha(shade(mid, 0.6), 0.42)); f.addColorStop(1, withAlpha(mid, 0.12)); c.fillStyle = f; c.beginPath(); c.roundRect(x + 30, 48, 88, 74, 6); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; for (let k = 0; k < 6; k++) c.fillRect(x + 36 + grain(i, k) * 76, 54 + grain(k, i) * 58, 1.4, 1.4);
    c.fillStyle = withAlpha(dark, 0.8); c.fillRect(x + 72, 48, 4, 74); c.fillRect(x + 30, 84, 88, 3);
  }
  for (const [y, r, sp] of [[20, 7, 0.32], [150, 5, 0.36]] as const) {
    const f = c.createLinearGradient(0, y - r, 0, y + r); f.addColorStop(0, shade(mid, 0.15)); f.addColorStop(0.4, shade(mid, -0.15)); f.addColorStop(1, shade(dark, -0.4)); c.fillStyle = f; c.fillRect(0, y - r, w, r * 2);
    c.fillStyle = shade(mid, -0.3); for (let x = -((camera * sp) % 90); x < w; x += 90) c.fillRect(x, y - r - 2, 8, r * 2 + 4);
  }
  for (let i = Math.floor((camera * 0.55) / 260) - 1; i * 260 - camera * 0.55 < w; i++) {
    const x = i * 260 - camera * 0.55, on = Math.sin(time * 1.5 + i * 2) > -0.7;
    const f = c.createLinearGradient(x, 0, x + 26, 0); f.addColorStop(0, shade(dark, 0.14)); f.addColorStop(1, shade(dark, -0.55)); c.fillStyle = f; c.fillRect(x, 0, 26, h);
    c.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 8; k++) c.fillRect(x + 4, 12 + k * 34, 18, 3);
    c.fillStyle = on ? herniPaleta.oranzova : '#4A2410'; c.fillRect(x + 9, 58, 8, 14); if (on) glow(c, x + 13, 65, 40, herniPaleta.oranzova, 0.6);
  }
}

export function drawTile(c: C2D, tx: number, ty: number, at: (x: number, y: number) => string, level: number): void {
  const char = at(tx, ty), x = tx * TILE, y = ty * TILE, tone = toneFor(level)[2];
  if (char === '#') {
    const top = at(tx, ty - 1) !== '#', left = at(tx - 1, ty) !== '#', right = at(tx + 1, ty) !== '#', v = Math.floor(grain(tx, ty) * 5);
    cached(c, `najezd-kov:${tone}${top}${left}${right}${v}`, x, y, TILE, TILE, (g) => {
      const f = g.createLinearGradient(0, 0, 0, TILE); f.addColorStop(0, shade(tone, top ? 0.05 : -0.3)); f.addColorStop(1, shade(tone, -0.45)); g.fillStyle = f; g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeRect(0.5, 0.5, TILE, TILE);
      g.fillStyle = 'rgba(255,255,255,0.18)'; for (const [rx, ry] of [[4, 8], [20, 8], [4, 20], [20, 20]] as const) { g.beginPath(); g.arc(rx, ry, 1.1, 0, Math.PI * 2); g.fill(); }
      if (v === 1) { g.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 3; k++) g.fillRect(8, 11 + k * 4, 9, 2); }
      if (v === 2) { g.strokeStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.moveTo(6, 12); g.lineTo(12, 17); g.lineTo(10, 22); g.stroke(); }
      if (left) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 0, 2, TILE); }
      if (right) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(TILE - 2.5, 0, 2.5, TILE); }
      if (top) { g.fillStyle = shade(tone, 0.42); g.fillRect(0, 0, TILE + 0.5, 3); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 3, TILE + 0.5, 2); }
    });
  } else if (char === '=') {
    cached(c, `najezd-lavka${tone}`, x, y, TILE, TILE, (g) => {
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(2, 17, TILE, 4); const f = g.createLinearGradient(0, 1, 0, 17); f.addColorStop(0, shade(tone, 0.5)); f.addColorStop(0.3, shade(tone, 0.1)); f.addColorStop(1, shade(tone, -0.45)); g.fillStyle = f; g.fillRect(0, 1, TILE + 0.5, 15);
      g.fillStyle = 'rgba(0,0,0,0.42)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(k * 8 + 1, 13); g.lineTo(k * 8 + 4, 6); g.lineTo(k * 8 + 7, 13); g.fill(); }
      g.fillStyle = herniPaleta.zluta; g.fillRect(0, 1, TILE + 0.5, 2);
    }, 1);
  } else if (char === '^') {
    glow(c, x + 12, y + 18, 20, herniPaleta.cervena, 0.35);
    cached(c, 'najezd-bodaky', x, y, TILE, TILE, (g) => { for (let i = 0; i < 3; i++) { const f = g.createLinearGradient(i * 8, 0, i * 8 + 8, 0); f.addColorStop(0, '#FECACA'); f.addColorStop(0.45, '#EF4444'); f.addColorStop(1, '#7F1D1D'); g.fillStyle = f; g.beginPath(); g.moveTo(i * 8, TILE); g.lineTo(i * 8 + 4, TILE * 0.32); g.lineTo(i * 8 + 8, TILE); g.fill(); } });
  }
}

export function drawExit(c: C2D, x: number, y: number, time: number): void {
  glow(c, x + 12, y, 60, herniPaleta.zelena, 0.7 + 0.2 * Math.sin(time * 3));
  block(c, x - 3, y - TILE - 3, TILE + 6, TILE * 2 + 3, '#3D4F5C', { radius: 5, shadow: false });
  const f = c.createLinearGradient(0, y - TILE, 0, y + TILE); f.addColorStop(0, '#D1FAE5'); f.addColorStop(1, '#059669'); c.fillStyle = f; c.beginPath(); c.roundRect(x + 2, y - TILE + 3, TILE - 4, TILE * 2 - 3, 3); c.fill();
  c.fillStyle = 'rgba(6,78,59,0.7)'; for (let k = 0; k < 3; k++) { const p = ((time * 0.7 + k / 3) % 1), ax = x + 5 + p * 9; c.globalAlpha = Math.sin(p * Math.PI); c.beginPath(); c.moveTo(ax, y - 6); c.lineTo(ax + 5, y); c.lineTo(ax, y + 6); c.lineTo(ax + 2, y); c.fill(); } c.globalAlpha = 1;
}

export function drawPickup(c: C2D, kind: 'lekarna' | 'naboje', x: number, y: number, time: number): void {
  const by = y + Math.sin(time * 3.4 + x) * 2.4, heal = kind === 'lekarna', color = heal ? '#F8FAFC' : '#5E7A3A';
  groundShadow(c, x + 2, y + 12, 10, 3.5, 0.2); glow(c, x, by, 24, heal ? herniPaleta.cervena : herniPaleta.zluta, 0.55);
  block(c, x - 9, by - 7, 18, 14, color, { radius: 4, shadow: false });
  if (heal) { c.fillStyle = '#DC2626'; c.fillRect(x - 5, by - 1.6, 10, 3.2); c.fillRect(x - 1.6, by - 5, 3.2, 10); }
  else for (let k = -1; k <= 1; k++) { c.fillStyle = '#FACC15'; c.beginPath(); c.roundRect(x + k * 5 - 1.6, by - 4.5, 3.2, 9, [2, 2, 0, 0]); c.fill(); }
}

export function drawEnemy(c: C2D, e: Pick<Enemy, 'kind' | 'dir' | 'hp' | 'cooldown'>, x: number, y: number, w: number, h: number, time: number, hit: number, look: number): void {
  const cx = x + w / 2, foot = y + h;
  groundShadow(c, cx + 2, foot, w * 0.75, 3.6);
  // Před výstřelem se oko rozsvítí, takže je útok vidět předem.
  const charge = Math.max(0, 1 - e.cooldown / 22);
  if (e.kind === 'vez') {
    block(c, x - 3, foot - 10, w + 6, 10, '#5B4B8A', { radius: 3, shadow: false }); c.fillStyle = '#3B3060'; c.fillRect(cx - 4, foot - 15, 8, 6);
    c.save(); c.translate(cx, y + 5); c.scale(look, 1); block(c, 4, -3, 13, 6, '#8E9AB5', { radius: 2, shadow: false }); c.restore();
    orb(c, cx, y + 5, 8.5, herniPaleta.fialova);
    c.fillStyle = '#1E1B3A'; c.beginPath(); c.arc(cx + look * 3, y + 4, 3.6, 0, Math.PI * 2); c.fill();
    if (charge) glow(c, cx + look * 18, y + 5, 22, herniPaleta.limetka, charge);
    orb(c, cx + look * 3, y + 4, 2.2, charge > 0.2 ? '#FDE047' : herniPaleta.cervena);
  } else {
    const s = Math.sin(time * 9 + x * 0.1);
    c.strokeStyle = '#475569'; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const k of [-1, 0, 1]) { const st = Math.sin(time * 9 + k * 2) * 3; c.beginPath(); c.moveTo(cx + k * 4, foot - 8); c.lineTo(cx + k * 8 + st * 0.5, foot - 6); c.lineTo(cx + k * 8 + st, foot); c.stroke(); }
    block(c, x - 1, y + s * 0.7, w + 2, h - 7, '#7E9B2C', { radius: 6, shadow: false });
    c.fillStyle = '#1C2510'; c.beginPath(); c.roundRect(cx - 6 + e.dir * 2, y + 3 + s * 0.7, 12, 6, 3); c.fill();
    if (charge) glow(c, cx + e.dir * 5, y + 6, 18, herniPaleta.zluta, charge);
    c.fillStyle = charge > 0.2 ? '#FDE047' : '#F87171'; c.beginPath(); c.arc(cx + e.dir * 5, y + 6 + s * 0.7, 2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#94A3B8'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(cx - 3, y); c.lineTo(cx - 5, y - 6 + s); c.stroke();
  }
  if (hit > 0) { c.fillStyle = `rgba(255,255,255,${hit * 0.75})`; c.beginPath(); c.roundRect(x - 2, y - 2, w + 4, h + 1, 5); c.fill(); }
}

export function drawHero(c: C2D, x: number, y: number, w: number, h: number, facing: number, pose: { run: boolean; air: boolean; vy: number; phase: number; up: boolean; recoil: number }, color: string): void {
  const p = Math.sin(pose.phase * 0.32), bob = pose.run && !pose.air ? Math.abs(p) * 1.3 : 0;
  c.save(); c.translate(x + w / 2, y + h); c.scale(facing, 1); c.lineCap = 'round'; c.lineJoin = 'round';
  const a = pose.air ? 3 : pose.run ? p * 5 : 1.5;
  c.strokeStyle = '#2B3448'; c.lineWidth = 4.2; c.beginPath(); c.moveTo(-2, -8 - bob); c.lineTo(-2 - a, -2); c.moveTo(2, -8 - bob); c.lineTo(2 + a, pose.air ? -4 : -2); c.stroke();
  c.fillStyle = '#0F172A'; c.beginPath(); c.roundRect(-5 - a, -3, 7, 3, 1.5); c.roundRect(a, pose.air ? -5 : -3, 7, 3, 1.5); c.fill();
  // Tryskový batoh: ve stoupání plivne plamen.
  c.fillStyle = '#64748B'; c.beginPath(); c.roundRect(-9, -17 - bob, 5, 10, 2); c.fill();
  if (pose.air && pose.vy < -1) { glow(c, -6.5, -4, 14, herniPaleta.oranzova, 0.9); c.fillStyle = '#FDE68A'; c.beginPath(); c.moveTo(-9, -7); c.lineTo(-6.5, 1 + Math.sin(pose.phase) * 2); c.lineTo(-4, -7); c.fill(); }
  const f = c.createLinearGradient(-6, -18, 6, -6); f.addColorStop(0, shade(color, 0.32)); f.addColorStop(1, shade(color, -0.4)); c.fillStyle = f; c.beginPath(); c.roundRect(-5.5, -17 - bob, 11, 11, 3.5); c.fill();
  c.save(); c.translate(1, -12.5 - bob); if (pose.up) c.rotate(-Math.PI / 2); c.translate(-pose.recoil * 3, 0);
  c.strokeStyle = shade(color, -0.2); c.lineWidth = 3.2; c.beginPath(); c.moveTo(-1, 0); c.lineTo(5, 1); c.stroke();
  c.fillStyle = '#334155'; c.beginPath(); c.roundRect(3, -2.4, 13, 4.4, 1.4); c.fill(); c.fillStyle = '#7DD3FC'; c.fillRect(6, -1.4, 6, 1.4);
  if (pose.recoil > 0.35) { glow(c, 19, 0, 20, herniPaleta.zluta, pose.recoil); c.fillStyle = '#FFF7D6'; c.beginPath(); c.moveTo(16, -3); c.lineTo(25, 0); c.lineTo(16, 3); c.fill(); }
  c.restore();
  const m = c.createRadialGradient(-2, -23, 1, 0, -20, 8); m.addColorStop(0, '#ffffff'); m.addColorStop(0.5, '#CBD5E1'); m.addColorStop(1, '#64748B'); c.fillStyle = m; c.beginPath(); c.arc(0, -20 - bob, 6.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0C4A6E'; c.beginPath(); c.roundRect(-0.5, -23 - bob, 7.6, 5.6, 2.6); c.fill(); c.fillStyle = '#7DD3FC'; c.fillRect(2.5, -22 - bob, 3, 1.5);
  c.restore();
}

export function drawShot(c: C2D, x: number, y: number, vx: number, vy: number, mine: boolean): void {
  const color = mine ? herniPaleta.zluta : herniPaleta.limetka;
  glow(c, x, y, 18, color, 0.9); c.lineCap = 'round'; c.strokeStyle = withAlpha(color, 0.5); c.lineWidth = 5; c.beginPath(); c.moveTo(x - vx * 1.8, y - vy * 1.8); c.lineTo(x, y); c.stroke();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x - vx * 0.8, y - vy * 0.8); c.lineTo(x, y); c.stroke();
}
