/** Kresba Lodí: dvě moře s vlnami, lodě s palubou, oheň, kouř a šplouchnutí. */

import { backdrop, boardFrame, cached, grain, shade, withAlpha } from '@vevit-games/engine';
import { SIZE } from '@vevit-games/rules/lode';

type C2D = CanvasRenderingContext2D;

export const VW = 720;
export const VH = 480;
export const CELL = 30;
export const LX = 34;
export const RX = VW - 30 - CELL * SIZE;
export const BY = 84;
export const SIDE = CELL * SIZE;

export const cellCenter = (x0: number, i: number): [number, number] => [x0 + (i % SIZE + 0.5) * CELL, BY + (Math.floor(i / SIZE) + 0.5) * CELL];

export function drawTable(c: C2D, w = VW, h = VH): void {
  backdrop(c, w, h, { top: '#1C2B3A', bottom: '#0B131C', light: '#BFE3FF', pattern: 'sum', vignette: 0.5 });
}

/** Hladina se čtvercovou sítí; vlny jsou řady krátkých odlesků, které plují. */
export function drawSea(c: C2D, x0: number, title: string, active: boolean, time: number): void {
  c.font = '700 15px Inter, system-ui, sans-serif';
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillStyle = active ? '#8FE3C0' : '#A9B9C9';
  c.fillText(title, x0, BY - 32);
  boardFrame(c, x0, BY, SIDE, SIDE, 7, '#33475C');
  cached(c, 'lode-more', x0, BY, SIDE, SIDE, (g) => {
    const f = g.createLinearGradient(0, 0, SIDE * 0.5, SIDE);
    f.addColorStop(0, '#2C86AE'); f.addColorStop(0.5, '#1A6189'); f.addColorStop(1, '#0E3E60');
    g.fillStyle = f; g.fillRect(0, 0, SIDE, SIDE);
    // Mělčiny a hlubší místa.
    for (let k = 0; k < 14; k++) {
      const x = grain(k, 1) * SIDE, y = grain(k, 2) * SIDE, r = 30 + grain(k, 3) * 60;
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      const color = grain(k, 4) > 0.5 ? '#54B8D6' : '#062A45';
      s.addColorStop(0, withAlpha(color, 0.22)); s.addColorStop(1, withAlpha(color, 0));
      g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  c.save();
  c.beginPath(); c.rect(x0, BY, SIDE, SIDE); c.clip();
  c.lineCap = 'round';
  for (let k = 0; k < 46; k++) {
    const y = BY + ((k * 13.7 + Math.sin(time * 0.7 + k) * 3) % SIDE);
    const x = x0 + ((grain(k, 9) * SIDE + time * (5 + grain(k, 8) * 6)) % (SIDE + 40)) - 20;
    const w = 7 + grain(k, 7) * 12, a = 0.1 + 0.13 * (0.5 + 0.5 * Math.sin(time * 1.4 + k * 1.7));
    c.strokeStyle = `rgba(214,243,255,${a})`; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w / 2, y - 3, x, y); c.quadraticCurveTo(x + w / 2, y + 2.4, x + w, y); c.stroke();
  }
  c.strokeStyle = 'rgba(220,240,255,0.17)'; c.lineWidth = 1;
  c.beginPath();
  for (let k = 1; k < SIZE; k++) { c.moveTo(x0 + k * CELL + 0.5, BY); c.lineTo(x0 + k * CELL + 0.5, BY + SIDE); c.moveTo(x0, BY + k * CELL + 0.5); c.lineTo(x0 + SIDE, BY + k * CELL + 0.5); }
  c.stroke();
  c.restore();
  c.font = '600 10px Inter, system-ui, sans-serif'; c.fillStyle = '#8CA2B6'; c.textAlign = 'center';
  for (let k = 0; k < SIZE; k++) {
    c.fillText('ABCDEFGHIJ'[k]!, x0 + (k + 0.5) * CELL, BY - 14);
    c.fillText(String(k + 1), x0 - 16, BY + (k + 0.5) * CELL);
  }
}

/** Loď shora na délku `n` polí, příď vpravo. Kreslí se do obdélníku n×1. */
function hull(g: C2D, n: number, sunk: boolean): void {
  const L = n * CELL, tone = sunk ? '#4C5866' : '#A7B4C2';
  const path = (d: number): void => {
    g.beginPath();
    g.moveTo(5 + d, 8 + d); g.lineTo(L - 15, 6 + d); g.quadraticCurveTo(L - 5, 9 + d, L - 3 - d, CELL / 2);
    g.quadraticCurveTo(L - 5, CELL - 9 - d, L - 15, CELL - 6 - d); g.lineTo(5 + d, CELL - 8 - d); g.quadraticCurveTo(2 + d, CELL / 2, 5 + d, 8 + d); g.closePath();
  };
  const f = g.createLinearGradient(0, 4, 0, CELL - 4);
  f.addColorStop(0, shade(tone, 0.28)); f.addColorStop(0.45, tone); f.addColorStop(1, shade(tone, -0.4));
  g.fillStyle = f; path(0); g.fill();
  g.strokeStyle = shade(tone, -0.55); g.lineWidth = 1.2; g.stroke();
  g.fillStyle = sunk ? '#3E4954' : '#8C7B62'; path(2.6); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 0.7;
  for (let y = 11; y < CELL - 9; y += 2.6) { g.beginPath(); g.moveTo(7, y); g.lineTo(L - 12, y); g.stroke(); }
  const box = (x: number, w: number, h: number, color: string): void => {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 1.5, CELL / 2 - h / 2 + 2, w, h);
    const b = g.createLinearGradient(0, CELL / 2 - h / 2, 0, CELL / 2 + h / 2);
    b.addColorStop(0, shade(color, 0.3)); b.addColorStop(1, shade(color, -0.25));
    g.fillStyle = b; g.fillRect(x, CELL / 2 - h / 2, w, h);
  };
  const turret = (x: number, dir: number): void => {
    g.strokeStyle = shade(tone, -0.45); g.lineWidth = 2;
    for (const o of [-1.8, 1.8]) { g.beginPath(); g.moveTo(x, CELL / 2 + o); g.lineTo(x + dir * 10, CELL / 2 + o); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x + 1, CELL / 2 + 1.6, 4.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = shade(tone, 0.12); g.beginPath(); g.arc(x, CELL / 2, 4.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(x - 1.2, CELL / 2 - 1.4, 1.4, 0, Math.PI * 2); g.fill();
  };
  if (n === 1) { box(9, 8, 8, tone); return; }
  turret(L - 19, 1);
  box(L * 0.42 - 4, n > 2 ? 15 : 10, 10, tone);
  box(L * 0.42, 5, 5, shade(tone, 0.2));
  if (n > 2) { g.fillStyle = '#2B2F38'; g.beginPath(); g.ellipse(L * 0.42 - 12, CELL / 2, 4, 3.4, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#C6443C'; g.fillRect(L * 0.42 - 13, CELL / 2 - 3.2, 2, 6.4); turret(15, -1); }
}

export interface ShipLook { x: number; y: number; length: number; horizontal: boolean; sunk: number; alpha?: number; lift?: number; bad?: boolean }

export function drawShip(c: C2D, s: ShipLook, time: number, salt: number): void {
  const L = s.length * CELL, lift = s.lift ?? 0;
  const bob = Math.sin(time * 1.3 + salt * 1.9), sink = s.sunk;
  c.save();
  c.globalAlpha *= (s.alpha ?? 1) * (1 - sink * 0.2);
  c.translate(s.x, s.y - lift * 6);
  if (!s.horizontal) { c.translate(CELL, 0); c.rotate(Math.PI / 2); }
  c.translate(L / 2, CELL / 2);
  c.rotate(bob * 0.012 * (1 - sink) + sink * 0.09 * (salt % 2 ? 1 : -1));
  c.scale(1 + bob * 0.008 + lift * 0.06, 1 - sink * 0.12 + lift * 0.06);
  c.translate(-L / 2, -CELL / 2);
  // Stín na vodě a pěna kolem trupu.
  c.fillStyle = 'rgba(3,20,36,0.4)';
  c.beginPath(); c.ellipse(L / 2 + (s.horizontal ? 3 : 4) + lift * 5, CELL / 2 + (s.horizontal ? 5 : -3) + lift * 6, L / 2 - 1, 10, 0, 0, Math.PI * 2); c.fill();
  if (sink < 0.5 && !lift) { c.strokeStyle = `rgba(230,248,255,${0.32 + 0.12 * bob})`; c.lineWidth = 1.5; c.beginPath(); c.ellipse(L / 2, CELL / 2, L / 2 + 0.5 + bob, 11.6 + bob * 0.6, 0, 0, Math.PI * 2); c.stroke(); }
  cached(c, `lod:${s.length}:${sink > 0.5}`, 0, 0, L, CELL, (g) => hull(g, s.length, sink > 0.5));
  if (sink > 0) { c.fillStyle = `rgba(20,88,124,${0.28 * sink})`; c.beginPath(); c.roundRect(2, 5, L - 4, CELL - 10, 9); c.fill(); }
  if (s.bad) { c.fillStyle = 'rgba(240,80,70,0.45)'; c.beginPath(); c.roundRect(1, 3, L - 2, CELL - 6, 10); c.fill(); }
  c.restore();
}

/** Plameny na zasaženém poli. */
export function drawFire(c: C2D, x: number, y: number, time: number, salt: number, strength: number): void {
  c.fillStyle = 'rgba(15,12,14,0.65)'; c.beginPath(); c.ellipse(x, y + 1, 9, 7, 0, 0, Math.PI * 2); c.fill();
  c.save();
  c.globalCompositeOperation = 'lighter';
  const glow = c.createRadialGradient(x, y, 0, x, y, 19);
  glow.addColorStop(0, `rgba(255,150,50,${0.5 * strength})`); glow.addColorStop(1, 'rgba(255,90,20,0)');
  c.fillStyle = glow; c.fillRect(x - 19, y - 19, 38, 38);
  c.restore();
  for (const [size, color] of [[1, '#F2542D'], [0.68, '#FF9F2E'], [0.36, '#FFE98A']] as const) {
    c.fillStyle = color;
    for (let k = -1; k <= 1; k++) {
      const f = 0.75 + 0.25 * Math.sin(time * (9 + k * 2) + salt * 2.1 + k * 2), h = (k === 0 ? 16 : 10) * size * f * strength, w = 4.6 * size, px = x + k * 4.6, py = y + 4;
      c.beginPath(); c.moveTo(px - w, py); c.quadraticCurveTo(px - w * 0.9, py - h * 0.5, px + Math.sin(time * 7 + salt + k) * 2, py - h); c.quadraticCurveTo(px + w * 0.9, py - h * 0.5, px + w, py); c.quadraticCurveTo(px, py + 3 * size, px - w, py); c.fill();
    }
  }
}

/** Výstřel do vody: pěna a kruhy, které se časem ustálí na bójku. */
export function drawMiss(c: C2D, x: number, y: number, age: number, time: number, salt: number): void {
  if (age < 1) for (const d of [0, 0.22]) {
    const t = Math.max(0, Math.min(1, (age - d) / 0.78));
    if (t > 0 && t < 1) { c.strokeStyle = `rgba(235,250,255,${0.8 * (1 - t)})`; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 5 + t * 17, 4 + t * 13, 0, 0, Math.PI * 2); c.stroke(); }
  }
  const bob = Math.sin(time * 2 + salt) * 0.8;
  c.fillStyle = 'rgba(3,20,36,0.35)'; c.beginPath(); c.ellipse(x + 1.5, y + 3, 5, 3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#E9F4FA'; c.beginPath(); c.arc(x, y + bob, 3.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#9DB6C6'; c.beginPath(); c.arc(x, y + bob, 3.6, 0.2, Math.PI - 0.2); c.fill();
}

/** Voda kolem potopené lodi, o které hráč ví, i když tam nestřílel. */
export function drawKnown(c: C2D, x: number, y: number): void {
  c.fillStyle = 'rgba(220,240,250,0.35)'; c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2); c.fill();
}

export function drawAim(c: C2D, x0: number, i: number, time: number): void {
  const [x, y] = cellCenter(x0, i), r = 11 + Math.sin(time * 5) * 1.2;
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
  c.strokeStyle = '#FFD76A'; c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { c.moveTo(x + dx * (r - 4), y + dy * (r - 4)); c.lineTo(x + dx * (r + 4), y + dy * (r + 4)); }
  c.stroke();
}

/** Granát letící obloukem; stín běží po hladině. */
export function drawShell(c: C2D, x0: number, y0: number, x1: number, y1: number, t: number): void {
  const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, h = Math.sin(Math.PI * t) * 90;
  c.fillStyle = `rgba(0,0,0,${0.4 - 0.2 * Math.sin(Math.PI * t)})`; c.beginPath(); c.ellipse(x + h * 0.15, y + h * 0.05, 4, 2.6, 0, 0, Math.PI * 2); c.fill();
  for (let k = 1; k <= 5; k++) {
    const q = Math.max(0, t - k * 0.028);
    c.fillStyle = `rgba(230,235,240,${0.3 - k * 0.05})`;
    c.beginPath(); c.arc(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - Math.sin(Math.PI * q) * 90, 3.4 + k * 0.5, 0, Math.PI * 2); c.fill();
  }
  const s = 4 + Math.sin(Math.PI * t) * 2.4;
  const f = c.createRadialGradient(x - s * 0.3, y - h - s * 0.4, 0, x, y - h, s);
  f.addColorStop(0, '#C9CFD8'); f.addColorStop(0.5, '#4A505C'); f.addColorStop(1, '#1D2027');
  c.fillStyle = f; c.beginPath(); c.arc(x, y - h, s, 0, Math.PI * 2); c.fill();
}

/** Přehled flotily pod mořem: co ještě plave a co je na dně. */
export function drawFleet(c: C2D, x0: number, ships: { length: number; sunk: boolean }[]): void {
  let x = x0;
  const y = BY + SIDE + 18;
  for (const s of ships) {
    const w = s.length * 9 + 3;
    c.save();
    c.globalAlpha = s.sunk ? 0.35 : 1;
    c.fillStyle = s.sunk ? '#5B6774' : '#A7B4C2';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w - 5, y); c.lineTo(x + w, y + 4); c.lineTo(x + w - 5, y + 8); c.lineTo(x, y + 8); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < s.length; k++) c.fillRect(x + 3 + k * 9, y + 2.5, 4, 3);
    if (s.sunk) { c.globalAlpha = 1; c.strokeStyle = '#F2685F'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x - 1, y + 9); c.lineTo(x + w, y - 1); c.stroke(); }
    c.restore();
    x += w + 6;
  }
}
