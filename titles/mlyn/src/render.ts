/** Kresba Mlýna: deska s vyrytými čarami, kamenné kameny a žlábky se zásobou. */

import { backdrop, boardFrame, cached, ease, grain, groundShadow, orb, shade, withAlpha } from '@vevit-games/engine';
import { MILLS, POINTS } from '@vevit-games/rules/mlyn';

type C2D = CanvasRenderingContext2D;

export const VW = 520;
export const VH = 640;
const SIDE = 430;
export const BX = (VW - SIDE) / 2;
export const BY = 98;
const STEP = SIDE / 6;
const PAD = 32;
export const R = 21;
const TRAY = BY + SIDE + PAD + 34;
const TONE = { 1: '#E4DDD0', 2: '#3A3F4A' } as const;

export const pos = (i: number): [number, number] => [BX + POINTS[i]![0] * STEP, BY + POINTS[i]![1] * STEP];
export const trayPos = (who: number, k: number): [number, number] => [who === 1 ? 42 + k * 24 : VW - 42 - k * 24, TRAY];
export const MID = BY + SIDE / 2;

export function drawTable(c: C2D, w = VW, h = VH): void {
  backdrop(c, w, h, { top: '#25282F', bottom: '#111318', light: '#FFE2B8', pattern: 'sum', vignette: 0.5 });
}

function groove(g: C2D, x0: number, y0: number, x1: number, y1: number): void {
  g.lineCap = 'round';
  for (const [o, color, width] of [[1.3, 'rgba(255,235,200,0.38)', 5], [0, '#4B2F19', 5], [-0.8, 'rgba(20,8,0,0.5)', 2.2]] as const) {
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(x0 + o, y0 + o); g.lineTo(x1 + o, y1 + o); g.stroke();
  }
}

export function drawBoard(c: C2D): void {
  const x0 = BX - PAD, y0 = BY - PAD, size = SIDE + PAD * 2;
  boardFrame(c, x0, y0, size, size, 9, '#5A3A22');
  cached(c, 'mlyn-deska', x0, y0, size, size, (g) => {
    const f = g.createLinearGradient(0, 0, size, size);
    f.addColorStop(0, '#D8B27C'); f.addColorStop(0.5, '#C39A62'); f.addColorStop(1, '#A67C48');
    g.fillStyle = f; g.fillRect(0, 0, size, size);
    // Prkna a léta.
    for (let b = 0; b < 5; b++) {
      const by = (b * size) / 5;
      g.fillStyle = withAlpha(grain(b, 1) > 0.5 ? '#ffffff' : '#000000', grain(b, 2) * 0.07);
      g.fillRect(0, by, size, size / 5);
      if (b) { g.fillStyle = 'rgba(60,30,8,0.45)'; g.fillRect(0, by, size, 1.4); g.fillStyle = 'rgba(255,240,210,0.25)'; g.fillRect(0, by + 1.4, size, 1); }
      for (let k = 0; k < 13; k++) {
        const y = by + (k + grain(b, k + 9)) * (size / 65), bend = (grain(b, k + 30) - 0.5) * 14;
        g.strokeStyle = `rgba(90,50,16,${0.08 + grain(k, b) * 0.14})`; g.lineWidth = 0.6 + grain(k, b + 4);
        g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(size * 0.3, y + bend, size * 0.65, y - bend, size, y); g.stroke();
      }
    }
    g.translate(PAD, PAD);
    const at = (i: number): [number, number] => [POINTS[i]![0] * STEP, POINTS[i]![1] * STEP];
    for (const m of MILLS) { const [a, b] = at(m[0]!), [d, e] = at(m[2]!); groove(g, a, b, d, e); }
    POINTS.forEach((_, i) => {
      const [x, y] = at(i);
      const hole = g.createRadialGradient(x - 2, y - 2, 1, x, y, 11);
      hole.addColorStop(0, '#1E1007'); hole.addColorStop(0.75, '#4B2F19'); hole.addColorStop(1, '#6D4727');
      g.fillStyle = hole; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,235,200,0.45)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 10.5, -0.2, Math.PI * 0.7); g.stroke();
    });
  });
}

