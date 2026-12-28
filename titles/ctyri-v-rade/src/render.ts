/** Kresba Čtyř v řadě: plastová deska s otvory, za kterou padají žetony. */

import { backdrop, cached, groundShadow, shade, withAlpha } from '@vevit-games/engine';
import { CTYRI_COLS as COLS, CTYRI_ROWS as ROWS } from '@vevit-games/rules/ctyri-v-rade';

type C2D = CanvasRenderingContext2D;

export const VIEW = 620;
export const CELL = 76;
export const BX = (VIEW - CELL * COLS) / 2;
export const BY = 128;
const BW = CELL * COLS;
const BH = CELL * ROWS;
const R = CELL * 0.41;
const HOLE = CELL * 0.375;
const PAD = 16;
const BLUE = '#2A55C9';

export const cellX = (col: number): number => BX + (col + 0.5) * CELL;
export const cellY = (row: number): number => BY + (ROWS - 0.5 - row) * CELL;
/** Výška, ze které se žeton pouští. */
export const START = BY - CELL * 0.62;

export function drawTable(c: C2D, w = VIEW, h = VIEW): void {
  backdrop(c, w, h, { top: '#1E2238', bottom: '#0E101C', light: '#9FB4FF', pattern: 'sum', vignette: 0.5 });
}

/** Zadní stěna a stojan; mezi ni a přední desku se vejdou žetony. */
export function drawBack(c: C2D): void {
  groundShadow(c, VIEW / 2 + 8, BY + BH + 40, BW * 0.58, 16, 0, 0.7);
  cached(c, 'ctyri-zada', BX - 40, BY - PAD, BW + 80, BH + 64, (g) => {
    // Nohy.
    for (const x of [22, BW + 58]) {
      const f = g.createLinearGradient(x - 14, 0, x + 14, 0);
      f.addColorStop(0, shade(BLUE, 0.15)); f.addColorStop(1, shade(BLUE, -0.45));
      g.fillStyle = f;
      g.beginPath(); g.moveTo(x - 9, 30); g.lineTo(x + 9, 30); g.lineTo(x + 20, BH + 58); g.lineTo(x - 20, BH + 58); g.closePath(); g.fill();
    }
    g.fillStyle = '#10204F';
    g.beginPath(); g.roundRect(40 - 8, 8, BW + 16, BH + PAD, 14); g.fill();
  });
}

export function drawDisc(c: C2D, x: number, y: number, color: string, glyph: string, alpha = 1): void {
  c.save();
  c.globalAlpha *= alpha;
  cached(c, `ctyri-zeton:${color}${glyph}`, x - R, y - R, R * 2, R * 2, (g) => {
    const f = g.createLinearGradient(R * 0.3, 0, R * 1.7, R * 2);
    f.addColorStop(0, shade(color, 0.3)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.3));
    g.fillStyle = f; g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.fill();
    // Vroubky po obvodu a vystouplý kroužek.
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 2;
    for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; g.beginPath(); g.moveTo(R + Math.cos(a) * R * 0.86, R + Math.sin(a) * R * 0.86); g.lineTo(R + Math.cos(a) * R * 0.98, R + Math.sin(a) * R * 0.98); g.stroke(); }
    g.fillStyle = shade(color, -0.12); g.beginPath(); g.arc(R, R, R * 0.66, 0, Math.PI * 2); g.fill();
    g.strokeStyle = withAlpha('#ffffff', 0.45); g.beginPath(); g.arc(R, R, R * 0.66, Math.PI * 0.15, Math.PI * 0.75); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(R, R, R * 0.66, Math.PI * 1.1, Math.PI * 1.8); g.stroke();
    if (glyph) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.font = `700 ${Math.round(R * 0.8)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, R, R + 1); }
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(R * 0.68, R * 0.42, R * 0.34, R * 0.13, -0.5, 0, Math.PI * 2); g.fill();
  });
  c.restore();
}

/** Přední deska s vyříznutými otvory; skrz ně jsou vidět žetony. */
export function drawFront(c: C2D): void {
  cached(c, 'ctyri-predek', BX - PAD, BY - PAD, BW + PAD * 2, BH + PAD * 2, (g) => {
    const W = BW + PAD * 2, H = BH + PAD * 2;
    const f = g.createLinearGradient(0, 0, W * 0.4, H);
    f.addColorStop(0, shade(BLUE, 0.25)); f.addColorStop(0.45, BLUE); f.addColorStop(1, shade(BLUE, -0.35));
    g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, W, H, 22); g.fill();
    g.save(); g.clip();
    const s = g.createLinearGradient(0, 0, W, H * 0.7);
    s.addColorStop(0, 'rgba(255,255,255,0.18)'); s.addColorStop(0.35, 'rgba(255,255,255,0.03)'); s.addColorStop(0.36, 'rgba(255,255,255,0.09)'); s.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.roundRect(1, 1, W - 2, H - 2, 21); g.stroke();
    for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) {
      const x = PAD + (col + 0.5) * CELL, y = PAD + (row + 0.5) * CELL;
      // Lem otvoru, pak díra skrz.
      const rim = g.createLinearGradient(x - HOLE, y - HOLE, x + HOLE, y + HOLE);
      rim.addColorStop(0, shade(BLUE, -0.5)); rim.addColorStop(1, shade(BLUE, 0.45));
      g.fillStyle = rim; g.beginPath(); g.arc(x, y, HOLE + 4, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, HOLE, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'source-over';
      // Stín hrany padá dovnitř otvoru.
      const inner = g.createRadialGradient(x + 3, y + 4, HOLE * 0.78, x + 1, y + 1, HOLE);
      inner.addColorStop(0, 'rgba(0,0,0,0)'); inner.addColorStop(1, 'rgba(0,0,0,0.5)');
      g.fillStyle = inner; g.beginPath(); g.arc(x, y, HOLE, 0, Math.PI * 2); g.fill();
    }
  }, 2);
}

/** Zář kolem výherních otvorů. */
export function glow(c: C2D, col: number, row: number, color: string, k: number): void {
  const x = cellX(col), y = cellY(row);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [w, a] of [[16, 0.16], [9, 0.3], [4, 0.9]] as const) {
    c.strokeStyle = withAlpha(color, a * k); c.lineWidth = w;
    c.beginPath(); c.arc(x, y, HOLE + 3, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
}

/** Podsvícený sloupec, kam žeton půjde. */
export function lane(c: C2D, x: number, color: string, full: boolean): void {
  const f = c.createLinearGradient(0, BY - PAD, 0, BY + BH);
  f.addColorStop(0, withAlpha(full ? '#F2685F' : color, 0.26)); f.addColorStop(1, withAlpha(full ? '#F2685F' : color, 0.04));
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = f; c.fillRect(x - CELL / 2, BY - PAD + 2, CELL, BH + PAD * 2 - 4);
  c.restore();
}
