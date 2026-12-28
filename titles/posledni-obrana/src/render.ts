/** Kresba Poslední obrany: noční dvůr, kužel světlometu, příšerky a barikáda z pytlů. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, orb, block, grain, stars, ridge } from '@vevit-games/engine';
import { BARRICADE_W, BARRICADE_Y, TURRET_X, TURRET_Y, WORLD_H, WORLD_W, type Enemy } from '@vevit-games/rules/posledni-obrana';

type C2D = CanvasRenderingContext2D;
export const KIND_COLOR: Record<Enemy['kind'], string> = { bezec: herniPaleta.cervena, tezky: herniPaleta.fialova, plivac: herniPaleta.limetka };

export function drawYard(c: C2D, aim: number, time: number): void {
  cached(c, 'obrana-dvur', 0, 0, WORLD_W, WORLD_H, (g) => {
    const f = g.createLinearGradient(0, 0, 0, WORLD_H); f.addColorStop(0, '#0A1024'); f.addColorStop(0.2, '#182238'); f.addColorStop(1, '#2A3140');
    g.fillStyle = f; g.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let i = 0; i < 420; i++) { const y = 74 + grain(i, 2) ** 0.8 * (WORLD_H - 74), k = y / WORLD_H; g.fillStyle = withAlpha(grain(i, 3) > 0.5 ? '#7C8AA5' : '#05070E', 0.12); g.beginPath(); g.ellipse(grain(i, 1) * WORLD_W, y, (2 + grain(i, 4) * 9) * k, (1 + grain(i, 5) * 3) * k, 0, 0, Math.PI * 2); g.fill(); }
    // Vyšlapaná cesta k bráně.
    const p = g.createLinearGradient(0, 70, 0, WORLD_H); p.addColorStop(0, 'rgba(150,130,105,0.05)'); p.addColorStop(1, 'rgba(150,130,105,0.24)');
    g.fillStyle = p; g.beginPath(); g.moveTo(310, 70); g.bezierCurveTo(250, 200, 300, 320, 220, WORLD_H); g.lineTo(500, WORLD_H); g.bezierCurveTo(440, 320, 460, 200, 400, 70); g.fill();
  });
  stars(c, WORLD_W, 60, 0, 0, time, 40);
  glow(c, 90, 26, 46, '#CBD5E1', 0.7); c.fillStyle = '#F1F5F9'; c.beginPath(); c.arc(90, 26, 11, 0, Math.PI * 2); c.fill();
  ridge(c, WORLD_W, 78, 46, 0, '#101A2E', 'stromy', 3); ridge(c, WORLD_W, 84, 34, 14, '#0A1120', 'stromy', 8);
  // Mlha se válí po zemi.
  for (let i = 0; i < 5; i++) { const x = ((grain(i, 1) * 900 + time * (7 + i * 3)) % 1000) - 140, y = 100 + i * 52; c.fillStyle = 'rgba(148,163,184,0.045)'; c.beginPath(); c.ellipse(x, y, 150, 17, 0, 0, Math.PI * 2); c.fill(); }
  c.save(); c.translate(TURRET_X, TURRET_Y); c.rotate(aim);
  cached(c, 'obrana-svetlo', 0, -150, 520, 300, (g) => { const f = g.createRadialGradient(0, 150, 10, 0, 150, 520); f.addColorStop(0, 'rgba(255,236,180,0.4)'); f.addColorStop(0.6, 'rgba(255,236,180,0.14)'); f.addColorStop(1, 'rgba(255,236,180,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, 145); g.lineTo(520, 0); g.lineTo(520, 300); g.lineTo(0, 155); g.fill(); });
  c.restore();
}

export function drawEnemy(c: C2D, e: Pick<Enemy, 'kind' | 'hp' | 'maxHp'>, x: number, y: number, time: number, hit: number, aim: number): void {
  const color = KIND_COLOR[e.kind], walk = Math.sin(time * (e.kind === 'tezky' ? 6 : 13) + x);
  // Stín utíká od světlometu.
  const sx = x - TURRET_X, sy = y - TURRET_Y, d = Math.hypot(sx, sy) || 1;
  c.save(); c.globalAlpha = 0.36; c.fillStyle = '#000000'; c.translate(x, y + 9); c.rotate(Math.atan2(sy, sx)); c.beginPath(); c.ellipse(13, 0, 23, 9, 0, 0, Math.PI * 2); c.fill(); c.restore();
  const lit = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(Math.atan2(sy, sx) - aim), Math.cos(Math.atan2(sy, sx) - aim))) / 0.34) * (1 - d / 700);
  c.save(); c.translate(x - (sx / d) * -hit * 3, y + (sy / d) * hit * 3); c.scale(1 + hit * 0.18, 1 - hit * 0.14);
  if (e.kind === 'bezec') {
    c.strokeStyle = shade(color, -0.45); c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-4, 6); c.lineTo(-5, 11 + walk * 3); c.moveTo(4, 6); c.lineTo(5, 11 - walk * 3); c.stroke();
    c.fillStyle = shade(color, -0.3); c.beginPath(); c.moveTo(-9, -5); c.lineTo(-13, -16); c.lineTo(-3, -10); c.moveTo(9, -5); c.lineTo(13, -16); c.lineTo(3, -10); c.fill();
    orb(c, 0, -1 + Math.abs(walk) * -1.5, 11, color);
  } else if (e.kind === 'tezky') {
    c.fillStyle = shade(color, -0.45); c.beginPath(); c.roundRect(-13, 8, 10, 9 + walk * 2, 3); c.roundRect(3, 8, 10, 9 - walk * 2, 3); c.fill();
    orb(c, -17, 2 + walk * 2, 7, shade(color, -0.15)); orb(c, 17, 2 - walk * 2, 7, shade(color, -0.15));
    block(c, -15, -17, 30, 29, color, { radius: 8, shadow: false, gloss: 0.18 });
    c.fillStyle = shade(color, -0.35); for (const s of [-1, 0, 1]) { c.beginPath(); c.moveTo(s * 9 - 4, -16); c.lineTo(s * 9, -24); c.lineTo(s * 9 + 4, -16); c.fill(); }
  } else {
    c.fillStyle = shade(color, -0.4); c.beginPath(); c.ellipse(-12, 7, 6, 3.5, 0, 0, Math.PI * 2); c.ellipse(12, 7, 6, 3.5, 0, 0, Math.PI * 2); c.fill();
    const f = c.createRadialGradient(-4, -6, 2, 0, 0, 17); f.addColorStop(0, shade(color, 0.4)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.5)); c.fillStyle = f; c.beginPath(); c.ellipse(0, 0, 16, 11 + walk, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3F1D2B'; c.beginPath(); c.ellipse(0, 5, 6, 3 + walk * 0.7, 0, 0, Math.PI * 2); c.fill();
  }
  if (lit > 0) { c.globalAlpha = lit * 0.3; c.fillStyle = '#FFF3C4'; c.beginPath(); c.arc(0, -1, e.kind === 'tezky' ? 17 : 12, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
  const eye = e.kind === 'plivac' ? 5.4 : 4.4, ey = e.kind === 'tezky' ? -5 : -4;
  for (const s of [-1, 1]) { c.fillStyle = '#FFF7D6'; c.beginPath(); c.ellipse(s * eye, ey, 3.2, 3.8, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#111827'; c.beginPath(); c.arc(s * eye, ey + 1.2, 1.6, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = '#111827'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-eye - 3.4, ey - 5); c.lineTo(-eye + 2.6, ey - 2.8); c.moveTo(eye + 3.4, ey - 5); c.lineTo(eye - 2.6, ey - 2.8); c.stroke();
  if (hit > 0) { c.globalAlpha = hit * 0.65; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, -2, 15, 0, Math.PI * 2); c.fill(); }
  c.restore();
  if (e.hp < e.maxHp) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.roundRect(x - 15, y - 32, 30, 5, 2.5); c.fill(); c.fillStyle = e.hp / e.maxHp > 0.4 ? herniPaleta.zelena : herniPaleta.oranzova; c.beginPath(); c.roundRect(x - 14, y - 31, Math.max(3, 28 * (e.hp / e.maxHp)), 3, 1.5); c.fill(); }
}

export function drawBarrel(c: C2D, x: number, y: number, time: number): void {
  groundShadow(c, x + 6, y + 13, 16, 6);
  const f = c.createLinearGradient(x - 11, 0, x + 11, 0); f.addColorStop(0, '#FCA35A'); f.addColorStop(0.4, '#DC5A1E'); f.addColorStop(1, '#6B2408');
  c.fillStyle = f; c.beginPath(); c.roundRect(x - 11, y - 14, 22, 28, 4); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x - 11, y - 7, 22, 2); c.fillRect(x - 11, y + 5, 22, 2);
  c.fillStyle = '#FFB070'; c.beginPath(); c.ellipse(x, y - 13, 10, 3.4, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FDE047'; c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 5, y + 3.6); c.lineTo(x - 5, y + 3.6); c.fill();
  glow(c, x, y, 26, herniPaleta.oranzova, 0.22 + 0.12 * Math.sin(time * 4 + x));
}

export function drawBarricade(c: C2D, ratio: number, shake: number): void {
  const x0 = TURRET_X - BARRICADE_W / 2, n = 9, w = BARRICADE_W / n;
  c.save(); c.translate(shake, 0);
  groundShadow(c, TURRET_X + 8, BARRICADE_Y + 27, BARRICADE_W * 0.56, 11);
  for (let row = 1; row >= 0; row--) for (let i = 0; i < n - row; i++) {
    // Pytle mizí od krajů podle zbývající výdrže.
    const edge = Math.abs(i + row * 0.5 - (n - 1) / 2) / ((n - 1) / 2), lost = edge > ratio * 1.5 - (row ? 0.35 : 0);
    if (lost && ratio < 1) { if (!row) { c.fillStyle = '#4A3F33'; c.beginPath(); c.ellipse(x0 + (i + 0.5) * w, BARRICADE_Y + 22, w * 0.45, 4, 0, 0, Math.PI * 2); c.fill(); } continue; }
    const tone = shade('#A08B63', grain(i, row) * 0.24 - 0.1 - (1 - ratio) * 0.2);
    block(c, x0 + i * w + row * w * 0.5 + 0.5, BARRICADE_Y + (row ? -4 : 9), w - 1, 14, tone, { radius: 6, depth: 3, shadow: false, gloss: 0.14 });
    c.strokeStyle = 'rgba(60,45,25,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0 + (i + row * 0.5 + 0.5) * w, BARRICADE_Y + (row ? -3 : 10)); c.lineTo(x0 + (i + row * 0.5 + 0.5) * w, BARRICADE_Y + (row ? 8 : 21)); c.stroke();
  }
  c.restore();
}

export function drawTurret(c: C2D, aim: number, recoil: number, reload: number): void {
  groundShadow(c, TURRET_X + 6, TURRET_Y + 14, 26, 9);
  c.fillStyle = '#334155'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(TURRET_X, TURRET_Y); c.lineTo(TURRET_X + s * 19, TURRET_Y + 15); c.lineTo(TURRET_X + s * 13, TURRET_Y + 16); c.fill(); }
  c.save(); c.translate(TURRET_X, TURRET_Y); c.rotate(aim); c.translate(-recoil * 6, 0);
  block(c, 6, -7, 25, 5, '#94A3B8', { radius: 2, shadow: false }); block(c, 6, 2, 25, 5, '#94A3B8', { radius: 2, shadow: false });
  c.fillStyle = '#1E293B'; c.fillRect(29, -8, 5, 7); c.fillRect(29, 1, 5, 7);
  block(c, -12, -10, 22, 20, '#3F7F63', { radius: 6, shadow: false });
  c.fillStyle = '#FFF3C4'; c.beginPath(); c.arc(11, 0, 3, 0, Math.PI * 2); c.fill();
  if (recoil > 0.55) { glow(c, 40, 0, 34, '#FDE68A', 1); c.fillStyle = '#FFF7D6'; c.beginPath(); c.moveTo(33, -7); c.lineTo(50 + recoil * 8, 0); c.lineTo(33, 7); c.fill(); }
  c.restore();
  orb(c, TURRET_X, TURRET_Y, 7.5, '#4ADE80');
  if (reload > 0) { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 6; c.beginPath(); c.arc(TURRET_X, TURRET_Y, 25, 0, Math.PI * 2); c.stroke(); c.strokeStyle = herniPaleta.oranzova; c.lineWidth = 4; c.beginPath(); c.arc(TURRET_X, TURRET_Y, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - reload)); c.stroke(); }
}

export function drawShot(c: C2D, x: number, y: number, vx: number, vy: number, mine: boolean): void {
  if (mine) { glow(c, x, y, 14, herniPaleta.zluta, 0.8); c.lineCap = 'round'; c.strokeStyle = withAlpha(herniPaleta.zluta, 0.45); c.lineWidth = 4; c.beginPath(); c.moveTo(x - vx * 2, y - vy * 2); c.lineTo(x, y); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - vx * 0.8, y - vy * 0.8); c.lineTo(x, y); c.stroke(); return; }
  glow(c, x, y, 20, herniPaleta.limetka, 0.7); orb(c, x, y, 6, herniPaleta.limetka); orb(c, x - vx * 4, y - vy * 4, 3.4, herniPaleta.limetka); orb(c, x - vx * 7, y - vy * 7, 2, herniPaleta.limetka);
}
