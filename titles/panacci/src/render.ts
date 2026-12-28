/** Kresba Panáčků: krajina podle denní doby, kloubové jednotky, hrady ve třech stavech poškození. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, ridge, grain, block } from '@vevit-games/engine';
import { BASE_HP, type Unit, type UnitKind } from '@vevit-games/rules/panacci';

type C2D = CanvasRenderingContext2D;
export const VIEW_W = 900;
export const VIEW_H = 360;
export const GROUND_Y = 236;
export const BAR_Y = 288;
export const UNIT_COLOR: Record<UnitKind, string> = { kopac: herniPaleta.zluta, mecnik: herniPaleta.modra, lucistnik: herniPaleta.tyrkys, obrnenec: herniPaleta.fialova };
/** Řada v hloubce posouvá jednotku o kousek níž. */
export const rowY = (row = 0): number => GROUND_Y + row * 14;

const SKIES = [
  { top: '#3C6FA8', bottom: '#F3C98B', far: '#6F87A8', near: '#5B7F58', grass: '#5E8C3E', sun: '#FFF1B8' },
  { top: '#4B2F63', bottom: '#F08A5A', far: '#7A4A68', near: '#5A4A50', grass: '#5C6B3A', sun: '#FFC08A' },
  { top: '#0B1430', bottom: '#33416E', far: '#26325A', near: '#22304A', grass: '#2F4A3E', sun: '#E7EEFF' },
] as const;
/** Dopoledne, soumrak, noc — bitva postupuje dnem. */
export const timeOfDay = (tick: number): number => Math.floor(tick / 5400) % 3;

