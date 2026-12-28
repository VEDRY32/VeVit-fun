/** Kresba Reversi: plátno v dřevěném rámu a kameny, které se převracejí jako mince. */

import { backdrop, boardFrame, cached, grain, groundShadow, shade, withAlpha } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;

export const VW = 520;
export const VH = 580;
export const BOARD = 480;
export const BX = 20;
export const BY = 78;
export const CELL = BOARD / 8;
export const R = CELL * 0.4;
/** Tloušťka kamene. */
const TH = 7;
const FACE = { 1: '#23262D', 2: '#EDEBE4' } as const;

export const center = (i: number): [number, number] => [BX + (i % 8 + 0.5) * CELL, BY + (Math.floor(i / 8) + 0.5) * CELL];

export function drawTable(c: C2D, w = VW, h = VH): void {
  backdrop(c, w, h, { top: '#1C2A26', bottom: '#0D1513', light: '#CFFFE4', pattern: 'sum', vignette: 0.5 });
}

export function drawBoard(c: C2D): void {
  boardFrame(c, BX, BY, BOARD, BOARD, 15, '#4A2F1E');
  cached(c, 'reversi-platno', BX, BY, BOARD, BOARD, (g) => {
    const f = g.createRadialGradient(BOARD * 0.3, BOARD * 0.2, 20, BOARD / 2, BOARD / 2, BOARD * 0.8);
    f.addColorStop(0, '#2C8C56'); f.addColorStop(0.6, '#1F6E42'); f.addColorStop(1, '#134A2C');
    g.fillStyle = f; g.fillRect(0, 0, BOARD, BOARD);
    // Vlákna plátna.
    for (let i = 0; i < 5200; i++) {
      g.strokeStyle = grain(i, 1) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
      g.lineWidth = 0.7;
      const x = grain(i, 2) * BOARD, y = grain(i, 3) * BOARD, a = grain(i, 4) * Math.PI;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); g.stroke();
    }
    for (let k = 1; k < 8; k++) {
      for (const [o, color] of [[0, 'rgba(0,0,0,0.5)'], [1.2, 'rgba(255,255,255,0.1)']] as const) {
        g.strokeStyle = color; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(k * CELL + o, 0); g.lineTo(k * CELL + o, BOARD); g.moveTo(0, k * CELL + o); g.lineTo(BOARD, k * CELL + o); g.stroke();
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.6)';
    for (const [dx, dy] of [[2, 2], [6, 2], [2, 6], [6, 6]] as const) { g.beginPath(); g.arc(dx * CELL, dy * CELL, 4, 0, Math.PI * 2); g.fill(); }
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 22; g.shadowOffsetX = 6; g.shadowOffsetY = 8;
    g.strokeStyle = '#000'; g.lineWidth = 4; g.strokeRect(-2, -2, BOARD + 4, BOARD + 4);
    g.restore();
  });
}

function face(c: C2D, color: string, sx: number): void {
  cached(c, `reversi-lic:${color}`, -R, -R, R * 2, R * 2, (g) => {
    const f = g.createLinearGradient(R * 0.3, 0, R * 1.7, R * 2);
    f.addColorStop(0, shade(color, 0.22)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.22));
    g.fillStyle = f; g.beginPath(); g.arc(R, R, R - 0.5, 0, Math.PI * 2); g.fill();
    // Mělká prohlubeň uprostřed.
    const d = g.createLinearGradient(R * 0.4, R * 0.4, R * 1.6, R * 1.6);
    d.addColorStop(0, withAlpha('#000000', 0.2)); d.addColorStop(1, withAlpha('#ffffff', 0.16));
    g.fillStyle = d; g.beginPath(); g.arc(R, R, R * 0.72, 0, Math.PI * 2); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(R, R, R * 0.68, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.3;
    g.beginPath(); g.arc(R, R, R - 1.5, Math.PI * 0.95, Math.PI * 1.65); g.stroke();
  });
  // Lesk se při natočení přesune na hranu.
  if (sx < 0.95) { c.fillStyle = `rgba(255,255,255,${(1 - sx) * 0.25})`; c.beginPath(); c.arc(0, 0, R - 0.5, 0, Math.PI * 2); c.fill(); }
}

