/** Kresba Piškvorek: čtverečkovaný sešit a tahy propiskou. */

import { cached, grain, withAlpha } from '@vevit-games/engine';
import type { Mark } from '@vevit-games/rules/piskvorky';

type C2D = CanvasRenderingContext2D;

export const VIEW_W = 640;
export const VIEW_H = 620;
export const HEADER = 56;
export const CELL = 36;

/* Papír a inkoust: hra se hraje na sešitovém papíře, takže její plocha je
   světlá a barvy z herní palety (laděné na tmavé pozadí) by na ní zmizely.
   Tyhle odstíny jsou proto lokální — jinam v portálu nepatří. */
export const PAPER = '#F5F1E4';
const GRID = '#A9BCD6';
export const INK = { x: '#24469C', o: '#BE3428' } as const;

/** Papír s vlákny a měkkým světlem zleva shora. */
export function drawPaper(c: C2D, w: number, h: number): void {
  cached(c, 'papir', 0, 0, w, h, (g) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 190; i++) {
      g.strokeStyle = grain(i, 1) > 0.5 ? 'rgba(130,105,60,0.07)' : 'rgba(255,255,255,0.5)';
      g.lineWidth = 0.6;
      const x = grain(i, 2) * w, y = grain(i, 3) * h, a = grain(i, 4) * Math.PI;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.stroke();
    }
    const f = g.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.4, h * 0.4, Math.hypot(w, h) * 0.75);
    f.addColorStop(0, 'rgba(255,255,255,0.45)'); f.addColorStop(0.5, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(110,84,40,0.24)');
    g.fillStyle = f; g.fillRect(0, 0, w, h);
  });
}

/** Čtverečky; `ox`, `oy` je obrazovka bodu, kde se čáry kříží. */
export function drawGrid(c: C2D, ox: number, oy: number, cell: number, top: number, w: number, h: number): void {
  c.strokeStyle = GRID; c.lineWidth = 1; c.globalAlpha = 0.75;
  c.beginPath();
  for (let x = ((ox % cell) + cell) % cell; x < w; x += cell) { c.moveTo(Math.round(x) + 0.5, top); c.lineTo(Math.round(x) + 0.5, h); }
  for (let y = top + ((((oy - top) % cell) + cell) % cell); y < h; y += cell) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); }
  c.stroke();
  c.globalAlpha = 1;
}

/** Stálá odchylka podle pole: stejná značka vypadá při každém kreslení stejně. */
const shake = (x: number, y: number, salt: number): number => (grain(x * 31 + salt, y * 17 - salt) - 0.5) * 2;

/** Tah perem od bodu k bodu: přítlak uprostřed, tenčí konce, nakreslený jen do `t`. */
function pen(c: C2D, points: [number, number][], t: number, width: number): void {
  const last = Math.max(1, Math.round((points.length - 1) * t));
  for (let i = 0; i < last && i < points.length - 1; i++) {
    const k = i / (points.length - 1);
    c.lineWidth = width * (0.72 + 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.15)));
    c.beginPath(); c.moveTo(points[i]![0], points[i]![1]); c.lineTo(points[i + 1]![0], points[i + 1]![1]); c.stroke();
  }
}

/** Mírně prohnutá čára rozdělená na úseky. */
function sweep(x0: number, y0: number, x1: number, y1: number, bend: number): [number, number][] {
  const nx = y1 - y0, ny = x0 - x1, l = Math.hypot(nx, ny) || 1;
  return Array.from({ length: 11 }, (_, i) => {
    const k = i / 10, b = Math.sin(Math.PI * k) * bend;
    return [x0 + (x1 - x0) * k + (nx / l) * b, y0 + (y1 - y0) * k + (ny / l) * b];
  });
}

/** Křížek nebo kolečko; `t` 0..1 je, kolik už je nakresleno. */
export function drawMark(c: C2D, mark: Mark, cx: number, cy: number, size: number, gx: number, gy: number, t = 1, alpha = 1): void {
  if (t <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.lineCap = 'round';
  c.strokeStyle = INK[mark];
  const r = size * 0.33, j = size * 0.055, width = size * 0.105;
  if (mark === 'x') {
    const s = (n: number): number => shake(gx, gy, n) * j;
    pen(c, sweep(cx - r + s(1), cy - r + s(2), cx + r + s(3), cy + r + s(4), s(9) * 1.3), Math.min(1, t * 2), width);
    if (t > 0.5) pen(c, sweep(cx + r + s(5), cy - r + s(6), cx - r + s(7), cy + r + s(8), s(10) * 1.3), t * 2 - 1, width);
  } else {
    // Jeden tah: začátek a konec se trochu minou jako při psaní rukou.
    const start = -Math.PI * 0.6 + shake(gx, gy, 1) * 0.5;
    const points = Array.from({ length: 31 }, (_, i): [number, number] => {
      const a = start - (i / 30) * Math.PI * 2.08;
      const q = r * (1 + 0.05 * Math.sin(a * 2 + shake(gx, gy, 3) * 3)) + shake(gx, gy, 2) * j * (i / 30);
      return [cx + Math.cos(a) * q * 1.02, cy + Math.sin(a) * q];
    });
    pen(c, points, t, width);
  }
  c.restore();
}

/** Zvýraznění pole fixem: poslední tah nebo pole pod prstem. */
export function highlight(c: C2D, x: number, y: number, color: string, alpha: number): void {
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = withAlpha(color, alpha);
  c.beginPath(); c.roundRect(x - CELL / 2 + 2, y - CELL / 2 + 2, CELL - 4, CELL - 4, 5); c.fill();
  c.restore();
}

/** Výherní čára: dva rychlé tahy přes celou řadu. */
export function strike(c: C2D, x0: number, y0: number, x1: number, y1: number, mark: Mark, t: number): void {
  if (t <= 0) return;
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, ex = ((x1 - x0) / l) * CELL * 0.55, ey = ((y1 - y0) / l) * CELL * 0.55;
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = withAlpha(INK[mark], 0.85);
  pen(c, sweep(x0 - ex, y0 - ey, x1 + ex, y1 + ey, 3), Math.min(1, t * 1.8), 5);
  if (t > 0.55) pen(c, sweep(x1 + ex, y1 + ey + 3, x0 - ex, y0 - ey + 4, 4), (t - 0.55) / 0.45, 3.4);
  c.restore();
}

/** Horní okraj sešitu: perforace, červená linka a text. */
export function drawHeading(c: C2D, text: string, color: string, sub: string): void {
  cached(c, 'papir-hlavicka', 0, 0, VIEW_W, HEADER, (g) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, VIEW_W, HEADER);
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, 0, VIEW_W, HEADER);
    for (let x = 16; x < VIEW_W; x += 32) {
      const f = g.createRadialGradient(x - 1, 10, 0, x, 11, 6);
      f.addColorStop(0, '#5A5546'); f.addColorStop(0.8, '#8D866F'); f.addColorStop(1, 'rgba(255,255,255,0.8)');
      g.fillStyle = f; g.beginPath(); g.arc(x, 11, 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#D4574B'; g.fillRect(0, HEADER - 3, VIEW_W, 1.4);
    g.fillStyle = 'rgba(80,60,20,0.18)'; g.fillRect(0, HEADER - 1, VIEW_W, 1);
  });
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.font = '700 19px Inter, system-ui, sans-serif';
  c.fillStyle = color;
  c.fillText(text, VIEW_W / 2, 36);
  c.textAlign = 'right';
  c.font = '500 13px Inter, system-ui, sans-serif';
  c.fillStyle = '#7A7361';
  c.fillText(sub, VIEW_W - 16, 37);
}