export function drawField(c: C2D, tick: number, time: number): void {
  const phase = timeOfDay(tick), s = SKIES[phase]!;
  cached(c, `panacci-pole${phase}`, 0, 0, VIEW_W, VIEW_H, (g) => {
    const f = g.createLinearGradient(0, 0, 0, GROUND_Y); f.addColorStop(0, s.top); f.addColorStop(1, s.bottom); g.fillStyle = f; g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (phase === 2) for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + grain(i, 1) * 0.6})`; g.fillRect(grain(i, 2) * VIEW_W, grain(i, 3) * 130, 1.6, 1.6); }
    glow(g, 660, phase === 1 ? 150 : 74, 130, s.sun, 0.75); g.fillStyle = s.sun; g.beginPath(); g.arc(660, phase === 1 ? 150 : 74, 22, 0, Math.PI * 2); g.fill();
    ridge(g, VIEW_W, 200, 90, 0, s.far, 'hory', 4); ridge(g, VIEW_W, 214, 46, 0, shade(s.near, 0.12), 'kopce', 9); ridge(g, VIEW_W, 226, 32, 0, shade(s.near, -0.15), 'stromy', 5);
    const e = g.createLinearGradient(0, 218, 0, VIEW_H); e.addColorStop(0, shade(s.grass, 0.18)); e.addColorStop(1, shade(s.grass, -0.45)); g.fillStyle = e; g.fillRect(0, 218, VIEW_W, VIEW_H);
    // Vyšlapaná cesta uprostřed bojiště.
    g.fillStyle = withAlpha('#9C7B4E', phase === 2 ? 0.3 : 0.55); g.beginPath(); g.moveTo(0, 230); for (let x = 0; x <= VIEW_W; x += 30) g.lineTo(x, 230 + grain(x, 1) * 5); for (let x = VIEW_W; x >= 0; x -= 30) g.lineTo(x, 270 + grain(x, 2) * 7); g.fill();
    for (let i = 0; i < 260; i++) { const x = grain(i, 11) * VIEW_W, y = 221 + grain(i, 12) * 62; g.strokeStyle = withAlpha(grain(i, 13) > 0.5 ? shade(s.grass, 0.35) : shade(s.grass, -0.4), 0.5); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 4); g.stroke(); }
    for (let i = 0; i < 16; i++) { const x = grain(i, 21) * VIEW_W, y = 224 + grain(i, 22) * 55; g.fillStyle = shade('#8A8C94', -0.1 - phase * 0.18); g.beginPath(); g.ellipse(x, y, 5, 3, 0, 0, Math.PI * 2); g.fill(); }
  });
  for (let i = 0; i < 4; i++) { const x = ((grain(i, 31) * 1100 + time * (4 + i * 2)) % 1100) - 100, y = 34 + i * 23; c.fillStyle = `rgba(255,255,255,${phase === 2 ? 0.07 : 0.3})`; c.beginPath(); c.ellipse(x, y, 46, 9, 0, 0, Math.PI * 2); c.ellipse(x + 18, y - 7, 25, 10, 0, 0, Math.PI * 2); c.fill(); }
}

export function drawCastle(c: C2D, x: number, hp: number, color: string, facing: 1 | -1, time: number, hit: number): void {
  const part = Math.max(0, hp / BASE_HP), state = part > 0.66 ? 0 : part > 0.33 ? 1 : 2, top = GROUND_Y - 100;
  c.save(); c.translate(x + (hit ? Math.sin(hit * 40) * 2 : 0), 0);
  groundShadow(c, 12, GROUND_Y + 26, 58, 11);
  c.scale(facing, 1);
  cached(c, `panacci-hrad${state}${color}${facing}`, -46, top - 40, 100, 172, (g) => {
    g.translate(46, 40 - top);
    const wall = (wx: number, wy: number, w: number, h: number): void => {
      const f = g.createLinearGradient(facing > 0 ? wx : wx + w, 0, facing > 0 ? wx + w : wx, 0); f.addColorStop(0, '#B4B0AA'); f.addColorStop(1, '#5F5C62'); g.fillStyle = f; g.fillRect(wx, wy, w, h);
      g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 1; for (let r = 0; r * 9 < h; r++) { g.beginPath(); g.moveTo(wx, wy + r * 9); g.lineTo(wx + w, wy + r * 9); g.stroke(); for (let k = r % 2 ? 7 : 0; k < w; k += 14) { g.beginPath(); g.moveTo(wx + k, wy + r * 9); g.lineTo(wx + k, Math.min(wy + h, wy + r * 9 + 9)); g.stroke(); } }
      for (let k = 0; k * 11 < w - 4; k++) if (!(state === 2 && k === 1) && !(state >= 1 && k === 3)) { g.fillStyle = '#9C989A'; g.fillRect(wx + k * 11, wy - 8, 7, 9); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(wx + k * 11, wy - 8, 7, 2); }
    };
    wall(-30, top + 28, 64, 98); wall(-38, top, 28, 126);
    g.fillStyle = '#2A1D16'; g.beginPath(); g.moveTo(8, GROUND_Y + 26); g.lineTo(8, GROUND_Y - 6); g.arc(20, GROUND_Y - 6, 12, Math.PI, 0); g.lineTo(32, GROUND_Y + 26); g.fill();
    g.fillStyle = '#5B3B22'; for (let k = 0; k < 4; k++) g.fillRect(9.5 + k * 5.6, GROUND_Y - 13, 4.6, 39); g.fillStyle = '#221610'; g.fillRect(8, GROUND_Y + 2, 24, 2.5);
    g.fillStyle = '#1C1822'; g.fillRect(-27, top + 18, 5, 15); g.fillRect(-27, top + 58, 5, 13); g.fillRect(-2, top + 44, 5, 11);
    if (state) { g.strokeStyle = 'rgba(20,14,14,0.8)'; g.lineWidth = 1.6; for (const [a, b] of [[-15, 26], [18, 46], [-30, 74]] as const) { g.beginPath(); g.moveTo(a, top + b); g.lineTo(a + 5, top + b + 10); g.lineTo(a + 1, top + b + 17); g.lineTo(a + 8, top + b + 27); g.stroke(); } }
    if (state === 2) { g.fillStyle = '#17131A'; g.beginPath(); g.moveTo(-20, top); g.lineTo(-9, top); g.lineTo(-9, top + 26); g.lineTo(-15, top + 14); g.fill(); g.beginPath(); g.ellipse(4, top + 66, 9, 11, 0.3, 0, Math.PI * 2); g.fill(); }
  }, 2);
  // Vlajka.
  c.strokeStyle = '#4A3A2A'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-24, top - 4); c.lineTo(-24, top - 36); c.stroke();
  c.fillStyle = color; c.beginPath(); c.moveTo(-24, top - 36); for (let k = 0; k <= 6; k++) c.lineTo(-24 + k * 4.4, top - 36 + Math.sin(time * 5 - k * 0.9) * k * 0.45); for (let k = 6; k >= 0; k--) c.lineTo(-24 + k * 4.4, top - 21 + Math.sin(time * 5 - k * 0.9) * k * 0.45); c.fill();
  if (state) for (let k = 0; k < state * 3; k++) { const p = (time * 0.35 + k * 0.31) % 1; c.fillStyle = `rgba(40,36,44,${0.5 * (1 - p)})`; c.beginPath(); c.arc(-12 + k * 7 + p * 10, top + 26 - p * 60, 5 + p * 13, 0, Math.PI * 2); c.fill(); }
  if (state === 2) for (let k = 0; k < 3; k++) { const h = 13 + Math.sin(time * 11 + k * 2) * 4, fx = -14 + k * 15; glow(c, fx, top + 28, 24, herniPaleta.oranzova, 0.6); c.fillStyle = '#FF9D3C'; c.beginPath(); c.moveTo(fx - 5, top + 30); c.quadraticCurveTo(fx - 3, top + 18, fx, top + 30 - h); c.quadraticCurveTo(fx + 4, top + 19, fx + 5, top + 30); c.fill(); }
  c.restore();
  c.fillStyle = 'rgba(8,10,20,0.75)'; c.beginPath(); c.roundRect(x - 36, top - 54, 72, 9, 4.5); c.fill();
  c.fillStyle = part > 0.3 ? herniPaleta.zelena : herniPaleta.cervena; if (part > 0) { c.beginPath(); c.roundRect(x - 34.5, top - 52.5, Math.max(6, 69 * part), 6, 3); c.fill(); }
}

/** `x` se předává zvlášť kvůli plynulému pohybu mezi kroky. */
export function drawUnit(c: C2D, unit: Pick<Unit, 'kind' | 'side' | 'hp' | 'maxHp' | 'striking' | 'row' | 'cooldown'>, x: number, time: number, moving: boolean, hurt = 0): void {
  const team = unit.side === 'hrac' ? '#3B82F6' : '#E5484D', kind = unit.kind, big = kind === 'obrnenec' ? 1.28 : kind === 'kopac' ? 0.92 : 1, y = rowY(unit.row);
  const face = unit.side === 'hrac' ? 1 : -1, ph = time * (kind === 'obrnenec' ? 6 : 9) + x * 0.05, w = moving ? Math.sin(ph) : 0, bob = moving ? Math.abs(Math.cos(ph)) * 1.2 : Math.sin(time * 3 + x) * 0.5;
  const act = unit.striking > 0 ? Math.sin((1 - unit.striking / 10) * Math.PI) : 0;
  groundShadow(c, x + 4, y + 1, 12 * big, 3.8);
  c.save(); c.translate(x - hurt * face * 3, y); c.scale(face * big, big); c.lineCap = 'round'; c.lineJoin = 'round';
  const line = (pts: number[], color: string, width: number): void => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); for (let i = 0; i < pts.length; i += 2) if (i) c.lineTo(pts[i]!, pts[i + 1]!); else c.moveTo(pts[i]!, pts[i + 1]!); c.stroke(); };
  const legs = kind === 'obrnenec' ? '#6B7280' : '#4A3A2C';
  line([-1.5, -13, -3 - w * 5, -1], shade(legs, -0.3), 4); line([1.5, -13, 3 + w * 5, -1], legs, 4);
  c.fillStyle = '#231A14'; c.fillRect(-4 - w * 5, -2.4, 6, 2.6); c.fillRect(1 + w * 5, -2.4, 6, 2.6);
  // Toulec, nebo plášť na zádech.
  if (kind === 'lucistnik') { line([-7, -26, -3, -13], '#6B4423', 4.5); line([-8, -29, -7, -25], '#E8E2D0', 2.5); }
  if (kind === 'mecnik' || kind === 'obrnenec') { c.fillStyle = shade(team, -0.35); c.beginPath(); c.moveTo(-3, -26 - bob); c.quadraticCurveTo(-11 - w, -16, -9 - w * 2, -6); c.lineTo(-2, -9); c.fill(); }
  const armor = kind === 'obrnenec', f = c.createLinearGradient(-6, -27, 6, -11); f.addColorStop(0, shade(armor ? '#C3CAD6' : team, 0.25)); f.addColorStop(1, shade(armor ? '#7D8798' : team, -0.4)); c.fillStyle = f; c.beginPath(); c.roundRect(-6, -27 - bob, 12, 16, 4); c.fill();
  c.fillStyle = armor ? team : '#3A2A1C'; c.fillRect(-6, -15 - bob, 12, 2.6); if (armor) c.fillRect(-1.5, -26 - bob, 3, 10);
  c.fillStyle = '#EBBE95'; c.beginPath(); c.arc(1, -32 - bob, 5.6, 0, Math.PI * 2); c.fill(); c.fillStyle = '#1C1512'; c.beginPath(); c.arc(3.8, -32 - bob, 0.9, 0, Math.PI * 2); c.fill();
  // Pokrývka hlavy podle druhu.
  if (kind === 'kopac') { c.fillStyle = '#F2B632'; c.beginPath(); c.arc(1, -34 - bob, 6.2, Math.PI, 0); c.fill(); c.fillRect(-6, -34.5 - bob, 15, 2); glow(c, 7, -36 - bob, 11, '#FFF2B0', 0.8); }
  else if (kind === 'lucistnik') { c.fillStyle = shade(team, -0.3); c.beginPath(); c.moveTo(-7, -29 - bob); c.quadraticCurveTo(-7, -40 - bob, 2, -39 - bob); c.quadraticCurveTo(7, -38 - bob, 5, -35 - bob); c.lineTo(-1, -34 - bob); c.lineTo(-3, -28 - bob); c.fill(); }
  else { const m = c.createLinearGradient(-6, -40, 6, -30); m.addColorStop(0, '#F1F4F9'); m.addColorStop(1, '#707A8C'); c.fillStyle = m; c.beginPath(); c.arc(1, -33 - bob, 6.6, Math.PI, 0); if (armor) { c.lineTo(7.6, -27 - bob); c.lineTo(-5.6, -27 - bob); } c.fill(); if (armor) { c.fillStyle = '#12141C'; c.fillRect(0, -33 - bob, 7.6, 2); } line([1, -40 - bob, -4, -44 - bob, -9, -42 - bob + Math.sin(time * 7)], team, 2.6); }
  // Zbraň s nápřahem.
  c.save(); c.translate(3, -22 - bob);
  if (kind === 'kopac') { c.rotate(-0.9 + (Math.sin(time * 4 + x) * 0.5 + 0.5) * 1.4); line([0, 0, 13, 0], '#7A5230', 2.6); line([11, -6, 14, 0, 11, 6], '#B8C0CC', 2.8); }
  else if (kind === 'lucistnik') { const pull = unit.cooldown < 24 ? 1 - unit.cooldown / 24 : 0; line([0, 0, 9, -1], '#EBBE95', 3); c.strokeStyle = '#8A5A2E'; c.lineWidth = 2.4; c.beginPath(); c.arc(4, -1, 11, -1.15, 1.15); c.stroke(); line([8.5, -11, 7 - pull * 7, -1, 8.5, 9], 'rgba(255,255,255,0.75)', 0.9); if (pull > 0.2) line([7 - pull * 7, -1, 18 - pull * 4, -1], '#EFE7D2', 1.5); }
  else { c.rotate(-0.75 + act * 1.9); const len = armor ? 21 : 18; line([0, 0, 5, 0], armor ? '#9AA3B2' : '#EBBE95', 3.6); line([5, -3.5, 5, 3.5], '#C99A3A', 2.4); line([6, 0, len, 0], '#E9EEF6', armor ? 4 : 2.8); line([7, -0.6, len - 1, -0.6], '#ffffff', 1); if (act > 0.2) { c.strokeStyle = `rgba(255,255,255,${0.55 * act})`; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, len, -1, 0); c.stroke(); } }
  c.restore();
  if (kind === 'mecnik') { c.fillStyle = shade(team, -0.1); c.beginPath(); c.ellipse(7, -19 - bob, 3.4, 6.4, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#E5C15A'; c.beginPath(); c.arc(7.4, -19 - bob, 1.5, 0, Math.PI * 2); c.fill(); }
  if (armor) { c.fillStyle = shade(team, 0.05); c.beginPath(); c.moveTo(5, -27 - bob); c.lineTo(12, -26 - bob); c.lineTo(12, -15 - bob); c.lineTo(8.5, -9 - bob); c.lineTo(5, -14 - bob); c.fill(); c.strokeStyle = '#D7DDE8'; c.lineWidth = 1.4; c.stroke(); }
  if (hurt > 0) { c.globalAlpha = hurt * 0.6; c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(-7, -38 - bob, 14, 34, 6); c.fill(); }
  c.restore();
  if (unit.hp < unit.maxHp) { const top = y - 46 * big; c.fillStyle = 'rgba(8,10,20,0.7)'; c.beginPath(); c.roundRect(x - 13, top, 26, 5, 2.5); c.fill(); c.fillStyle = unit.side === 'hrac' ? herniPaleta.zelena : herniPaleta.oranzova; c.beginPath(); c.roundRect(x - 12, top + 1, Math.max(3, 24 * (unit.hp / unit.maxHp)), 3, 1.5); c.fill(); }
}

export function drawArrow(c: C2D, x: number, y: number, angle: number, alpha = 1): void {
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(angle); c.lineCap = 'round';
  c.strokeStyle = '#8A6A42'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-9, 0); c.lineTo(5, 0); c.stroke();
  c.fillStyle = '#E3E8F0'; c.beginPath(); c.moveTo(9, 0); c.lineTo(4, -2.4); c.lineTo(4, 2.4); c.fill(); c.strokeStyle = '#F5F0E0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10, -2.4); c.lineTo(-7, 0); c.lineTo(-10, 2.4); c.stroke(); c.restore();
}

export interface Card { kind: UnitKind; x: number; y: number; w: number; h: number }
export function drawCard(c: C2D, card: Card, label: string, cost: number, note: string, gold: number, time: number): void {
  const ready = gold >= cost, color = UNIT_COLOR[card.kind];
  block(c, card.x, card.y, card.w, card.h, ready ? shade(color, -0.55) : '#20242F', { radius: 10, shadow: true });
  if (!ready) { c.fillStyle = withAlpha(color, 0.22); c.beginPath(); c.roundRect(card.x, card.y, card.w * Math.min(1, gold / cost), card.h, 10); c.fill(); }
  c.strokeStyle = withAlpha(color, ready ? 0.9 : 0.25); c.lineWidth = 2; c.beginPath(); c.roundRect(card.x + 1, card.y + 1, card.w - 2, card.h - 2, 9); c.stroke();
  c.save(); c.beginPath(); c.roundRect(card.x, card.y, card.w, card.h, 10); c.clip(); c.globalAlpha = ready ? 1 : 0.45; c.translate(card.x + 28, card.y + 54 - rowY(0)); drawUnit(c, { kind: card.kind, side: 'hrac', hp: 1, maxHp: 1, striking: 0, cooldown: 40, row: 0 }, 0, time, false); c.restore();
  c.textAlign = 'left'; c.textBaseline = 'top'; c.font = '700 15px Inter, system-ui, sans-serif'; c.fillStyle = ready ? '#ffffff' : 'rgba(255,255,255,0.45)'; c.fillText(label, card.x + 56, card.y + 9);
  c.font = '600 13px Inter, system-ui, sans-serif'; c.fillStyle = ready ? herniPaleta.zluta : 'rgba(255,255,255,0.4)'; c.beginPath(); c.arc(card.x + 61, card.y + 35, 5, 0, Math.PI * 2); c.fill(); c.fillText(String(cost), card.x + 71, card.y + 28);
  c.font = '500 11px Inter, system-ui, sans-serif'; c.fillStyle = 'rgba(255,255,255,0.65)'; c.fillText(note, card.x + 56, card.y + 45);
}