/**
 * Kámen uprostřed převracení. `turn` 0 = leží lícem `v`, 1 = ještě ukazuje
 * druhou barvu; mezi tím se otáčí kolem osy kolmé ke směru tahu `dir`.
 */
export function drawDisc(c: C2D, v: number, x: number, y: number, turn = 0, dir = 0, lift = 0): void {
  const other = v === 1 ? 2 : 1;
  const phi = (1 - turn) * Math.PI;
  const up = turn > 0 ? Math.sin(Math.PI * turn) : 0;
  const h = up * 15 + lift * 18;
  const shown = turn > 0.5 ? other : v, hidden = shown === 1 ? 2 : 1;
  const sx = turn > 0 ? Math.max(0.02, Math.abs(Math.cos(phi))) : 1;
  groundShadow(c, x + 3 + h * 0.3, y + 5 + h * 0.3, R * (0.35 + 0.72 * sx), R * 1.04, Math.min(1, up * 0.6 + lift), 0.6);
  c.save();
  c.translate(x, y - h);
  if (turn > 0) {
    c.rotate(dir);
    const edge = TH * Math.sin(phi) * (turn > 0.5 ? 1 : -1);
    const top = FACE[shown as 1 | 2], bottom = FACE[hidden as 1 | 2];
    // Hrana: spodní polovina má barvu druhé strany.
    for (const [k, color] of [[1, shade(bottom, -0.15)], [0.5, shade(top, -0.2)]] as const) {
      c.fillStyle = color;
      c.beginPath(); c.ellipse(edge * k, 0, R * sx, R - 0.5, 0, 0, Math.PI * 2); c.fill();
      c.fillRect(Math.min(0, edge * k), -R + 0.5, Math.abs(edge * k), R * 2 - 1);
    }
    c.scale(sx, 1);
    c.rotate(-dir);
    face(c, top, sx);
  } else {
    const top = FACE[v as 1 | 2];
    c.fillStyle = shade(FACE[other as 1 | 2], -0.2);
    c.beginPath(); c.arc(0, 4, R - 0.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = shade(top, -0.35);
    c.beginPath(); c.arc(0, 2, R - 0.5, 0, Math.PI * 2); c.fill();
    face(c, top, 1);
  }
  c.restore();
}

export function hint(c: C2D, i: number, who: number, time: number): void {
  const [x, y] = center(i);
  c.strokeStyle = who === 1 ? 'rgba(10,16,12,0.65)' : 'rgba(255,255,255,0.6)';
  c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, CELL * (0.15 + 0.012 * Math.sin(time * 4 + i)), 0, Math.PI * 2); c.stroke();
}

export function ghost(c: C2D, i: number, who: number, taken: number[]): void {
  c.save(); c.globalAlpha = 0.55;
  const [x, y] = center(i);
  drawDisc(c, who, x, y);
  c.restore();
  c.strokeStyle = '#FFD76A'; c.lineWidth = 2.5;
  for (const j of taken) { const [a, b] = center(j); c.beginPath(); c.arc(a, b, R + 1, 0, Math.PI * 2); c.stroke(); }
}

export function mark(c: C2D, i: number): void {
  const [x, y] = center(i);
  c.fillStyle = '#F2685F'; c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1;
  c.beginPath(); c.arc(x, y, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
}

/** Přetahovaná: poměr kamenů obou hráčů. */
export function drawBalance(c: C2D, black: number, y = 52): void {
  c.save();
  c.beginPath(); c.roundRect(BX, y, BOARD, 7, 3.5); c.clip();
  c.fillStyle = FACE[2]; c.fillRect(BX, y, BOARD, 7);
  c.fillStyle = '#3B414D'; c.fillRect(BX, y, BOARD * black, 7);
  c.fillStyle = '#FFD76A'; c.fillRect(BX + BOARD / 2 - 1, y, 2, 7);
  c.restore();
}