/** Kámen: hladký oblázek se žilkami. */
export function drawStone(c: C2D, who: number, x: number, y: number, lift = 0, scale = 1, alpha = 1): void {
  if (alpha <= 0) return;
  const color = TONE[who as 1 | 2];
  const h = lift * 26;
  c.save();
  c.globalAlpha *= alpha;
  groundShadow(c, x + 3 + h * 0.3, y + 6 + h * 0.3, R * 1.12 * scale, R * 1.02 * scale, lift, 0.7);
  c.translate(x, y - h);
  c.scale(scale * (1 + lift * 0.08), scale * (1 + lift * 0.08));
  cached(c, `mlyn-kamen:${who}`, -R, -R, R * 2, R * 2 + 5, (g) => {
    g.fillStyle = shade(color, -0.45);
    g.beginPath(); g.arc(R, R + 4, R - 0.5, 0, Math.PI * 2); g.fill();
    g.save();
    g.beginPath(); g.arc(R, R, R - 0.5, 0, Math.PI * 2); g.clip();
    const f = g.createRadialGradient(R * 0.65, R * 0.55, R * 0.1, R, R, R);
    f.addColorStop(0, shade(color, 0.35)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.28));
    g.fillStyle = f; g.fillRect(0, 0, R * 2, R * 2);
    for (let k = 0; k < 7; k++) {
      g.strokeStyle = withAlpha(who === 1 ? '#8D8069' : '#A9B4C8', 0.12 + grain(k, who) * 0.18); g.lineWidth = 0.5 + grain(k, who + 3);
      const y0 = grain(k, who + 6) * R * 2;
      g.beginPath(); g.moveTo(0, y0); g.bezierCurveTo(R * 0.6, y0 + 9 * (grain(k, 8) - 0.5), R * 1.4, y0 + 24 * (grain(k, 9) - 0.5), R * 2, y0 + 18 * (grain(k, 7) - 0.5)); g.stroke();
    }
    g.restore();
    g.fillStyle = `rgba(255,255,255,${who === 1 ? 0.75 : 0.32})`;
    g.beginPath(); g.ellipse(R * 0.66, R * 0.5, R * 0.3, R * 0.15, -0.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,255,255,${who === 1 ? 0.4 : 0.25})`; g.lineWidth = 1.2;
    g.beginPath(); g.arc(R, R, R - 1.4, Math.PI * 0.95, Math.PI * 1.65); g.stroke();
  }, 1);
  c.restore();
}

/** Uzavřené mlýny svítí; čerstvě uzavřený proběhne zášleh po celé čáře. */
export function drawMills(c: C2D, board: number[], fresh: number[][], flash: number): void {
  for (const m of MILLS) {
    const v = board[m[0]!]!;
    if (!v || !m.every((j) => board[j] === v)) continue;
    const isNew = fresh.includes(m) && flash < 1;
    const [x0, y0] = pos(m[0]!), [x1, y1] = pos(m[2]!);
    const k = isNew ? ease.out(Math.min(1, flash * 2.2)) : 1;
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const heat = isNew ? 1 - flash * 0.6 : 0.3;
    const color = v === 1 ? '#FFD98A' : '#8FB8FF';
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    for (const [w, a] of [[26, 0.14], [14, 0.24], [5, 0.7]] as const) {
      c.strokeStyle = withAlpha(color, a * heat); c.lineWidth = w;
      c.beginPath(); c.moveTo(mx + (x0 - mx) * k, my + (y0 - my) * k); c.lineTo(mx + (x1 - mx) * k, my + (y1 - my) * k); c.stroke();
    }
    c.restore();
  }
}

export function target(c: C2D, i: number, who: number, hover: boolean, time: number): void {
  const [x, y] = pos(i);
  if (hover) { drawStone(c, who, x, y, 0, 1, 0.55); return; }
  c.fillStyle = `rgba(125,224,176,${0.6 + 0.25 * Math.sin(time * 4 + i)})`;
  c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill();
}

export function ring(c: C2D, i: number, color: string, alpha: number, grow = 0): void {
  const [x, y] = pos(i);
  c.strokeStyle = withAlpha(color, alpha); c.lineWidth = 3.5;
  c.beginPath(); c.arc(x, y + 1, R + 5 + grow, 0, Math.PI * 2); c.stroke();
}

/** Žlábky se zásobou kamenů; prázdná místa zůstávají vidět. */
export function drawTrays(c: C2D, hand: readonly [number, number], turn: number): void {
  for (const who of [1, 2] as const) {
    const [xa] = trayPos(who, 0), [xb] = trayPos(who, 8);
    const x = Math.min(xa, xb) - 16, w = Math.abs(xb - xa) + 32;
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.roundRect(x, TRAY - 15, w, 31, 15); c.fill();
    c.strokeStyle = who === turn ? 'rgba(125,224,176,0.75)' : 'rgba(255,255,255,0.1)'; c.lineWidth = 1.5; c.stroke();
    for (let k = 0; k < 9; k++) {
      const [px, py] = trayPos(who, k);
      if (k < hand[who - 1]!) orb(c, px, py, 10, TONE[who]);
      else { c.fillStyle = 'rgba(255,255,255,0.06)'; c.beginPath(); c.arc(px, py, 4, 0, Math.PI * 2); c.fill(); }
    }
  }
}
